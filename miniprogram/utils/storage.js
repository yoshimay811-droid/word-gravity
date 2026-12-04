/**
 * utils/storage.js
 * 本地存储模拟后端数据库
 *
 * 分区设计（与 docs/db-design.md §9 一致）：
 * - 业务分区：word-gravity/biz/
 * - 日志分区：word-gravity/log/
 * - 归档区：word-gravity/log/archive/
 *
 * 所有读写通过本模块，后续迁移至微信云开发时
 * 仅需替换底层实现，字段结构不变。
 */

const BIZ_PREFIX = 'word-gravity/biz/';
const LOG_PREFIX = 'word-gravity/log/';
const LOG_ARCHIVE_PREFIX = 'word-gravity/log/archive/';

// 业务表存储 key
const TABLES = {
  word: BIZ_PREFIX + 'word',
  user: BIZ_PREFIX + 'user',
  libProgress: BIZ_PREFIX + 'lib_progress',
  wordbook: BIZ_PREFIX + 'wordbook',
  studyRecord: BIZ_PREFIX + 'study_record',
  task: BIZ_PREFIX + 'task',
};

// 日志表存储 key
const LOG_TABLES = {
  behaviorLog: LOG_PREFIX + 'behavior_log',
  behaviorLogArchive: LOG_ARCHIVE_PREFIX + 'behavior_log_archive',
};

/**
 * 通用读取
 * @param {string} key - 存储 key
 * @returns {Array|Object|undefined}
 */
function get(key) {
  return wx.getStorageSync(key);
}

/**
 * 通用写入
 * @param {string} key - 存储 key
 * @param {Array|Object} value - 数据
 */
function set(key, value) {
  try {
    wx.setStorageSync(key, value);
  } catch (err) {
    console.warn('[storage] 写入失败:', key, err && (err.errMsg || err.message || err));
  }
}

/**
 * 读取业务表
 * @param {string} table - 表名（word/user/libProgress/wordbook/studyRecord/task）
 * @returns {Array}
 */
function getBizTable(table) {
  return get(TABLES[table]) || [];
}

/**
 * 写入业务表
 * @param {string} table - 表名
 * @param {Array} data - 完整数组（读改写模式）
 */
function setBizTable(table, data) {
  set(TABLES[table], data);
}

/**
 * 读取日志表
 * @returns {Array}
 */
function getBehaviorLog() {
  return get(LOG_TABLES.behaviorLog) || [];
}

/**
 * 写入日志表
 * @param {Array} data - 完整日志数组
 */
function setBehaviorLog(data) {
  set(LOG_TABLES.behaviorLog, data);
}

/**
 * 读取归档日志
 * @returns {Array}
 */
function getArchivedLog() {
  return get(LOG_TABLES.behaviorLogArchive) || [];
}

/**
 * 写入归档日志
 * @param {Array} data - 归档日志数组
 */
function setArchivedLog(data) {
  set(LOG_TABLES.behaviorLogArchive, data);
}

/**
 * 获取当前用户 id
 * MVP 阶段使用本地生成的固定 id
 * @returns {string}
 */
function getUserId() {
  let uid = get(BIZ_PREFIX + 'user_id');
  if (!uid) {
    // 简单生成：基于时间戳 + 随机数
    uid = 'local_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    set(BIZ_PREFIX + 'user_id', uid);
  }
  return uid;
}

module.exports = {
  BIZ_PREFIX,
  LOG_PREFIX,
  LOG_ARCHIVE_PREFIX,
  TABLES,
  LOG_TABLES,
  get,
  set,
  getBizTable,
  setBizTable,
  getBehaviorLog,
  setBehaviorLog,
  getArchivedLog,
  setArchivedLog,
  getUserId,
};
