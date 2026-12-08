/**
 * pages/focus/focus
 * 反重力专注舱：25分钟防切屏持续推进 + 20词刷词推进器实时推力可视化
 */
const taskService = require('../../services/task.service');
const focusService = require('../../services/focus.service');
const userService = require('../../services/user.service');
const themeUtil = require('../../utils/theme');

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function calcBaseOrbTop(task) {
  if (!task || task.isFinish) return 24;
  return Math.min(78, Math.max(18, 16 + Math.round((task.gravity / 100) * 62)));
}

function calcTargetThrust(mins) {
  if (mins >= 45) return 18;
  if (mins >= 25) return 12;
  return 7;
}

Page({
  data: {
    themeKey: 'berry',
    themeClass: 'theme-berry',
    themeAssets: themeUtil.getThemeConfig('berry'),
    task: null,
    durationOptions: [15, 25, 45],
    selectedMinutes: 25,
    status: 'idle', // idle | running | paused | done
    remainSec: 1500,
    timeText: '25:00',
    progressPct: 0,
    liveThrustPct: 0,
    orbTopPct: 50,
    unbroken: true,
    awayCount: 0,
    awayWarn: '',
    focusState: {
      wordCharge: 0,
      wordsPerBooster: 20,
      wordsToNext: 20,
      totalBoostersFired: 0,
      todayFocusMinutes: 0,
    },
    boosterFillPct: 0,
    blastAnim: false,
    blastText: '',
    resultSummary: null,
  },

  onLoad(options) {
    this._paramTaskId = (options && options.taskId) || '';
    this._startedAt = 0;
    this._elapsedBeforePauseMs = 0;
    this._hiddenAt = 0;
    this._navigatingToStudy = false;

    const resolved = focusService.resolveTargetTask(this._paramTaskId);
    if (resolved) {
      this._taskId = resolved.taskId;
      focusService.setActiveTargetTask(resolved.taskId);
    }
    this.syncData();
  },

  onShow() {
    themeUtil.applyThemeToPage(this);
    this._navigatingToStudy = false;

    // 消耗刷词推进器点火事件
    const evt = focusService.consumePendingThrusterEvent();
    this.syncData();

    if (evt) {
      if (typeof wx.vibrateShort === 'function') {
        wx.vibrateShort({ type: 'medium' });
      }
      if (this._blastTimer) clearTimeout(this._blastTimer);
      this.setData({
        blastAnim: true,
        blastText: `🚀 20词推进器点火！「${evt.title}」重力 ${evt.oldGravity}% → ${evt.newGravity}% (+${evt.gainedStars}⭐)`,
      });
      this._blastTimer = setTimeout(() => {
        this.setData({ blastAnim: false });
      }, 2800);
    }

    // 切屏检测与恢复计时
    if (this._hiddenAt && this.data.status === 'running') {
      const awaySec = Math.max(0, Math.round((Date.now() - this._hiddenAt) / 1000));
      this._hiddenAt = 0;
      if (awaySec >= 3) {
        this.setData({
          unbroken: false,
          awayCount: this.data.awayCount + 1,
          awayWarn: `检测到离开 ${awaySec} 秒，切屏期间推力已暂停；停留在当前页面持续产生推力！`,
        });
      }
      this._startedAt = Date.now();
      this.startTick();
      this.setKeepScreen(true);
    }
  },

  onHide() {
    if (this.data.status === 'running' && !this._navigatingToStudy) {
      if (this._startedAt) {
        this._elapsedBeforePauseMs += Date.now() - this._startedAt;
        this._startedAt = 0;
      }
      this._hiddenAt = Date.now();
      this.stopTick();
      this.setKeepScreen(false);
    }
  },

  onUnload() {
    this.stopTick();
    if (this._blastTimer) {
      clearTimeout(this._blastTimer);
      this._blastTimer = null;
    }
    this.setKeepScreen(false);
  },

  setKeepScreen(on) {
    if (typeof wx.setKeepScreenOn === 'function') {
      wx.setKeepScreenOn({ keepScreenOn: !!on, fail() {} });
    }
  },

  syncData() {
    const task = this._taskId
      ? taskService.getTaskById(this._taskId)
      : focusService.resolveTargetTask(this._paramTaskId);
    if (task) {
      this._taskId = task.taskId;
    }
    const focusState = focusService.getFocusState();
    const boosterFillPct = Math.min(100, Math.round((focusState.wordCharge / focusState.wordsPerBooster) * 100));
    const baseOrbTop = calcBaseOrbTop(task);
    const currentTop = this.data.status === 'running' || this.data.status === 'paused'
      ? Math.max(10, Math.round(baseOrbTop - this.data.liveThrustPct * 1.15))
      : baseOrbTop;

    this.setData({
      task: task || null,
      focusState,
      boosterFillPct,
      orbTopPct: currentTop,
    });
  },

  onSelectDuration(e) {
    if (this.data.status !== 'idle') return;
    const mins = Number(e.currentTarget.dataset.mins) || 25;
    const remainSec = mins * 60;
    this.setData({
      selectedMinutes: mins,
      remainSec,
      timeText: formatClock(remainSec),
    });
  },

  onStartFocus() {
    if (!this.data.task || this.data.task.isFinish) {
      wx.showToast({ title: '请先在重力舱添加一个未完成任务', icon: 'none' });
      return;
    }
    const totalSec = this.data.selectedMinutes * 60;
    this._elapsedBeforePauseMs = 0;
    this._startedAt = Date.now();
    this._hiddenAt = 0;

    if (typeof wx.vibrateShort === 'function') {
      wx.vibrateShort({ type: 'light' });
    }

    this.setData({
      status: 'running',
      remainSec: totalSec,
      timeText: formatClock(totalSec),
      progressPct: 0,
      liveThrustPct: 0,
      unbroken: true,
      awayCount: 0,
      awayWarn: '',
      resultSummary: null,
    });
    this.startTick();
    this.setKeepScreen(true);
  },

  onPauseFocus() {
    if (this.data.status !== 'running') return;
    if (this._startedAt) {
      this._elapsedBeforePauseMs += Date.now() - this._startedAt;
      this._startedAt = 0;
    }
    this.stopTick();
    this.setKeepScreen(false);
    this.setData({ status: 'paused' });
  },

  onResumeFocus() {
    if (this.data.status !== 'paused') return;
    this._startedAt = Date.now();
    this.setData({ status: 'running' });
    this.startTick();
    this.setKeepScreen(true);
  },

  startTick() {
    this.stopTick();
    this._tickTimer = setInterval(() => {
      this.onTick();
    }, 1000);
  },

  stopTick() {
    if (this._tickTimer) {
      clearInterval(this._tickTimer);
      this._tickTimer = null;
    }
  },

  onTick() {
    if (this.data.status !== 'running') return;
    const totalMs = this.data.selectedMinutes * 60 * 1000;
    const elapsedMs = this._elapsedBeforePauseMs + (this._startedAt ? Date.now() - this._startedAt : 0);
    const remainSec = Math.max(0, Math.ceil((totalMs - elapsedMs) / 1000));
    const ratio = Math.min(1, Math.max(0, elapsedMs / totalMs));
    const progressPct = Math.round(ratio * 100);
    const targetThrust = calcTargetThrust(this.data.selectedMinutes);
    const liveThrustPct = Number((ratio * targetThrust).toFixed(1));
    const baseTop = calcBaseOrbTop(this.data.task);
    const orbTopPct = Math.max(10, Math.round(baseTop - liveThrustPct * 1.15));

    this.setData({
      remainSec,
      timeText: formatClock(remainSec),
      progressPct,
      liveThrustPct,
      orbTopPct,
    });

    if (remainSec <= 0) {
      this.finishSession(this.data.selectedMinutes);
    }
  },

  onEarlySettle() {
    const elapsedMs = this._elapsedBeforePauseMs + (this._startedAt ? Date.now() - this._startedAt : 0);
    const focusedMinutes = Math.floor(elapsedMs / 60000);
    if (focusedMinutes < 5) {
      wx.showModal({
        title: '中断推进确认',
        content: '当前推进不足 5 分钟，提前退出无法结算反重力减压，确认退出吗？',
        confirmColor: '#ff5c7c',
        success: (res) => {
          if (res.confirm) {
            this.resetToIdle();
          }
        },
      });
      return;
    }

    wx.showModal({
      title: '提前结算推力',
      content: `已专注推进 ${focusedMinutes} 分钟，是否立即注入当前产生的反重力推力？`,
      success: (res) => {
        if (res.confirm) {
          this.finishSession(focusedMinutes);
        }
      },
    });
  },

  resetToIdle() {
    this.stopTick();
    this.setKeepScreen(false);
    this._startedAt = 0;
    this._elapsedBeforePauseMs = 0;
    this._hiddenAt = 0;
    const sec = this.data.selectedMinutes * 60;
    this.setData({
      status: 'idle',
      remainSec: sec,
      timeText: formatClock(sec),
      progressPct: 0,
      liveThrustPct: 0,
      awayWarn: '',
    });
    this.syncData();
  },

  finishSession(focusedMinutes) {
    this.stopTick();
    this.setKeepScreen(false);
    this._startedAt = 0;
    this._elapsedBeforePauseMs = 0;
    this._hiddenAt = 0;

    const res = focusService.completeFocusSession({
      taskId: this._taskId,
      focusedMinutes,
      unbroken: this.data.unbroken,
    });

    if (typeof wx.vibrateShort === 'function') {
      wx.vibrateShort({ type: 'heavy' });
    }

    this.setData({
      status: 'done',
      progressPct: 100,
      resultSummary: res,
      blastAnim: true,
      blastText: `🎉 推进完成！重力 ${res.oldGravity}% → ${res.newGravity}%${res.gainedStars > 0 ? ` · +${res.gainedStars}⭐` : ''}`,
    });
    this.syncData();
  },

  onGoStudyBooster() {
    const task = this.data.task;
    const user = userService.getUserInfo();
    const targetLib = (task && task.linkedLib) || user.currentLib || 'gaokao';
    const taskId = task ? task.taskId : '';

    if (task && task.linkedLib && task.linkedLib !== user.currentLib) {
      wx.showModal({
        title: '切换词库发射推进器',
        content: `是否将激活词库切换为「${task.linkedLibName}」并背词？每背满 20 词将自动发射推进器减压！`,
        confirmText: '去背词推进',
        success: (res) => {
          if (res.confirm) {
            userService.setCurrentLib(task.linkedLib);
            this._navigatingToStudy = true;
            wx.navigateTo({ url: `/pages/study/study?lib=${targetLib}&taskId=${taskId}` });
          }
        },
      });
      return;
    }

    this._navigatingToStudy = true;
    wx.navigateTo({ url: `/pages/study/study?lib=${targetLib}&taskId=${taskId}` });
  },

  onFinishTaskNow() {
    if (!this.data.task) return;
    const res = taskService.finishTask(this.data.task.taskId);
    if (res.success) {
      wx.showToast({ title: '任务已全面释压！', icon: 'success' });
      this.syncData();
    }
  },

  onAgainFocus() {
    this.resetToIdle();
  },

  onBackCabin() {
    wx.navigateBack({
      fail: () => {
        wx.switchTab({ url: '/pages/gravity/gravity' });
      },
    });
  },
});
