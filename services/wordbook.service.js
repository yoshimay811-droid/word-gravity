/**
 * services/wordbook.service.js
 * 生词本服务层（mock 实现）
 *
 * 接口清单：
 * - getWordbook(libType)
 *   入参：libType（'gaokao'|'cet6'|'ielts'）
 *   出参：{ words: Array, count: number }
 *   说明：获取指定词库的生词列表（含完整单词数据）
 *
 * - getWordbookAll()
 *   入参：无
 *   出参：{ gaokao: number, cet6: number, ielts: number, total: number }
 *   说明：获取所有词库的生词数量（首页首屏展示用）
 *
 * - removeWord(libType, wordId)
 *   入参：libType（string），wordId（string）
 *   出参：{ success: boolean, remaining: number }
 *   说明：手动移除生词（可选操作，卡片式复习中用户点「认识」也走此路径）
 */

const storage = require('../utils/storage');
const userService = require('./user.service');
const { seededShuffle } = require('../utils/shuffle');
// 词库映射从统一配置源动态构建
const { buildWordLibs, loadLibWords } = require('../config/libraries');
const WORD_LIBS = buildWordLibs();

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * 取某套词库的单词数组（统一解析，分包词库走 loadLibWords）
 * @param {string} libType
 * @returns {Array}
 */
function resolveWords(libType) {
  if (WORD_LIBS[libType]) return WORD_LIBS[libType];
  return loadLibWords(libType);
}

/**
 * 获取指定词库生词列表
 * @param {string} libType - 词库代码
 * @returns {object}
 */
function getWordbook(libType) {
  const userId = storage.getUserId();
  const wordbook = storage.getBizTable('wordbook');
  const allWords = resolveWords(libType);
  const wordMap = {};
  allWords.forEach((w) => { wordMap[w.word_id] = w; });

  let userWords = wordbook
    .filter((w) => w.user_id === userId && w.lib_type === libType)
    .map((w) => ({
      ...(wordMap[w.word_id] || { word_id: w.word_id, word_en: '未知', word_zh: '未知' }),
      marked_at: w.marked_at,
      review_count: w.review_count,
      last_review_at: w.last_review_at,
    }));

  const { shuffleMode } = userService.getUserInfo();
  if (shuffleMode === 'shuffle') {
    userWords = seededShuffle(userWords, `wb|${libType}|${todayStr()}`);
  }

  return { words: userWords, count: userWords.length };
}

/**
 * 获取所有词库生词数量
 * @returns {object}
 */
function getWordbookAll() {
  const userId = storage.getUserId();
  const wordbook = storage.getBizTable('wordbook');
  const userWords = wordbook.filter((w) => w.user_id === userId);

  // 动态初始化各词库计数（新增词库自动生效，无需改这里）
  const { getLibraryCodes } = require('../config/libraries');
  const counts = { total: 0 };
  getLibraryCodes().forEach((code) => { counts[code] = 0; });

  userWords.forEach((w) => {
    if (counts[w.lib_type] !== undefined) {
      counts[w.lib_type]++;
    }
    counts.total++;
  });

  return counts;
}

/**
 * 手动移除生词
 * @param {string} libType - 词库代码
 * @param {string} wordId - 单词 id
 * @returns {object}
 */
function removeWord(libType, wordId) {
  const userId = storage.getUserId();
  const wordbook = storage.getBizTable('wordbook');
  const index = wordbook.findIndex(
    (w) => w.user_id === userId && w.lib_type === libType && w.word_id === wordId
  );

  if (index === -1) {
    return { success: false, remaining: getWordbook(libType).count };
  }

  wordbook.splice(index, 1);
  storage.setBizTable('wordbook', wordbook);

  const remaining = wordbook.filter(
    (w) => w.user_id === userId && w.lib_type === libType
  ).length;

  return { success: true, remaining };
}

module.exports = {
  getWordbook,
  getWordbookAll,
  removeWord,
};
