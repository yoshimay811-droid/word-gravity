/**
 * services/word.service.js
 * 单词服务层（mock 实现，统一从本地存储读写）
 *
 * 接口清单：
 * - getWords(libType, offset, limit)
 *   入参：libType（'gaokao'|'cet6'|'ielts'），offset（从第几个开始），limit（取多少条）
 *   出参：{ words: Array, total: number, progress: { lastWordIndex, learnedCount } }
 *   说明：按词库取单词，附带该词库进度信息
 *
 * - submitWordResult({ wordId, result, isReview, stayMs, libType, sessionId })
 *   入参：wordId（string），result（'known'|'unknown'），isReview（boolean），
 *         stayMs（number），libType（string），sessionId（string，可选）
 *   出参：{
 *     success: boolean,
 *     addedToWordbook: boolean,
 *     removedFromWordbook: boolean,
 *     riskResult: { triggered: boolean, type: string, detail: object },
 *     logId: string,
 *   }
 *   说明：上报背词结果，服务层判定有效学习、更新生词本、写 behavior_log
 *
 * - reviewWords(libType)
 *   入参：libType（string）
 *   出参：{ words: Array }（该词库生词列表，isReview=true 的会话用）
 *   说明：生词复习会话
 *
 * 注意：本文件是 study.service.js 的兼容导出层。
 * 新代码请直接使用 services/study.service.js。
 */

const studyService = require('./study.service');

function getWords(libType, offset = 0, limit = 10) {
  return studyService.getWords(libType, offset, limit);
}

function submitWordResult(params) {
  return studyService.submitWordResult(params);
}

function reviewWords(libType) {
  return studyService.reviewWords(libType);
}

function calcSessionBatch(libType, newCount) {
  return studyService.calcSessionBatch(libType, newCount);
}

function getSessionWords(libType, newCount) {
  return studyService.getSessionWords(libType, newCount);
}

function ensureWordLib(libType) {
  return studyService.ensureWordLib(libType);
}

module.exports = {
  getWords,
  submitWordResult,
  reviewWords,
  calcSessionBatch,
  getSessionWords,
  ensureWordLib,
};
