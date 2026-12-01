# 词库数据分包（wordlib）
#
# 6 套完整词库的 .js 数据文件放在这里（由 scripts/generate-mock-words.js 生成），
# 通过 app.json 的 subPackages 声明为独立分包，词库数据不占用主包 2MB 体积。
#
# 目录结构：
#   wordlib/
#   ├── words-gaokao.js   高考英语（高中词表）
#   ├── words-cet4.js     大学英语四级
#   ├── words-cet6.js     大学英语六级
#   ├── words-kaoyan.js   考研英语
#   ├── words-ielts.js    雅思
#   ├── words-cet8.js     英语专八
#   └── index/            分包占位页（微信分包至少需要一个页面）
#       ├── index.js
#       ├── index.json
#       ├── index.wxml
#       └── index.wxss
#
# 加载方式：config/libraries.js 的 loadLibWords(code) 通过静态
# require('../wordlib/words-{code}') 引用分包模块，数据随分包下载，
# 首次加载后缓存到 wx.setStorageSync，后续秒开。
#
# 重新生成：node scripts/generate-mock-words.js [code...]
