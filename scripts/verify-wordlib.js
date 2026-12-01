// 校验 wordlib 下 6 个词库 JS 文件可正常 require
const path = require('path');
const base = path.join(__dirname, '..', 'wordlib');
const codes = ['gaokao', 'cet4', 'cet6', 'kaoyan', 'ielts', 'cet8'];
let allOk = true;
codes.forEach((c) => {
  try {
    const m = require(path.join(base, `words-${c}.js`));
    if (!Array.isArray(m) || m.length === 0) {
      console.log(`${c}: 空数组!`);
      allOk = false;
      return;
    }
    const first = m[0];
    const last = m[m.length - 1];
    const hasFields =
      first.word_id && first.word_en && typeof first.word_zh === 'string' &&
      first.phrase && first.lib_type === c;
    if (!hasFields) {
      console.log(`${c}: 字段缺失 ${JSON.stringify(first).slice(0, 120)}`);
      allOk = false;
      return;
    }
    console.log(`${c}: OK ${m.length} 词 | 首=${first.word_en} 末=${last.word_en}`);
  } catch (e) {
    console.log(`${c}: 加载失败 ${e.message}`);
    allOk = false;
  }
});
console.log(allOk ? '\n全部通过' : '\n存在异常');
