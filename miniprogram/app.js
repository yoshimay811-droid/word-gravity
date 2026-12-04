/**
 * app.js
 * word-gravity（单词器 + 任务重力舱）
 * 全局应用入口
 *
 * 初始化流程：
 * 1. 初始化用户（user.service.js）
 * 2. 加载 mock 词库数据到本地存储（如未加载）
 * 3. 全局状态注入
 */

const userService = require('./services/user.service');
const storage = require('./utils/storage');

App({
  /**
   * 全局数据
   */
  globalData: {
    userId: '',
    currentLib: 'gaokao',
  },

  /**
   * 生命周期函数 - 小程序初始化
   */
  onLaunch() {
    // 初始化用户（首次启动时创建用户记录）
    const { userId } = userService.initUser();
    this.globalData.userId = userId;

    // 加载词库数据到本地存储（如未加载）
    this.loadWordsToStorage();
  },

  /**
   * 初始化词库表结构（模拟后端数据库）
   * - 6 套完整词库全部为分包（sub=true），数据存 wordlib 分包，不进主包体积
   * - 主包 onLaunch 不再全量预载词库；进入某词库时由 config/libraries.js 的
   *   loadLibWords(code) 静态 require 分包数据并缓存到本地存储
   * - 此处仅确保 word 业务表存在（空表占位），后续迁移云开发时替换为云集合
   */
  loadWordsToStorage() {
    const existing = storage.getBizTable('word');
    if (existing.length > 0) return;
    // 全分包模式下主包不携带词库数据，word 表初始为空
    storage.setBizTable('word', []);
  },

  /**
   * 小程序错误处理
   * @param {string} err - 错误信息
   */
  onError(err) {
    console.error('[word-gravity] 全局错误：', err);
  },
});
