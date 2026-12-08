/**
 * components/word-card
 * 单词卡片组件
 *
 * 功能：展示英文单词，支持展开释义、音节、短语
 * Props：
 * - word: object（word_en / word_zh / syllable / phrase）
 * - expanded: boolean（是否展开释义）
 * - onKnown / onUnknown: 事件回调
 *
 * 注：微信小程序自定义组件默认样式隔离，无法继承 page 级 CSS 变量（var(--*)），
 * 因此本组件 wxss 全部使用字面量，不依赖全局变量。
 */
Component({
  /**
   * 观察 word 属性变化，规范化数据，保证 word_en 一定有可渲染的值
   * （即使上游数据异常，也显示占位符而不是空白）
   */
  observers: {
    'word': function (w) {
      if (!w || typeof w !== 'object') {
        console.warn('[word-card] word prop 缺失，原始值 =', w);
        this.setData({ wordEn: '（无单词数据）', wordZh: '', syllable: '', phrases: [] });
        return;
      }
      // 诊断：打印原始 word 对象，便于确认 word_en / word_zh 是否被正确传入
      console.log('[word-card] 收到 word =', w.word_id, 'en=', JSON.stringify(w.word_en), 'zh=', JSON.stringify(w.word_zh));
      const en = (w.word_en && String(w.word_en).trim()) || '（未填写英文）';
      const zh = (w.word_zh && String(w.word_zh).trim()) || '';
      const syl = (w.syllable && String(w.syllable).trim()) || '';
      let phrases = (Array.isArray(w.phrase) ? w.phrase : []).slice(0, 2);
      // 过滤空短语
      phrases = phrases.filter((p) => p && String(p).trim());
      this.setData({
        wordEn: en,
        wordZh: zh,
        syllable: syl,
        phrases: phrases,
      });
    },
  },

  properties: {
    word: {
      type: Object,
      value: {},
    },
    expanded: {
      type: Boolean,
      value: false,
    },
    theme: {
      type: String,
      value: 'berry',
    },
  },

  data: {
    wordEn: '',
    wordZh: '',
    syllable: '',
    phrases: [],
  },

  methods: {
    onKnown() {
      this.triggerEvent('known', this.data.word);
    },
    onUnknown() {
      this.triggerEvent('unknown', this.data.word);
    },
  },
});
