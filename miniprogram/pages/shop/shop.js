/**
 * pages/shop/shop
 * 星星商店：展示星星总数、卡片皮肤、成就徽章、补签卡（仅展示）
 * 兑换/扣星/皮肤切换逻辑全在 services/shop.js，页面只调用
 */
const shopService = require('../../services/shop');
const userService = require('../../services/user.service');
const themeUtil = require('../../utils/theme');

Page({
  data: {
    themeKey: 'berry',
    themeClass: 'theme-berry',
    themeAssets: themeUtil.getThemeConfig('berry'),
    starCount: 0,
    skins: [],
    badges: [],
    supplementCard: null,
  },

  onLoad() {
    // 首次进入立即填充一次（tabBar 切走再回来由 onShow 刷新）
    this.refresh();
  },

  onShow() {
    themeUtil.applyThemeToPage(this);
    this.refresh();
  },

  /**
   * 刷新页面数据
   * 兜底策略：service 调用一旦抛错，先用内置静态清单保证页面不空白，
   * 再提示错误，避免「数据取不到就整屏全空」。
   */
  refresh() {
    let user = null;
    let skins = [];
    let badges = [];
    let supplementCard = null;

    try {
      user = userService.getUserInfo();
      const skinRes = shopService.getSkins();
      const badgeRes = shopService.getBadges();
      skins = Array.isArray(skinRes.skins) ? skinRes.skins : [];
      badges = Array.isArray(badgeRes.badges) ? badgeRes.badges : [];
      supplementCard = shopService.SUPPLEMENT_CARD || null;
    } catch (err) {
      console.error('[shop] refresh 失败，使用兜底数据：', err);
      // 兜底：直接从 service 拿静态清单（不含动态解锁状态），保证有内容可显示
      try {
        const skinRes = shopService.getSkins();
        const badgeRes = shopService.getBadges();
        skins = Array.isArray(skinRes.skins) ? skinRes.skins : [];
        badges = Array.isArray(badgeRes.badges) ? badgeRes.badges : [];
      } catch (e2) {
        console.error('[shop] 兜底也失败：', e2);
      }
    }

    // 逐项补默认值，防止单条数据缺字段导致该行空白
    skins = skins.map((s) => ({
      id: s.id || '',
      name: s.name || '未命名皮肤',
      price: s.price === undefined ? 0 : s.price,
      gradient: s.gradient || 'linear-gradient(135deg, #e0e0e0 0%, #b0b0b0 100%)',
      owned: !!s.owned,
    }));
    badges = badges.map((b) => ({
      id: b.id || '',
      name: b.name || '未命名徽章',
      desc: b.desc || '',
      emoji: b.emoji || '🏅',
      icon: b.icon || '/assets/icons/star.png',
      achieved: !!b.achieved,
    }));

    this.setData({
      starCount: user ? user.starCount : 0,
      skins,
      badges,
      supplementCard,
    });
  },

  /**
   * 兑换皮肤（MVP 只提示开发中，不扣星不发放）
   */
  onRedeemSkin(e) {
    const skinId = e.currentTarget.dataset.id;
    const res = shopService.redeemSkin(skinId);
    if (!res.success) {
      wx.showToast({ title: res.message, icon: 'none' });
    }
  },
});
