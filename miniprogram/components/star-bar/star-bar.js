/**
 * components/star-bar
 * 星星与连续天数展示条
 *
 * Props：
 * - starCount: number（星星总数，支持 0.5 步进）
 * - continueDays: number（连续打卡天数）
 * - showTips: boolean（是否显示断签提示）
 */
Component({
  properties: {
    starCount: {
      type: Number,
      value: 0,
    },
    continueDays: {
      type: Number,
      value: 0,
    },
    showTips: {
      type: Boolean,
      value: false,
    },
    theme: {
      type: String,
      value: 'berry',
    },
  },

  data: {
    fullStars: 0,
    halfStar: false,
    emptyStars: 0,
  },

  observers: {
    'starCount': function (starCount) {
      const total = Number(starCount) || 0;
      const capped = Math.min(5, Math.max(0, total));
      const fullStars = Math.floor(capped);
      const halfStar = capped < 5 && (capped % 1 >= 0.5);
      const emptyStars = Math.max(0, 5 - fullStars - (halfStar ? 1 : 0));
      this.setData({
        fullStars,
        halfStar,
        emptyStars,
      });
    },
  },
});
