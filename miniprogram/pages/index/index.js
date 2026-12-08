/**
 * pages/index/index
 * 首页：当前激活词库入口、打卡按钮、星星/连续天数、生词资产入口、任务重力舱入口、日历概览
 *
 * 单激活词库语义：
 * - 首页只展示「当前激活词库」的实时进度，其他两套词库完全隐藏
 * - 提供「切换词库」入口（进入 lib-select 页，三套词库都可见，未激活的标注「已冻结」）
 */
const userService = require('../../services/user.service');
const wordService = require('../../services/word.service');
const wordbookService = require('../../services/wordbook.service');
const checkinService = require('../../services/checkin.service');
const statsService = require('../../services/stats.service');
const taskService = require('../../services/task.service');
const mascotService = require('../../services/mascot.service');
const rules = require('../../config/rules');
const { getLibrary } = require('../../config/libraries');
const themeUtil = require('../../utils/theme');

Page({
  data: {
    themeKey: 'berry',
    themeClass: 'theme-berry',
    themeAssets: themeUtil.getThemeConfig('berry'),
    user: null,
    wordbookCount: 0,
    canCheckin: false,
    todayChecked: false,
    streakWarning: false,
    gravityAlert: null,
    mascotProfile: mascotService.getMascotProfile(),
    displayMood: 'chill',
    mascotSpeech: '舱压刚刚好，边漂浮喝奶茶边陪你背词~',
    todayValidCount: 0,
    minValidWords: rules.minValidWordsPerCheckin,
    // 当前激活词库
    currentLib: {
      code: 'gaokao',
      name: '高考英语',
      emoji: '📚',
      icon: '/assets/icons/lib-gaokao.png',
      total: 0,
      progress: 0,
      wordbookCount: 0,
    },
  },

  onShow() {
    themeUtil.applyThemeToPage(this);
    this.refresh();
  },

  onHide() {
    if (this._bounceTimer) {
      clearTimeout(this._bounceTimer);
      this._bounceTimer = null;
    }
  },

  onUnload() {
    if (this._bounceTimer) {
      clearTimeout(this._bounceTimer);
      this._bounceTimer = null;
    }
  },

  /**
   * 首页顶部一键切换主题（不区分子标题，点击即切换）
   */
  onToggleTheme() {
    const cfg = themeUtil.toggleTheme();
    themeUtil.applyThemeToPage(this);
    if (typeof wx.vibrateShort === 'function') {
      wx.vibrateShort({ type: 'light' });
    }
    wx.showToast({
      title: cfg.key === 'mint' ? '已切换晴空青绿主题' : '已切换奶油草莓主题',
      icon: 'none',
      duration: 1400,
    });
  },

  /**
   * 刷新首页数据
   */
  async refresh() {
    const user = userService.getUserInfo();
    const wordbookAll = wordbookService.getWordbookAll();

    // 当前激活词库的数据（名称/emoji 从统一配置源读取）
    const libCode = user.currentLib;
    const libConf = getLibrary(libCode);
    // 预热词库数据（分包异步加载），确保 total/progress 展示真实进度
    await wordService.ensureWordLib(libCode);
    const { total, progress } = wordService.getWords(libCode, 0, 1);
    const { count: libWbCount } = wordbookService.getWordbook(libCode);

    const currentLib = {
      code: libCode,
      name: libConf ? libConf.name : libCode,
      emoji: libConf ? libConf.emoji : '📚',
      icon: libConf ? libConf.icon : '/assets/icons/lib-gaokao.png',
      total,
      progress: progress ? progress.learnedCount : 0,
      wordbookCount: libWbCount,
    };

    // 今天是否已打卡
    const todayStr = new Date();
    const dateStr = `${todayStr.getFullYear()}-${String(todayStr.getMonth() + 1).padStart(2, '0')}-${String(todayStr.getDate()).padStart(2, '0')}`;
    const todayChecked = user.lastCheckinDate === dateStr;
    const todayValidCount = checkinService.getTodayValidWordCount(user.userId);
    const canCheckin = user.lastStudyDate === dateStr
      && !todayChecked
      && todayValidCount >= rules.minValidWordsPerCheckin;

    // 断签警告（连续天数 ≥ 3 且今天未打卡）
    const streakWarning = user.continueCheckinDays >= 3 && !todayChecked;

    // 重力舱压迫提醒（存在活跃任务时在首页首屏露出）
    const cabin = taskService.getCabinOverview();
    const gravityAlert = cabin.telemetry.activeCount > 0
      ? { ...cabin.telemetry, nearest: cabin.telemetry.nearestTask }
      : null;

    // 吉祥物重力状态联动：超载未打卡压扁求救 / 释放弹起 / 全部清空+已打卡欢呼 / 日常喝奶茶
    const mascotProfile = mascotService.getMascotProfile();
    const moodInfo = mascotService.evaluateMascotMood({
      cabinLevel: cabin.telemetry.cabinLevel,
      activeCount: cabin.telemetry.activeCount,
      todayChecked,
    });

    if (this._bounceTimer) {
      clearTimeout(this._bounceTimer);
      this._bounceTimer = null;
    }

    if (moodInfo.justBounced) {
      this.setData({ displayMood: 'bounce' });
      this._bounceTimer = setTimeout(() => {
        this.setData({ displayMood: moodInfo.mood });
      }, 1300);
    }

    this.setData({
      user,
      wordbookCount: wordbookAll.total,
      canCheckin,
      todayChecked,
      todayValidCount,
      streakWarning,
      gravityAlert,
      mascotProfile,
      displayMood: moodInfo.justBounced ? 'bounce' : moodInfo.mood,
      mascotSpeech: moodInfo.speechText,
      currentLib,
    });
  },

  /**
   * 点击正常/欢呼状态的吉祥物进入星星商店装扮投喂
   */
  onMascotTap() {
    wx.navigateTo({ url: '/pages/shop/shop' });
  },

  /**
   * 点击被压扁求救的吉祥物弹出快速救援菜单
   */
  onRescueMascotTap() {
    const items = ['🚀 进重力舱释压 / 开启反重力专注', '📖 去背词解锁今日打卡'];
    if (this.data.canCheckin) {
      items.unshift('✓ 立即打卡救出吉祥物');
    }
    wx.showActionSheet({
      itemList: items,
      success: (res) => {
        const picked = items[res.tapIndex];
        if (!picked) return;
        if (picked.includes('立即打卡')) {
          this.onCheckin();
        } else if (picked.includes('重力舱')) {
          this.onGravityTap();
        } else {
          this.onLibTap();
        }
      },
    });
  },

  /**
   * 进入背词页（当前激活词库）
   */
  onLibTap() {
    wx.navigateTo({
      url: `/pages/study/study?lib=${this.data.currentLib.code}`,
    });
  },

  /**
   * 打卡
   */
  onCheckin() {
    const result = checkinService.checkin();
    if (result.success) {
      wx.showToast({
        title: result.message,
        icon: 'success',
      });
      this.refresh();
    } else {
      wx.showToast({
        title: result.message,
        icon: 'none',
      });
    }
  },

  /**
   * 进入生词本
   */
  onWordbookTap() {
    wx.switchTab({
      url: '/pages/wordbook/wordbook',
    });
  },

  /**
   * 进入任务重力舱
   */
  onGravityTap() {
    wx.switchTab({
      url: '/pages/gravity/gravity',
    });
  },

  /**
   * 切换词库
   */
  onLibSelectTap() {
    wx.navigateTo({
      url: '/pages/lib-select/lib-select',
    });
  },

  /**
   * 进入打卡日历
   */
  onCheckinCalendarTap() {
    wx.navigateTo({
      url: '/pages/checkin/checkin',
    });
  },

  /**
   * 进入学习轨迹
   */
  onStatsTap() {
    wx.switchTab({
      url: '/pages/stats/stats',
    });
  },

  /**
   * 进入星星商店
   */
  onShopTap() {
    wx.navigateTo({
      url: '/pages/shop/shop',
    });
  },

  /**
   * 进入趁热打铁（练习中心）
   */
  onReadingTap() {
    wx.navigateTo({
      url: '/pages/warmup/warmup',
    });
  },
});
