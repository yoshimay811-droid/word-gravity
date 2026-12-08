/**
 * components/progress-bar
 * 词库学习进度条组件
 *
 * Props：
 * - label: string（标签，如词库名称）
 * - current: number（当前进度）
 * - total: number（总数量）
 * - showPercent: boolean（是否显示百分比）
 */
Component({
  properties: {
    label: {
      type: String,
      value: '',
    },
    current: {
      type: Number,
      value: 0,
    },
    total: {
      type: null, // 数字或字符串（如 "待选"）
      value: 1,
    },
    showPercent: {
      type: Boolean,
      value: true,
    },
    theme: {
      type: String,
      value: 'berry',
    },
  },

  data: {
    progress: 0,
    percentText: '0%',
    totalText: '',
  },

  observers: {
    'current, total': function (current, total) {
      // total 可能是字符串（如"待选"），此时不计算百分比，进度条置 0
      if (typeof total !== 'number') {
        this.setData({
          progress: 0,
          percentText: '0%',
          totalText: String(total),
        });
        return;
      }
      const pct = total > 0 ? Math.round((current / total) * 100) : 0;
      this.setData({
        progress: Math.min(100, Math.max(0, pct)),
        percentText: `${Math.min(100, Math.max(0, pct))}%`,
        totalText: String(total),
      });
    },
  },
});
