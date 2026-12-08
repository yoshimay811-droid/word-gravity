/**
 * components/mascot-avatar
 * 分层穿戴 + 重力状态动效吉祥物组件
 *
 * Props:
 * - theme: 'berry' | 'mint'
 * - mood: 'chill' | 'squashed' | 'cheer' | 'bounce'
 * - gear: { helmet, cape, goggles }
 * - size: 'sm' | 'md' | 'lg'
 * - level: number
 */
const themeUtil = require('../../utils/theme');

Component({
  properties: {
    theme: {
      type: String,
      value: 'berry',
    },
    mood: {
      type: String,
      value: 'chill',
    },
    gear: {
      type: Object,
      value: {},
    },
    size: {
      type: String,
      value: 'md',
    },
    level: {
      type: Number,
      value: 1,
    },
  },

  data: {
    bodySrc: '/assets/mascots/mascot-milktea.png',
  },

  observers: {
    'theme, mood': function (theme, mood) {
      const cfg = themeUtil.getThemeConfig(theme);
      let bodySrc = cfg.mascots.milktea;
      if (mood === 'squashed') {
        bodySrc = cfg.mascots.squashed;
      } else if (mood === 'cheer') {
        bodySrc = cfg.mascots.cheer;
      }
      this.setData({ bodySrc });
    },
  },
});
