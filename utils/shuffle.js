/**
 * utils/shuffle.js
 * 带种子的随机洗牌（Fisher-Yates）。
 * 同一 seed 字符串多次洗牌结果一致，保证同一次会话内反复取词时队列不乱序错位。
 */

/**
 * 字符串转数值种子（简单散列，无需加密强度）
 * @param {string} str
 * @returns {number}
 */
function hashSeed(str) {
  let h = 1779033703 ^ String(str).length;
  for (let i = 0; i < String(str).length; i++) {
    h = Math.imul(h ^ String(str).charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}

/**
 * mulberry32 伪随机数发生器
 * @param {number} seed
 * @returns {function(): number}
 */
function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 按种子洗牌，返回新数组（不改原数组）
 * @param {Array} arr
 * @param {string} seedStr
 * @returns {Array}
 */
function seededShuffle(arr, seedStr) {
  const out = arr.slice();
  const random = rng(hashSeed(seedStr));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

module.exports = {
  seededShuffle,
};
