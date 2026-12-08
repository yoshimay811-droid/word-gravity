/**
 * pages/warmup/warmup
 * 趁热打铁 · 练习中心：阅读理解、语义练习、语法练习、拼写辨析。
 */
const readingService = require('../../services/reading.service');
const userService = require('../../services/user.service');
const { getLibrary } = require('../../config/libraries');
const themeUtil = require('../../utils/theme');

const _initTheme = themeUtil.getThemeConfig();

Page({
  data: {
    themeKey: _initTheme.key,
    themeClass: _initTheme.className,
    themeAssets: _initTheme,
    loading: true,
    todayCount: 0,
    libName: '通用英语',
    modules: [
      {
        type: 'reading',
        icon: '📖',
        iconImg: '/assets/icons/ex-reading.png',
        name: '阅读理解',
        desc: '把今天的词串成一篇短文，配 4 道理解题',
        tag: '4 题',
      },
      {
        type: 'semantic',
        icon: '🧩',
        iconImg: '/assets/icons/ex-semantic.png',
        name: '语义练习',
        desc: '看语境选词，检验是否真的会用',
        tag: '6 题',
      },
      {
        type: 'grammar',
        icon: '🔧',
        iconImg: '/assets/icons/ex-grammar.png',
        name: '语法练习',
        desc: '动词形容词变形 + 介词填空',
        tag: '5 题',
      },
      {
        type: 'spelling',
        icon: '✍️',
        iconImg: '/assets/icons/ex-spelling.png',
        name: '拼写辨析',
        desc: '形近拼写里挑出正确的一版',
        tag: '6 题',
      },
    ],
  },

  onShow() {
    themeUtil.applyThemeToPage(this);
    this.refresh();
  },

  async refresh() {
    try {
      const { words, libName } = await readingService.getTodayWords();
      // 今日无学习记录时，getTodayWords 拿不到词库，回退到当前激活词库
      const userInfo = userService.getUserInfo();
      const libConf = getLibrary(userInfo.currentLib);
      this.setData({
        loading: false,
        todayCount: words.length,
        libName: words.length ? libName : (libConf ? libConf.name : '通用英语'),
      });
    } catch (err) {
      this.setData({ loading: false, todayCount: 0 });
    }
  },

  onModuleTap(e) {
    const type = e.currentTarget.dataset.type;
    const url = type === 'reading'
      ? '/pages/reading/reading'
      : `/pages/exercise/exercise?type=${type}`;
    wx.navigateTo({ url });
  },
});
