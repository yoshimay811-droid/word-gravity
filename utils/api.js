/**
 * utils/api.js
 * 后端接口封装（本地演示：本机起 FastAPI，开发者工具勾选「不校验合法域名」）。
 */

const BASE_URL = 'http://127.0.0.1:8000';

/**
 * Promise 化 wx.request
 * @param {string} path - 接口路径，以 / 开头
 * @param {string} method - GET / POST
 * @param {object} data - 请求体（POST）
 * @returns {Promise<object>}
 */
function request(path, method = 'GET', data = {}) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${BASE_URL}${path}`,
      method,
      data,
      header: { 'Content-Type': 'application/json' },
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.data);
        } else {
          reject(new Error(`HTTP ${res.statusCode}`));
        }
      },
      fail(err) {
        reject(new Error(err.errMsg || '网络请求失败'));
      },
    });
  });
}

module.exports = {
  BASE_URL,
  request,
};
