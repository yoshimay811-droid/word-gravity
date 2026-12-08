/**
 * pages/exercise/exercise
 * 通用练习页：语义选词 / 语法变形 / 拼写辨析（type 路由参数区分）。
 */
const readingService = require('../../services/reading.service');
const practiceService = require('../../services/practice.service');
const themeUtil = require('../../utils/theme');

const _initTheme = themeUtil.getThemeConfig();

const TYPE_META = {
  semantic: { title: '语义练习 · 语境选词', icon: '🧩', iconImg: '/assets/icons/ex-semantic.png' },
  grammar: { title: '语法练习 · 词形与介词', icon: '🔧', iconImg: '/assets/icons/ex-grammar.png' },
  spelling: { title: '拼写辨析 · 形近拼写', icon: '✍️', iconImg: '/assets/icons/ex-spelling.png' },
};

const KIND_LABEL = {
  context: '语境选词',
  form: '词形变化',
  prep: '介词填空',
  pos: '词性辨认',
  spell: '拼写',
};

Page({
  data: {
    themeKey: _initTheme.key,
    themeClass: _initTheme.className,
    themeAssets: _initTheme,
    type: 'semantic',
    meta: TYPE_META.semantic,
    loading: true,
    loadError: '',
    source: '',
    title: '',
    focusWords: [],
    questions: [],
    submitted: false,
    score: 0,
    todayCount: 0,
    optionLetters: ['A', 'B', 'C', 'D'],
    showKindTag: false,
  },

  onLoad(options) {
    const type = TYPE_META[options.type] ? options.type : 'semantic';
    this.setData({
      type,
      meta: TYPE_META[type],
      showKindTag: type === 'grammar',
    });
    this.init();
  },

  onShow() {
    themeUtil.applyThemeToPage(this);
  },

  async init() {
    this.setData({ loading: true, loadError: '', submitted: false, score: 0 });
    try {
      const { words, libName } = await readingService.getTodayWords();
      const result = await practiceService.fetchExercise(this.data.type, words, libName);
      const questions = (result.questions || []).map((q) => ({
        ...q,
        kindLabel: KIND_LABEL[q.kind] || '',
        selected: null,
        judged: false,
        correct: false,
      }));
      this.setData({
        loading: false,
        source: result.source || '',
        title: result.title || this.data.meta.title,
        focusWords: result.focusWords || [],
        questions,
        todayCount: words.length,
      });
      // 后端没连上或 AI 降级时明确区分提示
      if (result.source === 'fallback') {
        wx.showToast({ title: 'AI 响应超时，已切换本地样例', icon: 'none', duration: 2500 });
      } else if (result.source !== 'agnes') {
        wx.showToast({ title: '未连接后端，已用离线题库', icon: 'none', duration: 2500 });
      }
    } catch (err) {
      this.setData({ loading: false, loadError: err.message || '生成失败，请确认后端已启动' });
    }
  },

  onSelectOption(e) {
    if (this.data.submitted) return;
    const qIndex = Number(e.currentTarget.dataset.qIndex);
    const optIndex = Number(e.currentTarget.dataset.optIndex);
    const questions = this.data.questions;
    questions[qIndex].selected = optIndex;
    this.setData({ questions });
  },

  onSubmit() {
    const questions = this.data.questions;
    const unanswered = questions.some((q) => q.selected === null || q.selected === undefined);
    if (unanswered) {
      wx.showToast({ title: '还有题目未作答', icon: 'none' });
      return;
    }
    let score = 0;
    const judged = questions.map((q) => {
      const correct = q.selected === q.answer;
      if (correct) score += 1;
      return { ...q, judged: true, correct };
    });
    this.setData({ questions: judged, submitted: true, score });
  },

  onRegenerate() {
    if (this.data.loading) return;
    this.init();
  },
});
