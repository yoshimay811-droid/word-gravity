/**
 * services/offline.practice.js
 * 离线题库：后端不可达（期末演示断网、或没启动 FastAPI）时，
 * 用本地已打包的词库即时生成三类练习，阅读理解用内置文章，
 * 保证「趁热打铁」在离线状态下也能演示。
 *
 * 出题原则：
 * - 语义练习：英文选中文释义，干扰项取自同词库其他词；
 * - 拼写辨析：给中文提示，四个拼写里选正确的，干扰项由正确词程序变形而来；
 * - 语法练习：按词库释义前缀（n./v./adj./adv.）判断词性，四选一，规则绝对正确；
 * - 阅读理解：内置短文 + 四选一，题目与文章严格对应。
 */

const { loadLibWords, loadLibWordsAsync } = require('../config/libraries');
const userService = require('./user.service');

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

/** 词性中文名，用于题干 */
const POS_LABEL = {
  n: '名词 n.',
  v: '动词 v.',
  adj: '形容词 adj.',
  adv: '副词 adv.',
};

/** 兜底词表：词库意外加载不到时，保证离线出题仍可用 */
const FALLBACK_WORDS = [
  { word_en: 'abundant', word_zh: 'adj. 丰富的；充裕的' },
  { word_en: 'accuse', word_zh: 'v. 指控；控告' },
  { word_en: 'internship', word_zh: 'n. 实习；实习期' },
  { word_en: 'anxious', word_zh: 'adj. 焦虑的；渴望的' },
  { word_en: 'benefit', word_zh: 'n. 利益；好处' },
  { word_en: 'capacity', word_zh: 'n. 容量；能力' },
  { word_en: 'delicate', word_zh: 'adj. 精致的；微妙的' },
  { word_en: 'efficient', word_zh: 'adj. 高效的' },
  { word_en: 'fragile', word_zh: 'adj. 易碎的；脆弱的' },
  { word_en: 'generate', word_zh: 'v. 产生；生成' },
  { word_en: 'hesitate', word_zh: 'v. 犹豫；踌躇' },
  { word_en: 'identify', word_zh: 'v. 识别；确认' },
  { word_en: 'justify', word_zh: 'v. 证明…正当' },
  { word_en: 'maintain', word_zh: 'v. 维持；保养' },
  { word_en: 'neglect', word_zh: 'v. 忽视；疏忽' },
  { word_en: 'obvious', word_zh: 'adj. 明显的' },
  { word_en: 'persuade', word_zh: 'v. 说服；劝说' },
  { word_en: 'reluctant', word_zh: 'adj. 不情愿的' },
  { word_en: 'significant', word_zh: 'adj. 重要的；显著的' },
  { word_en: 'tolerate', word_zh: 'v. 容忍；忍受' },
  { word_en: 'urgent', word_zh: 'adj. 紧急的' },
  { word_en: 'vivid', word_zh: 'adj. 生动的；鲜明的' },
  { word_en: 'witness', word_zh: 'n. 目击者；证人' },
  { word_en: 'yield', word_zh: 'v. 屈服；产出' },
  { word_en: 'gradually', word_zh: 'adv. 逐渐地；逐步地' },
  { word_en: 'merely', word_zh: 'adv. 仅仅；只不过' },
  { word_en: 'rarely', word_zh: 'adv. 很少；难得' },
  { word_en: 'rapidly', word_zh: 'adv. 迅速地；很快地' },
];

/** Fisher-Yates 洗牌，返回新数组 */
function shuffle(list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/** 当前激活词库代码 */
function currentLibCode() {
  try {
    const user = userService.getUserInfo();
    return (user && user.currentLib) || 'cet4';
  } catch (err) {
    return 'cet4';
  }
}

/** 从释义里取词性缩写，vt./vi. 归一为 v. */
function posOf(zh) {
  const m = /^(n|vt|vi|v|adj|adv|prep|conj|pron|num)\s*\./.exec((zh || '').trim());
  if (!m) return '';
  return m[1] === 'vt' || m[1] === 'vi' ? 'v' : m[1];
}

/** 去掉释义开头的词性标记，选项里更好看 */
function zhText(zh) {
  return (zh || '').replace(/^(n|vt|vi|v|adj|adv|prep|conj|pron|num)\s*\.\s*/, '').trim();
}

/**
 * 取候选词池：只留纯字母、长度适中、释义简短且带词性的词
 * @param {string} code
 * @returns {Promise<Array>}
 */
async function loadPool(code) {
  let all = [];
  try {
    await loadLibWordsAsync(code);
    all = loadLibWords(code) || [];
  } catch (err) {
    all = [];
  }

  const pool = all.filter((w) => {
    const en = (w && w.word_en) || '';
    const zh = (w && w.word_zh) || '';
    return /^[A-Za-z][A-Za-z'-]*$/.test(en) && en.length >= 4 && en.length <= 12
      && zh.length >= 3 && zh.length <= 22
      && posOf(zh);
  });

  return pool.length >= 16 ? pool : FALLBACK_WORDS;
}

/**
 * 语义练习：英文 → 中文释义四选一
 */
function buildSemantic(pool, count) {
  const usable = shuffle(pool.filter((w) => zhText(w.word_zh).length <= 16));
  const blocks = [];
  for (let i = 0; i + 3 < usable.length && blocks.length < count; i += 4) {
    blocks.push(usable.slice(i, i + 4));
  }
  const questions = shuffle(blocks).map((block) => {
    const target = block[Math.floor(Math.random() * block.length)];
    const options = block.map((w) => zhText(w.word_zh));
    const answer = block.indexOf(target);
    return {
      kind: 'context',
      question: `与单词 “${target.word_en}” 对应的中文意思最接近的是？`,
      options,
      answer,
      explanation: `${target.word_en} —— ${target.word_zh}`,
    };
  }).slice(0, count);
  return questions;
}

/**
 * 为一个正确拼写造三个错误拼写：双写辅音 / 替换元音 / 调换相邻字母
 */
function spellVariants(word) {
  const base = word.toLowerCase();
  const out = [];
  const letters = base.split('');
  const consonants = 'bcdfghjklmnprstvz';
  const vowelMap = { a: 'e', e: 'a', i: 'e', o: 'u', u: 'o', y: 'i' };

  // 双写中间的辅音
  for (let i = 1; i < letters.length - 1; i++) {
    const c = letters[i];
    if (consonants.indexOf(c) >= 0 && letters[i + 1] !== c) {
      out.push(letters.slice(0, i + 1).join('') + c + letters.slice(i + 1).join(''));
      break;
    }
  }
  // 把某个元音换成另一个
  for (let i = 1; i < letters.length; i++) {
    if (vowelMap[letters[i]]) {
      out.push(letters.slice(0, i).join('') + vowelMap[letters[i]] + letters.slice(i + 1).join(''));
      break;
    }
  }
  // 调换相邻两个字母
  for (let i = 1; i < letters.length - 2; i++) {
    if (letters[i] !== letters[i + 1]) {
      const copy = letters.slice();
      const t = copy[i];
      copy[i] = copy[i + 1];
      copy[i + 1] = t;
      const joined = copy.join('');
      if (joined !== base) { out.push(joined); break; }
    }
  }
  // 末尾多加一个字母
  out.push(base + base[base.length - 1]);

  const uniq = [];
  out.forEach((v) => {
    if (v !== base && uniq.indexOf(v) < 0) uniq.push(v);
  });
  return uniq.slice(0, 3);
}

/**
 * 拼写辨析：给中文提示，四个拼写选正确的
 */
function buildSpelling(pool, count) {
  const usable = pool.filter((w) => w.word_en.length >= 5 && w.word_en.length <= 11);
  const picked = shuffle(usable).slice(0, count * 2);
  const questions = [];

  picked.forEach((w) => {
    if (questions.length >= count) return;
    const variants = spellVariants(w.word_en);
    if (variants.length < 3) return;
    const options = shuffle([w.word_en, variants[0], variants[1], variants[2]]);
    questions.push({
      kind: 'spell',
      question: `选出拼写正确的单词（提示：${zhText(w.word_zh)}）`,
      options,
      answer: options.indexOf(w.word_en),
      explanation: `${w.word_en} —— ${w.word_zh}`,
    });
  });

  return questions;
}

/**
 * 语法练习：按词性四选一，答案只由释义前缀决定，不会出错
 */
function buildGrammar(pool, count) {
  const groups = { n: [], v: [], adj: [], adv: [] };
  pool.forEach((w) => {
    const p = posOf(w.word_zh);
    if (groups[p]) groups[p].push(w);
  });

  const targets = ['v', 'adj', 'n', 'adv'].filter((p) => groups[p].length >= 2);
  const questions = [];

  for (let i = 0; i < count && targets.length > 0; i++) {
    const pos = targets[i % targets.length];
    const others = Object.keys(groups).filter((p) => p !== pos && groups[p].length >= 1);
    if (others.length < 3) break;

    const right = shuffle(groups[pos])[0];
    const wrong = others.slice(0, 3).map((p) => shuffle(groups[p])[0]);
    const words = shuffle([right].concat(wrong));

    questions.push({
      kind: 'pos',
      question: `下面四个单词中，词性为「${POS_LABEL[pos]}」的是哪一个？`,
      options: words.map((w) => w.word_en),
      answer: words.indexOf(right),
      explanation: words.map((w) => `${w.word_en}：${w.word_zh}`).join('；'),
    });
  }

  return questions;
}

/**
 * 内置阅读材料：离线时使用，题目与文章严格对应
 */
const OFFLINE_READINGS = [
  {
    title: 'The Weight of Small Habits',
    passage:
      'Most people believe that big changes require big efforts. In fact, the opposite is often true. '
      + 'A student who reads ten pages every morning will finish several books in a year, while someone '
      + 'who waits for a free weekend rarely opens a single one. The same logic applies to language learning. '
      + 'Twenty minutes of review each day keeps words alive, but a three-hour session once a month leaves '
      + 'most of them forgotten. Small habits are powerful because they are easy to keep. They do not depend '
      + 'on motivation, which rises and falls with mood. Instead, they depend on routine, which survives '
      + 'a busy week. If you want to improve, do not wait for the perfect moment. Choose one small action '
      + 'and repeat it until it becomes automatic.',
    questions: [
      {
        question: 'What is the main idea of the passage?',
        options: [
          'Big efforts are always more effective than small ones.',
          'Small daily habits produce large results over time.',
          'Reading ten pages a day is too little to matter.',
          'Motivation is the most reliable way to learn.',
        ],
        answer: 1,
        explanation: '文章反复强调小习惯容易坚持、长期累积效果更大。',
      },
      {
        question: 'Why are small habits described as powerful?',
        options: [
          'Because they require no planning at all.',
          'Because they replace the need for practice.',
          'Because they depend on routine rather than mood.',
          'Because they only work for language learners.',
        ],
        answer: 2,
        explanation: '原文明确说：小习惯不依赖情绪波动，而依赖日常规律。',
      },
      {
        question: 'What does the author advise readers to do?',
        options: [
          'Wait until a free weekend appears.',
          'Study for three hours once a month.',
          'Pick one small action and repeat it.',
          'Avoid reviewing words every day.',
        ],
        answer: 2,
        explanation: '结尾建议：选一件小事并重复到成为自动反应。',
      },
    ],
  },
  {
    title: 'Why Cities Are Getting Warmer',
    passage:
      'On a hot summer afternoon, a city can be several degrees warmer than the countryside around it. '
      + 'This effect is known as the urban heat island. Concrete and asphalt absorb sunlight during the day '
      + 'and release it slowly at night, so streets stay warm long after sunset. Tall buildings trap heat '
      + 'between them, and vehicles add more warmth to the air. Trees, which cool the ground through shade '
      + 'and evaporation, are often missing in crowded districts. City planners now try to reduce the problem '
      + 'by planting more trees, creating parks, and painting roofs in light colors that reflect sunlight. '
      + 'These measures are simple, but they work best when many neighborhoods adopt them together.',
    questions: [
      {
        question: 'What causes the urban heat island effect?',
        options: [
          'Trees cooling the ground too quickly.',
          'Materials that absorb and slowly release heat.',
          'Too many parks in the city center.',
          'Light-colored roofs reflecting sunlight.',
        ],
        answer: 1,
        explanation: '混凝土和沥青白天吸热、夜里缓慢释放，是主要原因。',
      },
      {
        question: 'Which of the following helps cool a city?',
        options: [
          'Adding more vehicles to the streets.',
          'Building taller walls between houses.',
          'Planting more trees and creating parks.',
          'Painting roofs in dark colors.',
        ],
        answer: 2,
        explanation: '原文给出的对策包括多种树、建公园、浅色屋顶。',
      },
      {
        question: 'What does the author suggest about these measures?',
        options: [
          'They are too expensive to be practical.',
          'They only work in small villages.',
          'They work best when adopted widely.',
          'They should replace all city planning.',
        ],
        answer: 2,
        explanation: '最后一句：措施本身简单，但需要多个社区一起采用才最有效。',
      },
    ],
  },
  {
    title: 'The Quiet Power of Reading Aloud',
    passage:
      'Reading aloud is often treated as a task for children, yet it helps learners of every age. '
      + 'When you speak a sentence, your mouth and ears work together with your eyes, and the memory '
      + 'holds the words more firmly. Teachers report that students who read passages aloud remember '
      + 'both the meaning and the rhythm of the language. The habit also exposes weak points that silent '
      + 'reading hides: a word you cannot pronounce is usually a word you do not fully know. You do not '
      + 'need an audience to benefit. Ten minutes alone with a short article is enough. Read it once for '
      + 'meaning, once for rhythm, and once more for confidence. The third reading, though it feels '
      + 'repetitive, is where fluency begins.',
    questions: [
      {
        question: 'What benefit of reading aloud is mentioned?',
        options: [
          'It makes reading faster than silent reading.',
          'It helps memory hold words more firmly.',
          'It replaces the need to look up new words.',
          'It is only useful for young children.',
        ],
        answer: 1,
        explanation: '原文说口、耳、眼协同，让记忆更牢固。',
      },
      {
        question: 'What weakness does reading aloud reveal?',
        options: [
          'A word you cannot pronounce is often not fully known.',
          'A sentence that is too long to remember.',
          'A passage that has no clear meaning.',
          'A habit that wastes too much time.',
        ],
        answer: 0,
        explanation: '原文指出：读不出的词，往往是没有真正掌握的词。',
      },
      {
        question: 'How does the author suggest practicing alone?',
        options: [
          'Read once quickly and stop.',
          'Read only the longest passage you can find.',
          'Read three times: meaning, rhythm, confidence.',
          'Read aloud only in front of a teacher.',
        ],
        answer: 2,
        explanation: '建议读三遍：一遍懂意思，一遍找节奏，一遍建立自信。',
      },
    ],
  },
];

/**
 * 生成离线练习
 * @param {string} type semantic | grammar | spelling
 * @returns {Promise<object>} 与后端返回同结构，source 标记 offline
 */
async function buildExercise(type) {
  const code = currentLibCode();
  const pool = await loadPool(code);
  const titles = {
    semantic: '语义练习 · 英文选释义（离线题库）',
    grammar: '语法练习 · 词性辨认（离线题库）',
    spelling: '拼写辨析 · 形近拼写（离线题库）',
  };

  let questions = [];
  if (type === 'grammar') {
    questions = buildGrammar(pool, 5);
  } else if (type === 'spelling') {
    questions = buildSpelling(pool, 6);
  } else {
    questions = buildSemantic(pool, 6);
  }

  // 兜底：某类题凑不够时退回语义题，保证不会白屏
  if (questions.length === 0) {
    questions = buildSemantic(FALLBACK_WORDS, 6);
  }

  return {
    type,
    title: titles[type] || '离线练习',
    source: '离线题库',
    focusWords: [],
    questions: questions.map((q) => ({
      ...q,
      options: q.options.map((text) => (typeof text === 'string' ? text : String(text))),
    })),
    optionLetters: OPTION_LETTERS,
  };
}

/**
 * 生成离线阅读材料（内置文章随机一篇）
 * @returns {object}
 */
function buildReading() {
  const item = shuffle(OFFLINE_READINGS)[0];
  return {
    title: item.title,
    passage: item.passage,
    source: '离线题库',
    focusWords: [],
    questions: item.questions.map((q) => ({ ...q, kind: 'reading' })),
  };
}

module.exports = {
  buildExercise,
  buildReading,
};
