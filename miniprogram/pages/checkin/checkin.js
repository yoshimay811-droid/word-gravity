/**
 * pages/checkin/checkin
 * 打卡与星星页：连续打卡日历、星星总数、奖励中心入口（跳转星星商店）
 */
const userService = require('../../services/user.service');
const checkinService = require('../../services/checkin.service');
const statsService = require('../../services/stats.service');
const rules = require('../../config/rules');
const themeUtil = require('../../utils/theme');

Page({
  data: {
    themeKey: 'berry',
    themeClass: 'theme-berry',
    themeAssets: themeUtil.getThemeConfig('berry'),
    user: null,
    calendar: {
      year: new Date().getFullYear(),
      month: new Date().getMonth() + 1,
    },
    checkedDates: [],
    canCheckin: false,
    todayChecked: false,
  },

  onShow() {
    themeUtil.applyThemeToPage(this);
    this.refresh();
  },

  /**
   * 刷新页面数据
   */
  refresh() {
    const user = userService.getUserInfo();
    const stats = statsService.getStats();

    const todayStr = new Date();
    const dateStr = `${todayStr.getFullYear()}-${String(todayStr.getMonth() + 1).padStart(2, '0')}-${String(todayStr.getDate()).padStart(2, '0')}`;
    const todayChecked = user.lastCheckinDate === dateStr;
    const todayValidCount = checkinService.getTodayValidWordCount(user.userId);
    const canCheckin = user.lastStudyDate === dateStr
      && !todayChecked
      && todayValidCount >= rules.minValidWordsPerCheckin;

    this.setData({
      user,
      checkedDates: stats.checkinCalendar,
      canCheckin,
      todayChecked,
    });
  },

  /**
   * 切换月份
   */
  onCalendarChange(e) {
    const { year, month } = e.detail;
    this.setData({
      calendar: { year, month },
    });
  },

  /**
   * 打卡
   */
  onCheckin() {
    const result = checkinService.checkin();
    if (result.success) {
      wx.showToast({ title: result.message, icon: 'success' });
      this.refresh();
    } else {
      wx.showToast({ title: result.message, icon: 'none' });
    }
  },

  /**
   * 跳转星星商店
   */
  onGoShop() {
    wx.navigateTo({
      url: '/pages/shop/shop',
    });
  },

  /**
   * 返回
   */
  onBack() {
    wx.navigateBack({
      fail: () => {
        wx.switchTab({ url: '/pages/index/index' });
      },
    });
  },
});
