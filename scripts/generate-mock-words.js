#!/usr/bin/env node
/**
 * generate-mock-words.js
 * 把 .agnes/cache/word-jsonl/{code}.jsonl（逐行 JSONL）清洗成 mock/words-{code}.js
 * JSONL 每行是一个独立 JSON 对象，逐行 JSON.parse 快
 */
const fs = require('fs');
const path = require('path');

const JSONL_DIR = path.join(__dirname, '..', '.agnes', 'cache', 'word-jsonl');
const MOCK_DIR = path.join(__dirname, '..', 'mock');
// 输出到 wordlib 分包目录（不进主包体积）
const SUB_DIR = path.join(__dirname, '..', 'wordlib');

const LIBS = {
  gaokao: '高考英语（高中词表）',
  cet4: '大学英语四级',
  cet6: '大学英语六级',
  kaoyan: '考研英语',
  ielts: '雅思',
  cet8: '英语专八',
};

function jsEscape(s) {
  if (s === null || s === undefined) return '';
  return String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, ' ').replace(/\r/g, ' ');
}

function processLib(code) {
  const src = path.join(JSONL_DIR, code + '.jsonl');
  if (!fs.existsSync(src)) {
    console.log(`${code}: 源文件缺失，跳过`);
    return;
  }
  console.log(`处理 ${code} ...`);
  const lines = fs.readFileSync(src, 'utf8').split(/\r?\n/);
  const seen = new Set();
  const out = [];
  let bad = 0;

  for (const line of lines) {
    if (!line || !line.trim()) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch (e) {
      bad++;
      continue;
    }
    if (!obj || !obj.word || !String(obj.word).trim()) {
      bad++;
      continue;
    }
    const key = String(obj.word).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    // 中文释义
    const zhParts = [];
    if (Array.isArray(obj.translations)) {
      for (const t of obj.translations) {
        if (t && t.translation) {
          let p = (t.type || '') + '. ' + t.translation;
          if (p.startsWith('. ')) p = p.substring(2);
          zhParts.push(p);
        }
      }
    }
    const zh = zhParts.join('；');

    // 前 2 个词组
    const phrases = [];
    if (Array.isArray(obj.phrases)) {
      let c = 0;
      for (const ph of obj.phrases) {
        if (c >= 2) break;
        if (ph && ph.phrase) {
          const item = ph.translation ? ph.phrase + ' / ' + ph.translation : ph.phrase;
          phrases.push("'" + jsEscape(item) + "'");
          c++;
        }
      }
    }
    const phraseJson = '[' + phrases.join(', ') + ']';

    const id = code + '_' + String(out.length + 1).padStart(3, '0');
    const row =
      `  { word_id: '${id}', word_en: '${jsEscape(obj.word)}', word_zh: '${jsEscape(zh)}', syllable: '', phrase: ${phraseJson}, lib_type: '${code}' }`;
    out.push(row);
  }

  const header = [
    '/**',
    ` * mock/words-${code}.js`,
    ` * ${LIBS[code]} 词库（${out.length} 个单词，由 KyleBing/english-vocabulary JSONL 生成）`,
    ' * 字段：word_id / word_en / word_zh / syllable / phrase / lib_type',
    ' */',
    '',
  ].join('\n');

  const body = 'module.exports = [\n' + out.join(',\n') + '\n];\n';
  const dst = path.join(SUB_DIR, `words-${code}.js`);
  if (!fs.existsSync(SUB_DIR)) fs.mkdirSync(SUB_DIR, { recursive: true });
  fs.writeFileSync(dst, header + '\n' + body, 'utf8');
  console.log(`  -> ${code} : ${out.length} 词 (坏行 ${bad}), ${(Buffer.byteLength(header + body) / 1048576).toFixed(2)} MB`);
}

const targets = process.argv.slice(2).length ? process.argv.slice(2) : ['gaokao', 'cet4', 'cet6', 'kaoyan', 'ielts', 'cet8'];
for (const code of targets) {
  if (LIBS[code]) processLib(code);
  else console.log(`${code}: 未知词库，跳过`);
}
console.log('done');
