/**
 * services/log.js
 * 行为日志服务层（mock 实现，写入独立日志分区）
 *
 * 接口清单：
 * - writeStudyLog({ userId, sessionId, libType, wordId, stayMs, isReview, result })
 *   写入一条 study 行为日志到 behavior_log 表
 *   出参：{ success: boolean, logId: string }
 *
 * - writeRiskLog({ userId, sessionId, ruleType, detail })
 *   写入一条风控判定日志到 behavior_log 表
 *   ruleType: 'extreme_fast' | 'review_only' | 'normal'
 *   出参：{ success: boolean, logId: string }
 *
 * - getLogs(userId?, logType?, limit?)
 *   读取行为日志（仅用于调试/复盘）
 *   出参：{ logs: Array }
 *
 * 分区设计（与 docs/db-design.md §9 一致）：
 * - 日志分区 key：word-gravity/log/behavior_log
 * - 归档区 key：word-gravity/log/archive/behavior_log_archive
 * - 业务数据（word/user/lib_progress/wordbook/study_record/task）存业务分区，
 *   日志分区与业务分区隔离，主业务数据不因日志膨胀受影响。
 */

const storage = require('../utils/storage');
const rules = require('../config/rules');

// 行为日志单 key 上限保护（防止长期积累超过微信 1MB 单 key 限制）
const MAX_BEHAVIOR_LOGS = 500;

/**
 * 生成日志唯一 id
 * @returns {string}
 */
function genLogId() {
  return `log_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
}

/**
 * 写入学习行为日志
 * @param {object} params - { userId, sessionId, libType, wordId, stayMs, isReview, result }
 * @returns {object}
 */
function writeStudyLog({ userId, sessionId, libType, wordId, stayMs, isReview, result }) {
  const logs = storage.getBehaviorLog();
  const logId = genLogId();

  const logEntry = {
    log_id: logId,
    user_id: userId,
    log_type: 'normal',
    session_id: sessionId,
    detail: {
      libType,
      wordId,
      stayMs,
      isReview,
      result,
    },
    created_at: Date.now(),
  };

  logs.push(logEntry);
  if (logs.length > MAX_BEHAVIOR_LOGS) {
    logs.splice(0, logs.length - MAX_BEHAVIOR_LOGS);
  }
  storage.setBehaviorLog(logs);

  return { success: true, logId };
}

/**
 * 写入风控判定日志
 * @param {object} params - { userId, sessionId, ruleType, detail }
 *   ruleType: 'extreme_fast' | 'review_only' | 'normal'
 * @returns {object}
 */
function writeRiskLog({ userId, sessionId, ruleType, detail }) {
  const logs = storage.getBehaviorLog();
  const logId = genLogId();

  const logEntry = {
    log_id: logId,
    user_id: userId,
    log_type: ruleType,
    session_id: sessionId,
    detail: detail || {},
    created_at: Date.now(),
  };

  logs.push(logEntry);
  if (logs.length > MAX_BEHAVIOR_LOGS) {
    logs.splice(0, logs.length - MAX_BEHAVIOR_LOGS);
  }
  storage.setBehaviorLog(logs);

  return { success: true, logId };
}

/**
 * 判定单次会话是否为「极速刷操作」
 * @param {object} params - { userId, libType, stayMs, isReview, result }
 * @returns {object} { triggered: boolean, detail: object, logType: string }
 */
function evaluateExtremeFast({ userId, libType, stayMs, isReview, result }) {
  const studyRecords = storage.getBizTable('studyRecord');
  const todayStr = new Date(Date.now());
  const dateStr = `${todayStr.getFullYear()}-${String(todayStr.getMonth() + 1).padStart(2, '0')}-${String(todayStr.getDate()).padStart(2, '0')}`;

  // 收集今日该用户的卡片记录
  const userTodayRecords = studyRecords.filter(
    (r) => r.user_id === userId && r.study_date === dateStr
  );

  const totalCards = userTodayRecords.length;
  const fastCards = userTodayRecords.filter((r) => r.stay_ms < rules.minStayMs).length;
  const fastRatio = totalCards > 0 ? fastCards / totalCards : 0;

  // 至少累计 5 张卡片才参与极速刷比例判定，避免首张卡片误触发
  const triggered = totalCards >= 5 && fastRatio >= rules.extremeFastRatio;
  const enforce = rules.extreme_fast.enforce;

  return {
    triggered,
    enforce,
    detail: {
      fast_ratio: Math.round(fastRatio * 100) / 100,
      card_count: totalCards,
      fast_count: fastCards,
      threshold: rules.extremeFastRatio,
    },
    logType: triggered ? 'extreme_fast' : 'normal',
  };
}

/**
 * 判定是否触发「复习薅激励」
 * @param {string} userId
 * @returns {object} { triggered: boolean, consecutiveDays: number, detail: object }
 */
function evaluateReviewOnly(userId) {
  const studyRecords = storage.getBizTable('studyRecord');
  const userRecords = studyRecords.filter((r) => r.user_id === userId);
  const today = new Date(Date.now());
  const thresholdDays = rules.reviewOnlyDays;

  let consecutiveReviewOnlyDays = 0;
  for (let i = 0; i < thresholdDays; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const dayRecords = userRecords.filter((r) => r.study_date === dateStr);
    if (dayRecords.length === 0) break;
    const hasNewWord = dayRecords.some((r) => !r.is_review);
    if (hasNewWord) break;
    consecutiveReviewOnlyDays++;
  }

  const triggered = consecutiveReviewOnlyDays >= thresholdDays;

  return {
    triggered,
    consecutiveDays: consecutiveReviewOnlyDays,
    detail: {
      consecutive_days: consecutiveReviewOnlyDays,
      threshold: thresholdDays,
    },
    logType: triggered ? 'review_only' : 'normal',
  };
}

/**
 * 获取行为日志（调试用）
 * @param {string} userId - 可选，按用户过滤
 * @param {string} logType - 可选，按类型过滤
 * @param {number} limit - 可选，限制条数
 * @returns {object}
 */
function getLogs(userId, logType, limit = 50) {
  let logs = storage.getBehaviorLog();
  if (userId) logs = logs.filter((l) => l.user_id === userId);
  if (logType) logs = logs.filter((l) => l.log_type === logType);
  logs = logs.slice(-limit);
  return { logs };
}

module.exports = {
  writeStudyLog,
  writeRiskLog,
  evaluateExtremeFast,
  evaluateReviewOnly,
  getLogs,
};
