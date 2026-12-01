/**
 * scripts/archive-logs.js
 * 模拟行为日志归档脚本
 *
 * 功能：
 * 1. 将超过 30 天的 behavior_log 日志移入归档区（word-gravity/log/archive/）
 * 2. 将超过 90 天的归档日志永久删除
 *
 * 使用方式（MVP 阶段手动触发）：
 * - 在微信小程序开发者工具中，通过 app.js 的 onLaunch 或定时任务模拟调用
 * - 后续云开发迁移后，改为云函数定时任务执行相同逻辑
 *
 * 注意：本脚本操作的是本地模拟数据库（wx.setStorageSync），
 * 不处理真实图片/图标素材，仅操作 JSON 数据。
 */

// 本地存储 key 前缀（与 services/storage.js 保持一致）
const BIZ_PREFIX = 'word-gravity/biz/';
const LOG_PREFIX = 'word-gravity/log/';
const LOG_ARCHIVE_PREFIX = 'word-gravity/log/archive/';

// 日志 key（behavior_log 表存储 key）
const BEHAVIOR_LOG_KEY = LOG_PREFIX + 'behavior_log';
const ARCHIVE_KEY = LOG_ARCHIVE_PREFIX + 'behavior_log_archive';

// 时间阈值（毫秒）
const ARCHIVE_THRESHOLD_DAYS = 30;  // 超过 30 天 → 归档
const CLEANUP_THRESHOLD_DAYS = 90;  // 超过 90 天 → 清理

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * 执行日志归档
 * @returns {{ archivedCount: number, cleanedCount: number, archivedLogIds: string[] }}
 */
function archiveLogs() {
  const now = Date.now();
  const archiveCutoff = now - ARCHIVE_THRESHOLD_DAYS * MS_PER_DAY;
  const cleanCutoff = now - CLEANUP_THRESHOLD_DAYS * MS_PER_DAY;

  // 读取当前日志（日志分区独立存储，不影响业务数据）
  let logs = wx.getStorageSync(BEHAVIOR_LOG_KEY) || [];
  let archive = wx.getStorageSync(ARCHIVE_KEY) || [];

  const archivedLogIds = [];

  // 第一步：将超过 30 天的日志移入归档区
  logs = logs.filter((log) => {
    if (log.created_at < archiveCutoff) {
      // 移入归档区
      archive.push(log);
      archivedLogIds.push(log.log_id);
      return false; // 从当前日志区移除
    }
    return true; // 保留在当前日志区
  });

  // 第二步：将超过 90 天的归档日志永久删除
  let cleanedCount = 0;
  archive = archive.filter((log) => {
    if (log.created_at < cleanCutoff) {
      cleanedCount++;
      return false; // 永久删除
    }
    return true; // 保留在归档区
  });

  // 写回存储
  wx.setStorageSync(BEHAVIOR_LOG_KEY, logs);
  wx.setStorageSync(ARCHIVE_KEY, archive);

  console.log(
    '[archive-logs] 归档完成：归档 %d 条，清理 %d 条',
    archivedLogIds.length,
    cleanedCount
  );

  return {
    archivedCount: archivedLogIds.length,
    cleanedCount,
    archivedLogIds,
  };
}

module.exports = {
  archiveLogs,
  ARCHIVE_THRESHOLD_DAYS,
  CLEANUP_THRESHOLD_DAYS,
};
