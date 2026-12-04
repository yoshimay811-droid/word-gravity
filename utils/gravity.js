/**
 * utils/gravity.js
 * 任务重力值计算
 *
 * 写死公式（与 PRD §8.2 一致）：
 * - 剩余天数 > 0：重力值 = max(0, 100 × (1 - 剩余天数 / 总可用天数))
 *   总可用天数 = max(endDate - 创建日期, 1)
 * - 当天到期：重力值 = 100
 * - 已逾期：重力值 = 100，任务标记「已逾期」
 *
 * 注意：本模块只做纯计算，不读存储。
 * 数据读取与状态更新由 services/task.service.js 负责。
 */

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * 将 YYYY-MM-DD 字符串解析为当天 0 点的毫秒时间戳
 * @param {string} dateStr - 格式 YYYY-MM-DD
 * @returns {number} 毫秒时间戳（当天 0 点）
 */
function parseDateMidnight(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return NaN;
  // 手动解析避免时区问题
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return NaN;
  const year = parts[0];
  const month = parts[1] - 1;
  const day = parts[2];
  return new Date(year, month, day).getTime();
}

/**
 * 获取当前日期（YYYY-MM-DD），基于 Date.now()
 * @returns {string}
 */
function getTodayStr() {
  const now = new Date(Date.now());
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * 计算任务重力值
 * @param {object} task - 任务对象，需包含 enddate（YYYY-MM-DD）、create_time（毫秒时间戳）、is_finish（boolean）
 * @returns {{ gravity: number, status: string, remainDays: number }}
 *   gravity - 0~100 整数
 *   status  - '进行中' / '已到期' / '已逾期' / '已完成'
 *   remainDays - 剩余天数（正数=剩余，0=当天，负数=已逾期）
 */
function calcGravity(task) {
  // 已完成任务不参与重力计算
  if (task.is_finish) {
    return { gravity: 0, status: '已完成', remainDays: 0 };
  }

  const todayStr = getTodayStr();
  const todayMs = parseDateMidnight(todayStr);
  const endMs = parseDateMidnight(task.enddate);
  if (Number.isNaN(endMs)) {
    return { gravity: 0, status: '进行中', remainDays: 0 };
  }

  // 剩余天数（自然日差）
  const remainDays = Math.round((endMs - todayMs) / MS_PER_DAY);

  if (remainDays > 0) {
    // 将创建时间戳归一化为创建当日 0 点，避免晚上创建导致 totalDays < remainDays
    const cd = new Date(task.create_time || Date.now());
    const createDayMs = new Date(cd.getFullYear(), cd.getMonth(), cd.getDate()).getTime();
    const totalDays = Math.max(
      Math.round((endMs - createDayMs) / MS_PER_DAY),
      remainDays,
      1
    );
    // 重力 = 100 × 已流逝天数占比（保留 1..99 区间，100 留给当天到期与已逾期）
    const gravity = Math.min(
      99,
      Math.max(1, Math.round((100 * (totalDays - remainDays + 1)) / (totalDays + 1)))
    );
    return { gravity, status: '进行中', remainDays };
  } else if (remainDays === 0) {
    // 当天到期
    return { gravity: 100, status: '已到期', remainDays: 0 };
  } else {
    // 已逾期
    return { gravity: 100, status: '已逾期', remainDays };
  }
}

module.exports = {
  calcGravity,
  getTodayStr,
  parseDateMidnight,
};
