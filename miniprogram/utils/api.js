/**
 * utils/api.js
 * 后端接口封装（本地演示：本机起 FastAPI）。
 * 模拟器走 127.0.0.1；真机自动探测电脑局域网 IP（见 config/env.js 的 LAN_HOSTS）。
 */

const { LAN_HOST, LAN_HOSTS, PORT } = require('../config/env');

const DEVTOOLS_BASE_URL = `http://127.0.0.1:${PORT}`;
const CACHE_KEY = 'wg_api_base';
const CUSTOM_KEY = 'wg_api_custom';

const CANDIDATES = (() => {
  const list = [LAN_HOST].concat(LAN_HOSTS || []);
  return list.filter((h, i) => !!h && list.indexOf(h) === i);
})();

let resolvedBase = '';
let probing = null;

function isDevtools() {
  try {
    const info = typeof wx.getDeviceInfo === 'function' ? wx.getDeviceInfo() : wx.getSystemInfoSync();
    return info.platform === 'devtools';
  } catch (err) {
    return false;
  }
}

function normalizeBaseUrl(url) {
  const raw = String(url || '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/:\d+$/.test(raw)) return `http://${raw}`;
  return `http://${raw}:${PORT}`;
}

function setCustomBaseUrl(url) {
  const normalized = normalizeBaseUrl(url);
  if (!normalized) return '';
  wx.setStorageSync(CUSTOM_KEY, normalized);
  resolvedBase = normalized;
  return normalized;
}

function clearCustomBaseUrl() {
  wx.removeStorageSync(CUSTOM_KEY);
  resolvedBase = '';
}

function probeUrl(baseUrl, timeout = 2000) {
  return new Promise((resolve) => {
    wx.request({
      url: `${baseUrl}/api/health`,
      method: 'GET',
      timeout,
      success(res) {
        resolve(res.statusCode === 200);
      },
      fail() {
        resolve(false);
      },
    });
  });
}

function probeHost(host, timeout = 2000) {
  return probeUrl(`http://${host}:${PORT}`, timeout);
}

/**
 * 解析真机可用的后端地址：先试自定义地址与缓存，再并行探测全部候选 IP。
 * @param {boolean} force 忽略缓存强制重新探测
 * @returns {Promise<string>} 空字符串表示没探测到
 */
function resolveBaseUrl(force = false) {
  if (isDevtools()) return Promise.resolve(DEVTOOLS_BASE_URL);
  if (resolvedBase && !force) return Promise.resolve(resolvedBase);
  if (probing && !force) return probing;

  const customBase = normalizeBaseUrl(wx.getStorageSync(CUSTOM_KEY));

  if (!force) {
    if (customBase) {
      resolvedBase = customBase;
      return Promise.resolve(customBase);
    }
    const cached = wx.getStorageSync(CACHE_KEY);
    if (cached && typeof cached === 'string') {
      resolvedBase = cached;
      return Promise.resolve(cached);
    }
  }

  const probeTargets = [];
  if (customBase) {
    probeTargets.push(customBase);
  }
  CANDIDATES.forEach((host) => {
    const url = `http://${host}:${PORT}`;
    if (probeTargets.indexOf(url) === -1) {
      probeTargets.push(url);
    }
  });

  probing = new Promise((resolve) => {
    if (probeTargets.length === 0) {
      probing = null;
      resolve('');
      return;
    }

    let settled = false;
    let remaining = probeTargets.length;

    probeTargets.forEach((baseUrl) => {
      probeUrl(baseUrl, 2000).then((ok) => {
        if (settled) return;
        if (ok) {
          settled = true;
          resolvedBase = baseUrl;
          wx.setStorageSync(CACHE_KEY, resolvedBase);
          console.log('[api] 后端地址:', resolvedBase);
          probing = null;
          resolve(resolvedBase);
          return;
        }
        remaining -= 1;
        if (remaining === 0) {
          settled = true;
          console.warn('[api] 候选地址全部探测失败:', probeTargets.join(', '));
          probing = null;
          resolve('');
        }
      });
    });
  });

  return probing;
}

function getBaseUrl() {
  return isDevtools() ? DEVTOOLS_BASE_URL : (resolvedBase || `http://${LAN_HOST}:${PORT}`);
}

/**
 * Promise 化 wx.request
 * @param {string} path - 接口路径，以 / 开头
 * @param {string} method - GET / POST
 * @param {object} data - 请求体（POST）
 * @param {number} timeout - 超时毫秒，默认 60s；生成类接口可传更长
 * @param {boolean} _retried - 内部重试标记（防止无限重试）
 * @returns {Promise<object>}
 */
function request(path, method = 'GET', data = {}, timeout = 60000, _retried = false) {
  return resolveBaseUrl().then((base) => {
    if (!base) throw new Error('后端不可达');
    return new Promise((resolve, reject) => {
      wx.request({
        url: `${base}${path}`,
        method,
        data,
        timeout,
        header: { 'Content-Type': 'application/json' },
        success(res) {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(res.data);
          } else {
            reject(new Error(`HTTP ${res.statusCode}`));
          }
        },
        fail(err) {
          // 缓存地址失效时清掉，真机自动重新探测一次
          resolvedBase = '';
          wx.removeStorageSync(CACHE_KEY);
          if (!_retried && !isDevtools()) {
            resolveBaseUrl(true).then((newBase) => {
              if (newBase) {
                request(path, method, data, timeout, true).then(resolve, reject);
              } else {
                reject(new Error(err.errMsg || '网络请求失败'));
              }
            }, () => {
              reject(new Error(err.errMsg || '网络请求失败'));
            });
            return;
          }
          reject(new Error(err.errMsg || '网络请求失败'));
        },
      });
    });
  });
}

/**
 * 探测后端是否可用（短超时）
 * 练习页据此决定走在线 AI 生成还是本地离线题库，避免断网时白等 60 秒。
 * @param {number} timeout
 * @returns {Promise<boolean>}
 */
function ping(timeout = 8000) {
  return request('/api/health', 'GET', {}, timeout).then(
    () => true,
    (err) => {
      console.warn('[api] 后端探测失败:', (err && err.message) || err);
      return false;
    }
  );
}

module.exports = {
  getBaseUrl,
  resolveBaseUrl,
  setCustomBaseUrl,
  clearCustomBaseUrl,
  request,
  ping,
};
