/**
 * scripts/packwords.js
 * 词库数据打包脚本：把 wordlib/words-*.js（对象数组，体积大）
 * 转成紧凑数组格式并按「单个分包 2MB」拆到 3 个分包。
 *
 * 用法：node scripts/packwords.js
 *
 * 输出格式（每条一行，字段顺序固定）：
 *   ['cet8_001','internship','n. <美>实习医师','短语1\x01短语2']
 * 解包逻辑见 config/libraries.js 的 unpackWord()
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'miniprogram');
const SRC = path.join(ROOT, 'wordlib');
const BACKUP = 'C:\\Users\\29413\\AppData\\Local\\Doubao\\User Data\\Default\\.doubao\\agent_mode\\workspace\\wordlib-origin';

const GROUPS = {
  wordlib: ['cet8'],
  wordlib2: ['kaoyan', 'ielts', 'cet6'],
  wordlib3: ['cet4', 'gaokao'],
};

const PAGE_JS = (root) => `/**
 * ${root}/index/index
 * 词库分包占位页（微信要求每个 subPackage 至少包含一个页面）
 */
Page({
  data: { note: '词库数据分包（${root}）' },
  onLoad() {},
});
`;
const PAGE_JSON = `{
  "usingComponents": {},
  "navigationBarTitleText": "词库"
}
`;
const PAGE_WXML = `<view style="padding:32rpx;color:#666;font-size:26rpx;">{{note}}</view>
`;
const PAGE_WXSS = ``;

function loadWords(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const mod = { exports: null };
  new Function('module', 'exports', raw)(mod, mod.exports);
  return mod.exports;
}

/** 源文件已经是紧凑格式（首条为数组）时直接复用，避免重复压缩 */
function isPacked(arr) {
  return Array.isArray(arr) && Array.isArray(arr[0]);
}

function pack(words) {
  const lines = words.map((w) =>
    JSON.stringify([w.word_id, w.word_en, w.word_zh, (w.phrase || []).join('\u0001')])
  );
  return 'module.exports=[' + lines.join(',\n') + '];\n';
}

function ensurePage(root) {
  const dir = path.join(ROOT, root, 'index');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.js'), PAGE_JS(root), 'utf8');
  fs.writeFileSync(path.join(dir, 'index.json'), PAGE_JSON, 'utf8');
  fs.writeFileSync(path.join(dir, 'index.wxml'), PAGE_WXML, 'utf8');
  fs.writeFileSync(path.join(dir, 'index.wxss'), PAGE_WXSS, 'utf8');
}

let grand = 0;
const report = [];

for (const [root, codes] of Object.entries(GROUPS)) {
  const outDir = path.join(ROOT, root);
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  ensurePage(root);

  let sum = 0;
  for (const code of codes) {
    const src = path.join(SRC, `words-${code}.js`);
    if (!fs.existsSync(src)) {
      console.log(`  skip ${code}（源文件已不存在，可能已完成打包）`);
      continue;
    }
    const words = loadWords(src);
    const packed = isPacked(words);
    let body;
    if (packed) {
      if (path.resolve(src) === path.resolve(path.join(outDir, `words-${code}.js`))) {
        body = fs.readFileSync(src, 'utf8');
      } else {
        body = fs.readFileSync(src, 'utf8');
      }
    } else {
      body = pack(words);
    }
    fs.writeFileSync(path.join(outDir, `words-${code}.js`), body, 'utf8');
    const kb = Buffer.byteLength(body, 'utf8') / 1024;
    sum += kb;
    report.push(`  ${root}/words-${code}.js  ${words.length} 条  ${kb.toFixed(0)}KB  ${packed ? '(已压缩)' : ''}`);

    // 备份原始文件到项目外（不参与打包）
    if (!fs.existsSync(BACKUP)) fs.mkdirSync(BACKUP, { recursive: true });
    const bak = path.join(BACKUP, `words-${code}.js`);
    if (!fs.existsSync(bak)) fs.copyFileSync(path.join(outDir, `words-${code}.js`), bak);
    if (path.resolve(src) !== path.resolve(path.join(outDir, `words-${code}.js`))) fs.unlinkSync(src);
  }
  grand += sum;
  console.log(`[${root}] 合计 ${sum.toFixed(0)}KB ${sum / 1024 > 2048 ? '❌ 超限' : '✅'}`);
}

for (const line of report) console.log(line);
console.log(`\n全部词库合计 ${grand.toFixed(0)}KB`);
console.log(`原始文件已备份到：${BACKUP}`);
