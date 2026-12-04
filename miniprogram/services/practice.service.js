/**
 * services/practice.service.js
 * 趁热打铁 · 拓展练习服务：语义选词 / 语法变形 / 拼写辨析。
 *
 * 有后端时走 Agnes AI 现场生成；后端不可达（期末演示断网、没起服务）时
 * 自动切到 services/offline.practice.js 用本地词库即时出题，不白屏。
 */

const api = require('../utils/api');
const offline = require('./offline.practice');
const { sampleRandomWords } = require('./reading.service');

/**
 * 请求后端生成练习，失败则回退离线题库
 * @param {string} type - semantic | grammar | spelling
 * @param {Array} words - 当日已学词 [{word_en, word_zh}]
 * @param {string} libName - 词库等级名
 * @returns {Promise<object>}
 */
async function fetchExercise(type, words, libName) {
  const alive = await api.ping(3000);
  if (!alive) {
    console.warn('[practice] 后端不可达，使用离线题库:', type);
    return offline.buildExercise(type);
  }

  try {
    // 语法练习分两段生成，给足超时；每次从今日已学全部词中随机抽取，避免总是前几个固定词
    const payloadWords = sampleRandomWords(words, 12);
    return await api.request('/api/generate-exercise', 'POST', { type, words: payloadWords, libName }, 100000);
  } catch (err) {
    console.warn('[practice] 生成失败，回退离线题库:', type, err && (err.message || err));
    return offline.buildExercise(type);
  }
}

module.exports = {
  fetchExercise,
};
