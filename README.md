# word-gravity（单词器 + 任务重力舱）

> 开源微信小程序背单词项目  
> 轻量化补充工具：无需下载、点开即用，支持多词库切换与任务截止日期压力管理

**产品需求见 [PRD.md](./PRD.md)**

---

## 📦 功能特性

- 📚 **六套词库切换**：高考英语 / 大学英语四级 / 大学英语六级 / 考研英语 / 雅思 / 英语专八，进度与生词本独立保存（词库清单在 `config/libraries.js` 维护，可扩展）
- 🃏 **卡片式背词**：英文单词 → 认识/不认识 → 展开释义、音节、短语
- 📖 **专属生词本**：点击「不认识」自动加入，点击「认识」自动移出，各词库隔离
- ✅ **每日打卡 + 星星激励**：连续天数、星星总数，解锁虚拟皮肤权益（仅展示）
- 📊 **学习轨迹**：打卡日历、累计背词量、各词库背词分布
- 🎯 **任务重力舱**：录入截止日期，越接近截止日期重力值越高，可视化展示

**明确不做（边界）**：PK 对战、真实奖品兑换、付费词库、广告变现、复杂复习算法

---

## 🚀 快速启动

### 1. 导入微信开发者工具

- 下载并安装 [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)
- 打开开发者工具 → 项目 → 选择目录 → 选择本仓库根目录（`word-gravity`）
- 编译运行

### 2. 验证功能

- 首页加载：词库入口、星星数、连续天数、生词资产数、任务重力舱入口
- 点击进入背词页：卡片展示 → 认识/不认识 → 展开释义 → 标记反馈
- 打卡：完成一轮学习后解锁打卡按钮
- 生词本：自动收录、各词库隔离、一键复习
- 重力舱：新增任务、查看重力值、标记完成

### 3. Mock 数据说明

| 文件 | 说明 |
|------|------|
| `mock/words-gaokao.js` | 高考英语 30 词（字段齐全：英文/中文/音节/短语） |
| `mock/words-cet4.js` | 大学英语四级 30 词 |
| `mock/words-cet6.js` | 大学英语六级 30 词 |
| `mock/words-kaoyan.js` | 考研英语 30 词 |
| `mock/words-ielts.js` | 雅思 30 词 |
| `mock/words-cet8.js` | 英语专八 30 词 |
| `mock/tasks.js` | 3 条任务样例（未到期/当天到期/已逾期三种状态） |

数据在 `app.js` 的 `onLaunch` 中加载到本地存储，后续可平滑替换为云数据库。

---

## 📁 仓库结构

```
word-gravity/
├── .github/workflows/      # CI 工作流
├── assets/
│   ├── tabbar/             # tabBar 图标（阶段8 替换为真实素材）
│   └── images/             # 页面配图（占位）
├── components/             # 自定义组件
│   ├── word-card/          # 单词卡片
│   ├── checkin-calendar/   # 打卡日历
│   ├── task-card/          # 任务重力卡片
│   ├── star-bar/           # 星星与连续天数
│   └── progress-bar/       # 进度条
├── config/
│   ├── rules.js            # 风控规则配置（默认只记录不拦截）
│   └── libraries.js        # 词库统一配置（单一配置源，新增词库只改这里）
├── docs/
│   ├── db-design.md        # 数据库设计
│   └── decision-log.md     # 决策记录（可选）
├── mock/                   # Mock 任务样例数据（完整词库已移到 wordlib 分包）
├── wordlib/                # 词库数据分包（6 套完整词库 + 占位页，不进主包体积）
│   ├── words-gaokao.js     # 高考英语 3743 词
│   ├── words-cet4.js       # 大学英语四级 4544 词
│   ├── words-cet6.js       # 大学英语六级 3991 词
│   ├── words-kaoyan.js     # 考研英语 5047 词
│   ├── words-ielts.js      # 雅思 5275 词
│   ├── words-cet8.js       # 英语专八 12410 词
│   └── index/              # 分包占位页
├── pages/                  # 8 个页面
├── scripts/
│   ├── archive-logs.js     # 日志归档脚本（模拟）
│   ├── toggle-rules.js     # 规则开关修改脚本
│   ├── generate-mock-words.js  # 词库生成脚本（JSONL → JS 数据）
│   └── verify-wordlib.js   # 词库数据校验脚本
├── services/               # 业务服务层（mock 实现）
├── utils/                  # 通用工具
├── .gitignore
├── LICENSE                 # MIT 协议
├── README.md
├── PRD.md                  # 产品需求文档
├── 交付说明.md
├── app.js
├── app.json
├── app.wxss
├── project.config.json
└── sitemap.json
```

---

## 🧩 服务层接口说明

服务层方法签名与用途见各 `services/*.js` 文件头部注释，此处仅列方法名与简要用途：

| 文件 | 方法 | 用途 |
|------|------|------|
| `services/study.service.js` | `getWords` | 按词库取单词（含进度） |
| `services/study.service.js` | `submitWordResult` | 上报背词结果，服务层判定有效学习并写日志 |
| `services/study.service.js` | `reviewWords` | 生词复习会话 |
| `services/checkin.service.js` | `checkin` | 打卡（日期校验、防重复、有效学习数量校验） |
| `services/user.service.js` | `getUserInfo` | 获取用户信息（连续天数、星星、当前词库） |
| `services/user.service.js` | `addStars` / `subtractStars` | 星星增减 |
| `services/wordbook.service.js` | `getWordbook` | 生词列表 |
| `services/wordbook.service.js` | `getWordbookAll` | 各词库生词数量 |
| `services/wordbook.service.js` | `removeWord` | 手动移除生词 |
| `services/stats.service.js` | `getStats` | 打卡日历、累计背词、各词库数量 |
| `services/task.service.js` | `getTasks` / `createTask` / `finishTask` / `deleteTask` / `getGravity` | 任务 CRUD + 重力值 |
| `services/log.js` | `writeStudyLog` / `writeRiskLog` / `evaluateExtremeFast` / `evaluateReviewOnly` / `getLogs` | 行为日志与风控判定 |

**架构约束**：打卡、星星、连续天数、重力值等所有业务逻辑在 `services/` 层，页面只负责展示与调用。

---

## ⚙️ 风控规则开关说明

**配置文件**：`config/rules.js`

**默认值（MVP）**：

| 字段 | 默认值 | 说明 |
|------|--------|------|
| `enforce` | `false` | 全局风控开关（`false` = 只记录不拦截） |
| `minStayMs` | `1000` | 卡片最短有效停留时长（毫秒） |
| `extremeFastRatio` | `0.4` | 极速刷卡片占比阈值（40%） |
| `extremeFastUserRatio` | `0.2` | 14 天复盘极速刷用户占比阈值（20%） |
| `reviewOnlyDays` | `3` | 连续仅复习生词天数阈值 |
| `reviewOnlyUserRatio` | `0.25` | 14 天复盘仅复习用户占比阈值（25%） |
| `minValidWordsPerCheckin` | `5` | 有效学习最低词数门槛 |

**修改方式**：

```bash
# 查看所有配置
node scripts/toggle-rules.js --show

# 开启正式限制（enforce=true）
node scripts/toggle-rules.js --enforce=true

# 修改极速刷占比阈值
node scripts/toggle-rules.js --extremeFastRatio=0.5

# 修改有效学习最低词数
node scripts/toggle-rules.js --minValidWords=10
```

**14 天复盘机制**：

- 触发收紧条件（满足任意一条即开启 `enforce: true`）：
  1. 极速刷操作用户数 ÷ 总打卡用户数 ≥ 20%
  2. 仅复习生词打卡的活跃用户占比 ≥ 25%
- 未触发则维持 `enforce: false`，顺延至第 30 天二次复盘

---

## 📊 存储与归档策略

- **业务分区**：`word-gravity/biz/`（表 1–6）
- **日志分区**：`word-gravity/log/`（表 7 `behavior_log`）
- **归档区**：`word-gravity/log/archive/`（超过 30 天的日志）
- **清理**：超过 90 天的归档日志永久删除

主业务数据不因日志膨胀受影响。

**归档脚本**：`scripts/archive-logs.js`（模拟 30 天归档 / 90 天清理）

---

## 🖼️ 图标与图片素材来源

**重要**：开发阶段所有配图、图标均使用 CSS 渐变 / emoji / 文字占位，**不引入真实图片素材**（版权与包体积风险）。

**图标来源规范**：

- 统一指定 [阿里巴巴矢量图标库](https://iconfont.cn)
- 选择「**免费商用**」授权标签
- 下载 SVG/PNG 格式，按 `assets/tabbar/` 与 `assets/images/` 目录结构存放

**占位素材替换步骤**：

1. 在 iconfont.cn 搜索所需图标（如 home/book/gravity/stats）
2. 筛选「免费商用」授权
3. 下载 PNG 图标（建议 81×81 px，普通态灰、选中态蓝绿）
4. 替换 `assets/tabbar/` 下的 8 个文件：
   - `home.png` / `home-active.png`
   - `book.png` / `book-active.png`
   - `gravity.png` / `gravity-active.png`
   - `stats.png` / `stats-active.png`
5. 在微信开发者工具中重新编译，tabBar 图标生效

**`assets/images/` 占位说明**：

- 卡片皮肤预览、空状态插画、词库封面当前用 CSS 渐变卡片 + 文字/emoji 占位
- 如需替换为真实图片，按以下规则：
  - 尺寸：建议宽度 750 px（适配 375 pt 屏）
  - 格式：PNG（带透明背景）或 WebP
  - 命名：小写英文 + 连字符（如 `card-skin-preview.png`、`empty-state-illustration.png`）
  - 总包体积控制在 2 MB 以内

> **截图与素材在阶段8完成后补充**

---

## 📸 界面截图

（阶段8完成后补充）

---

## 📄 开源协议

本项目采用 [MIT License](./LICENSE) 开源。

---

## 📖 未来规划（变现路径）

> 以下内容仅作为规划，MVP 不实现。

- **短期**：免费词库 + 虚拟星星权益（皮肤）维持用户留存
- **中期**：付费高级词库（如 GRE、专四、行业词汇），订阅制解锁（专四/专八/考研等基础词库已在本版免费提供）
- **远期**：轻量广告位（生词本底部 banner，可关闭）+ 品牌合作

**不做**：PK 对战、真实奖品兑换、付费打卡提醒
