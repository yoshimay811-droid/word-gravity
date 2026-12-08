/**
 * pages/study/study
 * 背词卡片页：显示英文单词，【认识】【不认识】按钮，展开释义后进入下一词
 *
 * 路由参数：lib（词库代码）
 * 支持复习模式：isReview=true 时从生词本取词
 *
 * 单激活词库 + 每日量语义：
 * - 进入前先展示「本次学习量」选择（生词 N 个 + 复习 min(3N, 生词本) 个）
 * - 预设档 10 / 20 / 30 + 自定义输入
 * - 选择后开始会话，进度分母 = N + 实际复习量
 */
const wordService = require('../../services/word.service');
const userService = require('../../services/user.service');
const wordbookService = require('../../services/wordbook.service');
const focusService = require('../../services/focus.service');
const { getLibrary, loadLibWords } = require('../../config/libraries');
const themeUtil = require('../../utils/theme');

// 预设学习量档位（最少 30，向上递增）
const PRESET_OPTIONS = [30, 50, 100];

// 动态取词库中文名（新增词库只需改 config/libraries.js）
function getLibName(code) {
  const conf = getLibrary(code);
  return conf ? conf.name : code;
}

// 会话快照存储 key 前缀（学习模式中途返回可续背）
const SESSION_KEY_PREFIX = 'word-gravity/session/';

Page({
  data: {
    themeKey: 'berry',
    themeClass: 'theme-berry',
    themeAssets: themeUtil.getThemeConfig('berry'),
    libType: 'gaokao',
    isReviewMode: false,
    // 会话状态
    sessionReady: false,      // 是否已完成「本次学习量」选择，开始背词
    currentWord: null,
    expanded: false,
    currentIndex: 0,
    totalInSession: 0,
    feedback: '',
    sessionStartTime: 0,
    sessionComplete: false,
    wordbookHint: '',
    libName: '',
    // 学习量选择
    presets: PRESET_OPTIONS,
    selectedPreset: null,    // 选中的预设值，null 表示自定义
    customInput: '',
    dailyNewCount: 30,       // 用户当前默认生词量（默认 30）
    shuffleMode: 'sequence',  // 背诵顺序：sequence 顺序 / shuffle 乱序
    preview: null,           // 选择后预览：{ newCount, reviewCount, progressDenominator, wordbookCount }
    focusTaskId: '',
    boosterCharge: 0,
    boosterPerCycle: 20,
    boosterPct: 0,
    boosterTargetTitle: '',
    boosterBlast: '',
  },

  async onLoad(options) {
    const libType = options.lib || 'gaokao';
    const isReview = options.isReview === 'true';
    const focusTaskId = (options && options.taskId) || '';
    if (focusTaskId) {
      focusService.setActiveTargetTask(focusTaskId);
    }
    const user = userService.getUserInfo();

    this.setData({
      libType,
      isReviewMode: isReview,
      focusTaskId,
      libName: getLibName(libType),
      sessionStartTime: Date.now(),
      dailyNewCount: user.dailyNewWordCount,
      selectedPreset: user.dailyNewWordCount,
      shuffleMode: user.shuffleMode,
    });

    if (isReview) {
      // 复习模式直接加载生词本（无 N 选择）
      await this.loadReviewWords();
    } else {
      // 学习模式：若有未完成的同词库会话快照，直接续背；否则展示学习量选择
      const saved = this.getSavedSession(libType);
      if (saved && saved.N && saved.doneIndex > 0 && !saved.complete) {
        // 恢复：用同一 N 重新取会话词，跳到上次进度
        this.setData({
          sessionReady: true,
          sessionNewCount: saved.N,
          dailyNewCount: saved.N,
          selectedPreset: saved.N,
        });
        await this.resumeFromIndex(saved.N, saved.doneIndex);
      } else {
        // 无快照或已完成的 → 展示学习量选择
        if (saved && saved.complete) {
          this.clearSavedSession(libType);
        }
        this.updatePreview();
      }
    }
  },

  async onShow() {
    themeUtil.applyThemeToPage(this);
    this.syncBoosterBar();
    // 仅在"尚未开始会话"时补加载（首次进来 / 从别处切回且未初始化）
    // 进行中（sessionReady=true）不刷新，避免重置用户正在背的词
    if (this.data.isReviewMode) {
      if (!this.data.sessionReady && !this.data.sessionComplete) {
        await this.loadReviewWords();
      }
    } else if (!this.data.sessionReady && !this.data.sessionComplete) {
      // 学习模式未开始 → 展示选择区（含进度 0/待选）
      this.updatePreview();
    }
  },

  onUnload() {
    if (this._blastTimer) {
      clearTimeout(this._blastTimer);
      this._blastTimer = null;
    }
  },

  syncBoosterBar() {
    const st = focusService.getFocusState();
    const target = focusService.resolveTargetTask(this.data.focusTaskId, this.data.libType);
    const pct = Math.min(100, Math.round((st.wordCharge / st.wordsPerBooster) * 100));
    this.setData({
      boosterCharge: st.wordCharge,
      boosterPerCycle: st.wordsPerBooster,
      boosterPct: pct,
      boosterTargetTitle: target ? target.title : '',
    });
  },

  /**
   * 取指定词库的学习会话快照
   * @returns {object|null} { N, doneIndex, complete } 或 null
   */
  getSavedSession(libType) {
    const key = SESSION_KEY_PREFIX + libType;
    return wx.getStorageSync(key) || null;
  },

  /**
   * 保存学习会话快照（每次背完一个词后调用）
   * @param {string} libType - 词库代码
   * @param {number} N - 本次生词量
   * @param {number} doneIndex - 已背到第几个（0-based）
   * @param {boolean} complete - 是否本轮完成
   * @param {Array} words - 本轮固定词表（用于断点续背，避免重算队列错位）
   */
  saveSession(libType, N, doneIndex, complete, words) {
    const key = SESSION_KEY_PREFIX + libType;
    const prev = this.getSavedSession(libType) || {};
    const wordRefs = Array.isArray(words)
      ? words.map((w) => ({ word_id: w.word_id, isReview: !!w.isReview }))
      : (prev.wordRefs || []);
    wx.setStorageSync(key, { N, doneIndex, complete, wordRefs });
  },

  /**
   * 清除学习会话快照
   */
  clearSavedSession(libType) {
    const key = SESSION_KEY_PREFIX + libType;
    wx.removeStorageSync(key);
  },

  /**
   * 从指定进度续背（用同一 N 取会话词，跳到 doneIndex）
   * @param {number} N
   * @param {number} startAt - 从第几个开始（0-based）
   */
  async resumeFromIndex(N, startAt) {
    const { libType } = this.data;
    const saved = this.getSavedSession(libType);
    let words = [];
    let reviewCount = 0;
    let progressDenominator = 0;

    if (saved && Array.isArray(saved.wordRefs) && saved.wordRefs.length > 0) {
      let allWords = loadLibWords(libType);
      if (allWords.length === 0) {
        await wordService.ensureWordLib(libType);
        allWords = loadLibWords(libType);
      }
      const wordMap = {};
      allWords.forEach((w) => {
        wordMap[w.word_id] = w;
      });
      words = saved.wordRefs
        .map((ref) => {
          const item = wordMap[ref.word_id];
          return item ? { ...item, isReview: !!ref.isReview } : null;
        })
        .filter(Boolean);
      reviewCount = words.filter((w) => w.isReview).length;
      progressDenominator = words.length;
    } else {
      let session = wordService.getSessionWords(libType, N);
      if (session.words.length === 0) {
        // 词库未就绪（分包异步加载中）→ 等待加载完成后重试
        await wordService.ensureWordLib(libType);
        session = wordService.getSessionWords(libType, N);
      }
      words = session.words;
      reviewCount = session.reviewCount;
      progressDenominator = session.progressDenominator;
    }

    if (words.length === 0) {
      // 词库加载失败（分包下载/数据异常）→ 提示并回选择页，不进入完成态
      wx.showToast({ title: '词库加载失败，请重试', icon: 'none' });
      this.setData({ sessionReady: false });
      return;
    }

    this._sessionWords = words.slice();
    const currentWord = this._sessionWords[startAt] ? { ...this._sessionWords[startAt] } : null;

    this.setData({
      currentWord,
      expanded: false,
      currentIndex: startAt,
      totalInSession: this._sessionWords.length,
      sessionNewCount: N,
      sessionReviewCount: reviewCount,
      sessionProgressDenominator: progressDenominator,
      sessionComplete: false,
      sessionStartTime: Date.now(),
      feedback: '',
      wordbookHint: currentWord
        ? `继续学习（已背 ${startAt} / ${this._sessionWords.length}）`
        : '',
    });

    if (!currentWord) {
      // 已全部背完
      this.setData({ sessionComplete: true, feedback: '本轮学习完成 🎉' });
      this.clearSavedSession(libType);
    }
  },

  /**
   * 更新预览（根据选中的 N 计算 复习量 与 进度分母）
   */
  updatePreview() {
    const { libType, selectedPreset, customInput } = this.data;
    const N = customInput !== '' ? parseInt(customInput, 10) : selectedPreset;
    if (!N || N < 1) {
      this.setData({ preview: null });
      return;
    }
    const preview = wordService.calcSessionBatch(libType, N);
    this.setData({ preview });
  },

  /**
   * 选择预设档
   */
  onPresetTap(e) {
    const val = Number(e.currentTarget.dataset.val);
    this.setData({ selectedPreset: val, customInput: '' });
    this.updatePreview();
  },

  /**
   * 切换背诵顺序（顺序 / 乱序）
   */
  onToggleShuffle(e) {
    const mode = e.currentTarget.dataset.mode;
    if (mode === this.data.shuffleMode) return;
    const res = userService.setShuffleMode(mode);
    if (res.success) {
      this.setData({ shuffleMode: mode });
    }
  },

  /**
   * 自定义输入
   */
  onCustomInput(e) {
    this.setData({ customInput: e.detail.value, selectedPreset: null });
    this.updatePreview();
  },

  /**
   * 确认开始学习
   */
  async onStartSession() {
    const { libType, customInput, selectedPreset } = this.data;
    const N = customInput !== '' ? parseInt(customInput, 10) : selectedPreset;
    if (!N || N < 1) {
      wx.showToast({ title: '请选择学习量', icon: 'none' });
      return;
    }
    // 保存为默认值并校验范围
    const res = userService.setDailyNewCount(N);
    if (!res.success) {
      wx.showToast({ title: res.message, icon: 'none' });
      return;
    }
    this.setData({ dailyNewCount: N });

    // 取会话词（词库未就绪时 loadStudyWords 内部会等待后重试）
    await this.loadStudyWords(N);
  },

  /**
   * 加载学习会话词（生词 N + 复习 min(3N, 生词本)）
   * @param {number} N - 生词量
   */
  async loadStudyWords(N) {
    const { libType } = this.data;
    const NNum = N || this.data.dailyNewCount || 30;
    let session = wordService.getSessionWords(libType, NNum);
    if (session.words.length === 0) {
      // 词库未就绪（分包异步加载中）→ 等待加载完成后重试
      await wordService.ensureWordLib(libType);
      session = wordService.getSessionWords(libType, NNum);
    }
    if (session.words.length === 0) {
      // 词库加载失败（分包下载/数据异常）→ 提示并停留选择页，不进入完成态
      wx.showToast({ title: '词库加载失败，请重试', icon: 'none' });
      return;
    }

    this._sessionWords = session.words.slice();

    this.setData({
      sessionReady: true,
      currentWord: this._sessionWords[0] ? { ...this._sessionWords[0] } : null,
      expanded: false,
      currentIndex: 0,
      totalInSession: session.total,
      progress: { learnedCount: 0, total: session.total },
      sessionNewCount: session.newCount,
      sessionReviewCount: session.reviewCount,
      sessionProgressDenominator: session.progressDenominator,
      feedback: '',
      wordbookHint: session.reviewCount > 0
        ? `本轮含 ${session.newCount} 个新词 + ${session.reviewCount} 个复习`
        : `本轮含 ${session.newCount} 个新词`,
      sessionStartTime: Date.now(),
    });

    // 开始新会话，清掉旧的快照（本次从头背）
    this.clearSavedSession(libType);
    // 保存本次会话起点与固定词表（doneIndex=0 表示还没背完第一个）
    this.saveSession(libType, NNum, 0, false, this._sessionWords);
  },

  /**
   * 加载复习模式单词（从生词本，无 N 选择）
   */
  async loadReviewWords() {
    const { libType } = this.data;
    // 复习映射需要完整词库数据，先确保词库就绪
    await wordService.ensureWordLib(libType);
    const { words } = wordbookService.getWordbook(libType);
    if (words.length === 0) {
      // 区分「生词本为空」与「词库加载失败」，都回选择页而非误显示完成
      const wbCount = wordbookService.getWordbookAll()[libType] || 0;
      wx.showToast({
        title: wbCount > 0 ? '词库加载失败，请重试' : '暂无生词可复习',
        icon: 'none',
      });
      this.setData({ sessionReady: false });
      return;
    }

    this._reviewWords = words.map((w) => ({
      word_id: w.word_id,
      word_en: w.word_en,
      word_zh: w.word_zh,
      syllable: w.syllable,
      phrase: w.phrase,
      lib_type: libType,
    }));

    this.setData({
      sessionReady: true,
      currentWord: this._reviewWords[0] ? { ...this._reviewWords[0] } : null,
      expanded: false,
      currentIndex: 0,
      totalInSession: this._reviewWords.length,
      progress: { learnedCount: this._reviewWords.length, total: this._reviewWords.length },
      feedback: '',
      wordbookHint: this._reviewWords.length > 0 ? `复习 ${this._reviewWords.length} 个生词` : '',
      sessionStartTime: Date.now(),
    });
  },

  /**
   * 用户点击「认识」
   */
  onKnown() {
    if (!this.data.expanded) {
      this.setData({ expanded: true, feedback: '点击「认识」确认，或「不认识」加入生词本' });
      return;
    }
    this.submitResult('known');
  },

  /**
   * 用户点击「不认识」
   */
  onUnknown() {
    if (!this.data.expanded) {
      this.setData({ expanded: true, feedback: '点击「认识」确认，或「不认识」加入生词本' });
      return;
    }
    this.submitResult('unknown');
  },

  /**
   * 提交背词结果
   * @param {string} result - 'known' | 'unknown'
   */
  submitResult(result) {
    const { currentWord, libType, isReviewMode, currentIndex, totalInSession } = this.data;
    if (!currentWord) return;

    // 计算停留时长
    const stayMs = Date.now() - this.data.sessionStartTime;

    const res = wordService.submitWordResult({
      wordId: currentWord.word_id,
      result,
      isReview: isReviewMode || currentWord.isReview,
      stayMs,
      libType,
      focusTaskId: this.data.focusTaskId,
    });

    this.syncBoosterBar();
    if (res && res.boosterResult && res.boosterResult.boosterFired) {
      const br = res.boosterResult;
      if (typeof wx.vibrateShort === 'function') {
        wx.vibrateShort({ type: 'medium' });
      }
      const msg = br.targetTask
        ? `🚀 推进器点火！「${br.targetTask.title}」重力 ${br.oldGravity}% → ${br.newGravity}% · +${br.gainedStars}⭐`
        : `🚀 推进器充能满 20 词发射成功！+${br.gainedStars}⭐`;
      if (this._blastTimer) clearTimeout(this._blastTimer);
      this.setData({ boosterBlast: msg });
      this._blastTimer = setTimeout(() => {
        this.setData({ boosterBlast: '' });
      }, 3200);
    }

    // 标记反馈
    let feedback = '';
    if (result === 'unknown' && res.addedToWordbook) {
      feedback = '已加入你的专属生词库 📖';
    } else if (result === 'known' && res.removedFromWordbook) {
      feedback = '已从你的生词中移除 ✓';
    } else if (result === 'unknown') {
      feedback = '已加入生词库 📖';
    } else {
      feedback = '已掌握 ✓';
    }

    // 进入下一词
    const nextIndex = currentIndex + 1;

    if (isReviewMode) {
      // 纯复习模式：使用本轮固定复习队列（「认识」出队，「不认识」放到队尾稍后重现，避免死循环）
      if (!Array.isArray(this._reviewWords)) {
        const remaining = wordbookService.getWordbook(libType);
        this._reviewWords = remaining.words.map((w) => ({
          word_id: w.word_id,
          word_en: w.word_en,
          word_zh: w.word_zh,
          syllable: w.syllable,
          phrase: w.phrase,
          lib_type: libType,
        }));
      }

      if (result === 'known') {
        this._reviewWords.shift();
      } else if (this._reviewWords.length > 1) {
        this._reviewWords.push(this._reviewWords.shift());
      } else if (this._reviewWords.length === 1) {
        feedback = '已保留在生词本，再记一次 📖';
      }

      if (this._reviewWords.length > 0) {
        const nextIdx = Math.max(0, totalInSession - this._reviewWords.length);
        this.setData({
          currentWord: { ...this._reviewWords[0] },
          expanded: false,
          feedback,
          currentIndex: nextIdx,
          sessionStartTime: Date.now(),
        });
      } else {
        this.setData({
          currentWord: null,
          expanded: false,
          sessionComplete: true,
          feedback: '生词复习完成 🎉',
          wordbookHint: '',
          sessionStartTime: Date.now(),
          currentIndex: 0,
          totalInSession: 0,
        });
      }
    } else {
      // 混合会话（生词 + 复习）：从本轮固定词表直接取下一词，避免重算队列导致跳词
      const N = this.data.sessionNewCount || this.data.dailyNewCount || 30;
      const words = Array.isArray(this._sessionWords) ? this._sessionWords : [];
      if (nextIndex >= totalInSession || totalInSession === 0 || nextIndex >= words.length) {
        // 本轮完成
        this.setData({
          currentWord: null,
          expanded: false,
          sessionComplete: true,
          feedback: '本轮学习完成 🎉',
          wordbookHint: '',
          sessionStartTime: Date.now(),
          currentIndex: 0,
        });
        // 完成 → 清除快照，下次进来重新选择
        this.clearSavedSession(libType);
      } else {
        const nextWord = words[nextIndex] ? { ...words[nextIndex] } : null;
        if (nextWord) {
          this.setData({
            currentWord: nextWord,
            expanded: false,
            feedback,
            currentIndex: nextIndex,
            sessionStartTime: Date.now(),
          });
          // 保存快照：已背 nextIndex 个，下次进来从 nextIndex 续背
          this.saveSession(libType, N, nextIndex, false, words);
        } else {
          this.setData({
            currentWord: null,
            expanded: false,
            sessionComplete: true,
            feedback: '本轮学习完成 🎉',
            wordbookHint: '',
            sessionStartTime: Date.now(),
            currentIndex: 0,
          });
          this.clearSavedSession(libType);
        }
      }
    }
  },

  /**
   * 开始新一轮学习（清除当前会话快照，重新选择）
   */
  async startNewSession() {
    this.clearSavedSession(this.data.libType);
    this.setData({ sessionComplete: false, sessionReady: false });
    if (this.data.isReviewMode) {
      await this.loadReviewWords();
    } else {
      // 重新展示学习量选择
      this.updatePreview();
    }
  },

  /**
   * 返回（学习模式下保留快照，下次进来续背；复习模式无快照）
   */
  onBack() {
    // 学习模式下不回退快照（留待下次续背），直接返回
    wx.navigateBack({
      fail: () => {
        wx.switchTab({ url: '/pages/index/index' });
      },
    });
  },
});
