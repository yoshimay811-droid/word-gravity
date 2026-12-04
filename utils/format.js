/**
 * utils/format.js
 * 通用格式化工具
 */

/**
 * 将毫秒时间戳格式化为 YYYY-MM-DD
 * @param {number} timestamp - 毫秒时间戳
 * @returns {string}
 */
function formatDate(timestamp) {
  if (!timestamp) return '';
  const d = new Date(timestamp);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * 将毫秒时间戳格式化为 MM-DD（用于日历紧凑显示）
 * @param {number} timestamp - 毫秒时间戳
 * @returns {string}
 */
function formatShortDate(timestamp) {
  if (!timestamp) return '';
  const d = new Date(timestamp);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${m}-${day}`;
}

/**
 * 将毫秒时间戳格式化为 HH:MM
 * @param {number} timestamp - 毫秒时间戳
 * @returns {string}
 */
function formatTime(timestamp) {
  if (!timestamp) return '';
  const d = new Date(timestamp);
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

/**
 * 将毫秒格式化为可读时长
 * @param {number} ms - 毫秒
 * @returns {string} 如 "3分25秒" 或 "45秒"
 */
function formatDuration(ms) {
  if (ms < 1000) return '0秒';
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min > 0 && sec > 0) return `${min}分${sec}秒`;
  if (min > 0) return `${min}分`;
  return `${sec}秒`;
}

/**
 * 获取当前日期字符串（YYYY-MM-DD）
 * 统一使用 Date.now()，不信任设备时间设置
 * @returns {string}
 */
function getTodayStr() {
  return formatDate(Date.now());
}

/**
 * 获取某月的天数
 * @param {number} year - 年份
 * @param {number} month - 月份（1-12）
 * @returns {number}
 */
function getDaysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

/**
 * 获取某月第一天是星期几（0=周日，1=周一...）
 * @param {number} year - 年份
 * @param {number} month - 月份（1-12）
 * @returns {number}
 */
function getFirstDayOfMonth(year, month) {
  return new Date(year, month - 1, 1).getDay();
}

/**
 * 生成日历网格数据（用于打卡日历页）
 * @param {number} year - 年份
 * @param {number} month - 月份（1-12）
 * @param {string[]} checkedDates - 已打卡日期数组（YYYY-MM-DD）
 * @returns {Array} 日历格子数组，每项 { date: 'YYYY-MM-DD' | null, checked: boolean, isToday: boolean }
 */
function buildCalendarGrid(year, month, checkedDates) {
  const checkedSet = new Set(checkedDates || []);
  const totalDays = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month); // 0=周日
  const todayStr = getTodayStr();

  const grid = [];
  // 前面补 null（非本月）
  for (let i = 0; i < firstDay; i++) {
    grid.push(null);
  }
  for (let d = 1; d <= totalDays; d++) {
    const dayStr = String(d).padStart(2, '0');
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${dayStr}`;
    grid.push({
      date: dateStr,
      day: dayStr,
      checked: checkedSet.has(dateStr),
      isToday: dateStr === todayStr,
    });
  }
  return grid;
}

module.exports = {
  formatDate,
  formatShortDate,
  formatTime,
  formatDuration,
  getTodayStr,
  getDaysInMonth,
  getFirstDayOfMonth,
  buildCalendarGrid,
};
