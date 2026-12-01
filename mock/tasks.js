/**
 * mock/tasks.js
 * 任务样例数据（3 条，覆盖未到期、当天到期、已逾期三种状态）
 * 用于验证重力值计算逻辑
 *
 * 注意：create_time 使用 Date.now() 偏移模拟不同创建时间，
 * 以确保在开发者工具中运行时有合理的剩余天数。
 */

const NOW = Date.now();
const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * 将偏移天数转为 YYYY-MM-DD 字符串
 * @param {number} offsetDays - 相对今天的偏移天数（正数=未来，负数=过去）
 * @returns {string}
 */
function dateStr(offsetDays) {
  const d = new Date(NOW + offsetDays * MS_PER_DAY);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

module.exports = [
  {
    // 未到期：截止日期在 7 天后，创建于 5 天前
    // 总可用天数 = 7 - (-5) = 12 天（max(endDate - createdAt, 1)）
    // 剩余天数 = 7
    // 重力值 = max(0, 100 * (1 - 7/12)) ≈ 42
    task_id: 'mock_task_001',
    user_id: 'mock_user',
    title: '完成六级真题三套',
    enddate: dateStr(7),
    task_type: '考试',
    create_time: NOW - 5 * MS_PER_DAY,
    is_finish: false,
    status: '进行中',
  },
  {
    // 当天到期：截止日期是今天，创建于 10 天前
    // 剩余天数 = 0 → 重力值 = 100
    task_id: 'mock_task_002',
    user_id: 'mock_user',
    title: '提交雅思写作作业',
    enddate: dateStr(0),
    task_type: '作业',
    create_time: NOW - 10 * MS_PER_DAY,
    is_finish: false,
    status: '已到期',
  },
  {
    // 已逾期：截止日期在 3 天前，创建于 8 天前
    // 剩余天数 = -3 → 重力值 = 100，标记「已逾期」
    task_id: 'mock_task_003',
    user_id: 'mock_user',
    title: '复习高考英语语法',
    enddate: dateStr(-3),
    task_type: '复习',
    create_time: NOW - 8 * MS_PER_DAY,
    is_finish: false,
    status: '已逾期',
  },
];
