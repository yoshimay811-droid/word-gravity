/**
 * services/focus.service.js
 * 反重力专注舱 & 刷词推进器（20词点火一次）服务层
 *
 * 存储键：word-gravity/biz/focus_state
 * 职责：
 * - 维护 20 词推进器充能进度（wordCharge / 20）
 * - 自动匹配或绑定目标高危任务，满 20 词释放一次反重力推进并奖励 +0.5 ⭐
 * - 结算番茄钟专注时长（25 分钟产生主推力并奖励 +1 ⭐），防止切屏刷时长
 */

const storage = require('../utils/storage');
const taskService = require('./task.service');
const userService = require('./user.service');
const { getTodayStr } = require('../utils/gravity');

const FOCUS_STATE_KEY = 'word-gravity/biz/focus_state';
const WORDS_PER_BOOSTER = 20;
const BOOSTER_RELIEF = 6;
const BOOSTER_STAR_REWARD = 0.5;
const POMODORO_STAR_REWARD = 1;

function loadUserState() {
  const userId = storage.getUserId();
  const all = storage.get(FOCUS_STATE_KEY) || {};
  const today = getTodayStr();
  const prev = all[userId] || {};
  const sameDay = prev.todayFocusDate === today;

  const state = {
    wordCharge: Math.max(0, Math.floor(Number(prev.wordCharge) || 0)),
    totalBoostersFired: Math.max(0, Math.floor(Number(prev.totalBoostersFired) || 0)),
    totalFocusMinutes: Math.max(0, Math.floor(Number(prev.totalFocusMinutes) || 0)),
    todayFocusDate: today,
    todayFocusMinutes: sameDay ? Math.max(0, Math.floor(Number(prev.todayFocusMinutes) || 0)) : 0,
    activeTaskId: prev.activeTaskId || '',
    pendingThrusterEvent: prev.pendingThrusterEvent || null,
  };
  return { userId, all, state };
}

function saveUserState(userId, all, state) {
  const nextAll = { ...all, [userId]: state };
  storage.set(FOCUS_STATE_KEY, nextAll);
}

/**
 * 获取当前用户的反重力推进状态
 * @returns {object}
 */
function getFocusState() {
  const { state } = loadUserState();
  return {
    wordCharge: state.wordCharge,
    wordsPerBooster: WORDS_PER_BOOSTER,
    wordsToNext: Math.max(0, WORDS_PER_BOOSTER - state.wordCharge),
    totalBoostersFired: state.totalBoostersFired,
    totalFocusMinutes: state.totalFocusMinutes,
    todayFocusMinutes: state.todayFocusMinutes,
    activeTaskId: state.activeTaskId,
    pendingThrusterEvent: state.pendingThrusterEvent,
  };
}

/**
 * 锁定当前专注/推进的目标任务 ID
 * @param {string} taskId
 */
function setActiveTargetTask(taskId) {
  const { userId, all, state } = loadUserState();
  state.activeTaskId = taskId || '';
  saveUserState(userId, all, state);
}

/**
 * 读取并消费一次待播报的推进器点火事件（用于专注舱/重力舱动效反馈）
 * @returns {object|null}
 */
function consumePendingThrusterEvent() {
  const { userId, all, state } = loadUserState();
  const evt = state.pendingThrusterEvent;
  if (!evt) return null;
  state.pendingThrusterEvent = null;
  saveUserState(userId, all, state);
  return evt;
}

/**
 * 解析当前推进器绑定的活跃任务
 * 优先级：显式 taskId > 同关联词库最高危活跃任务 > 全局最高危活跃任务 > null
 * @param {string} [preferredTaskId]
 * @param {string} [libType]
 * @returns {object|null}
 */
function resolveTargetTask(preferredTaskId, libType) {
  const { tasks } = taskService.getTasks();
  const active = tasks.filter((t) => !t.isFinish);
  if (active.length === 0) return null;

  if (preferredTaskId) {
    const exact = active.find((t) => t.taskId === preferredTaskId);
    if (exact) return exact;
  }
  if (libType) {
    const linked = active.find((t) => t.linkedLib === libType);
    if (linked) return linked;
  }
  return active[0];
}

/**
 * 每次完成 1 个单词学习后累积推进器充能；满 20 词立即点火减压
 * @param {object} params - { libType, taskId }
 * @returns {object}
 */
function recordWordForBooster({ libType = '', taskId = '' } = {}) {
  const { userId, all, state } = loadUserState();
  const resolvedPreferred = taskId || state.activeTaskId;
  const targetTask = resolveTargetTask(resolvedPreferred, libType);

  state.wordCharge += 1;

  if (state.wordCharge >= WORDS_PER_BOOSTER) {
    state.wordCharge -= WORDS_PER_BOOSTER;
    state.totalBoostersFired += 1;

    let oldGravity = 0;
    let newGravity = 0;
    let actualDelta = 0;
    let updatedTask = targetTask;

    if (targetTask) {
      const thrustRes = taskService.applyThrust(targetTask.taskId, {
        reliefDelta: BOOSTER_RELIEF,
        boosterDelta: 1,
      });
      if (thrustRes.success) {
        oldGravity = thrustRes.oldGravity;
        newGravity = thrustRes.newGravity;
        actualDelta = thrustRes.actualDelta;
        updatedTask = thrustRes.task;
      }
      state.pendingThrusterEvent = {
        taskId: targetTask.taskId,
        title: targetTask.title,
        oldGravity,
        newGravity,
        actualDelta,
        gainedStars: BOOSTER_STAR_REWARD,
        timestamp: Date.now(),
      };
    }

    userService.addStars(BOOSTER_STAR_REWARD);
    saveUserState(userId, all, state);

    return {
      wordCharge: state.wordCharge,
      wordsPerBooster: WORDS_PER_BOOSTER,
      wordsToNext: WORDS_PER_BOOSTER - state.wordCharge,
      boosterFired: true,
      targetTask: updatedTask,
      oldGravity,
      newGravity,
      actualDelta,
      gainedStars: BOOSTER_STAR_REWARD,
    };
  }

  saveUserState(userId, all, state);
  return {
    wordCharge: state.wordCharge,
    wordsPerBooster: WORDS_PER_BOOSTER,
    wordsToNext: WORDS_PER_BOOSTER - state.wordCharge,
    boosterFired: false,
    targetTask,
  };
}

/**
 * 结算一次反重力专注舱番茄钟
 * @param {object} params - { taskId, focusedMinutes, unbroken }
 * @returns {object}
 */
function completeFocusSession({ taskId, focusedMinutes = 25, unbroken = true } = {}) {
  const mins = Math.max(1, Math.floor(Number(focusedMinutes) || 0));
  let reliefDelta = 0;
  if (mins >= 25) {
    reliefDelta = unbroken ? 12 : 9;
  } else {
    reliefDelta = Math.max(2, Math.floor(mins / 5) * 2);
  }

  const gainedStars = mins >= 25 ? POMODORO_STAR_REWARD : (mins >= 10 ? 0.5 : 0);
  if (gainedStars > 0) {
    userService.addStars(gainedStars);
  }

  const { userId, all, state } = loadUserState();
  state.totalFocusMinutes += mins;
  state.todayFocusMinutes += mins;

  let thrustRes = { success: false, task: null, oldGravity: 0, newGravity: 0, actualDelta: 0 };
  if (taskId) {
    thrustRes = taskService.applyThrust(taskId, {
      reliefDelta,
      focusMinutesDelta: mins,
    });
  }

  saveUserState(userId, all, state);

  return {
    success: true,
    focusedMinutes: mins,
    unbroken: !!unbroken,
    reliefDelta: thrustRes.actualDelta || reliefDelta,
    oldGravity: thrustRes.oldGravity,
    newGravity: thrustRes.newGravity,
    gainedStars,
    task: thrustRes.task,
  };
}

module.exports = {
  WORDS_PER_BOOSTER,
  BOOSTER_RELIEF,
  BOOSTER_STAR_REWARD,
  POMODORO_STAR_REWARD,
  getFocusState,
  setActiveTargetTask,
  consumePendingThrusterEvent,
  resolveTargetTask,
  recordWordForBooster,
  completeFocusSession,
};
