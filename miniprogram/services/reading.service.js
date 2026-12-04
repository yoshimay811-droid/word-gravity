/**
 * services/reading.service.js
 * 「趁热打铁」阅读出题服务：取当日已学词 → 请求后端 AI 生成短文与选择题。
 */

const storage = require('../utils/storage');
const api = require('../utils/api');
const { getLibrary, loadLibWords, loadLibWordsAsync } = require('../config/libraries');
const offline = require('./offline.practice');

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
 * 从当日已学词列表中随机抽取最多 maxCount 个词（Fisher-Yates 洗牌）
 * 保证每次生成/「再生成」都从今天学过的全部词汇里随机抽词，而不是总取前几个固定词
 * @param {Array} words
 * @param {number} maxCount
 * @returns {Array}
 */
function sampleRandomWords(words, maxCount) {
  if (!Array.isArray(words) || words.length === 0) return [];
  const arr = words.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr.slice(0, maxCount);
}

/**
 * 请求后端生成阅读材料；后端不可达时退回内置文章，保证离线可演示
 * @param {Array} words - 当日已学词 [{word_en, word_zh}]
 * @param {string} libName - 词库等级名
 * @returns {Promise<object>}
 */
async function fetchReading(words, libName) {
  const alive = await api.ping(3000);
  if (!alive) {
    console.warn('[reading] 后端不可达，使用内置文章');
    return offline.buildReading();
  }

  try {
    const payloadWords = sampleRandomWords(words, 10);
    return await api.request('/api/generate-reading', 'POST', { words: payloadWords, libName });
  } catch (err) {
    console.warn('[reading] 生成失败，回退内置文章:', err && (err.message || err));
    return offline.buildReading();
  }
}

module.exports = {
  getTodayWords,
  fetchReading,
  sampleRandomWords,
};
