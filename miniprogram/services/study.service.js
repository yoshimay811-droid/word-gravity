/**
 * services/study.service.js
 * 背词上报服务层（mock 实现）
 *
 * 接口清单：
 * - submitWordResult({ wordId, result, isReview, stayMs, libType, sessionId })
 *   入参：
 *   - wordId（string）：单词唯一 id
 *   - result（'known'|'unknown'）：判定结果
 *   - isReview（boolean）：是否复习生词
 *   - stayMs（number）：卡片停留时长（毫秒）
 *   - libType（string）：词库代码
 *   - sessionId（string，可选）：会话 id
 *   出参：{
 *     success: boolean,
 *     addedToWordbook: boolean,
 *     removedFromWordbook: boolean,
 *     riskResult: { triggered: boolean, type: string, detail: object },
 *     logId: string,
 *   }
 *   说明：
 *   - 上报背词结果，更新生词本、词库进度、学习行为表
 *   - 服务层判定有效学习、写 behavior_log（默认只记录不拦截）
 *   - enforce=false 时所有风控判定仅写日志，不修改用户操作结果
 */

const storage = require('../utils/storage');
const rules = require('../config/rules');
const logService = require('./log');
const userService = require('./user.service');
const { seededShuffle } = require('../utils/shuffle');

// 词库映射从统一配置源动态构建（新增词库只需改 config/libraries.js）
const { buildWordLibs, loadLibWords, getLibrary } = require('../config/libraries');
const WORD_LIBS = buildWordLibs();
const MAX_STUDY_RECORDS = 3000;

/**
 * 本地日期字符串 YYYY-MM-DD（作为乱序种子的一部分，保证当天队列稳定）
 * @returns {string}
 */
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * 取某套词库的单词数组（统一解析）
 * - 主包词库：直接从 WORD_LIBS 取
 * - 分包词库：走 loadLibWords 动态加载
 * @param {string} libType
 * @returns {Array}
 */
function resolveWords(libType) {
  if (WORD_LIBS[libType]) return WORD_LIBS[libType];
  return loadLibWords(libType);
}

/**
 * 生成记录唯一 id
 * @returns {string}
 */
function genRecordId(userId) {
  return `sr_${userId}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
}

/**
 * 上报背词结果
 * @param {object} params - { wordId, result, isReview, stayMs, libType, sessionId }
 * @returns {object}
 */
function submitWordResult({ wordId, result, isReview, stayMs, libType, sessionId, focusTaskId }) {
  const userId = storage.getUserId();
  const now = Date.now();
  const todayStr = new Date(now);
  const dateStr = `${todayStr.getFullYear()}-${String(todayStr.getMonth() + 1).padStart(2, '0')}-${String(todayStr.getDate()).padStart(2, '0')}`;

  let addedToWordbook = false;
  let removedFromWordbook = false;

  // 1. 更新生词本
  const wordbook = storage.getBizTable('wordbook');
  const wbIndex = wordbook.findIndex(
    (w) => w.user_id === userId && w.lib_type === libType && w.word_id === wordId
  );

  if (result === 'unknown' && wbIndex === -1) {
    // 点击「不认识」且不在生词本 → 加入
    wordbook.push({
      user_id: userId,
      lib_type: libType,
      word_id: wordId,
      marked_at: now,
      review_count: 0,
      last_review_at: null,
    });
    storage.setBizTable('wordbook', wordbook);
    addedToWordbook = true;
  } else if (result === 'known' && wbIndex !== -1) {
    // 点击「认识」且在生词本 → 移出
    wordbook.splice(wbIndex, 1);
    storage.setBizTable('wordbook', wordbook);
    removedFromWordbook = true;
  } else if (result === 'unknown' && wbIndex !== -1) {
    // 仍点击「不认识」且已在生词本中 → 更新 review_count
    wordbook[wbIndex].review_count += 1;
    wordbook[wbIndex].last_review_at = now;
    storage.setBizTable('wordbook', wordbook);
  }

  // 2. 更新词库进度（非复习时推进 last_word_index）
  // 单激活词库语义：只有「当前激活词库」才推进进度，非激活词库的进度冻结
  const userTableForLib = storage.getBizTable('user');
  const activeUser = userTableForLib.find((u) => u.user_id === userId);
  const isActiveLib = activeUser && activeUser.current_lib === libType;

  if (!isReview && isActiveLib) {
    const progressList = storage.getBizTable('libProgress');
    const pIndex = progressList.findIndex(
      (p) => p.user_id === userId && p.lib_type === libType
    );
    if (pIndex === -1) {
      progressList.push({
        user_id: userId,
        lib_type: libType,
        last_word_index: 0,
        learned_count: 1,
        updated_at: now,
      });
    } else {
      progressList[pIndex].last_word_index += 1;
      progressList[pIndex].learned_count += 1;
      progressList[pIndex].updated_at = now;
    }
    storage.setBizTable('libProgress', progressList);
  }

  // 3. 写学习行为表（study_record）
  const studyRecords = storage.getBizTable('studyRecord');
  const recordId = genRecordId(userId);
  studyRecords.push({
    record_id: recordId,
    user_id: userId,
    word_id: wordId,
    lib_type: libType,
    result,
    is_review: isReview,
    stay_ms: stayMs,
    study_date: dateStr,
  });
  if (studyRecords.length > MAX_STUDY_RECORDS) {
    studyRecords.splice(0, studyRecords.length - MAX_STUDY_RECORDS);
  }
  storage.setBizTable('studyRecord', studyRecords);

  // 4. 更新用户最后学习日期
  const userTable = storage.getBizTable('user');
  const uIndex = userTable.findIndex((u) => u.user_id === userId);
  if (uIndex !== -1) {
    userTable[uIndex].last_study_date = dateStr;
    storage.setBizTable('user', userTable);
  }

  // 5. 风控判定（默认只记录，不拦截；多个风控同时触发时全部记录，互不覆盖）
  const session = sessionId || `sess_${userId}_${now}`;
  const triggeredRisks = [];

  // 规则 A：极速刷操作判定
  const extremeFastResult = logService.evaluateExtremeFast({
    userId,
    libType,
    stayMs,
    isReview,
    result,
  });
  if (extremeFastResult.triggered) {
    triggeredRisks.push({
      triggered: true,
      type: 'extreme_fast',
      detail: extremeFastResult.detail,
    });
  }

  // 规则 B：复习薅激励判定
  const reviewOnlyResult = logService.evaluateReviewOnly(userId);
  if (reviewOnlyResult.triggered) {
    triggeredRisks.push({
      triggered: true,
      type: 'review_only',
      detail: reviewOnlyResult.detail,
    });
  }

  const riskResult = triggeredRisks[0] || { triggered: false, type: 'normal', detail: {} };

  // 6. 写行为日志
  const logResult = logService.writeStudyLog({
    userId,
    sessionId: session,
    libType,
    wordId,
    stayMs,
    isReview,
    result,
  });

  // 如果有风控触发，为每一项触发的规则写一条风控日志
  triggeredRisks.forEach((risk) => {
    logService.writeRiskLog({
      userId,
      sessionId: session,
      ruleType: risk.type,
      detail: risk.detail,
    });
  });

  // 7. 累计刷词反重力推进器充能（满 20 词发射一次推进器并奖励星星）
  let boosterResult = null;
  try {
    boosterResult = require('./focus.service').recordWordForBooster({
      libType,
      taskId: focusTaskId || '',
    });
  } catch (err) {
    console.warn('[study.service] recordWordForBooster 失败:', err);
  }

  return {
    success: true,
    addedToWordbook,
    removedFromWordbook,
    riskResult,
    risks: triggeredRisks,
    logId: logResult.logId,
    boosterResult,
  };
}

/**
 * 按词库取单词（含进度）
 * @param {string} libType - 词库代码
 * @param {number} offset - 从第几个开始（默认 0）
 * @param {number} limit - 取多少条（默认 10）
 * @returns {object} { words: Array, total: number, progress: object }
 */
function getWords(libType, offset = 0, limit = 10) {
  const words = resolveWords(libType);
  const userId = storage.getUserId();

  const progressList = storage.getBizTable('libProgress');
  const progress = progressList.find(
    (p) => p.user_id === userId && p.lib_type === libType
  );
  const total = words.length;
  const slice = words.slice(offset, offset + limit);

  return {
    words: slice,
    total,
    progress: progress
      ? { lastWordIndex: progress.last_word_index, learnedCount: progress.learned_count }
      : { lastWordIndex: -1, learnedCount: 0 },
  };
}

/**
 * 生词复习会话
 * @param {string} libType - 词库代码
 * @returns {object} { words: Array }
 */
function reviewWords(libType) {
  const userId = storage.getUserId();
  const wordbook = storage.getBizTable('wordbook');
  const userWords = wordbook.filter(
    (w) => w.user_id === userId && w.lib_type === libType
  );
  const allWords = resolveWords(libType);
  const wordMap = {};
  allWords.forEach((w) => { wordMap[w.word_id] = w; });

  const words = userWords.map((w) => ({
    ...(wordMap[w.word_id] || {}),
    review_count: w.review_count,
    last_review_at: w.last_review_at,
  }));

  return { words };
}

/**
 * 计算会话批量（单激活词库 + 每日量规则）
 *
 * 规则（与 PRD §3.1.1「复习词汇量永远是生词 3 倍」一致）：
 * - newCount（N）：用户选择的「每日生词量」
 * - 复习词汇量永远是 3N（最健康的背单词模式）：
 *   · 生词本总数 ≥ 3N → 复习 3N 个
 *   · 生词本总数 < 3N（不满足 3 倍）→ 把之前学过的所有生词都当作复习词汇（复习 = 生词本总数）
 *   · 公式：reviewCount = min(3 * N, 生词本总数)
 * - progressDenominator（进度分母）= N + reviewCount
 *
 * @param {string} libType - 词库代码
 * @param {number} newCount - 用户选择/默认的每日生词量 N
 * @returns {object} { newCount, reviewCount, progressDenominator, wordbookCount }
 */
function calcSessionBatch(libType, newCount) {
  const N = Math.max(1, Math.floor(Number(newCount)) || 30);
  const { count: wordbookCount } = require('./wordbook.service').getWordbook(libType);
  // 复习永远是 3 倍；生词本不足 3N 时，把已学过的全部生词都复习
  const reviewCount = Math.min(N * 3, wordbookCount);
  const progressDenominator = N + reviewCount;
  return {
    newCount: N,
    reviewCount,
    progressDenominator,
    wordbookCount,
  };
}

/**
 * 取一个学习会话的全部单词（生词 N 个 + 复习 min(3N, 生词本) 个）
 *
 * 生词部分：从词库进度处继续（激活词库），取 N 个未背完的词；
 *           若剩余未背词不足 N，则从 0 补到 N（避免会话空洞）
 * 复习部分：取生词本前 min(3N, 生词本总数) 个，isReview 标记
 *
 * @param {string} libType
 * @param {number} newCount - 每日生词量 N
 * @returns {object} { words: Array, total: number, newCount, reviewCount, progressDenominator }
 *   每项 word：{ ...word, isReview: boolean }
 */
function getSessionWords(libType, newCount) {
  const batch = calcSessionBatch(libType, newCount);
  const N = batch.newCount;
  const allWords = resolveWords(libType);
  const total = allWords.length;

  // 词库尚未就绪（分包异步加载中）→ 返回空会话，调用方 ensureWordLib 后重试
  if (total === 0) {
    return { words: [], total: 0, newCount: N, reviewCount: 0, progressDenominator: 0 };
  }

  const userId = storage.getUserId();
  const { shuffleMode } = userService.getUserInfo();

  // 复习：取生词本前 reviewCount 个
  const wordbook = storage.getBizTable('wordbook');
  const userWb = wordbook.filter((w) => w.user_id === userId && w.lib_type === libType);
  const wordMap = {};
  allWords.forEach((w) => { wordMap[w.word_id] = w; });
  const reviewWordsList = userWb
    .slice(0, batch.reviewCount)
    .map((w) => ({
      ...(wordMap[w.word_id] || { word_id: w.word_id, word_en: '未知', word_zh: '未知' }),
      isReview: true,
    }));

  let newWords;
  if (shuffleMode === 'shuffle') {
    // 乱序：先把整个词库打乱，再从打乱后的词池取 N 个（避免只在词库前 N 个里随机）
    const shuffledPool = seededShuffle(allWords, `pool|${libType}|${todayStr()}|${N}`);
    newWords = shuffledPool.slice(0, N).map((w) => ({ ...w, isReview: false }));
  } else {
    // 顺序：从进度处继续取 N 个（环形，避免越界）
    const progressList = storage.getBizTable('libProgress');
    const progress = progressList.find(
      (p) => p.user_id === userId && p.lib_type === libType
    );
    const startIdx = progress ? (progress.last_word_index + 1) % total : 0;
    newWords = [];
    for (let i = 0; i < N; i++) {
      newWords.push({ ...allWords[(startIdx + i) % total], isReview: false });
    }
  }

  // 混排：生词在前，复习在后；乱序模式下再整体交错洗一次
  let words = [...newWords, ...reviewWordsList];
  if (shuffleMode === 'shuffle') {
    words = seededShuffle(words, `mix|${libType}|${todayStr()}|${N}|${batch.reviewCount}`);
  }

  return {
    words,
    total: words.length,
    newCount: N,
    reviewCount: batch.reviewCount,
    progressDenominator: batch.progressDenominator,
  };
}

/**
 * 确保某套词库数据就绪（分包异步加载 + 本地缓存）
 * 供页面在取词前调用：await 完成后 getSessionWords / getWords 即可取到完整词表。
 * @param {string} libType - 词库代码
 * @returns {Promise<Array>}
 */
function ensureWordLib(libType) {
  return require('../config/libraries').loadLibWordsAsync(libType);
}

module.exports = {
  submitWordResult,
  getWords,
  reviewWords,
  calcSessionBatch,
  getSessionWords,
  ensureWordLib,
};
