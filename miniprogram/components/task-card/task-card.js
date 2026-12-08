/**
 * components/task-card
 * 任务重力卡片组件
 *
 * 功能：展示单个任务的重力值、渐变色、剩余天数、状态
 * Props：
 * - task: object（taskId / title / enddate / taskType / gravity / remainDays / status / isFinish）
 * - onFinish: 事件回调（标记完成）
 * - onDelete: 事件回调（删除任务）
 */
Component({
  properties: {
    task: {
      type: Object,
      value: {},
    },
  },

  data: {
    gradientClass: '',
    statusClass: '',
    progressWidth: '0%',
    remainText: '',
    statusText: '进行中',
  },

  observers: {
    'task.gravity, task.status, task.remainDays, task.isFinish': function (gravity, status, remainDays, isFinish) {
      let gradientClass = '';
      let statusClass = '';
      let progressWidth = '0%';
      let remainText = '';
      let statusText = '进行中';

      if (isFinish) {
        gradientClass = 'task-finished';
        statusClass = 'status-finished';
        progressWidth = '100%';
        remainText = '已完成';
        statusText = '已完成';
      } else if (status === '已逾期') {
        gradientClass = 'task-overdue';
        statusClass = 'status-overdue';
        progressWidth = '100%';
        remainText = '已逾期';
        statusText = '已逾期';
      } else if (status === '已到期') {
        gradientClass = 'task-due';
        statusClass = 'status-due';
        progressWidth = '100%';
        remainText = '今天到期';
        statusText = '今天到期';
      } else if (gravity >= 80) {
        gradientClass = 'task-high';
        statusClass = 'status-active';
        progressWidth = `${gravity}%`;
        remainText = `剩余 ${remainDays} 天`;
      } else if (gravity >= 50) {
        gradientClass = 'task-medium';
        statusClass = 'status-active';
        progressWidth = `${gravity}%`;
        remainText = `剩余 ${remainDays} 天`;
      } else {
        gradientClass = 'task-low';
        statusClass = 'status-active';
        progressWidth = `${gravity}%`;
        remainText = `剩余 ${remainDays} 天`;
      }

      this.setData({ gradientClass, statusClass, progressWidth, remainText, statusText });
    },
  },

  methods: {
    onFinish() {
      this.triggerEvent('finish', this.data.task);
    },
    onDelete() {
      this.triggerEvent('delete', this.data.task);
    },
  },
});
