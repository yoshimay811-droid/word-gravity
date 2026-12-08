/**
 * pages/wordbook/wordbook
 * 专属生词本：按词库展示生词列表，可一键开始复习（复用 study 页，isReview=true）
 * 各词库生词独立展示
 */
const userService = require('../../services/user.service');
const wordService = require('../../services/word.service');
const wordbookService = require('../../services/wordbook.service');
const { getLibraries } = require('../../config/libraries');
const themeUtil = require('../../utils/theme');

Page({
  data: {
    themeKey: 'berry',
    themeClass: 'theme-berry',
    themeAssets: themeUtil.getThemeConfig('berry'),
    currentLib: 'gaokao',
    libTabs: [],
    words: [],
    totalCount: 0,
  },

  onShow() {
    themeUtil.applyThemeToPage(this);
    const user = userService.getUserInfo();
    this.setData({ currentLib: user.currentLib });
    this.refresh();
  },

  /**
   * 刷新生词数据
   */
  async refresh() {
    const { currentLib } = this.data;
    // 生词列表需要完整词库数据做映射，先确保词库就绪
    await wordService.ensureWordLib(currentLib);
    const all = wordbookService.getWordbookAll();

    // 从统一配置源动态生成词库 tab（新增词库自动生效）
    const libTabs = getLibraries().map((lib) => ({
      code: lib.code,
      name: lib.name,
      count: all[lib.code] || 0,
    }));

    // 当前词库生词列表
    const { words } = wordbookService.getWordbook(currentLib);

    this.setData({
      libTabs,
      words,
      totalCount: all.total || 0,
    });
  },

  /**
   * 切换词库 tab（仅切换生词本展示，不改动当前激活背诵词库）
   */
  onTabChange(e) {
    const libCode = e.currentTarget.dataset.lib;
    this.setData({ currentLib: libCode });
    this.refresh();
  },

  /**
   * 开始复习当前词库生词
   */
  onReviewTap() {
    const { currentLib } = this.data;
    if (this.data.words.length === 0) {
      wx.showToast({ title: '当前词库暂无生词', icon: 'none' });
      return;
    }
    wx.navigateTo({
      url: `/pages/study/study?lib=${currentLib}&isReview=true`,
    });
  },

  /**
   * 移除单个生词
   */
  onRemoveWord(e) {
    const wordId = e.currentTarget.dataset.id;
    const { currentLib } = this.data;
    wordbookService.removeWord(currentLib, wordId);
    this.refresh();
    wx.showToast({ title: '已移除', icon: 'success' });
  },
});
