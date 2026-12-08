/**
 * services/mascot.service.js
 * 吉祥物养成、装备穿戴与重力舱状态联动服务层
 *
 * 存储键：word-gravity/biz/mascot_state
 * 功能：
 * - 投喂星星获取成长值并升级（到达解锁等级自动解锁并穿戴对应装备）
 * - 星星商城直接购买解锁 & 穿戴/卸下装备（护目镜 / 草莓披风 / 宇航头盔）
 * - 根据重力舱等级 & 今日打卡状态计算吉祥物心情（chill / squashed / cheer）及弹起过渡
 */

const storage = require('../utils/storage');
const userService = require('./user.service');

const MASCOT_STATE_KEY = 'word-gravity/biz/mascot_state';
const MAX_LEVEL = 10;

const GEAR_LIST = [
  {
    id: 'goggles',
    name: '星际护目镜',
    slot: 'goggles',
    price: 2,
    unlockLevel: 2,
    desc: '防重力眩晕，学习专注更清晰',
    icon: '/assets/gear/gear-goggles.png',
  },
  {
    id: 'cape',
    name: '草莓披风',
    slot: 'cape',
    price: 4,
    unlockLevel: 3,
    desc: '迎风飘扬的甜心披风，减压气场全开',
    icon: '/assets/gear/gear-cape.png',
  },
  {
    id: 'helmet',
    name: '宇航头盔',
    slot: 'helmet',
    price: 6,
    unlockLevel: 4,
    desc: '透明泡泡太空头盔，无惧高 G 舱压',
    icon: '/assets/gear/gear-helmet.png',
  },
];

function expForNextLevel(level) {
  return Math.max(10, Math.floor(level) * 10);
}

function loadUserMascot() {
  const userId = storage.getUserId();
  const all = storage.get(MASCOT_STATE_KEY) || {};
  const prev = all[userId] || {};
  const state = {
    level: Math.min(MAX_LEVEL, Math.max(1, Math.floor(Number(prev.level) || 1))),
    exp: Math.max(0, Math.floor(Number(prev.exp) || 0)),
    fedStars: Math.max(0, Number(prev.fedStars) || 0),
    ownedGear: Array.isArray(prev.ownedGear) ? prev.ownedGear.slice() : [],
    equippedGear: {
      goggles: !!(prev.equippedGear && prev.equippedGear.goggles),
      cape: !!(prev.equippedGear && prev.equippedGear.cape),
      helmet: !!(prev.equippedGear && prev.equippedGear.helmet),
    },
    lastMood: prev.lastMood || 'chill',
  };
  return { userId, all, state };
}

function saveUserMascot(userId, all, state) {
  const nextAll = { ...all, [userId]: state };
  storage.set(MASCOT_STATE_KEY, nextAll);
}

function buildProfile(state) {
  const nextLevelExp = state.level >= MAX_LEVEL ? expForNextLevel(MAX_LEVEL) : expForNextLevel(state.level);
  const expPercent = state.level >= MAX_LEVEL
    ? 100
    : Math.min(100, Math.round((state.exp / nextLevelExp) * 100));

  const gearList = GEAR_LIST.map((g) => ({
    ...g,
    owned: state.ownedGear.includes(g.id),
    equipped: !!state.equippedGear[g.slot],
  }));

  return {
    level: state.level,
    maxLevel: MAX_LEVEL,
    exp: state.exp,
    nextLevelExp,
    expPercent,
    fedStars: state.fedStars,
    gearList,
    equippedGear: { ...state.equippedGear },
    lastMood: state.lastMood,
  };
}

/**
 * 获取当前吉祥物档案与装备状态
 * @returns {object}
 */
function getMascotProfile() {
  const { state } = loadUserMascot();
  return buildProfile(state);
}

/**
 * 联动重力舱等级与打卡状态计算吉祥物情绪
 * @param {object} params - { cabinLevel, activeCount, todayChecked }
 * @returns {object}
 */
function evaluateMascotMood({ cabinLevel = 'calm', activeCount = 0, todayChecked = false } = {}) {
  const { userId, all, state } = loadUserMascot();
  const prevMood = state.lastMood || 'chill';

  let mood = 'chill';
  if (cabinLevel === 'overload' && !todayChecked) {
    mood = 'squashed';
  } else if (activeCount === 0 && todayChecked) {
    mood = 'cheer';
  }

  const justBounced = prevMood === 'squashed' && mood !== 'squashed';
  if (prevMood !== mood) {
    state.lastMood = mood;
    saveUserMascot(userId, all, state);
  }

  let speechText = '舱压刚刚好，边漂浮喝奶茶边陪你背词~';
  let subHint = '点击投喂装扮';
  if (mood === 'squashed') {
    speechText = '救命呀！重力超载又还没打卡，快把我压扁啦！';
    subHint = '去打卡或释压就能弹起来！';
  } else if (justBounced) {
    speechText = '咻——重新弹起来啦！多亏你及时释压！';
    subHint = '重力警报解除';
  } else if (mood === 'cheer') {
    speechText = '任务全清 + 今日已打卡！一起来欢呼吧！✨';
    subHint = '完美零压状态';
  } else if (cabinLevel === 'warning') {
    speechText = '喝口奶茶压压惊，有临期任务记得推进哦~';
    subHint = '点击逛星星商店';
  }

  return {
    mood,
    justBounced,
    speechText,
    subHint,
  };
}

/**
 * 投喂星星给吉祥物升级
 * @param {number} amount - 0.5 或 1
 * @returns {object}
 */
function feedStars(amount) {
  const amt = Number(amount);
  if (!Number.isFinite(amt) || amt <= 0) {
    return { success: false, message: '无效投喂数量' };
  }

  const subRes = userService.subtractStars(amt);
  if (!subRes.success) {
    return { success: false, message: subRes.message || '星星不足', profile: getMascotProfile() };
  }

  const { userId, all, state } = loadUserMascot();
  const prevLevel = state.level;
  const gainedExp = Math.round(amt * 10);
  state.fedStars = Math.round((state.fedStars + amt) * 100) / 100;
  state.exp += gainedExp;

  while (state.level < MAX_LEVEL) {
    const need = expForNextLevel(state.level);
    if (state.exp < need) break;
    state.exp -= need;
    state.level += 1;
  }
  if (state.level >= MAX_LEVEL) {
    state.exp = expForNextLevel(MAX_LEVEL);
  }

  const newlyUnlockedGear = [];
  GEAR_LIST.forEach((g) => {
    if (state.level >= g.unlockLevel && !state.ownedGear.includes(g.id)) {
      state.ownedGear.push(g.id);
      state.equippedGear[g.slot] = true;
      newlyUnlockedGear.push(g);
    }
  });

  saveUserMascot(userId, all, state);
  const leveledUp = state.level > prevLevel;

  let message = `投喂成功！成长值 +${gainedExp}`;
  if (newlyUnlockedGear.length > 0) {
    message = `升到 Lv.${state.level}！自动解锁并穿戴「${newlyUnlockedGear.map((x) => x.name).join('、')}」`;
  } else if (leveledUp) {
    message = `升级啦！当前 Lv.${state.level} 🎉`;
  }

  return {
    success: true,
    gainedExp,
    leveledUp,
    newLevel: state.level,
    newlyUnlockedGear,
    newStarCount: subRes.newStarCount,
    profile: buildProfile(state),
    message,
  };
}

/**
 * 用星星直接解锁指定装备并自动穿戴
 * @param {string} gearId
 * @returns {object}
 */
function unlockGear(gearId) {
  const gear = GEAR_LIST.find((g) => g.id === gearId);
  if (!gear) {
    return { success: false, message: '装备不存在', profile: getMascotProfile() };
  }

  const { userId, all, state } = loadUserMascot();
  if (state.ownedGear.includes(gearId)) {
    state.equippedGear[gear.slot] = true;
    saveUserMascot(userId, all, state);
    return { success: true, message: `已穿戴「${gear.name}」`, profile: buildProfile(state) };
  }

  const subRes = userService.subtractStars(gear.price);
  if (!subRes.success) {
    return { success: false, message: `需要 ${gear.price} ⭐，当前星星不足`, profile: buildProfile(state) };
  }

  state.ownedGear.push(gearId);
  state.equippedGear[gear.slot] = true;
  saveUserMascot(userId, all, state);

  return {
    success: true,
    newStarCount: subRes.newStarCount,
    message: `已解锁并穿戴「${gear.name}」✨`,
    profile: buildProfile(state),
  };
}

/**
 * 切换已拥有装备的穿戴/卸下状态
 * @param {string} gearId
 * @returns {object}
 */
function toggleEquipGear(gearId) {
  const gear = GEAR_LIST.find((g) => g.id === gearId);
  if (!gear) {
    return { success: false, message: '装备不存在' };
  }
  const { userId, all, state } = loadUserMascot();
  if (!state.ownedGear.includes(gearId)) {
    return { success: false, message: '请先解锁该装备' };
  }
  const next = !state.equippedGear[gear.slot];
  state.equippedGear[gear.slot] = next;
  saveUserMascot(userId, all, state);

  return {
    success: true,
    equipped: next,
    message: next ? `已穿戴「${gear.name}」` : `已卸下「${gear.name}」`,
    profile: buildProfile(state),
  };
}

module.exports = {
  GEAR_LIST,
  MAX_LEVEL,
  getMascotProfile,
  evaluateMascotMood,
  feedStars,
  unlockGear,
  toggleEquipGear,
};
