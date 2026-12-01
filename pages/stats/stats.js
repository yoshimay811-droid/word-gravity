/**
 * pages/stats/stats
 * 学习轨迹：打卡日历、累计背词量、各词库背词分布
 */
const userService = require('../../services/user.service');
const statsService = require('../../services/stats.service');
const wordService = require('../../services/word.service');
const { getLibraries } = require('../../config/libraries');

Page({
  data: {
    calendar: {
      year: new Date().getFullYear(),
      month: new Date().getMonth() + 1,
    },
    checkedDates: [],
    totalWordsLearned: 0,
    wordbookCount: 0,
    continueDays: 0,
    starCount: 0,
    libDist: [],
  },

  onShow() {
    this.refresh();
  },

  /**
   * 刷新学习统计
   */
  async refresh() {
    const user = userService.getUserInfo();
    const stats = statsService.getStats();

    // 各词库背词分布（从统一配置源动态生成，标注激活/冻结状态）
    // 先并行预热全部词库，确保 total 真实展示
    await Promise.all(getLibraries().map((lib) => wordService.ensureWordLib(lib.code)));
    const libDist = getLibraries().map((lib) => {
      const { total } = wordService.getWords(lib.code, 0, 1);
      const count = stats.wordsByLib[lib.code] || 0;
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
      return {
        code: lib.code,
        name: lib.name,
        emoji: lib.emoji,
        count,
        total,
        pct,
        isActive: lib.code === user.currentLib,
        isFrozen: lib.code !== user.currentLib,
      };
    });

    this.setData({
      checkedDates: stats.checkinCalendar,
      totalWordsLearned: stats.totalWordsLearned,
      wordbookCount: stats.wordbookCount,
      continueDays: user.continueCheckinDays,
      starCount: user.starCount,
      libDist,
    });
  },

  /**
   * 切换日历月份
   */
  onCalendarChange(e) {
    const { year, month } = e.detail;
    this.setData({ calendar: { year, month } });
  },
});
