/**
 * wordlib2/index/index
 * 词库分包占位页（考研 / 雅思 / 六级）
 *
 * 下面的静态引用是打包锚点，删掉会导致 require.async 找不到模块。
 */
require('../words-kaoyan.js');
require('../words-ielts.js');
require('../words-cet6.js');

Page({
  data: { note: '词库数据分包（wordlib2）' },
  onLoad() {},
});
