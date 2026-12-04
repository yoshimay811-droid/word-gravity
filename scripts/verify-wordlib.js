// 校验 miniprogram/wordlib* 下 6 个词库 JS 文件可正常 require（兼容紧凑数组与对象格式）
const path = require('path');

const MP_ROOT = path.join(__dirname, '..', 'miniprogram');
const LIB_PACKS = {
  gaokao: 'wordlib3',
  cet4: 'wordlib3',
  cet6: 'wordlib2',
  kaoyan: 'wordlib2',
  ielts: 'wordlib2',
  cet8: 'wordlib',
};

let allOk = true;
Object.entries(LIB_PACKS).forEach(([c, pack]) => {
  try {
    const m = require(path.join(MP_ROOT, pack, `words-${c}.js`));
    if (!Array.isArray(m) || m.length === 0) {
      console.log(`${c}: 空数组!`);
      allOk = false;
      return;
    }
    const first = m[0];
    const last = m[m.length - 1];
    const isPacked = Array.isArray(first);
    const hasFields = isPacked
      ? (first[0] && first[1] && typeof first[2] === 'string')
      : (first.word_id && first.word_en && typeof first.word_zh === 'string' && first.phrase && first.lib_type === c);

    if (!hasFields) {
      console.log(`${c}: 字段缺失 ${JSON.stringify(first).slice(0, 120)}`);
      allOk = false;
      return;
    }
    const firstWord = isPacked ? first[1] : first.word_en;
    const lastWord = Array.isArray(last) ? last[1] : last.word_en;
    console.log(`${c} (${pack}): OK ${m.length} 词 | 首=${firstWord} 末=${lastWord}`);
  } catch (e) {
    console.log(`${c} (${pack}): 加载失败 ${e.message}`);
    allOk = false;
  }
});
console.log(allOk ? '\n全部通过' : '\n存在异常');
