/**
 * pages/gravity/gravity
 * 深空任务重力舱：全局 G 值仪表盘、2D 重力视界球体、分级警戒列表、词库联动与释压动效
 */
const taskService = require('../../services/task.service');
const userService = require('../../services/user.service');
const focusService = require('../../services/focus.service');
const { calcGravity, getTodayStr } = require('../../utils/gravity');
const { getLibraries } = require('../../config/libraries');
const themeUtil = require('../../utils/theme');

const MS_PER_DAY = 1000 * 60 * 60 * 24;

function buildQuickDates() {
  const presets = [
    { label: '今天', offset: 0 },
    { label: '明天', offset: 1 },
    { label: '3天后', offset: 3 },
    { label: '7天后', offset: 7 },
    { label: '30天后', offset: 30 },
  ];
  const now = Date.now();
  return presets.map((p) => ({
    label: p.label,
    date: getTodayStr(now + p.offset * MS_PER_DAY),
  }));
}

function defaultForm() {
  return {
    title: '',
    enddate: '',
    taskType: taskService.TASK_TYPES[0],
    weight: 'normal',
    linkedLib: '',
  };
}

Page({
  data: {
    themeKey: 'berry',
    themeClass: 'theme-berry',
    themeAssets: themeUtil.getThemeConfig('berry'),
    activeTasks: [],
    criticalTasks: [],
    normalTasks: [],
    finishedTasks: [],
    orbitBalls: [],
    telemetry: {
      activeCount: 0,
      finishedCount: 0,
      overdueCount: 0,
      criticalCount: 0,
      maxGravity: 0,
      totalG: 0,
      totalGText: '0.0',
      cabinLevel: 'calm',
      levelLabel: '0G 微重力',
      levelSub: '舱内静默，暂无截止压力',
      gaugePercent: 0,
      nearestTask: null,
    },
    showFinished: false,
    filterMode: 'all',
    highlightedId: '',
    releasingId: '',
    releaseBanner: '',
    showAddModal: false,
    editingTaskId: '',
    submitting: false,
    newTask: defaultForm(),
    titleLen: 0,
    quickDates: buildQuickDates(),
    taskTypes: taskService.TASK_TYPES,
    weightLevels: taskService.WEIGHT_LEVELS,
    libOptions: [{ code: '', name: '不关联词库', emoji: '—', icon: '' }].concat(
      getLibraries().map((l) => ({ code: l.code, name: l.name, emoji: l.emoji, icon: l.icon }))
    ),
    previewGravity: null,
  },

  onShow() {
    themeUtil.applyThemeToPage(this);
    this.refresh();
    this.startTicker();
    const evt = focusService.consumePendingThrusterEvent();
    if (evt) {
      if (this._bannerTimer) clearTimeout(this._bannerTimer);
      this.setData({
        releaseBanner: `🚀 推进器生效！「${evt.title}」重力 -${evt.actualDelta}%（当前 ${evt.newGravity}%）`,
      });
      this._bannerTimer = setTimeout(() => {
        this.setData({ releaseBanner: '' });
      }, 3000);
    }
    if (!this._vibratedThisVisit && this.data.telemetry.cabinLevel === 'overload') {
      this._vibratedThisVisit = true;
      if (typeof wx.vibrateShort === 'function') {
        wx.vibrateShort({ type: 'heavy' });
      }
    }
  },

  onHide() {
    this.clearTimers();
    this._vibratedThisVisit = false;
  },

  onUnload() {
    this.clearTimers();
  },

  startTicker() {
    if (this._timer) clearInterval(this._timer);
    this._timer = setInterval(() => {
      this.refresh();
    }, 30000);
  },

  clearTimers() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
    if (this._releaseTimer) {
      clearTimeout(this._releaseTimer);
      this._releaseTimer = null;
    }
    if (this._highlightTimer) {
      clearTimeout(this._highlightTimer);
      this._highlightTimer = null;
    }
    if (this._bannerTimer) {
      clearTimeout(this._bannerTimer);
      this._bannerTimer = null;
    }
  },

  refresh() {
    const overview = taskService.getCabinOverview();
    this.setData({
      activeTasks: overview.activeTasks,
      criticalTasks: overview.criticalTasks,
      normalTasks: overview.normalTasks,
      finishedTasks: overview.finishedTasks,
      telemetry: overview.telemetry,
      orbitBalls: overview.orbitBalls,
    });
  },

  noop() {},

  onFilterTap(e) {
    const mode = e.currentTarget.dataset.mode;
    if (!mode || mode === this.data.filterMode) return;
    this.setData({ filterMode: mode });
  },

  onToggleFinished() {
    this.setData({ showFinished: !this.data.showFinished });
  },

  onOrbTap(e) {
    const taskId = e.currentTarget.dataset.id;
    if (!taskId) return;
    if (typeof wx.vibrateShort === 'function') {
      wx.vibrateShort({ type: 'light' });
    }

    // 若当前仅看高危而点击了普通球体，切回全部以便滚动定位
    const isNormal = this.data.normalTasks.some((t) => t.taskId === taskId);
    if (isNormal && this.data.filterMode === 'critical') {
      this.setData({ filterMode: 'all' });
    }

    if (this._highlightTimer) clearTimeout(this._highlightTimer);
    this.setData({ highlightedId: taskId });

    wx.pageScrollTo({
      selector: `#card-${taskId}`,
      duration: 300,
    });

    this._highlightTimer = setTimeout(() => {
      this.setData({ highlightedId: '' });
    }, 1600);
  },

  updatePreviewGravity(nextTask) {
    const target = nextTask || this.data.newTask;
    if (!target.enddate) {
      this.setData({ previewGravity: null });
      return;
    }
    const calc = calcGravity({
      enddate: target.enddate,
      create_time: Date.now(),
      is_finish: false,
      weight: target.weight || 'normal',
    });
    this.setData({
      previewGravity: {
        gravity: calc.gravity,
        gForce: calc.gForce,
        tier: calc.tier,
        countdownText: calc.countdownText,
      },
    });
  },

  onShowAdd() {
    const form = defaultForm();
    this._draftTitle = '';
    this.setData({
      showAddModal: true,
      editingTaskId: '',
      submitting: false,
      newTask: form,
      titleLen: 0,
      quickDates: buildQuickDates(),
      previewGravity: null,
    });
  },

  onEditTask(e) {
    const task = e.detail;
    if (!task || !task.taskId) return;
    const form = {
      title: task.title || '',
      enddate: task.enddate || '',
      taskType: task.taskType || taskService.TASK_TYPES[0],
      weight: task.weight || 'normal',
      linkedLib: task.linkedLib || '',
    };
    this._draftTitle = form.title;
    this.setData({
      showAddModal: true,
      editingTaskId: task.taskId,
      submitting: false,
      newTask: form,
      titleLen: form.title.length,
      quickDates: buildQuickDates(),
    });
    this.updatePreviewGravity(form);
  },

  onHideAdd() {
    this._draftTitle = '';
    this.setData({
      showAddModal: false,
      editingTaskId: '',
      submitting: false,
      newTask: defaultForm(),
      titleLen: 0,
      previewGravity: null,
    });
  },

  onTitleInput(e) {
    const val = e.detail.value || '';
    this._draftTitle = val;
    this.setData({ titleLen: val.length });
  },

  onTitleBlur(e) {
    const val = e.detail.value || '';
    this._draftTitle = val;
    this.setData({
      'newTask.title': val,
      titleLen: val.length,
    });
  },

  onQuickDateTap(e) {
    const date = e.currentTarget.dataset.date;
    if (!date) return;
    const next = { ...this.data.newTask, enddate: date };
    this.setData({ 'newTask.enddate': date });
    this.updatePreviewGravity(next);
  },

  onDateChange(e) {
    const date = e.detail.value;
    const next = { ...this.data.newTask, enddate: date };
    this.setData({ 'newTask.enddate': date });
    this.updatePreviewGravity(next);
  },

  onTypeTap(e) {
    const type = e.currentTarget.dataset.type;
    if (!type) return;
    this.setData({ 'newTask.taskType': type });
  },

  onWeightTap(e) {
    const weight = e.currentTarget.dataset.weight;
    if (!weight) return;
    const next = { ...this.data.newTask, weight };
    this.setData({ 'newTask.weight': weight });
    this.updatePreviewGravity(next);
  },

  onLibTap(e) {
    const code = e.currentTarget.dataset.code;
    this.setData({ 'newTask.linkedLib': code === undefined ? '' : code });
  },

  onConfirmAdd() {
    if (this.data.submitting) return;
    const title = this._draftTitle !== undefined ? this._draftTitle : this.data.newTask.title;
    const { enddate, taskType, weight, linkedLib } = this.data.newTask;

    if (!title || !title.trim()) {
      wx.showToast({ title: '请输入任务标题', icon: 'none' });
      return;
    }
    if (!enddate) {
      wx.showToast({ title: '请选择截止日期', icon: 'none' });
      return;
    }

    this.setData({ submitting: true });

    const payload = { title, enddate, taskType, weight, linkedLib };
    const res = this.data.editingTaskId
      ? taskService.updateTask(this.data.editingTaskId, payload)
      : taskService.createTask(payload);

    if (res.success) {
      if (typeof wx.vibrateShort === 'function') {
        wx.vibrateShort({ type: 'light' });
      }
      this._draftTitle = '';
      this.setData({
        showAddModal: false,
        editingTaskId: '',
        submitting: false,
        newTask: defaultForm(),
        titleLen: 0,
        previewGravity: null,
      });
      this.refresh();
      wx.showToast({ title: res.message, icon: 'success' });
    } else {
      this.setData({ submitting: false });
      wx.showToast({ title: res.message, icon: 'none' });
    }
  },

  onFinishTask(e) {
    const task = e.detail;
    if (!task || !task.taskId || this.data.releasingId) return;

    if (typeof wx.vibrateShort === 'function') {
      wx.vibrateShort({ type: 'medium' });
    }
    this.setData({ releasingId: task.taskId });

    this._releaseTimer = setTimeout(() => {
      const res = taskService.finishTask(task.taskId);
      this.setData({ releasingId: '' });
      this.refresh();
      if (res.success) {
        const banner = `✨ 已释压 -${res.droppedGravity}% · 当前舱压 ${this.data.telemetry.totalGText}G`;
        if (this._bannerTimer) clearTimeout(this._bannerTimer);
        this.setData({ releaseBanner: banner });
        this._bannerTimer = setTimeout(() => {
          this.setData({ releaseBanner: '' });
        }, 2500);
      }
    }, 360);
  },

  onReopenTask(e) {
    const task = e.detail;
    if (!task || !task.taskId) return;
    const res = taskService.reopenTask(task.taskId);
    if (res.success) {
      this.refresh();
      wx.showToast({ title: '已重新投入轨道', icon: 'none' });
    }
  },

  onDeleteTask(e) {
    const task = e.detail;
    if (!task || !task.taskId) return;
    wx.showModal({
      title: '确认移除任务',
      content: `确定要将「${task.title}」移出重力舱吗？`,
      confirmColor: '#ef4444',
      success: (modalRes) => {
        if (modalRes.confirm) {
          taskService.deleteTask(task.taskId);
          this.refresh();
          wx.showToast({ title: '已移出重力舱', icon: 'none' });
        }
      },
    });
  },

  onFocusTask(e) {
    const task = e.detail;
    if (!task || !task.taskId) return;
    wx.navigateTo({ url: `/pages/focus/focus?taskId=${task.taskId}` });
  },

  onFocusNearest() {
    const nearest = this.data.telemetry.nearestTask;
    if (!nearest || !nearest.taskId) return;
    wx.navigateTo({ url: `/pages/focus/focus?taskId=${nearest.taskId}` });
  },

  onStudyLinkedLib(e) {
    const task = e.detail;
    if (!task || !task.linkedLib) return;

    const user = userService.getUserInfo();
    if (user.currentLib === task.linkedLib) {
      wx.navigateTo({ url: `/pages/study/study?lib=${task.linkedLib}` });
      return;
    }

    wx.showModal({
      title: '切换激活词库',
      content: `背词进度仅对当前激活词库生效。是否将词库切换为「${task.linkedLibName}」并开始刷词减压？（原词库进度会保留）`,
      confirmText: '切换并刷词',
      confirmColor: '#1a7a6b',
      success: (res) => {
        if (res.confirm) {
          const switchRes = userService.setCurrentLib(task.linkedLib);
          if (switchRes.success) {
            wx.navigateTo({ url: `/pages/study/study?lib=${task.linkedLib}` });
          }
        }
      },
    });
  },
});
