/**
 * pages/stats/stats
 * 学习轨迹：打卡日历、累计背词量、各词库背词分布
 */
const userService = require('../../services/user.service');
const statsService = require('../../services/stats.service');
const { getLibraries } = require('../../config/libraries');
const themeUtil = require('../../utils/theme');

Page({
  data: {
    themeKey: 'berry',
    themeClass: 'theme-berry',
    themeAssets: themeUtil.getThemeConfig('berry'),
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
    themeUtil.applyThemeToPage(this);
    this.refresh();
  },

  /**
   * 刷新学习统计
   */
  refresh() {
    const user = userService.getUserInfo();
    const stats = statsService.getStats();

    // 各词库背词分布（直接使用配置源的 lib.size，避免全量加载全部词库分包撑爆缓存）
    const libDist = getLibraries().map((lib) => {
      const total = lib.size || 0;
      const count = stats.wordsByLib[lib.code] || 0;
      const pct = total > 0 ? Math.min(100, Math.round((count / total) * 100)) : 0;
      return {
        code: lib.code,
        name: lib.name,
        emoji: lib.emoji,
        icon: lib.icon,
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
