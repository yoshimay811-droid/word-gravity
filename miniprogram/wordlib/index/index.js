/**
 * wordlib/index/index
 * 词库分包占位页（微信要求每个 subPackage 至少包含一个页面）
 *
 * 注意：下面的静态引用不能删。微信编译时会剔除没有被任何模块引用的 js，
 * 被剔除后主包的 require.async('/wordlib/words-cet8.js') 会报
 * "module ... is not defined"。这里就是保证词库文件被打包的锚点。
 */
require('../words-cet8.js');

Page({
  data: { note: '词库数据分包（wordlib）' },
  onLoad() {},
});
