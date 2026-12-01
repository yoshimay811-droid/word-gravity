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

  // 打卡日历：从 study_record 中提取有学习记录的日期（近似打卡日期）
  const studyRecords = storage.getBizTable('studyRecord');
  const userRecords = studyRecords.filter((r) => r.user_id === userId);
  const checkinSet = new Set();
  userRecords.forEach((r) => {
    if (r.study_date) checkinSet.add(r.study_date);
  });
  const checkinCalendar = Array.from(checkinSet).sort();

  // 累计背词量
  const totalWordsLearned = userRecords.length;

  // 各词库背词量（动态初始化，新增词库自动生效）
  const { getLibraryCodes } = require('../config/libraries');
  const wordsByLib = {};
  getLibraryCodes().forEach((code) => { wordsByLib[code] = 0; });
  userRecords.forEach((r) => {
    if (wordsByLib[r.lib_type] !== undefined) {
      wordsByLib[r.lib_type]++;
    }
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
