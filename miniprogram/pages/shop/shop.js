/**
 * pages/shop/shop
 * 星星商店：吉祥物投喂升级 & 专属装备试衣间、反重力推进券、卡片皮肤、成就徽章
 */
const shopService = require('../../services/shop');
const userService = require('../../services/user.service');
const mascotService = require('../../services/mascot.service');
const themeUtil = require('../../utils/theme');

Page({
  data: {
    themeKey: 'berry',
    themeClass: 'theme-berry',
    themeAssets: themeUtil.getThemeConfig('berry'),
    starCount: 0,
    mascotProfile: mascotService.getMascotProfile(),
    previewMood: 'chill',
    mascotTip: '投喂星星提升等级，解锁并穿戴专属宇航装备！',
    skins: [],
    badges: [],
    voucher: shopService.BOOSTER_VOUCHER,
  },

  onLoad() {
    this.refresh();
  },

  onShow() {
    themeUtil.applyThemeToPage(this);
    this.refresh();
  },

  onHide() {
    if (this._moodTimer) {
      clearTimeout(this._moodTimer);
      this._moodTimer = null;
    }
  },

  onUnload() {
    if (this._moodTimer) {
      clearTimeout(this._moodTimer);
      this._moodTimer = null;
    }
  },

  triggerReaction(mood, tip) {
    if (this._moodTimer) clearTimeout(this._moodTimer);
    this.setData({
      previewMood: mood || 'cheer',
      mascotTip: tip || this.data.mascotTip,
    });
    this._moodTimer = setTimeout(() => {
      this.setData({ previewMood: 'chill' });
    }, 1800);
  },

  refresh() {
    const user = userService.getUserInfo();
    const mascotProfile = mascotService.getMascotProfile();
    const skinRes = shopService.getSkins();
    const badgeRes = shopService.getBadges();

    const skins = (skinRes.skins || []).map((s) => ({
      id: s.id || '',
      name: s.name || '未命名皮肤',
      price: s.price === undefined ? 0 : s.price,
      gradient: s.gradient || 'linear-gradient(135deg, #e0e0e0 0%, #b0b0b0 100%)',
      owned: !!s.owned,
      equipped: !!s.equipped,
    }));

    const badges = (badgeRes.badges || []).map((b) => ({
      id: b.id || '',
      name: b.name || '未命名徽章',
      desc: b.desc || '',
      emoji: b.emoji || '🏅',
      icon: b.icon || '/assets/icons/star.png',
      achieved: !!b.achieved,
    }));

    this.setData({
      starCount: user ? user.starCount : 0,
      mascotProfile,
      skins,
      badges,
      voucher: shopService.BOOSTER_VOUCHER,
    });
  },

  /**
   * 投喂星星给吉祥物升级
   */
  onFeedTap(e) {
    const amt = Number(e.currentTarget.dataset.amt);
    const res = mascotService.feedStars(amt);
    if (!res.success) {
      wx.showToast({ title: res.message, icon: 'none' });
      return;
    }
    if (typeof wx.vibrateShort === 'function') {
      wx.vibrateShort({ type: res.leveledUp ? 'medium' : 'light' });
    }
    this.refresh();
    this.triggerReaction(res.leveledUp ? 'bounce' : 'cheer', res.message);
    wx.showToast({ title: res.message, icon: 'none', duration: 2000 });
  },

  /**
   * 解锁或穿戴/卸下吉祥物装备
   */
  onGearTap(e) {
    const { id, owned } = e.currentTarget.dataset;
    if (!id) return;

    const res = owned
      ? mascotService.toggleEquipGear(id)
      : mascotService.unlockGear(id);

    if (!res.success) {
      wx.showToast({ title: res.message, icon: 'none' });
      return;
    }
    if (typeof wx.vibrateShort === 'function') {
      wx.vibrateShort({ type: 'light' });
    }
    this.refresh();
    this.triggerReaction('cheer', res.message);
    wx.showToast({ title: res.message, icon: 'none' });
  },

  /**
   * 兑换并使用反重力推进券（立即减压 -15%）
   */
  onRedeemVoucher() {
    const res = shopService.redeemBoosterVoucher();
    if (!res.success) {
      wx.showToast({ title: res.message, icon: 'none', duration: 2200 });
      return;
    }
    if (typeof wx.vibrateShort === 'function') {
      wx.vibrateShort({ type: 'medium' });
    }
    this.refresh();
    this.triggerReaction('bounce', res.message);
    wx.showToast({ title: res.message, icon: 'none', duration: 2500 });
  },

  /**
   * 真实兑换或切换卡片皮肤
   */
  onRedeemSkin(e) {
    const skinId = e.currentTarget.dataset.id;
    const res = shopService.redeemSkin(skinId);
    if (!res.success) {
      wx.showToast({ title: res.message, icon: 'none' });
      return;
    }
    if (typeof wx.vibrateShort === 'function') {
      wx.vibrateShort({ type: 'light' });
    }
    this.refresh();
    wx.showToast({ title: res.message, icon: 'none' });
  },
});
