/**
 * pages/reading/reading
 * 趁热打铁：取当日已学词，请求后端 AI 生成短文 + 4 道四选一选择题，现场作答与判分。
 */
const readingService = require('../../services/reading.service');
const themeUtil = require('../../utils/theme');

const _initTheme = themeUtil.getThemeConfig();

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

Page({
  data: {
    themeKey: _initTheme.key,
    themeClass: _initTheme.className,
    themeAssets: _initTheme,
    loading: true,
    loadError: '',
    source: '',
    title: '',
    passage: '',
    focusWords: [],
    questions: [],
    submitted: false,
    score: 0,
    todayCount: 0,
    optionLetters: OPTION_LETTERS,
  },

  onLoad() {
    this.init();
  },

  onShow() {
    themeUtil.applyThemeToPage(this);
  },

  /**
   * 拉取当日词并请求后端生成阅读材料
   */
  async init() {
    this.setData({ loading: true, loadError: '', submitted: false, score: 0 });
    try {
      const { words, libName } = await readingService.getTodayWords();
      const result = await readingService.fetchReading(words, libName);
      const questions = (result.questions || []).map((q) => ({
        ...q,
        selected: null,
        judged: false,
        correct: false,
      }));
      this.setData({
        loading: false,
        source: result.source || '',
        title: result.title || 'Daily Reading',
        passage: result.passage || '',
        focusWords: result.focusWords || [],
        questions,
        todayCount: words.length,
      });
      // 后端没连上或 AI 降级时明确区分提示
      if (result.source === 'fallback') {
        wx.showToast({ title: 'AI 响应超时，已切换本地样例', icon: 'none', duration: 2500 });
      } else if (result.source !== 'agnes') {
        wx.showToast({ title: '未连接后端，已用内置文章', icon: 'none', duration: 2500 });
      }
    } catch (err) {
      this.setData({ loading: false, loadError: err.message || '生成失败，请确认后端已启动' });
    }
  },

  /**
   * 选择某题选项（提交前可改选）
   */
  onSelectOption(e) {
    if (this.data.submitted) return;
    const qIndex = Number(e.currentTarget.dataset.qIndex);
    const optIndex = Number(e.currentTarget.dataset.optIndex);
    const questions = this.data.questions;
    questions[qIndex].selected = optIndex;
    this.setData({ questions });
  },

  /**
   * 提交作答并判分
   */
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

  /**
   * 重新生成一篇
   */
  onRegenerate() {
    if (this.data.loading) return;
    this.init();
  },
});
