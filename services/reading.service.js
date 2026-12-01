/**
 * services/reading.service.js
 * 「趁热打铁」阅读出题服务：取当日已学词 → 请求后端 AI 生成短文与选择题。
 */

const storage = require('../utils/storage');
const api = require('../utils/api');
const { getLibrary, loadLibWords, loadLibWordsAsync } = require('../config/libraries');

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * 取当日已学词（按 word_id 去重，联表补英文与释义）
 * @returns {Promise<{words: Array, libName: string}>}
 */
async function getTodayWords() {
  const userId = storage.getUserId();
  const records = storage.getBizTable('studyRecord');
  const today = todayStr();

  const seen = {};
  const libSet = {};
  records
    .filter((r) => r.user_id === userId && r.study_date === today)
    .forEach((r) => {
      if (!seen[r.word_id]) {
        seen[r.word_id] = r.lib_type;
        libSet[r.lib_type] = true;
      }
    });

  // 逐个加载涉及词库（分包异步），构建 word_id → 词条映射
  const wordMap = {};
  const libCodes = Object.keys(libSet);
  for (let i = 0; i < libCodes.length; i++) {
    const code = libCodes[i];
    await loadLibWordsAsync(code);
    loadLibWords(code).forEach((w) => {
      wordMap[w.word_id] = w;
    });
  }

  const words = Object.keys(seen).map((wordId) => {
    const w = wordMap[wordId] || {};
    return {
      word_en: w.word_en || wordId,
      word_zh: w.word_zh || '',
      lib_type: seen[wordId],
    };
  });

  const activeCode = libCodes[0];
  const libConf = activeCode ? getLibrary(activeCode) : null;
  const libName = libConf ? libConf.name : '通用英语';

  return { words, libName };
}

/**
 * 请求后端生成阅读材料
 * @param {Array} words - 当日已学词 [{word_en, word_zh}]
 * @param {string} libName - 词库等级名
 * @returns {Promise<object>}
 */
function fetchReading(words, libName) {
  return api.request('/api/generate-reading', 'POST', { words, libName });
}

module.exports = {
  getTodayWords,
  fetchReading,
};
