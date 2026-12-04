/**
 * services/task.service.js
 * 任务重力舱服务层（mock 实现）
 *
 * 接口清单：
 * - getTasks()
 *   入参：无（自动取当前用户）
 *   出参：{ tasks: Array }
 *   每项：{ taskId, title, enddate, taskType, createTime, isFinish, status, gravity, remainDays }
 *   说明：获取任务列表，服务层计算好重力值返回，前端不自行计算
 *
 * - createTask({ title, enddate, taskType })
 *   入参：title（string，必填），enddate（'YYYY-MM-DD'，必填），taskType（string，可选）
 *   出参：{ success: boolean, task: object, message: string }
 *   说明：创建新任务
 *
 * - finishTask(taskId)
 *   入参：taskId（string）
 *   出参：{ success: boolean, task: object, message: string }
 *   说明：标记任务完成，完成后不再参与重力计算
 *
 * - deleteTask(taskId)
 *   入参：taskId（string）
 *   出参：{ success: boolean, message: string }
 *   说明：删除任务
 *
 * - getGravity(taskId)
 *   入参：taskId（string）
 *   出参：{ gravity: number, status: string, remainDays: number }
 *   说明：获取单个任务的重力值（由服务层算好返回）
 */

const storage = require('../utils/storage');
const { calcGravity } = require('../utils/gravity');

// 任务类型（单一配置源：新增弹窗选项与展示映射共用）
const TASK_TYPES = ['考试', '作业', '项目', '复习', '其他'];

/**
 * 归一化任务类型：兼容历史脏数据（数字下标/数字字符串）→ 中文名
 * @param {*} raw - 存储的 task_type 原始值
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
 * 获取任务列表（含重力值）
 * @returns {object}
 */
function getTasks() {
  const userId = storage.getUserId();
  const taskTable = storage.getBizTable('task');
  const userTasks = taskTable.filter((t) => t.user_id === userId);

  const tasks = userTasks.map((t) => {
    const { gravity, status, remainDays } = calcGravity({
      enddate: t.enddate,
      create_time: t.create_time,
      is_finish: t.is_finish,
    });
    return {
      taskId: t.task_id,
      title: t.title,
      enddate: t.enddate,
      taskType: normalizeTaskType(t.task_type),
      createTime: t.create_time,
      isFinish: t.is_finish,
      status,
      gravity,
      remainDays,
    };
  });

  // 按重力值降序排列
  tasks.sort((a, b) => b.gravity - a.gravity);

  return { tasks };
}

/**
 * 创建任务
 * @param {object} params - { title, enddate, taskType }
 * @returns {object}
 */
function createTask({ title, enddate, taskType }) {
  if (!title || !title.trim()) {
    return { success: false, task: null, message: '任务标题不能为空' };
  }
  if (!enddate || !/^\d{4}-\d{2}-\d{2}$/.test(enddate)) {
    return { success: false, task: null, message: '截止日期格式应为 YYYY-MM-DD' };
  }

  const userId = storage.getUserId();
  const taskId = `task_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const now = Date.now();

  const task = {
    task_id: taskId,
    user_id: userId,
    title: title.trim(),
    enddate,
    task_type: taskType || '',
    create_time: now,
    is_finish: false,
    status: '进行中',
  };

  const taskTable = storage.getBizTable('task');
  taskTable.push(task);
  storage.setBizTable('task', taskTable);

  return { success: true, task, message: '任务创建成功' };
}

/**
 * 标记任务完成
 * @param {string} taskId - 任务 id
 * @returns {object}
 */
function finishTask(taskId) {
  const userId = storage.getUserId();
  const taskTable = storage.getBizTable('task');
  const index = taskTable.findIndex(
    (t) => t.task_id === taskId && t.user_id === userId
  );

  if (index === -1) {
    return { success: false, task: null, message: '任务不存在' };
  }

  taskTable[index].is_finish = true;
  taskTable[index].status = '已完成';
  storage.setBizTable('task', taskTable);

  const { gravity, status } = calcGravity({
    enddate: taskTable[index].enddate,
    create_time: taskTable[index].create_time,
    is_finish: true,
  });

  return {
    success: true,
    task: { ...taskTable[index], gravity, status },
    message: '任务已完成，不再参与重力计算',
  };
}

/**
 * 删除任务
 * @param {string} taskId - 任务 id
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
 * @param {string} taskId - 任务 id
 * @returns {object} { gravity, status, remainDays }
 */
function getGravity(taskId) {
  const userId = storage.getUserId();
  const taskTable = storage.getBizTable('task');
  const task = taskTable.find((t) => t.task_id === taskId && t.user_id === userId);

  if (!task) {
    return { gravity: 0, status: '不存在', remainDays: 0 };
  }

  return calcGravity({
    enddate: task.enddate,
    create_time: task.create_time,
    is_finish: task.is_finish,
  });
}

module.exports = {
  TASK_TYPES,
  normalizeTaskType,
  getTasks,
  createTask,
  finishTask,
  deleteTask,
  getGravity,
};
