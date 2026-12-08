/**
 * components/checkin-calendar
 * 打卡日历组件
 *
 * Props：
 * - year: number（年份）
 * - month: number（月份 1-12）
 * - checkedDates: string[]（已打卡日期数组 YYYY-MM-DD）
 * - continueDays: number（连续打卡天数）
 */
const { buildCalendarGrid } = require('../../utils/format');

Component({
  properties: {
    year: {
      type: Number,
      value: new Date().getFullYear(),
    },
    month: {
      type: Number,
      value: new Date().getMonth() + 1,
    },
    checkedDates: {
      type: Array,
      value: [],
    },
    continueDays: {
      type: Number,
      value: 0,
    },
    theme: {
      type: String,
      value: 'berry',
    },
  },

  data: {
    grid: [],
    weekLabels: ['日', '一', '二', '三', '四', '五', '六'],
    monthLabel: '',
  },

  observers: {
    'year, month, checkedDates': function (year, month, checkedDates) {
      const grid = buildCalendarGrid(year, month, checkedDates || []);
      const monthLabel = `${year}年${month}月`;
      this.setData({ grid, monthLabel });
    },
  },

  methods: {
    onPrevMonth() {
      let { year, month } = this.data;
      month--;
      if (month < 1) { month = 12; year--; }
      this.triggerEvent('change', { year, month });
    },
    onNextMonth() {
      let { year, month } = this.data;
      month++;
      if (month > 12) { month = 1; year++; }
      this.triggerEvent('change', { year, month });
    },
  },
});
