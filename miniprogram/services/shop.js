/**
 * services/shop.js
 * 星星商店服务层（mock 实现）
 *
 * 接口清单：
 * - getSkins()
 *   出参：{ skins: Array, ownedSkins: string[] }
 *   说明：6 款皮肤列表（名称、价格、CSS 渐变预览、是否已解锁）
 *
 * - getBadges()
 *   出参：{ badges: Array }
 *   说明：5 个成就徽章，含达成状态（基于打卡/词库/生词本数据计算）
 *
 * - redeemSkin(skinId)
 *   入参：skinId（string）
 *   出参：{ success: boolean, message: string }
 *   说明：MVP 阶段只返回「兑换功能开发中」，不扣星、不发放；皮肤切换二期开启
 *
 * 兑换、扣星、皮肤切换逻辑全部在本层，页面只调用。
 */

const storage = require('../utils/storage');

// 6 款皮肤（价格 = 星星数；CSS 渐变预览，不用图片素材）
const SKINS = [
  {
    id: 'stardust_white',
    name: '星尘白',
    price: 0,
    default: true,
    gradient: 'linear-gradient(135deg, #fdfdfd 0%, #e8e8f0 100%)',
  },
  {
    id: 'energetic_orange',
    name: '元气橙',
    price: 8,
    default: false,
    gradient: 'linear-gradient(135deg, #ffb347 0%, #f5a623 100%)',
  },
  {
    id: 'mint_green',
    name: '薄荷绿',
    price: 15,
    default: false,
    gradient: 'linear-gradient(135deg, #98e6c8 0%, #2ecc71 100%)',
  },
  {
    id: 'midnight_black',
    name: '极夜黑',
    price: 25,
    default: false,
    gradient: 'linear-gradient(135deg, #2c3e50 0%, #0f2027 100%)',
  },
  {
    id: 'cherry_pink',
    name: '樱花粉',
    price: 40,
    default: false,
    gradient: 'linear-gradient(135deg, #ffb6c1 0%, #ff8fab 100%)',
  },
  {
    id: 'gold_list_yellow',
    name: '金榜黄',
    price: 60,
    default: false,
    gradient: 'linear-gradient(135deg, #ffd700 0%, #f5a623 100%)',
  },
];

// 5 个成就徽章（规则基于现有数据字段）
const BADGES = [
  {
    id: 'badge_first',
    name: '初露锋芒',
    desc: '连续打卡 7 天',
    emoji: '🌟',
    icon: '/assets/icons/star.png',
    check: (ctx) => ctx.continueCheckinDays >= 7,
  },
  {
    id: 'badge_persistent',
    name: '持之以恒',
    desc: '连续打卡 30 天',
    emoji: '🔥',
    icon: '/assets/icons/badge-fire.png',
    check: (ctx) => ctx.continueCheckinDays >= 30,
  },
  {
    id: 'badge_hundred',
    name: '百炼成钢',
    desc: '累计打卡 100 天',
    emoji: '🏆',
    icon: '/assets/icons/badge-trophy.png',
    check: (ctx) => ctx.totalCheckinDays >= 100,
  },
  {
    id: 'badge_lib_master',
    name: '词库征服者',
    desc: '完整刷完一个词库',
    emoji: '📚',
    icon: '/assets/icons/lib-gaokao.png',
    check: (ctx) => ctx.anyLibCompleted,
  },
  {
    id: 'badge_wordbook',
    name: '生词收割者',
    desc: '标记生词达 100 个',
    emoji: '📖',
    icon: '/assets/icons/wordbook.png',
    check: (ctx) => ctx.wordbookCount >= 100,
  },
];

// 补签卡条目（二期开放，仅展示）
const SUPPLEMENT_CARD = {
  id: 'supplement_card',
  name: '补签卡',
  price: 20,
  phase: '二期开放',
};

/**
 * 构建徽章判定上下文
 * @returns {object}
 */
function buildBadgeContext() {
  const userId = storage.getUserId();
  const userTable = storage.getBizTable('user');
  const user = userTable.find((u) => u.user_id === userId);

  // 累计打卡天数：按真实打卡日期列表去重计数（兼容老数据）
  let totalCheckinDays = 0;
  if (user && Array.isArray(user.checkin_dates) && user.checkin_dates.length > 0) {
    totalCheckinDays = new Set(user.checkin_dates.filter(Boolean)).size;
  } else if (user && user.last_checkin_date) {
    totalCheckinDays = 1;
  }

  // 生词总数
  const wordbook = storage.getBizTable('wordbook');
  const wordbookCount = wordbook.filter((w) => w.user_id === userId).length;

  // 是否完整刷完一个词库：某词库 learned_count >= 该词库总词数
  // 词库大小从统一配置源读取（新增词库自动生效）
  const libProgress = storage.getBizTable('libProgress');
  const { buildLibSizes } = require('../config/libraries');
  const libSizes = buildLibSizes();
  let anyLibCompleted = false;
  libProgress.forEach((p) => {
    if (p.user_id === userId && p.learned_count >= (libSizes[p.lib_type] || Infinity)) {
      anyLibCompleted = true;
    }
  });

  return {
    continueCheckinDays: user ? user.continue_checkin_days : 0,
    totalCheckinDays,
    wordbookCount,
    anyLibCompleted,
  };
}

/**
 * 获取皮肤列表（含已解锁标识）
 * @returns {object} { skins: Array, ownedSkins: string[] }
 */
function getSkins() {
  const userId = storage.getUserId();
  const userTable = storage.getBizTable('user');
  const user = userTable.find((u) => u.user_id === userId);
  const ownedSkins = (user && user.owned_skins) || ['stardust_white']; // 默认皮肤
  const skins = SKINS.map((skin) => ({
    ...skin,
    owned: ownedSkins.includes(skin.id),
  }));
  return { skins, ownedSkins };
}

/**
 * 获取徽章列表（含达成状态）
 * @returns {object} { badges: Array }
 */
function getBadges() {
  const userId = storage.getUserId();
  const userTable = storage.getBizTable('user');
  const user = userTable.find((u) => u.user_id === userId);
  const ownedBadges = (user && user.badges) || [];
  const ctx = buildBadgeContext();

  const badges = BADGES.map((badge) => {
    const achieved = badge.check(ctx);
    return {
      id: badge.id,
      name: badge.name,
      desc: badge.desc,
      emoji: badge.emoji,
      icon: badge.icon,
      achieved,
      owned: ownedBadges.includes(badge.id),
    };
  });

  return { badges };
}

/**
 * 兑换皮肤（MVP 预留，不真实扣星）
 * @param {string} skinId
 * @returns {object} { success: boolean, message: string }
 */
function redeemSkin(skinId) {
  // 二期开启：扣星 + 写入 owned_skins + 皮肤切换
  // MVP 阶段只返回开发中提示
  return { success: false, message: '兑换功能开发中' };
}

module.exports = {
  getSkins,
  getBadges,
  redeemSkin,
  SUPPLEMENT_CARD,
};
