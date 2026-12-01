/**
 * pages/reading/reading
 * 趁热打铁：取当日已学词，请求后端 AI 生成短文 + 4 道四选一选择题，现场作答与判分。
 */
const readingService = require('../../services/reading.service');

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

Page({
  data: {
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
    } catch (err) {
      this.setData({ loading: false, loadError: err.message || '生成失败，请确认后端已启动' });
    }
  },

  /**
   * 选择某题选项（提交前可改选）
   */
  onSelectOption(e) {
    if (this.data.submitted) return;
    const { qIndex, optIndex } = e.currentTarget.dataset;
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
    this.init();
  },
});
