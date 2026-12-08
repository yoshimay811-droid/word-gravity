/**
 * services/task.service.js
 * 任务重力舱服务层（本地持久化 + 词库联动 + 舱体遥测）
 *
 * 接口清单：
 * - getTasks(nowMs)
 * - getCabinOverview(nowMs)
 * - createTask({ title, enddate, taskType, weight, linkedLib, targetWords })
 * - updateTask(taskId, { title, enddate, taskType, weight, linkedLib, targetWords })
 * - finishTask(taskId)
 * - reopenTask(taskId)
 * - deleteTask(taskId)
 * - getGravity(taskId)
 */

const storage = require('../utils/storage');
const { calcGravity, calcCabinTelemetry } = require('../utils/gravity');
const { getLibrary } = require('../config/libraries');

const TASK_TYPES = ['考试', '作业', '项目', '复习', '其他'];

const WEIGHT_LEVELS = [
  { key: 'light', label: '轻任务', badge: '🪶 轻', factor: 0.85 },
  { key: 'normal', label: '标准', badge: '⚖️ 标准', factor: 1.0 },
  { key: 'critical', label: '核心死线', badge: '🔥 核心', factor: 1.35 },
];

const MAX_TITLE_LEN = 40;

const LANE_TABLE = {
  1: [50],
  2: [32, 68],
  3: [22, 50, 78],
  4: [17, 39, 61, 83],
  5: [14, 32, 50, 68, 86],
  6: [14, 28, 43, 57, 72, 86],
  7: [13, 25, 37, 50, 63, 75, 87],
  8: [12, 23, 34, 45, 56, 67, 78, 88],
};

/**
 * 归一化任务类型：兼容历史数字下标
 * @param {*} raw
 * @returns {string}
 */
function normalizeTaskType(raw) {
  if (typeof raw === 'number') {
    return TASK_TYPES[raw] || '';
  }
  if (typeof raw === 'string' && /^\d+$/.test(raw)) {
    return TASK_TYPES[Number(raw)] || raw;
  }
  return raw || '';
}

/**
 * 归一化权重档位
 * @param {string} raw
 * @returns {string}
 */
function normalizeWeight(raw) {
  return WEIGHT_LEVELS.some((w) => w.key === raw) ? raw : 'normal';
}

/**
 * 读取当前用户在各词库的学习进度映射
 * @param {string} userId
 * @returns {object}
 */
function buildLibProgressMap(userId) {
  const list = storage.getBizTable('libProgress');
  const map = {};
  list.forEach((item) => {
    if (item.user_id === userId && item.lib_type) {
      map[item.lib_type] = item;
    }
  });
  return map;
}

/**
 * 校验任务表单入参
 * @param {object} params
 * @returns {{ valid: boolean, message: string, data?: object }}
 */
function validateTaskInput({ title, enddate, taskType, weight, linkedLib, targetWords }) {
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  if (!cleanTitle) {
    return { valid: false, message: '任务标题不能为空' };
  }
  if (cleanTitle.length > MAX_TITLE_LEN) {
    return { valid: false, message: `任务标题不能超过 ${MAX_TITLE_LEN} 个字` };
  }
  if (!enddate || !/^\d{4}-\d{2}-\d{2}$/.test(enddate)) {
    return { valid: false, message: '截止日期格式应为 YYYY-MM-DD' };
  }

  const safeWeight = normalizeWeight(weight);
  const safeLib = linkedLib && getLibrary(linkedLib) ? linkedLib : '';
  const safeTarget = safeLib && Number(targetWords) > 0 ? Math.floor(Number(targetWords)) : 0;

  return {
    valid: true,
    message: '',
    data: {
      title: cleanTitle,
      enddate,
      taskType: taskType || '',
      weight: safeWeight,
      linkedLib: safeLib,
      targetWords: safeTarget,
    },
  };
}

/**
 * 将原始存储任务映射为视图层增强对象
 * @param {object} rawTask
 * @param {object} libProgressMap
 * @param {number} nowMs
 * @returns {object}
 */
function enrichTask(rawTask, libProgressMap, nowMs) {
  const weight = normalizeWeight(rawTask.weight);
  const weightConf = WEIGHT_LEVELS.find((w) => w.key === weight) || WEIGHT_LEVELS[1];
  const linkedLib = rawTask.linked_lib || '';
  const libConf = linkedLib ? getLibrary(linkedLib) : null;

  let libLearnedCount = 0;
  let libTargetCount = 0;
  let libProgressRatio = 0;
  let libProgressPct = 0;

  if (linkedLib && libConf) {
    const progress = libProgressMap[linkedLib];
    libLearnedCount = progress ? (progress.learned_count || 0) : 0;
    libTargetCount = rawTask.target_words > 0 ? rawTask.target_words : (libConf.size || 0);
    libProgressRatio = libTargetCount > 0 ? Math.min(1, libLearnedCount / libTargetCount) : 0;
    libProgressPct = Math.round(libProgressRatio * 100);
  }

  const thrustRelief = Math.min(35, Math.max(0, Number(rawTask.thrust_relief) || 0));

  const calc = calcGravity(
    {
      enddate: rawTask.enddate,
      create_time: rawTask.create_time,
      is_finish: rawTask.is_finish,
      weight,
      libProgressRatio,
      thrustRelief,
    },
    nowMs
  );

  let dailySuggestWords = 0;
  if (linkedLib && libConf && !rawTask.is_finish) {
    const remainWords = Math.max(0, libTargetCount - libLearnedCount);
    dailySuggestWords = Math.max(0, Math.ceil(remainWords / Math.max(calc.remainDays, 1)));
  }

  return {
    taskId: rawTask.task_id,
    title: rawTask.title,
    enddate: rawTask.enddate,
    taskType: normalizeTaskType(rawTask.task_type),
    createTime: rawTask.create_time,
    isFinish: !!rawTask.is_finish,
    finishedAt: rawTask.finished_at || null,
    weight,
    weightBadge: weightConf.badge,
    linkedLib: libConf ? linkedLib : '',
    linkedLibName: libConf ? libConf.name : '',
    linkedLibEmoji: libConf ? libConf.emoji : '',
    linkedLibIcon: libConf ? libConf.icon : '',
    libLearnedCount,
    libTargetCount,
    libProgressPct,
    dailySuggestWords,
    thrustRelief: calc.thrustRelief,
    focusMinutes: Number(rawTask.focus_minutes) || 0,
    boosterCount: Number(rawTask.booster_count) || 0,
    lastThrustAt: rawTask.last_thrust_at || null,
    status: calc.status,
    gravity: calc.gravity,
    gForce: calc.gForce,
    tier: calc.tier,
    remainDays: calc.remainDays,
    overdueDays: calc.overdueDays,
    countdownText: calc.countdownText,
  };
}

/**
 * 排序任务：未完成优先（逾期置顶 → 重力降序 → 剩余天数升序 → G值降序），已完成按完成时间倒序
 * @param {Array} tasks
 * @returns {Array}
 */
function sortTasks(tasks) {
  return tasks.slice().sort((a, b) => {
    if (a.isFinish !== b.isFinish) return a.isFinish ? 1 : -1;
    if (a.isFinish && b.isFinish) {
      return (b.finishedAt || b.createTime || 0) - (a.finishedAt || a.createTime || 0);
    }
    const aOver = a.status === '已逾期' ? 1 : 0;
    const bOver = b.status === '已逾期' ? 1 : 0;
    if (aOver !== bOver) return bOver - aOver;
    if (b.gravity !== a.gravity) return b.gravity - a.gravity;
    if (a.remainDays !== b.remainDays) return a.remainDays - b.remainDays;
    return b.gForce - a.gForce;
  });
}

/**
 * 构建 2D 重力视界球体数据（最多取前 8 个最高压力活跃任务）
 * @param {Array} activeTasks
 * @returns {Array}
 */
function buildOrbitBalls(activeTasks, nowMs = Date.now()) {
  const picked = activeTasks.slice(0, 8);
  const count = picked.length;
  if (count === 0) return [];

  const lanes = LANE_TABLE[count] || LANE_TABLE[8];
  return picked.map((t, idx) => {
    const leftPct = lanes[idx] !== undefined ? lanes[idx] : 50;
    const sizeRpx = 76 + Math.round((t.gravity / 100) * 44);
    const topPct = Math.min(78, Math.max(14, 14 + Math.round((t.gravity / 100) * 64)));
    const rawTitle = String(t.title || '');
    const shortTitle = rawTitle.length > 5 ? `${rawTitle.slice(0, 5)}…` : rawTitle;

    return {
      taskId: t.taskId,
      shortTitle,
      gravity: t.gravity,
      gForce: t.gForce,
      tier: t.tier,
      thrustRelief: t.thrustRelief,
      recentlyThrust: !!(t.lastThrustAt && nowMs - t.lastThrustAt < 60000),
      leftPct,
      topPct,
      sizeRpx,
      animDelay: `${(idx * 0.45).toFixed(2)}s`,
    };
  });
}

/**
 * 获取任务列表（含重力值与关联词库数据）
 * @param {number} [nowMs]
 * @returns {{ tasks: Array }}
 */
function getTasks(nowMs = Date.now()) {
  const userId = storage.getUserId();
  const taskTable = storage.getBizTable('task');
  const libProgressMap = buildLibProgressMap(userId);
  const userTasks = taskTable.filter((t) => t.user_id === userId);
  const enriched = userTasks.map((t) => enrichTask(t, libProgressMap, nowMs));

  return { tasks: sortTasks(enriched) };
}

/**
 * 获取重力舱完整视图数据（分区任务 + 全局遥测 + 视界球体）
 * @param {number} [nowMs]
 * @returns {object}
 */
function getCabinOverview(nowMs = Date.now()) {
  const { tasks } = getTasks(nowMs);
  const activeTasks = tasks.filter((t) => !t.isFinish);
  const criticalTasks = activeTasks.filter(
    (t) => t.tier === 'overdue' || t.tier === 'critical'
  );
  const normalTasks = activeTasks.filter(
    (t) => t.tier !== 'overdue' && t.tier !== 'critical'
  );
  const finishedTasks = tasks.filter((t) => t.isFinish);
  const telemetry = calcCabinTelemetry(tasks);
  const orbitBalls = buildOrbitBalls(activeTasks, nowMs);

  return {
    tasks,
    activeTasks,
    criticalTasks,
    normalTasks,
    finishedTasks,
    telemetry,
    orbitBalls,
  };
}

/**
 * 创建任务
 * @param {object} params
 * @returns {object}
 */
function createTask(params) {
  const check = validateTaskInput(params || {});
  if (!check.valid) {
    return { success: false, task: null, message: check.message };
  }

  const { title, enddate, taskType, weight, linkedLib, targetWords } = check.data;
  const userId = storage.getUserId();
  const taskId = `task_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const now = Date.now();

  const task = {
    task_id: taskId,
    user_id: userId,
    title,
    enddate,
    task_type: taskType,
    weight,
    linked_lib: linkedLib,
    target_words: targetWords,
    create_time: now,
    is_finish: false,
    finished_at: null,
    status: '进行中',
  };

  const taskTable = storage.getBizTable('task');
  taskTable.push(task);
  storage.setBizTable('task', taskTable);

  return { success: true, task, message: '任务已注入重力舱' };
}

/**
 * 更新已有任务
 * @param {string} taskId
 * @param {object} params
 * @returns {object}
 */
function updateTask(taskId, params) {
  const check = validateTaskInput(params || {});
  if (!check.valid) {
    return { success: false, task: null, message: check.message };
  }

  const userId = storage.getUserId();
  const taskTable = storage.getBizTable('task');
  const index = taskTable.findIndex(
    (t) => t.task_id === taskId && t.user_id === userId
  );
  if (index === -1) {
    return { success: false, task: null, message: '任务不存在' };
  }

  const { title, enddate, taskType, weight, linkedLib, targetWords } = check.data;
  taskTable[index] = {
    ...taskTable[index],
    title,
    enddate,
    task_type: taskType,
    weight,
    linked_lib: linkedLib,
    target_words: targetWords,
  };
  storage.setBizTable('task', taskTable);

  return { success: true, task: taskTable[index], message: '任务参数已更新' };
}

/**
 * 标记任务完成（释压）
 * @param {string} taskId
 * @returns {object}
 */
function finishTask(taskId) {
  const userId = storage.getUserId();
  const taskTable = storage.getBizTable('task');
  const index = taskTable.findIndex(
    (t) => t.task_id === taskId && t.user_id === userId
  );

  if (index === -1) {
    return { success: false, task: null, droppedGravity: 0, message: '任务不存在' };
  }

  const libProgressMap = buildLibProgressMap(userId);
  const before = enrichTask(taskTable[index], libProgressMap, Date.now());
  const droppedGravity = before.gravity;

  taskTable[index].is_finish = true;
  taskTable[index].status = '已完成';
  taskTable[index].finished_at = Date.now();
  storage.setBizTable('task', taskTable);

  return {
    success: true,
    task: { ...taskTable[index], gravity: 0, status: '已完成' },
    droppedGravity,
    message: '已释压，不再参与重力计算',
  };
}

/**
 * 重新激活已完成任务
 * @param {string} taskId
 * @returns {object}
 */
function reopenTask(taskId) {
  const userId = storage.getUserId();
  const taskTable = storage.getBizTable('task');
  const index = taskTable.findIndex(
    (t) => t.task_id === taskId && t.user_id === userId
  );

  if (index === -1) {
    return { success: false, task: null, message: '任务不存在' };
  }

  taskTable[index].is_finish = false;
  taskTable[index].status = '进行中';
  taskTable[index].finished_at = null;
  storage.setBizTable('task', taskTable);

  return { success: true, task: taskTable[index], message: '任务已重新激活' };
}

/**
 * 删除任务
 * @param {string} taskId
 * @returns {object}
 */
function deleteTask(taskId) {
  const userId = storage.getUserId();
  const taskTable = storage.getBizTable('task');
  const index = taskTable.findIndex(
    (t) => t.task_id === taskId && t.user_id === userId
  );

  if (index === -1) {
    return { success: false, message: '任务不存在' };
  }

  taskTable.splice(index, 1);
  storage.setBizTable('task', taskTable);

  return { success: true, message: '任务已删除' };
}

/**
 * 获取单个任务重力值
 * @param {string} taskId
 * @returns {object}
 */
function getGravity(taskId) {
  const userId = storage.getUserId();
  const taskTable = storage.getBizTable('task');
  const raw = taskTable.find((t) => t.task_id === taskId && t.user_id === userId);

  if (!raw) {
    return { gravity: 0, gForce: 0, status: '不存在', tier: 'low', remainDays: 0 };
  }

  const libProgressMap = buildLibProgressMap(userId);
  const enriched = enrichTask(raw, libProgressMap, Date.now());
  return {
    gravity: enriched.gravity,
    gForce: enriched.gForce,
    status: enriched.status,
    tier: enriched.tier,
    remainDays: enriched.remainDays,
    countdownText: enriched.countdownText,
  };
}

/**
 * 为指定任务注入反重力推力减压（番茄钟专注 / 背词推进器）
 * @param {string} taskId
 * @param {object} opts - { reliefDelta, focusMinutesDelta, boosterDelta }
 * @returns {object}
 */
function applyThrust(taskId, { reliefDelta = 0, focusMinutesDelta = 0, boosterDelta = 0 } = {}) {
  const userId = storage.getUserId();
  const taskTable = storage.getBizTable('task');
  const index = taskTable.findIndex(
    (t) => t.task_id === taskId && t.user_id === userId
  );
  if (index === -1) {
    return { success: false, task: null, oldGravity: 0, newGravity: 0, actualDelta: 0, message: '任务不存在' };
  }
  const nowMs = Date.now();
  const libProgressMap = buildLibProgressMap(userId);
  const before = enrichTask(taskTable[index], libProgressMap, nowMs);

  if (before.isFinish) {
    return { success: false, task: before, oldGravity: 0, newGravity: 0, actualDelta: 0, message: '任务已完成释压' };
  }

  const prevRelief = Math.min(35, Math.max(0, Number(taskTable[index].thrust_relief) || 0));
  const nextRelief = Math.min(35, prevRelief + Math.max(0, Math.round(Number(reliefDelta) || 0)));
  taskTable[index].thrust_relief = nextRelief;
  taskTable[index].focus_minutes = (Number(taskTable[index].focus_minutes) || 0) + Math.max(0, Math.round(Number(focusMinutesDelta) || 0));
  taskTable[index].booster_count = (Number(taskTable[index].booster_count) || 0) + Math.max(0, Math.round(Number(boosterDelta) || 0));
  taskTable[index].last_thrust_at = nowMs;
  storage.setBizTable('task', taskTable);

  const after = enrichTask(taskTable[index], libProgressMap, nowMs);
  const actualDelta = Math.max(0, before.gravity - after.gravity);

  return {
    success: true,
    task: after,
    oldGravity: before.gravity,
    newGravity: after.gravity,
    actualDelta,
    message: actualDelta > 0
      ? `反重力推进生效！重力 ${before.gravity}% → ${after.gravity}%`
      : '反重力推进已记录',
  };
}

/**
 * 获取单个增强任务详情
 * @param {string} taskId
 * @returns {object|null}
 */
function getTaskById(taskId) {
  const userId = storage.getUserId();
  const taskTable = storage.getBizTable('task');
  const raw = taskTable.find((t) => t.task_id === taskId && t.user_id === userId);
  if (!raw) return null;
  const libProgressMap = buildLibProgressMap(userId);
  return enrichTask(raw, libProgressMap, Date.now());
}

module.exports = {
  TASK_TYPES,
  WEIGHT_LEVELS,
  normalizeTaskType,
  getTasks,
  getCabinOverview,
  getTaskById,
  createTask,
  updateTask,
  applyThrust,
  finishTask,
  reopenTask,
  deleteTask,
  getGravity,
};
