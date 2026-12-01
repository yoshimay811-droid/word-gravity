/**
 * config/rules.js
 * 风控规则配置（MVP 默认只记录、不拦截）
 *
 * 字段说明：
 * - enforce: 是否开启正式限制（false = 只写日志，不拒绝/不修改用户操作结果）
 * - minStayMs: 卡片最短有效停留时长（毫秒），低于此值视为「极速刷」
 * - extremeFastRatio: 单次会话中极速刷卡片占比阈值（0.4 = 40%）
 * - extremeFastUserRatio: 14 天复盘触发条件 —— 极速刷操作用户占比阈值
 * - reviewOnlyDays: 连续仅复习生词天数阈值（触发 review_only 判定）
 * - reviewOnlyUserRatio: 14 天复盘触发条件 —— 仅复习生词打卡用户占比阈值
 * - minValidWordsPerCheckin: 有效学习数量最低门槛（打卡资格校验）
 *
 * 默认值（MVP）：
 * - enforce: false
 * - minStayMs: 1000
 * - extremeFastRatio: 0.4
 * - extremeFastUserRatio: 0.2
 * - reviewOnlyDays: 3
 * - reviewOnlyUserRatio: 0.25
 * - minValidWordsPerCheckin: 30（每天至少背 30 个有效词才能打卡）
 *
 * 通过 scripts/toggle-rules.js 可修改 enforce 开关与阈值，无需改业务代码。
 */

module.exports = {
  // 全局开关：是否开启正式限制（false = 只记录，不拦截）
  enforce: false,

  // 卡片最短有效停留时长（毫秒）
  minStayMs: 1000,

  // 单次会话中极速刷卡片占比阈值（超过此比例判定为「极速刷操作」）
  extremeFastRatio: 0.4,

  // 14 天复盘触发条件：极速刷操作用户占比阈值
  extremeFastUserRatio: 0.2,

  // 连续仅复习生词天数阈值
  reviewOnlyDays: 3,

  // 14 天复盘触发条件：仅复习生词打卡用户占比阈值
  reviewOnlyUserRatio: 0.25,

  // 有效学习数量最低门槛（打卡资格校验，业务硬规则：不足该词数不能打卡）
  minValidWordsPerCheckin: 30,

  // 规则 A：极速刷操作
  extreme_fast: {
    enforce: false,
    threshold: 0.4,
  },

  // 规则 B：复习薅激励
  review_only: {
    enforce: false,
    threshold: 3,
  },
};
