/**
 * services/checkin.service.js
 * 打卡服务层（mock 实现）
 *
 * 接口清单：
 * - checkin()
 *   入参：无（自动取当前用户）
 *   出参：{ success: boolean, message: string, continueDays: number, starCount: number, gainedStar: number }
 *   说明：
 *   - 必须完成一轮有效学习（last_study_date === 今天 且 今日有效学习数 ≥ minValidWordsPerCheckin）才能打卡
 *   - 同一自然日只允许打卡一次（以 Date.now() 换算日期判断，防重复）
 *   - 连续打卡：上次与本次间隔 ≤ 1 天 → 连续天数 +1；> 1 天 → 重置为 1
 *   - 星星：正常 +1；触发 review_only 风控且 enforce=true 时 +0.5
 *   - 防重复：last_checkin_date === 今天 → 拒绝，静默返回
 *
 * 业务逻辑全部在 services/ 层，页面只调用、不直接写业务规则。
 */

const storage = require('../utils/storage');
const rules = require('../config/rules');
const logService = require('./log');
const { getTodayStr } = require('../utils/format');

/**
 * 计算今日有效学习数量
 * 有效学习 = 非极速刷（stayMs >= minStayMs）且非「仅复习」的卡片
 * enforce=false 时此校验仅用于日志记录，不影响打卡资格
 * @param {string} userId
 * @returns {number}
 */
function getTodayValidWordCount(userId) {
  const todayStr = getTodayStr();
  const studyRecords = storage.getBizTable('studyRecord');
  const userTodayRecords = studyRecords.filter(
    (r) => r.user_id === userId && r.study_date === todayStr
  );
  // 有效学习：停留时长达标且不是极速刷
  const validRecords = userTodayRecords.filter(
    (r) => r.stay_ms >= rules.minStayMs
  );
  return validRecords.length;
}

/**
 * 执行打卡
 * @returns {object}
 */
function checkin() {
  const userId = storage.getUserId();
  const todayStr = getTodayStr();

  // 读取用户
  const userTable = storage.getBizTable('user');
  let user = userTable.find((u) => u.user_id === userId);

  if (!user) {
    return {
      success: false,
      message: '用户不存在',
      continueDays: 0,
      starCount: 0,
      gainedStar: 0,
    };
  }

  // 防重复：今天已打卡 → 静默拒绝
  if (user.last_checkin_date === todayStr) {
    return {
      success: false,
      message: '今天已打卡',
      continueDays: user.continue_checkin_days,
      starCount: user.star_count,
      gainedStar: 0,
    };
  }

  // 有效学习校验：必须今天有学习记录
  if (user.last_study_date !== todayStr) {
    return {
      success: false,
      message: '今天尚未完成有效学习，无法打卡',
      continueDays: user.continue_checkin_days,
      starCount: user.star_count,
      gainedStar: 0,
    };
  }

  // 有效学习数量校验（业务硬门槛：当天有效学习不足 minValidWordsPerCheckin 词，无法打卡）
  // 注：打卡门槛是业务规则，始终生效，不受风控 enforce 开关影响
  const validWordCount = getTodayValidWordCount(userId);
  if (validWordCount < rules.minValidWordsPerCheckin) {
    return {
      success: false,
      message: `今日有效学习不足 ${rules.minValidWordsPerCheckin} 词，无法打卡`,
      continueDays: user.continue_checkin_days,
      starCount: user.star_count,
      gainedStar: 0,
    };
  }

  // 计算连续天数（纯字符串比较，避免 UTC 时区偏差）
  let continueDays;
  if (user.last_checkin_date) {
    // 将 YYYY-MM-DD 转毫秒（本地时间 0 点），避免 new Date('YYYY-MM-DD') 解析为 UTC
    const parseLocalDate = (dateStr) => {
      const parts = dateStr.split('-').map(Number);
      return new Date(parts[0], parts[1] - 1, parts[2]).getTime();
    };
    const lastMs = parseLocalDate(user.last_checkin_date);
    const todayMs = parseLocalDate(todayStr);
    const diffDays = Math.round((todayMs - lastMs) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) {
      return {
        success: false,
        message: '设备时间异常，无法打卡',
        continueDays: user.continue_checkin_days,
        starCount: user.star_count,
        gainedStar: 0,
      };
    }
    continueDays = diffDays === 1 ? user.continue_checkin_days + 1 : 1;
  } else {
    continueDays = 1;
  }

  // 计算星星增量
  let gainedStar = 1;
  const reviewOnlyResult = logService.evaluateReviewOnly(userId);
  const reviewOnlyTriggered = reviewOnlyResult.triggered;
  if (reviewOnlyTriggered && rules.review_only.enforce) {
    // 仅复习生词且 enforce=true → 星星减半
    gainedStar = 0.5;
  }

  // 更新用户数据
  user.continue_checkin_days = continueDays;
  user.star_count = Math.round((user.star_count + gainedStar) * 100) / 100;
  user.last_checkin_date = todayStr;
  if (!Array.isArray(user.checkin_dates)) {
    user.checkin_dates = [];
  }
  if (!user.checkin_dates.includes(todayStr)) {
    user.checkin_dates.push(todayStr);
  }
  storage.setBizTable('user', userTable);

  // 写行为日志
  const sessionId = `checkin_${userId}_${Date.now()}`;
  if (reviewOnlyTriggered) {
    logService.writeRiskLog({
      userId,
      sessionId,
      ruleType: 'review_only',
      detail: {
        ...reviewOnlyResult.detail,
        enforce: rules.review_only.enforce,
        gainedStar,
      },
    });
  } else {
    logService.writeRiskLog({
      userId,
      sessionId,
      ruleType: 'normal',
      detail: { checkinSuccess: true, continueDays, gainedStar, validWordCount },
    });
  }

  return {
    success: true,
    message: reviewOnlyTriggered && rules.review_only.enforce
      ? '打卡成功（星星减半，因连续仅复习生词）'
      : '打卡成功',
    continueDays,
    starCount: user.star_count,
    gainedStar,
  };
}

module.exports = {
  checkin,
  getTodayValidWordCount,
};
