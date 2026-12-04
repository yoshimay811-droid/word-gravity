// 快速验证 services/shop.js 的 getSkins/getBadges 返回结构（脱离微信环境）
// 用一个假的 wx + 假 storage 模拟
const Module = require('module');

// 拦截 require，给 storage 打桩
const origResolve = Module._resolveFilename;
const fakeStorage = {
  getUserId: () => 'local_test',
  getBizTable: (t) => {
    if (t === 'user') return [{ user_id: 'local_test', continue_checkin_days: 0, star_count: 0, owned_skins: ['stardust_white'], badges: [] }];
    if (t === 'studyRecord') return [];
    if (t === 'wordbook') return [];
    if (t === 'libProgress') return [];
    return [];
  },
};
Module._load = (function (orig) {
  return function (request) {
    if (request === '../utils/storage') return fakeStorage;
    return orig.apply(this, arguments);
  };
})(Module._load);

// wx 全局
global.wx = { getStorageSync: () => [], setStorageSync: () => {} };

const path = require('path');
const shop = require(path.join(__dirname, '..', 'miniprogram', 'services', 'shop.js'));
const s = shop.getSkins();
const b = shop.getBadges();

console.log('skins count:', s.skins.length);
console.log('skins[0]:', JSON.stringify(s.skins[0]));
console.log('skins[1]:', JSON.stringify(s.skins[1]));
console.log('badges count:', b.badges.length);
console.log('badges[0]:', JSON.stringify(b.badges[0]));
console.log('supplement:', JSON.stringify(shop.SUPPLEMENT_CARD));
