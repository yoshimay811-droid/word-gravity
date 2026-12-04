/**
 * services/stats.service.js
 * 学习统计服务层（mock 实现）
 *
 * 接口清单：
 * - getStats()
 *   入参：无（自动取当前用户）
 *   出参：{
 *     checkinCalendar: string[],      // 已打卡日期数组（YYYY-MM-DD）
 *     totalWordsLearned: number,     // 累计背词量（所有词库）
 *     wordsByLib: { gaokao: number, cet6: number, ielts: number },  // 各词库背词量
 *     wordbookCount: number,         // 生词总数
 *     continueDays: number,          // 连续打卡天数
 *     starCount: number,             // 星星总数
 *     lastCheckinDate: string|null,  // 上次打卡日期
 *   }
 *   说明：打卡日历、累计背词量、各词库背词量统计聚合
 */

const storage = require('../utils/storage');

/**
 * 获取学习统计
 * @returns {object}
 */
function getStats() {
  const userId = storage.getUserId();

  // 用户信息
  const userTable = storage.getBizTable('user');
  const user = userTable.find((u) => u.user_id === userId);

  // 打卡日历：仅记录真实打卡日期（兼容老数据回退 last_checkin_date）
  let checkinCalendar = [];
  if (user && Array.isArray(user.checkin_dates) && user.checkin_dates.length > 0) {
    checkinCalendar = Array.from(new Set(user.checkin_dates.filter(Boolean))).sort();
  } else if (user && user.last_checkin_date) {
    checkinCalendar = [user.last_checkin_date];
  }

  // 各词库背词量与累计背词量（按 word_id 去重，避免复习或重复刷词导致进度虚高）
  const studyRecords = storage.getBizTable('studyRecord');
  const userRecords = studyRecords.filter((r) => r.user_id === userId);
  const { getLibraryCodes } = require('../config/libraries');
  const libWordSets = {};
  getLibraryCodes().forEach((code) => { libWordSets[code] = new Set(); });
  userRecords.forEach((r) => {
    if (r.word_id && libWordSets[r.lib_type] !== undefined) {
      libWordSets[r.lib_type].add(r.word_id);
    }
  });
  const wordsByLib = {};
  let totalWordsLearned = 0;
  Object.keys(libWordSets).forEach((code) => {
    wordsByLib[code] = libWordSets[code].size;
    totalWordsLearned += libWordSets[code].size;
  });

  // 生词总数
  const wordbook = storage.getBizTable('wordbook');
  const wordbookCount = wordbook.filter((w) => w.user_id === userId).length;

  return {
    checkinCalendar,
    totalWordsLearned,
    wordsByLib,
    wordbookCount,
    continueDays: user ? user.continue_checkin_days : 0,
    starCount: user ? user.star_count : 0,
    lastCheckinDate: user ? user.last_checkin_date : null,
  };
}

module.exports = {
  getStats,
};
