/**
 * pages/lib-select/lib-select
 * 词库选择页：全部词库查看（从 config/libraries.js 动态读取），未激活的标注「已冻结」
 * 切换时弹确认弹窗，原激活词库冻结（进度保留），目标词库激活
 */
const userService = require('../../services/user.service');
const wordService = require('../../services/word.service');
const wordbookService = require('../../services/wordbook.service');
const { getLibraries } = require('../../config/libraries');

Page({
  data: {
    currentLib: 'gaokao',
    libList: [],
    showConfirm: false,
    pendingLib: '',
  },

  onShow() {
    const user = userService.getUserInfo();
    this.setData({ currentLib: user.currentLib });
    this.refresh();
  },

  /**
   * 刷新词库列表（先预热全部词库数据，确保 total/progress 真实展示）
   */
  async refresh() {
    const user = userService.getUserInfo();
    // 从统一配置源动态构建词库卡片（新增词库自动生效）
    const libs = getLibraries().map((lib) => ({
      ...lib,
      progress: 0,
      total: 0,
      wordbookCount: 0,
      learnedCount: 0,
      isActive: lib.code === user.currentLib,
      isFrozen: lib.code !== user.currentLib,
    }));

    // 并行预热全部词库（加载成功后自动写缓存）
    await Promise.all(libs.map((lib) => wordService.ensureWordLib(lib.code)));

    // 刷新各词库数据
    libs.forEach((lib) => {
      const { total, progress } = wordService.getWords(lib.code, 0, 1);
      const { count } = wordbookService.getWordbook(lib.code);
      lib.total = total;
      lib.wordbookCount = count;
      lib.learnedCount = progress ? progress.learnedCount : 0;
    });

    this.setData({ libList: libs });
  },

  /**
   * 点击词库卡片
   */
  onLibTap(e) {
    const libType = e.currentTarget.dataset.lib;
    const { currentLib } = this.data;

    if (libType === currentLib) {
      // 当前激活词库 → 直接进背词页
      wx.navigateTo({
        url: `/pages/study/study?lib=${libType}`,
      });
      return;
    }

    // 切换词库 → 弹确认（附带目标/当前词库中文名）
    this.setData({
      showConfirm: true,
      pendingLib: libType,
      pendingLibName: this.getLibName(libType),
      currentLibName: this.getLibName(currentLib),
    });
  },

  /**
   * 确认切换
   */
  onConfirmSwitch() {
    const { pendingLib, currentLib } = this.data;
    const res = userService.setCurrentLib(pendingLib);
    const pendingName = this.getLibName(pendingLib);
    const currentName = this.getLibName(currentLib);
    this.setData({ showConfirm: false, pendingLib: '' });

    if (res.success) {
      wx.showToast({
        title: `已切换至 ${pendingName}，${currentName} 已冻结`,
        icon: 'none',
        duration: 2500,
      });
      wx.navigateTo({
        url: `/pages/study/study?lib=${pendingLib}`,
      });
    }
  },

  /**
   * 取消切换
   */
  onCancelSwitch() {
    this.setData({ showConfirm: false, pendingLib: '', pendingLibName: '', currentLibName: '' });
  },

  /**
   * 取词库中文名
   */
  getLibName(code) {
    const found = this.data.libList.find((l) => l.code === code);
    return found ? found.name : code;
  },
});
