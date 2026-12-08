/**
 * components/task-card
 * 深空重力舱任务卡片组件
 *
 * Props:
 * - task: object (taskId / title / enddate / taskType / weight / weightBadge / gravity / gForce / tier / countdownText / linkedLib ...)
 * - highlighted: boolean (从顶部重力球定位跳转时短暂高亮)
 * - releasing: boolean (完成释压时的失重弹射动画)
 */
Component({
  properties: {
    task: {
      type: Object,
      value: {},
    },
    highlighted: {
      type: Boolean,
      value: false,
    },
    releasing: {
      type: Boolean,
      value: false,
    },
    theme: {
      type: String,
      value: 'berry',
    },
  },

  data: {
    tierClass: 'tier-low',
    statusClass: 'status-normal',
    statusText: '进行中',
    progressWidth: '0%',
    isCritical: false,
    showWeightBadge: false,
  },

  observers: {
    'task.gravity, task.status, task.remainDays, task.isFinish, task.tier, task.weight': function (
      gravity,
      status,
      remainDays,
      isFinish,
      tier,
      weight
    ) {
      let resolvedTier = tier || 'low';
      let statusClass = 'status-normal';
      let statusText = '进行中';
      let progressWidth = `${Math.min(100, Math.max(0, Number(gravity) || 0))}%`;

      if (isFinish) {
        resolvedTier = 'done';
        statusClass = 'status-done';
        statusText = '已释压';
        progressWidth = '0%';
      } else if (status === '已逾期' || resolvedTier === 'overdue') {
        resolvedTier = 'overdue';
        statusClass = 'status-overdue';
        statusText = '已逾期';
        progressWidth = '100%';
      } else if (status === '已到期') {
        resolvedTier = 'critical';
        statusClass = 'status-due';
        statusText = '今天到期';
        progressWidth = '100%';
      } else if (resolvedTier === 'critical' || gravity >= 80) {
        resolvedTier = 'critical';
        statusClass = 'status-critical';
        statusText = '临界警戒';
      } else if (resolvedTier === 'high' || gravity >= 55) {
        resolvedTier = 'high';
        statusClass = 'status-high';
        statusText = '高压逼近';
      } else if (resolvedTier === 'medium' || gravity >= 30) {
        resolvedTier = 'medium';
        statusClass = 'status-medium';
        statusText = '重力爬升';
      }

      this.setData({
        tierClass: `tier-${resolvedTier}`,
        statusClass,
        statusText,
        progressWidth,
        isCritical: !isFinish && (resolvedTier === 'overdue' || resolvedTier === 'critical'),
        showWeightBadge: !!weight && weight !== 'normal',
      });
    },
  },

  methods: {
    onFinish() {
      this.triggerEvent('finish', this.data.task);
    },
    onEdit() {
      this.triggerEvent('edit', this.data.task);
    },
    onDelete() {
      this.triggerEvent('delete', this.data.task);
    },
    onReopen() {
      this.triggerEvent('reopen', this.data.task);
    },
    onStudy() {
      this.triggerEvent('study', this.data.task);
    },
    onFocus() {
      this.triggerEvent('focus', this.data.task);
    },
  },
});
