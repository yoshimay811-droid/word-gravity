/**
 * scripts/toggle-rules.js
 * 风控规则开关修改脚本
 *
 * 功能：修改 config/rules.js 中的 enforce 开关与阈值，无需改业务代码。
 *
 * 使用方式（在 Node.js 环境或微信开发者工具 Console 中运行）：
 *
 *   1. 开启正式限制（enforce=true）：
 *      node scripts/toggle-rules.js --enforce=true
 *
 *   2. 关闭正式限制（enforce=false，只记录不拦截）：
 *      node scripts/toggle-rules.js --enforce=false
 *
 *   3. 修改极速刷占比阈值（默认 0.4 = 40%）：
 *      node scripts/toggle-rules.js --extremeFastRatio=0.5
 *
 *   4. 修改有效学习最低词数门槛（默认 5）：
 *      node scripts/toggle-rules.js --minValidWords=10
 *
 *   5. 查看所有当前配置：
 *      node scripts/toggle-rules.js --show
 *
 *   6. 修改连续仅复习天数阈值（默认 3 天）：
 *      node scripts/toggle-rules.js --reviewOnlyDays=5
 *
 * 参数说明：
 *   --enforce=true|false        全局风控开关
 *   --extremeFastRatio=0.x      极速刷卡片占比阈值（0-1）
 *   --extremeFastUserRatio=0.x  14 天复盘极速刷用户占比阈值（0-1）
 *   --reviewOnlyDays=N          连续仅复习生词天数阈值（整数）
 *   --reviewOnlyUserRatio=0.x   14 天复盘仅复习用户占比阈值（0-1）
 *   --minStayMs=N               卡片最短有效停留时长（毫秒，默认 1000）
 *   --minValidWords=N           有效学习最低词数门槛（默认 5）
 *   --show                      打印当前配置
 *
 * 注意：本脚本直接修改 config/rules.js 文件内容，
 * 修改后小程序需重新编译才能生效。
 */

const fs = require('fs');
const path = require('path');

// rules.js 的绝对路径（位于 miniprogram/config/rules.js）
const RULES_FILE = path.join(__dirname, '..', 'miniprogram', 'config', 'rules.js');

/**
 * 解析命令行参数
 * @returns {object}
 */
function parseArgs() {
  const args = {};
  const rawArgs = process.argv.slice(2);

  for (let i = 0; i < rawArgs.length; i++) {
    const arg = rawArgs[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      // 支持 --key=value 和 --key value 两种形式
      const eqIndex = key.indexOf('=');
      if (eqIndex !== -1) {
        const k = key.slice(0, eqIndex);
        const v = key.slice(eqIndex + 1);
        args[k] = v;
      } else {
        // 下一个参数是值，或者 key 本身是布尔标志
        if (i + 1 < rawArgs.length && !rawArgs[i + 1].startsWith('--')) {
          args[key] = rawArgs[++i];
        } else {
          args[key] = 'true';
        }
      }
    }
  }

  return args;
}

/**
 * 读取当前 rules.js 内容并解析为对象
 * @returns {object}
 */
function readCurrentRules() {
  const content = fs.readFileSync(RULES_FILE, 'utf-8');
  // 移除 module.exports 前缀，用 eval 解析对象字面量
  const jsContent = content.replace(/^module\.exports\s*=\s*/m, '');
  // 在小程序环境中 rules.js 使用 module.exports，这里用 new Function 模拟
  try {
    const moduleObj = { exports: {} };
    new Function('module', 'exports', content)(moduleObj, moduleObj.exports);
    return moduleObj.exports;
  } catch (e) {
    console.error('解析 rules.js 失败：', e.message);
    process.exit(1);
  }
}

/**
 * 将规则对象写回 rules.js
 * @param {object} rules
 */
function writeRules(rules) {
  const lines = [];
  lines.push('/**');
  lines.push(' * config/rules.js');
  lines.push(' * 风控规则配置（MVP 默认只记录、不拦截）');
  lines.push(' *');
  lines.push(' * 通过 scripts/toggle-rules.js 修改 enforce 开关与阈值，无需改业务代码。');
  lines.push(' */');
  lines.push('');
  lines.push('module.exports = {');
  lines.push(`  // 全局开关：是否开启正式限制（false = 只记录，不拦截）`);
  lines.push(`  enforce: ${JSON.stringify(rules.enforce)},`);
  lines.push('');
  lines.push(`  // 卡片最短有效停留时长（毫秒）`);
  lines.push(`  minStayMs: ${rules.minStayMs},`);
  lines.push('');
  lines.push(`  // 单次会话中极速刷卡片占比阈值（0.4 = 40%）`);
  lines.push(`  extremeFastRatio: ${rules.extremeFastRatio},`);
  lines.push('');
  lines.push(`  // 14 天复盘触发条件：极速刷操作用户占比阈值`);
  lines.push(`  extremeFastUserRatio: ${rules.extremeFastUserRatio},`);
  lines.push('');
  lines.push(`  // 连续仅复习生词天数阈值`);
  lines.push(`  reviewOnlyDays: ${rules.reviewOnlyDays},`);
  lines.push('');
  lines.push(`  // 14 天复盘触发条件：仅复习生词打卡用户占比阈值`);
  lines.push(`  reviewOnlyUserRatio: ${rules.reviewOnlyUserRatio},`);
  lines.push('');
  lines.push(`  // 有效学习数量最低门槛（打卡资格校验）`);
  lines.push(`  minValidWordsPerCheckin: ${rules.minValidWordsPerCheckin},`);
  lines.push('');
  lines.push(`  // 规则 A：极速刷操作`);
  lines.push(`  extreme_fast: {`);
  lines.push(`    enforce: ${JSON.stringify(rules.extreme_fast ? rules.extreme_fast.enforce : false)},`);
  lines.push(`    threshold: ${rules.extremeFastRatio},`);
  lines.push(`  },`);
  lines.push('');
  lines.push(`  // 规则 B：复习薅激励`);
  lines.push(`  review_only: {`);
  lines.push(`    enforce: ${JSON.stringify(rules.review_only ? rules.review_only.enforce : false)},`);
  lines.push(`    threshold: ${rules.reviewOnlyDays},`);
  lines.push(`  },`);
  lines.push('};');
  lines.push('');

  fs.writeFileSync(RULES_FILE, lines.join('\n'), 'utf-8');
  console.log('✅ 已更新 config/rules.js');
}

/**
 * 打印当前配置
 */
function showRules(rules) {
  console.log('\n=== 当前风控配置 ===\n');
  console.log(`  enforce:                 ${rules.enforce}`);
  console.log(`  minStayMs:               ${rules.minStayMs} ms`);
  console.log(`  extremeFastRatio:        ${rules.extremeFastRatio} (${Math.round(rules.extremeFastRatio * 100)}%)`);
  console.log(`  extremeFastUserRatio:    ${rules.extremeFastUserRatio} (${Math.round(rules.extremeFastUserRatio * 100)}%)`);
  console.log(`  reviewOnlyDays:          ${rules.reviewOnlyDays} 天`);
  console.log(`  reviewOnlyUserRatio:     ${rules.reviewOnlyUserRatio} (${Math.round(rules.reviewOnlyUserRatio * 100)}%)`);
  console.log(`  minValidWordsPerCheckin: ${rules.minValidWordsPerCheckin} 词`);
  console.log('');
}

// 主流程
const args = parseArgs();
const current = readCurrentRules();

if (args.show) {
  showRules(current);
}

if (args.enforce !== undefined) {
  current.enforce = args.enforce === 'true';
  if (current.extreme_fast) current.extreme_fast.enforce = current.enforce;
  if (current.review_only) current.review_only.enforce = current.enforce;
  console.log(`enforce → ${current.enforce}`);
}

if (args.extremeFastRatio !== undefined) {
  current.extremeFastRatio = parseFloat(args.extremeFastRatio);
  if (current.extreme_fast) current.extreme_fast.threshold = current.extremeFastRatio;
  console.log(`extremeFastRatio → ${current.extremeFastRatio}`);
}

if (args.extremeFastUserRatio !== undefined) {
  current.extremeFastUserRatio = parseFloat(args.extremeFastUserRatio);
  console.log(`extremeFastUserRatio → ${current.extremeFastUserRatio}`);
}

if (args.reviewOnlyDays !== undefined) {
  current.reviewOnlyDays = parseInt(args.reviewOnlyDays, 10);
  if (current.review_only) current.review_only.threshold = current.reviewOnlyDays;
  console.log(`reviewOnlyDays → ${current.reviewOnlyDays}`);
}

if (args.reviewOnlyUserRatio !== undefined) {
  current.reviewOnlyUserRatio = parseFloat(args.reviewOnlyUserRatio);
  console.log(`reviewOnlyUserRatio → ${current.reviewOnlyUserRatio}`);
}

if (args.minStayMs !== undefined) {
  current.minStayMs = parseInt(args.minStayMs, 10);
  console.log(`minStayMs → ${current.minStayMs}`);
}

if (args.minValidWords !== undefined) {
  current.minValidWordsPerCheckin = parseInt(args.minValidWords, 10);
  console.log(`minValidWordsPerCheckin → ${current.minValidWordsPerCheckin}`);
}

// 如果有任何修改（非 --show 模式），写回文件
const hasChanges = Object.keys(args).some((k) => k !== 'show');
if (hasChanges && !args.show) {
  writeRules(current);
  console.log('\n修改完成，请重新编译小程序使配置生效。');
} else if (args.show) {
  // show 模式已打印
}
