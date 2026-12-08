/**
 * config/libraries.js
 * 词库统一配置（单一配置源）
 *
 * 新增/调整词库时只改这里，其他文件（services / pages / app.js）
 * 全部通过 require('./config/libraries') 动态读取，避免多处硬编码。
 *
 * 字段：
 * - code：词库唯一代码（用于 lib_type、路由参数、存储 key）
 * - name：中文名（展示用）
 * - emoji：图标占位（emoji，非图片素材）
 * - desc：一句话说明
 * - color：卡片 CSS 渐变（替代真实封面图）
 * - mock：对应的词库数据文件名（wordlib/words-{mock}.js，位于 wordlib 分包）
 * - size：该词库单词总数（用于徽章「词库征服者」判定；扩容时需同步）
 * - sub：是否分包加载（词库数据大时置 true，进入该词库才下载对应分包）
 */

const libraries = [
  {
    code: 'gaokao',
    name: '高考英语',
    emoji: '📚',
    icon: '/assets/icons/lib-gaokao.png',
    desc: '高中核心词汇（近高考考纲），适合中考生与备考高考英语的同学',
    color: 'linear-gradient(135deg, #56d3a6 0%, #8be9c8 100%)',
    mock: 'words-gaokao',
    pack: 'wordlib3',
    size: 3743,
    sub: true,
  },
  {
    code: 'cet4',
    name: '大学英语四级',
    emoji: '📘',
    icon: '/assets/icons/lib-cet4.png',
    desc: 'CET-4 核心词汇，难度介于高考与六级之间',
    color: 'linear-gradient(135deg, #6bb5ff 0%, #9fd2ff 100%)',
    mock: 'words-cet4',
    pack: 'wordlib3',
    size: 4544,
    sub: true,
  },
  {
    code: 'cet6',
    name: '大学英语六级',
    emoji: '🎓',
    icon: '/assets/icons/lib-cet6.png',
    desc: 'CET-6 高频词汇，适合大学生与备考六级的同学',
    color: 'linear-gradient(135deg, #7f9cf5 0%, #a5b4fc 100%)',
    mock: 'words-cet6',
    pack: 'wordlib2',
    size: 3991,
    sub: true,
  },
  {
    code: 'kaoyan',
    name: '考研英语',
    emoji: '📖',
    icon: '/assets/icons/lib-kaoyan.png',
    desc: '考研核心学术/阅读高频词汇',
    color: 'linear-gradient(135deg, #b388f5 0%, #d6b8ff 100%)',
    mock: 'words-kaoyan',
    pack: 'wordlib2',
    size: 5047,
    sub: true,
  },
  {
    code: 'ielts',
    name: '雅思',
    emoji: '✈️',
    icon: '/assets/icons/lib-ielts.png',
    desc: '雅思学术词汇，适合备考雅思的同学',
    color: 'linear-gradient(135deg, #ff8fab 0%, #ffb3c6 100%)',
    mock: 'words-ielts',
    pack: 'wordlib2',
    size: 5275,
    sub: true,
  },
  {
    code: 'cet8',
    name: '英语专八',
    emoji: '🏆',
    icon: '/assets/icons/lib-cet8.png',
    desc: '专八学术/文学词汇，难度高',
    color: 'linear-gradient(135deg, #ff9f68 0%, #ffc39b 100%)',
    mock: 'words-cet8',
    pack: 'wordlib',
    size: 12410,
    sub: true,
  },
];

/**
 * 取全部词库配置
 * @returns {Array}
 */
function getLibraries() {
  return libraries;
}

/**
 * 按 code 取单个词库配置
 * @param {string} code
 * @returns {object|undefined}
 */
function getLibrary(code) {
  return libraries.find((l) => l.code === code);
}

/**
 * 全部词库代码
 * @returns {string[]}
 */
function getLibraryCodes() {
  return libraries.map((l) => l.code);
}

/**
 * 构建 lib_type → 单词数组 的映射（按需 require mock 文件）
 * 分包词库（sub=true）不在此处 require，避免主包体积膨胀；
 * 进入该词库时由 loadLibWords(libType) 动态加载。
 * @returns {object}
 */
function buildWordLibs() {
  // 6 套完整词库均为分包（sub=true），buildWordLibs 不 require 任何数据文件；
  // 词库数据通过 loadLibWords(code) 按分包路径 require，随分包下载。
  // 若未来新增 sub=false 的小词库（放 mock/），在此补 require 即可。
  const map = {};
  libraries.forEach((lib) => {
    if (lib.sub) return;
    map[lib.code] = require(`../mock/${lib.mock}`);
  });
  return map;
}

/**
 * 词库数据缓存 key（业务分区）
 * @param {string} code
 * @returns {string}
 */
function wordCacheKey(code) {
  return 'word-gravity/biz/word-' + code;
}

// 缓存分块：微信 wx.setStorageSync 单 key 上限 1MB，
// 大词库（如 cet8 一万余词）必须分块存储，每块不超过该上限。
const CACHE_CHUNK_SIZE = 800;

/**
 * 分块写入词库缓存（meta 记录总数 + N 个数据块）
 * @param {string} code
 * @param {Array} words
 */
function cacheWords(code, words) {
  if (!Array.isArray(words) || words.length === 0) return;
  try {
    wx.setStorageSync(wordCacheKey(code) + '/meta', words.length);
    for (let i = 0; i < words.length; i += CACHE_CHUNK_SIZE) {
      wx.setStorageSync(
        wordCacheKey(code) + '/' + Math.floor(i / CACHE_CHUNK_SIZE),
        words.slice(i, i + CACHE_CHUNK_SIZE)
      );
    }
  } catch (e) {
    /* 忽略缓存写入失败（内存/配额异常时下次重新加载） */
  }
}

/**
 * 分块读取词库缓存；任一块缺失/损坏则整体失效（返回空，触发重新加载）
 * @param {string} code
 * @returns {Array}
 */
function readCachedWords(code) {
  const total = wx.getStorageSync(wordCacheKey(code) + '/meta');
  if (!total || total <= 0) return [];
  const chunks = Math.ceil(total / CACHE_CHUNK_SIZE);
  const out = [];
  for (let i = 0; i < chunks; i++) {
    const part = wx.getStorageSync(wordCacheKey(code) + '/' + i);
    if (!Array.isArray(part)) return [];
    out.push(...part);
  }
  return sanitizeWords(out);
}

// 正在异步加载中的词库标记（防止重复并发加载）
const loadingLibs = {};
// 内存级词库缓存（避免高频同步读盘与重复反序列化）
const memCache = {};

/**
 * 词条级清洗：只保留 word_id / word_en 完整的词条
 * （个别坏词条不拖垮整库，加载后过滤使用）
 * @param {*} arr
 * @returns {Array}
 */
function sanitizeWords(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.filter((w) => w && w.word_id && w.word_en && String(w.word_en).trim());
}

/**
 * 词库文件采用紧凑数组格式（为压缩分包体积）：
 *   ['cet8_001', 'internship', 'n. <美>实习医师', '短语1\u0001短语2']
 * 这里解包成业务代码使用的对象结构；老格式（对象数组）原样兼容。
 * @param {Array} raw
 * @param {string} code
 * @returns {Array}
 */
function unpackWords(raw, code) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const it = raw[i];
    if (Array.isArray(it)) {
      const ph = it[3] === undefined || it[3] === null ? '' : String(it[3]);
      out.push({
        word_id: it[0],
        word_en: it[1],
        word_zh: it[2],
        syllable: '',
        phrase: ph ? ph.split('\u0001') : [],
        lib_type: code,
      });
    } else if (it && it.word_id) {
      out.push({
        word_id: it.word_id,
        word_en: it.word_en,
        word_zh: it.word_zh,
        syllable: it.syllable || '',
        phrase: Array.isArray(it.phrase) ? it.phrase : [],
        lib_type: it.lib_type || code,
      });
    }
  }
  return out;
}

/**
 * 异步加载某套词库的单词数据（分包异步化，官方跨包引用方式）
 *
 * 背景：微信小程序中主包/分包属于不同的下载单元，分包之间不能互相 require；
 * 跨包引用 JS 必须使用 require.async（分包异步化，基础库 2.11.2+）。
 * 词库数据位于 wordlib 分包，因此这里用 require.async 异步加载：
 * 加载成功后做词条清洗并写入本地缓存，同步读取路径从缓存取词。
 *
 * @param {string} code - 词库代码
 * @returns {Promise<Array>} 清洗后的单词数组
 */
/**
 * 按词库代码取分包模块（分包异步化）
 *
 * 关键：路径必须是**静态字符串字面量**。
 * 微信编译器只对字面量生成跨包异步加载器；用变量拼接（如
 * require.async('/' + pack + '/words-' + code + '.js')）会被当成普通同步
 * require，按当前文件目录解析，真机上直接报
 * module 'config/xxx/words-yyy.js' is not defined。
 *
 * @param {string} code 词库代码
 * @returns {Promise}
 */
function asyncRequireLib(code) {
  if (typeof require === 'undefined' || typeof require.async !== 'function') {
    return Promise.reject(new Error('require.async 不可用，基础库过低'));
  }
  switch (code) {
    case 'cet8':
      return require.async('../wordlib/words-cet8.js');
    case 'kaoyan':
      return require.async('../wordlib2/words-kaoyan.js');
    case 'ielts':
      return require.async('../wordlib2/words-ielts.js');
    case 'cet6':
      return require.async('../wordlib2/words-cet6.js');
    case 'cet4':
      return require.async('../wordlib3/words-cet4.js');
    case 'gaokao':
      return require.async('../wordlib3/words-gaokao.js');
    default:
      return Promise.reject(new Error('未知词库代码: ' + code));
  }
}

/**
 * 异步加载某套词库的单词数据（分包异步化，官方跨包引用方式）
 *
 * 词库放在 wordlib / wordlib2 / wordlib3 三个分包里，主包通过
 * require.async 取模块，首次调用会自动下载对应分包（无需 loadSubpackage）。
 * 拿到的紧凑数组解包、清洗后写入本地缓存，同步路径从缓存取词。
 *
 * @param {string} code - 词库代码
 * @returns {Promise<Array>} 清洗后的单词数组
 */
function loadLibWordsAsync(code) {
  return new Promise((resolve) => {
    const lib = getLibrary(code);
    if (!lib) {
      resolve([]);
      return;
    }

    if (Array.isArray(memCache[code]) && memCache[code].length > 0) {
      resolve(memCache[code]);
      return;
    }

    let settled = false;
    const finish = (words) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const list = words || [];
      if (list.length > 0) {
        memCache[code] = list;
        cacheWords(code, list);
      }
      resolve(list);
    };

    // 兜底超时：避免分包下载异常时 Promise 永不落地
    const timer = setTimeout(() => {
      console.warn('[word-gravity] 词库加载超时（分包可能未下载成功）:', code);
      finish([]);
    }, 15000);

    asyncRequireLib(code)
      .then((mod) => {
        const raw = Array.isArray(mod) ? mod : (mod && mod.default);
        const words = sanitizeWords(unpackWords(raw, code));
        if (words.length > 0) {
          console.log('[word-gravity] 词库加载成功:', code, words.length);
          finish(words);
          return;
        }
        console.warn('[word-gravity] 词库模块为空:', code, mod && Object.keys(mod));
        finish([]);
      })
      .catch((err) => {
        console.warn('[word-gravity] 词库加载失败:', code, err && (err.errMsg || err.message || String(err)));
        finish([]);
      });
  });
}

/**
 * 同步取某套词库的单词数组（缓存优先）
 *
 * 读取顺序：
 * 1. 本地缓存（词条清洗后）→ 有则直接返回；
 * 2. 缓存为空 → 触发一次 loadLibWordsAsync 预热（不阻塞），返回 []，
 *    调用方在 ensureWordLib 就绪后重试取词。
 * 首次加载成功后数据已写入缓存，后续调用全部命中缓存，秒开。
 * 后续迁移微信云开发时，改为云数据库查询即可。
 *
 * @param {string} code - 词库代码
 * @returns {Array} 单词数组；未就绪返回 []
 */
function loadLibWords(code) {
  const lib = getLibrary(code);
  if (!lib) return [];

  if (Array.isArray(memCache[code]) && memCache[code].length > 0) {
    return memCache[code];
  }

  // 分块缓存优先（兼容大词库单 key 1MB 上限）
  const words = readCachedWords(code);
  if (words.length > 0) {
    memCache[code] = words;
    return words;
  }

  // 未就绪：异步预热（不等待，调用方通过 loadLibWordsAsync 等待后重试）
  if (!loadingLibs[code]) {
    loadingLibs[code] = true;
    loadLibWordsAsync(code).then(() => {
      delete loadingLibs[code];
    }).catch(() => {
      delete loadingLibs[code];
    });
  }
  return [];
}

/**
 * 需要分包加载的词库代码列表（生成 subPackages 配置用）
 * @returns {string[]}
 */
function getSubLibCodes() {
  return libraries.filter((l) => l.sub).map((l) => l.code);
}

/**
 * 构建 code → size 映射（用于「词库征服者」徽章判定）
 * @returns {object}
 */
function buildLibSizes() {
  const map = {};
  libraries.forEach((lib) => {
    map[lib.code] = lib.size;
  });
  return map;
}

module.exports = {
  getLibraries,
  getLibrary,
  getLibraryCodes,
  buildWordLibs,
  buildLibSizes,
  loadLibWords,
  loadLibWordsAsync,
  getSubLibCodes,
};

