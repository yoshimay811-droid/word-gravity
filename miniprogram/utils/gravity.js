/**
 * utils/gravity.js
 * 任务重力值与重力舱遥测计算（纯计算模块，不读存储）
 *
 * 物理隐喻：
 * - 越接近截止日期，引力呈非线性加速拉升；同时引入绝对临期下限，
 *   防止“临近截止前才新建的任务”出现低重力的反直觉现象。
 * - 支持权重（light / normal / critical）与关联词库学习减压反馈。
 * - 汇总整个重力舱的综合 G 值（totalG）、舱压等级与最近死线。
 */

const MS_PER_DAY = 1000 * 60 * 60 * 24;

const WEIGHT_FACTORS = {
  light: { gravityMult: 0.88, gMult: 0.85 },
  normal: { gravityMult: 1.0, gMult: 1.0 },
  critical: { gravityMult: 1.15, gMult: 1.35 },
};

/**
 * 将 YYYY-MM-DD 字符串解析为当天 0 点的毫秒时间戳
 * @param {string} dateStr - 格式 YYYY-MM-DD
 * @returns {number} 毫秒时间戳（当天 0 点）
 */
function parseDateMidnight(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return NaN;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return NaN;
  return new Date(parts[0], parts[1] - 1, parts[2]).getTime();
}

/**
 * 获取当前日期（YYYY-MM-DD）
 * @param {number} [nowMs] - 可选时间戳，默认 Date.now()
 * @returns {string}
 */
function getTodayStr(nowMs = Date.now()) {
  const now = new Date(nowMs);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * 根据绝对剩余天数返回最低重力下限
 * @param {number} remainDays
 * @returns {number}
 */
function getDeadlineFloor(remainDays) {
  if (remainDays <= 1) return 86;
  if (remainDays === 2) return 74;
  if (remainDays === 3) return 64;
  if (remainDays <= 5) return 48;
  if (remainDays <= 7) return 36;
  if (remainDays <= 14) return 22;
  return 8;
}

/**
 * 计算单个任务的重力值、G 值、压迫等级与实时倒计时文案
 * @param {object} task - 需包含 enddate、create_time、is_finish，可选 weight、libProgressRatio
 * @param {number} [nowMs] - 当前毫秒时间戳
 * @returns {object}
 */
function calcGravity(task, nowMs = Date.now()) {
  if (task.is_finish || task.isFinish) {
    return {
      gravity: 0,
      gForce: 0,
      thrustRelief: 0,
      status: '已完成',
      tier: 'done',
      remainDays: 0,
      remainMs: 0,
      overdueDays: 0,
      countdownText: '已释压',
    };
  }

  const todayMs = parseDateMidnight(getTodayStr(nowMs));
  const endMs = parseDateMidnight(task.enddate);
  if (Number.isNaN(endMs)) {
    return {
      gravity: 0,
      gForce: 0,
      thrustRelief: 0,
      status: '进行中',
      tier: 'low',
      remainDays: 0,
      remainMs: 0,
      overdueDays: 0,
      countdownText: '日期未定',
    };
  }

  const wf = WEIGHT_FACTORS[task.weight] || WEIGHT_FACTORS.normal;
  const thrustRelief = Math.min(35, Math.max(0, Math.round(Number(task.thrustRelief) || 0)));
  const endDeadlineMs = endMs + MS_PER_DAY - 1;
  const remainMs = endDeadlineMs - nowMs;
  const remainDays = Math.round((endMs - todayMs) / MS_PER_DAY);

  if (remainDays < 0) {
    const overdueDays = Math.abs(remainDays);
    const reliefApplied = Math.round(thrustRelief * 0.6);
    const gravity = Math.max(70, 100 - reliefApplied);
    const baseG = (3.5 + Math.min(overdueDays * 0.4, 2.5)) * wf.gMult;
    const gForce = Math.max(2.2, Number((baseG - reliefApplied * 0.04).toFixed(1)));
    return {
      gravity,
      gForce,
      thrustRelief,
      status: '已逾期',
      tier: 'overdue',
      remainDays,
      remainMs,
      overdueDays,
      countdownText: `已逾期 ${overdueDays} 天 · 临界超载`,
    };
  }

  if (remainDays === 0) {
    const safeMs = Math.max(0, remainMs);
    const hours = Math.floor(safeMs / 3600000);
    const mins = Math.floor((safeMs % 3600000) / 60000);
    const dayProgress = Math.min(1, Math.max(0, 1 - safeMs / MS_PER_DAY));
    const reliefApplied = Math.round(thrustRelief * 0.7);
    const gravity = Math.max(60, 100 - reliefApplied);
    const baseG = (3.0 + dayProgress * 0.8) * wf.gMult;
    const gForce = Math.max(1.8, Number((baseG - reliefApplied * 0.04).toFixed(1)));
    return {
      gravity,
      gForce,
      thrustRelief,
      status: '已到期',
      tier: 'critical',
      remainDays: 0,
      remainMs: safeMs,
      overdueDays: 0,
      countdownText: `今日截止 · 仅剩 ${hours}时 ${String(mins).padStart(2, '0')}分`,
    };
  }

  const cd = new Date(task.create_time || nowMs);
  const createDayMs = new Date(cd.getFullYear(), cd.getMonth(), cd.getDate()).getTime();
  const totalDays = Math.max(
    Math.round((endMs - createDayMs) / MS_PER_DAY),
    remainDays,
    1
  );
  const ratio = Math.min(1, Math.max(0, (totalDays - remainDays + 1) / (totalDays + 1)));
  const curve = Math.round(100 * (0.35 * ratio + 0.65 * Math.pow(ratio, 1.8)));
  const floor = getDeadlineFloor(remainDays);

  let raw = Math.max(curve, floor) * wf.gravityMult;
  if (typeof task.libProgressRatio === 'number' && task.libProgressRatio > 0) {
    const relief = Math.round(Math.min(1, task.libProgressRatio) * 12);
    raw = Math.max(raw - relief, Math.round(floor * 0.75));
  }
  if (thrustRelief > 0) {
    raw = Math.max(raw - thrustRelief, Math.max(5, Math.round(floor * 0.45)));
  }

  const gravity = Math.min(99, Math.max(1, Math.round(raw)));
  const gForce = Number((0.4 + Math.pow(gravity / 100, 1.6) * 2.4 * wf.gMult).toFixed(1));

  let tier = 'low';
  if (gravity >= 80) tier = 'critical';
  else if (gravity >= 55) tier = 'high';
  else if (gravity >= 30) tier = 'medium';

  let countdownText = `剩余 ${remainDays} 天`;
  if (remainDays <= 3) {
    const safeMs = Math.max(0, remainMs);
    const d = Math.floor(safeMs / MS_PER_DAY);
    const h = Math.floor((safeMs % MS_PER_DAY) / 3600000);
    const m = Math.floor((safeMs % 3600000) / 60000);
    countdownText = `剩余 ${d}天 ${h}时 ${String(m).padStart(2, '0')}分`;
  }

  return {
    gravity,
    gForce,
    thrustRelief,
    status: '进行中',
    tier,
    remainDays,
    remainMs,
    overdueDays: 0,
    countdownText,
  };
}

/**
 * 汇总整个重力舱的全局遥测数据
 * @param {Array} tasks - 经服务层计算后的任务列表
 * @returns {object}
 */
function calcCabinTelemetry(tasks) {
  const list = Array.isArray(tasks) ? tasks : [];
  const active = list.filter((t) => !t.isFinish);
  const finished = list.filter((t) => t.isFinish);

  const activeCount = active.length;
  const finishedCount = finished.length;
  const overdueCount = active.filter((t) => t.status === '已逾期').length;
  const criticalCount = active.filter(
    (t) => t.status === '已逾期' || t.status === '已到期' || t.gravity >= 80
  ).length;
  const maxGravity = active.reduce((max, t) => (t.gravity > max ? t.gravity : max), 0);

  let totalG = 0;
  if (activeCount > 0) {
    const sortedG = active.map((t) => Number(t.gForce) || 0).sort((a, b) => b - a);
    const extra = sortedG.slice(1).reduce((sum, g) => sum + g, 0);
    totalG = Math.min(9.9, Number((sortedG[0] + 0.35 * extra).toFixed(1)));
  }

  let cabinLevel = 'calm';
  let levelLabel = '0G 微重力';
  let levelSub = '舱内静默，暂无截止压力';

  if (activeCount > 0) {
    if (overdueCount > 0 || totalG >= 4.0 || maxGravity >= 95) {
      cabinLevel = 'overload';
      levelLabel = '引力超载';
      levelSub = '存在逾期或临界任务，请立即释压';
    } else if (criticalCount > 0 || totalG >= 2.2 || maxGravity >= 75) {
      cabinLevel = 'warning';
      levelLabel = '高压下坠';
      levelSub = '临期任务正在加速逼近视界';
    } else {
      cabinLevel = 'normal';
      levelLabel = '低轨巡航';
      levelSub = '舱压稳定，按节奏稳步推进';
    }
  }

  const gaugePercent = activeCount === 0
    ? 0
    : Math.min(100, Math.max(8, Math.round((totalG / 5.0) * 100)));

  let nearestTask = null;
  if (activeCount > 0) {
    const byDeadline = active.slice().sort((a, b) => {
      if (a.remainDays !== b.remainDays) return a.remainDays - b.remainDays;
      return b.gravity - a.gravity;
    });
    const top = byDeadline[0];
    nearestTask = {
      taskId: top.taskId,
      title: top.title,
      countdownText: top.countdownText,
      gravity: top.gravity,
      gForce: top.gForce,
      tier: top.tier,
    };
  }

  return {
    activeCount,
    finishedCount,
    overdueCount,
    criticalCount,
    maxGravity,
    totalG,
    totalGText: totalG.toFixed(1),
    cabinLevel,
    levelLabel,
    levelSub,
    gaugePercent,
    nearestTask,
  };
}

module.exports = {
  calcGravity,
  calcCabinTelemetry,
  getTodayStr,
  parseDateMidnight,
};
