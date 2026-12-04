/**
 * services/user.service.js
 * 用户服务层（mock 实现）
 *
 * 接口清单：
 * - getUserInfo()
 *   入参：无（自动取当前用户）
 *   出参：{ userId, currentLib, continueCheckinDays, starCount, lastCheckinDate, lastStudyDate }
 *   说明：获取用户全局状态（连续天数、星星、当前词库等）
 *
 * - initUser()
 *   入参：无
 *   出参：{ userId, user: object }
 *   说明：首次启动时初始化用户记录（若不存在则创建）
 *
 * - setCurrentLib(libType)
 *   入参：libType（'gaokao'|'cet6'|'ielts'）
 *   出参：{ success: boolean, currentLib: string, message: string }
 *   说明：切换当前词库
 *
 * - addStars(count)
 *   入参：count（number，支持 0.5 步进）
 *   出参：{ success: boolean, newStarCount: number }
 *   说明：增加星星数（业务逻辑，页面不直接修改用户数据）
 *
 * - subtractStars(count)
 *   入参：count（number，支持 0.5 步进）
 *   出参：{ success: boolean, newStarCount: number, message: string }
 *   说明：减少星星数（星星不足时返回失败）
 */

const storage = require('../utils/storage');

/**
 * 初始化用户（首次调用时创建）
 * @returns {object}
 */
function initUser() {
  const userId = storage.getUserId();
  const userTable = storage.getBizTable('user');
  let user = userTable.find((u) => u.user_id === userId);

  if (!user) {
    user = {
      user_id: userId,
      current_lib: 'gaokao',
      continue_checkin_days: 0,
      star_count: 0,
      last_checkin_date: null,
      last_study_date: null,
      // 每日生词量（N），默认 30。会话批量 = N 生词 + min(3N, 生词本总数) 复习
      daily_new_word_count: 30,
      // 背诵顺序：sequence 顺序 / shuffle 乱序
      shuffle_mode: 'sequence',
      created_at: Date.now(),
    };
    userTable.push(user);
    storage.setBizTable('user', userTable);
  } else {
    // 兼容老数据：补字段
    let patched = false;
    if (typeof user.daily_new_word_count !== 'number') {
      user.daily_new_word_count = 30;
      patched = true;
    }
    if (user.shuffle_mode !== 'shuffle' && user.shuffle_mode !== 'sequence') {
      user.shuffle_mode = 'sequence';
      patched = true;
    }
    if (patched) {
      userTable[userTable.findIndex((u) => u.user_id === userId)] = user;
      storage.setBizTable('user', userTable);
    }
  }

  return { userId, user };
}

/**
 * 获取用户信息
 * @returns {object}
 */
function getUserInfo() {
  const { user } = initUser();
  return {
    userId: user.user_id,
    currentLib: user.current_lib,
    continueCheckinDays: user.continue_checkin_days,
    starCount: user.star_count,
    lastCheckinDate: user.last_checkin_date,
    lastStudyDate: user.last_study_date,
    dailyNewWordCount: user.daily_new_word_count || 30,
    shuffleMode: user.shuffle_mode === 'shuffle' ? 'shuffle' : 'sequence',
  };
}

/**
 * 设置每日生词量 N
 * 会话批量 = N 生词 + min(3N, 生词本总数) 复习
 * @param {number} n - 生词量（正整数，1~999）
 * @returns {object}
 */
function setDailyNewCount(n) {
  const num = Math.floor(Number(n));
  if (!Number.isFinite(num) || num < 1 || num > 999) {
    return { success: false, dailyNewWordCount: null, message: '请输入 1-999 的正整数' };
  }
  const { user } = initUser();
  user.daily_new_word_count = num;
  const userTable = storage.getBizTable('user');
  const uIndex = userTable.findIndex((u) => u.user_id === user.user_id);
  if (uIndex !== -1) {
    userTable[uIndex] = user;
    storage.setBizTable('user', userTable);
  }
  return { success: true, dailyNewWordCount: num, message: '' };
}

/**
 * 设置背诵顺序（顺序 / 乱序）
 * @param {string} mode - 'sequence' | 'shuffle'
 * @returns {object} { success, shuffleMode, message }
 */
function setShuffleMode(mode) {
  if (mode !== 'sequence' && mode !== 'shuffle') {
    return { success: false, shuffleMode: null, message: '无效的背诵顺序' };
  }
  const { user } = initUser();
  user.shuffle_mode = mode;
  const userTable = storage.getBizTable('user');
  const uIndex = userTable.findIndex((u) => u.user_id === user.user_id);
  if (uIndex !== -1) {
    userTable[uIndex] = user;
    storage.setBizTable('user', userTable);
  }
  return { success: true, shuffleMode: mode, message: '' };
}

/**
 * 切换当前词库（单激活 + 冻结语义）
 *
 * 规则：
 * - 同一时间只有一个「激活词库」（user.current_lib），只有激活词库可学习、推进进度
 * - 切换时：原激活词库冻结（进度数字保留，不清零），目标词库激活
 *   （目标词库若有历史 lib_progress 记录则继续，否则从 0 开始）
 * - 生词本（wordbook）三套都保留，不随切换删除
 *
 * @param {string} libType - 词库代码
 * @returns {object} { success, currentLib, frozenLib, message }
 */
function setCurrentLib(libType) {
  const { getLibraryCodes } = require('../config/libraries');
  const validLibs = getLibraryCodes();
  if (!validLibs.includes(libType)) {
    return { success: false, currentLib: null, frozenLib: null, message: '无效词库代码' };
  }

  const { user } = initUser();
  const frozenLib = user.current_lib; // 原激活词库（若与目标相同则无变化）
  user.current_lib = libType;

  const userTable = storage.getBizTable('user');
  const uIndex = userTable.findIndex((u) => u.user_id === user.user_id);
  if (uIndex !== -1) {
    userTable[uIndex] = user;
    storage.setBizTable('user', userTable);
  }

  return {
    success: true,
    currentLib: libType,
    frozenLib: frozenLib === libType ? null : frozenLib,
    message: '',
  };
}

/**
 * 增加星星数
 * @param {number} count - 增加的星星数（支持 0.5 步进）
 * @returns {object}
 */
function addStars(count) {
  const { user } = initUser();
  if (typeof count !== 'number' || !Number.isFinite(count) || count <= 0) {
    return { success: false, newStarCount: user.star_count, message: '无效的星星数量' };
  }
  user.star_count = Math.round((user.star_count + count) * 100) / 100;

  const userTable = storage.getBizTable('user');
  const uIndex = userTable.findIndex((u) => u.user_id === user.user_id);
  if (uIndex !== -1) {
    userTable[uIndex] = user;
    storage.setBizTable('user', userTable);
  }

  return { success: true, newStarCount: user.star_count, message: '' };
}

/**
 * 减少星星数
 * @param {number} count - 减少的星星数（支持 0.5 步进）
 * @returns {object}
 */
function subtractStars(count) {
  const { user } = initUser();
  if (typeof count !== 'number' || !Number.isFinite(count) || count <= 0) {
    return { success: false, newStarCount: user.star_count, message: '无效的星星数量' };
  }
  const newCount = Math.round((user.star_count - count) * 100) / 100;

  if (newCount < 0) {
    return { success: false, newStarCount: user.star_count, message: '星星不足' };
  }

  user.star_count = newCount;
  const userTable = storage.getBizTable('user');
  const uIndex = userTable.findIndex((u) => u.user_id === user.user_id);
  if (uIndex !== -1) {
    userTable[uIndex] = user;
    storage.setBizTable('user', userTable);
  }

  return { success: true, newStarCount: user.star_count, message: '' };
}

module.exports = {
  initUser,
  getUserInfo,
  setCurrentLib,
  setDailyNewCount,
  setShuffleMode,
  addStars,
  subtractStars,
};
