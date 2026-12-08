/**
 * utils/theme.js
 * 全局卡通双主题配置与动态切换工具
 *
 * 支持主题：
 * - 'berry'：奶油草莓 × 甜品动物（默认）
 * - 'mint'：晴空青蓝 × 浅绿小动物与玩具（冷色调）
 */

const THEME_KEY = 'word-gravity/biz/theme';

const THEMES = {
  berry: {
    key: 'berry',
    className: 'theme-berry',
    navBg: '#ff8fab',
    tabColor: '#a8949e',
    tabSelectedColor: '#ff6b95',
    tabIcons: [
      { index: 0, iconPath: 'assets/tabbar/home.png', selectedIconPath: 'assets/tabbar/home-active.png' },
      { index: 1, iconPath: 'assets/tabbar/book.png', selectedIconPath: 'assets/tabbar/book-active.png' },
      { index: 2, iconPath: 'assets/tabbar/gravity.png', selectedIconPath: 'assets/tabbar/gravity-active.png' },
      { index: 3, iconPath: 'assets/tabbar/stats.png', selectedIconPath: 'assets/tabbar/stats-active.png' },
    ],
    bg: {
      sweets: '/assets/bg/bg-sweets.png',
      animals: '/assets/bg/bg-animals.png',
      gravity: '/assets/bg/bg-gravity.png',
    },
    mascots: {
      hello: '/assets/mascots/mascot-hello.png',
      zeroG: '/assets/mascots/mascot-zero-g.png',
      celebrate: '/assets/mascots/mascot-celebrate.png',
      sleep: '/assets/mascots/mascot-sleep.png',
      milktea: '/assets/mascots/mascot-milktea.png',
      squashed: '/assets/mascots/mascot-squashed.png',
      cheer: '/assets/mascots/mascot-cheer.png',
    },
    icons: {
      wordbook: '/assets/icons/wordbook.png',
      gravity: '/assets/icons/gravity.png',
      calendar: '/assets/icons/calendar.png',
      stats: '/assets/icons/stats.png',
      shop: '/assets/icons/shop.png',
      warmup: '/assets/icons/warmup.png',
      gift: '/assets/icons/gift.png',
      star: '/assets/icons/star.png',
      archive: '/assets/icons/archive.png',
      thruster: '/assets/icons/thruster.png',
      treat: '/assets/icons/treat.png',
    },
  },
  mint: {
    key: 'mint',
    className: 'theme-mint',
    navBg: '#67b7cc',
    tabColor: '#89a3ab',
    tabSelectedColor: '#3b96ad',
    tabIcons: [
      { index: 0, iconPath: 'assets/tabbar-mint/home.png', selectedIconPath: 'assets/tabbar-mint/home-active.png' },
      { index: 1, iconPath: 'assets/tabbar-mint/book.png', selectedIconPath: 'assets/tabbar-mint/book-active.png' },
      { index: 2, iconPath: 'assets/tabbar-mint/gravity.png', selectedIconPath: 'assets/tabbar-mint/gravity-active.png' },
      { index: 3, iconPath: 'assets/tabbar-mint/stats.png', selectedIconPath: 'assets/tabbar-mint/stats-active.png' },
    ],
    bg: {
      sweets: '/assets/bg/bg-toys.png',
      animals: '/assets/bg/bg-mint-animals.png',
      gravity: '/assets/bg/bg-mint-gravity.png',
    },
    mascots: {
      hello: '/assets/mascots-mint/mascot-hello.png',
      zeroG: '/assets/mascots-mint/mascot-zero-g.png',
      celebrate: '/assets/mascots-mint/mascot-celebrate.png',
      sleep: '/assets/mascots-mint/mascot-sleep.png',
      milktea: '/assets/mascots-mint/mascot-milktea.png',
      squashed: '/assets/mascots-mint/mascot-squashed.png',
      cheer: '/assets/mascots-mint/mascot-cheer.png',
    },
    icons: {
      wordbook: '/assets/icons-mint/wordbook.png',
      gravity: '/assets/icons-mint/gravity.png',
      calendar: '/assets/icons-mint/calendar.png',
      stats: '/assets/icons-mint/stats.png',
      shop: '/assets/icons-mint/shop.png',
      warmup: '/assets/icons-mint/warmup.png',
      gift: '/assets/icons-mint/gift.png',
      star: '/assets/icons-mint/star.png',
      archive: '/assets/icons-mint/archive.png',
      thruster: '/assets/icons-mint/thruster.png',
      treat: '/assets/icons/treat.png',
    },
  },
};

function getThemeKey() {
  try {
    const saved = wx.getStorageSync(THEME_KEY);
    return saved === 'mint' ? 'mint' : 'berry';
  } catch (err) {
    return 'berry';
  }
}

function setThemeKey(key) {
  const safe = key === 'mint' ? 'mint' : 'berry';
  try {
    wx.setStorageSync(THEME_KEY, safe);
  } catch (err) {
    /* ignore storage write error */
  }
  return safe;
}

function getThemeConfig(key) {
  const resolved = key === 'mint' ? 'mint' : 'berry';
  return THEMES[resolved];
}

function toggleTheme() {
  const next = getThemeKey() === 'mint' ? 'berry' : 'mint';
  setThemeKey(next);
  return getThemeConfig(next);
}

function applyChrome(cfg) {
  if (typeof wx.setNavigationBarColor === 'function') {
    wx.setNavigationBarColor({
      frontColor: '#ffffff',
      backgroundColor: cfg.navBg,
      animation: { duration: 220, timingFunc: 'easeInOut' },
      fail() {},
    });
  }
  if (typeof wx.setTabBarStyle === 'function') {
    wx.setTabBarStyle({
      color: cfg.tabColor,
      selectedColor: cfg.tabSelectedColor,
      backgroundColor: '#ffffff',
      borderStyle: 'black',
      fail() {},
    });
  }
  if (typeof wx.setTabBarItem === 'function') {
    cfg.tabIcons.forEach((item) => {
      wx.setTabBarItem({
        index: item.index,
        iconPath: item.iconPath,
        selectedIconPath: item.selectedIconPath,
        fail() {},
      });
    });
  }
}

function applyThemeToPage(pageInstance) {
  const cfg = getThemeConfig(getThemeKey());
  applyChrome(cfg);
  if (pageInstance && typeof pageInstance.setData === 'function') {
    pageInstance.setData({
      themeKey: cfg.key,
      themeClass: cfg.className,
      themeAssets: cfg,
    });
  }
  return cfg;
}

module.exports = {
  THEME_KEY,
  THEMES,
  getThemeKey,
  setThemeKey,
  getThemeConfig,
  toggleTheme,
  applyChrome,
  applyThemeToPage,
};
