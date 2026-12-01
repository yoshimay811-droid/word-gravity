/**
 * wordlib/index/index
 * 词库分包占位页
 *
 * 微信小程序要求每个 subPackage 至少包含一个页面。
 * 本分包用于承载 6 套完整词库数据文件（words-*.js），
 * 数据由主包 config/libraries.js 静态 require 加载。
 * 该占位页不参与导航，仅满足分包结构要求。
 */
Page({
  data: {
    note: '词库数据分包（wordlib）',
  },

  onLoad() {
    // 占位页，无任何业务逻辑
  },
});
