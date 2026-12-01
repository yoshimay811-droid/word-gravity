/**
 * pages/gravity/gravity
 * 任务重力舱：任务列表（渐变卡片 + 重力百分比 + 剩余天数）
 * 新增任务弹窗（标题 + enddate）、标记完成、逾期红色提示
 */
const taskService = require('../../services/task.service');

Page({
  data: {
    tasks: [],
    showAddModal: false,
    newTask: {
      title: '',
      enddate: '',
      taskType: '',
    },
    taskTypes: taskService.TASK_TYPES,
    selectedType: taskService.TASK_TYPES[0],
  },

  onShow() {
    this.refresh();
  },

  /**
   * 刷新任务列表
   */
  refresh() {
    const { tasks } = taskService.getTasks();
    this.setData({ tasks });
  },

  /**
   * 打开新增任务弹窗
   */
  onShowAdd() {
    this.setData({ showAddModal: true });
  },

  /**
   * 关闭新增任务弹窗
   */
  onHideAdd() {
    this.setData({ showAddModal: false });
  },

  /**
   * 输入任务标题
   * 说明：不在 input 的 value 上绑 newTask.title（避免每次 setData 重渲染打断输入），
   * 只在 blur 时把输入值落到 newTask.title，输入过程中本地保留。
   */
  onTitleBlur(e) {
    this.setData({ 'newTask.title': e.detail.value });
  },

  /**
   * 输入截止日期
   */
  onDateChange(e) {
    this.setData({ 'newTask.enddate': e.detail.value });
  },

  /**
   * 选择任务类型
   * 注意：picker selector 的 e.detail.value 是下标数字（0/1/2…），
   * 必须按下标取中文名，不能直接存数字（否则卡片会显示成 0/1/2）。
   */
  onTypeChange(e) {
    const idx = Number(e.detail.value);
    const type = this.data.taskTypes[idx] || '';
    this.setData({ selectedType: type });
  },

  /**
   * 确认新增任务
   */
  onConfirmAdd() {
    const { title, enddate } = this.data.newTask;
    if (!title.trim()) {
      wx.showToast({ title: '请输入任务标题', icon: 'none' });
      return;
    }
    if (!enddate) {
      wx.showToast({ title: '请选择截止日期', icon: 'none' });
      return;
    }

    const res = taskService.createTask({
      title,
      enddate,
      taskType: this.data.selectedType,
    });

    if (res.success) {
      wx.showToast({ title: '任务创建成功', icon: 'success' });
      this.setData({
        showAddModal: false,
        newTask: { title: '', enddate: '', taskType: '' },
      });
      this.refresh();
    } else {
      wx.showToast({ title: res.message, icon: 'none' });
    }
  },

  /**
   * 标记任务完成
   */
  onFinishTask(e) {
    const task = e.detail;
    taskService.finishTask(task.taskId);
    this.refresh();
    wx.showToast({ title: '任务已完成 🎉', icon: 'success' });
  },

  /**
   * 删除任务
   */
  onDeleteTask(e) {
    const task = e.detail;
    taskService.deleteTask(task.taskId);
    this.refresh();
    wx.showToast({ title: '任务已删除', icon: 'none' });
  },
});
