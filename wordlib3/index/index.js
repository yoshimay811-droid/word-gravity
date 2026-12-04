/**
 * wordlib3/index/index
 * 词库分包占位页（四级 / 高考）
 *
 * 下面的静态引用是打包锚点，删掉会导致 require.async 找不到模块。
 */
require('../words-cet4.js');
require('../words-gaokao.js');

Page({
  data: { note: '词库数据分包（wordlib3）' },
  onLoad() {},
});
