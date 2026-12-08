# word-gravity（单词器 + 任务重力舱）

> 微信小程序背单词与学习任务压力管理工具  
> **前端**：原生微信小程序（`miniprogram/` 主包 + 三分包按需异步加载，共 35,010 词）  
> **后端**：FastAPI + Agnes AI 大模型出题服务（`server/`，支持根目录 Docker Compose 一键启动与离线题库自动降级）

相关文档已统一收纳至 `docs/` 与 `server/`：
- [产品需求文档（PRD）](./docs/PRD.md) · [系统设计文档](./docs/设计文档.md) · [数据库设计](./docs/db-design.md) · [决策记录](./docs/decision-log.md) · [交付说明](./docs/交付说明.md)
- [后端接口与部署说明](./server/README.md)

---

## 📦 核心功能

- **六套分包词库切换（35,010 词）**：高考英语（3,743）、大学英语四级（4,544）、大学英语六级（3,991）、考研英语（5,047）、雅思（5,275）、英语专八（12,410）；单激活词库语义，切换时原词库进度保留冻结。
- **卡片式背词（顺序 / 乱序）**：支持预设学习量（30 / 50 / 100）与自定义（1–999），提供「按顺序」与「全库洗牌乱序」两种模式，并保存学习快照支持断点续背。
- **专属生词本**：背词中点「不认识」自动收录、点「认识」自动移出，各词库生词独立隔离，支持一键进入生词复习队列。
- **每日打卡 + 真实星星商店**：满足当日有效学习门槛（默认 30 词，见 `miniprogram/config/rules.js`）后解锁打卡，支持连续天数统计、防时间回拨校验、打卡日历、6 款皮肤真实兑换佩戴、5 项成就徽章、反重力推进券（3⭐ `-15%`）以及吉祥物投喂升级与装备穿戴。
- **任务重力舱 + 反重力专注舱**：深空感多维度截止日期压力舱，支持非线性临期曲线、权重系数、2D 重力视界球体点击定位、关联词库刷词减压、释压动效与首页压迫警报条联动；内置独立反重力专注页（15/25/45 分钟番茄钟，防切屏计时，完整专注 `-12%` 并奖 `+1⭐`）与背词 20 词推进器充能闭环（每满 20 词自动点火减压 `-6%` 并奖 `+0.5⭐`）。
- **吉祥物重力状态联动**：4 层穿戴组件（披风/本体/护目镜/透明头盔）随重力舱超载与打卡状态实时切换姿态；超载未打卡时坠落首页底部压扁求救并弹出救援菜单，清压或打卡后触发弹性回弹动画。
- **双主题动态切换**：内置「奶油草莓（`berry`）」与「晴空青蓝（`mint`）」两套本地自制卡通主题，支持一键切换全量页面/组件配色、导航栏、tabBar 图标、背景纹理与吉祥物插画，不再依赖第三方矢量图标库。
- **学习轨迹**：汇总累计背词数（按 `word_id` 去重）、各词库进度分布、生词资产与打卡日历。
- **趁热打铁 · AI 拓展练习中心**：从当日全部已学词汇中随机抽词，结合 FastAPI 后端调用大模型现场生成 **阅读理解（4 题）**、**语义选词（6 题）**、**语法练习（词形变化 + 介词填空 5 题）**、**拼写辨析（6 题）**；后端未启动或网络异常时自动切换本地词库即时生成**离线题库**，保证全流程不白屏、不断档。

---

## 📐 包体积与分包说明（微信真机调试无压力）

微信小程序限制**单分包 / 主包 ≤ 2 MB、总包体积 ≤ 20 MB**。`project.config.json` 已通过 `"miniprogramRoot": "miniprogram/"` 将小程序源码独立收敛，后端、文档与脚本不参与小程序打包；全部词库按紧凑格式拆分至三个独立分包，主包通过 `require.async` 按需加载并缓存：

| 包名称 | 路径 | 包含内容 | 实测体积 | 微信上限 |
|---|---|---|---|---|
| 主包 | `miniprogram/`（排除三个词库分包） | 12 个页面、6 个自定义组件、服务层、双主题自制图标插画/装备与工具模块 | **0.81 MB**（171 个文件） | ≤ 2.00 MB |
| 分包 1 | `miniprogram/wordlib/` | 英语专八（12,410 词） | **1.49 MB** | ≤ 2.00 MB |
| 分包 2 | `miniprogram/wordlib2/` | 六级 / 考研 / 雅思（14,313 词） | **1.72 MB** | ≤ 2.00 MB |
| 分包 3 | `miniprogram/wordlib3/` | 高考 / 四级（8,287 词，随学习页预加载） | **1.07 MB** | ≤ 2.00 MB |
| **合计** | **全量小程序包** | **主包 + 三套词库分包** | **5.08 MB** | **≤ 20.00 MB** |

---

## 🚀 快速启动

### 1. 启动后端服务（推荐根目录 Docker 一键启动）

```powershell
# 可选：复制模板并填入 AGNES_API_KEY（不填也可启动，接口自动走本地样例降级）
copy server\.env.example server\.env
docker compose up -d --build
```

或使用本机 Python 虚拟环境启动：

```powershell
cd server
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python main.py
```

启动后访问 `http://127.0.0.1:8000/api/health` 返回 `{"status":"ok","keyConfigured":true}` 即就绪。详细说明见 [server/README.md](./server/README.md)。

### 2. 导入微信小程序

1. 打开 [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)，导入项目根目录 `word-gravity`（工具会自动识别 `miniprogramRoot: "miniprogram/"`）。
2. 右上角 **详情 → 本地设置** 勾选 **「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」**。
3. **模拟器调试**：默认通过 `http://127.0.0.1:8000` 访问后端。
4. **手机真机调试**：确保手机与电脑处于同一无隔离局域网（推荐电脑连手机个人热点），在 `miniprogram/config/env.js` 的 `LAN_HOSTS` 中确认当前电脑局域网 IPv4，小程序会自动并发探测可用地址。

---

## 📁 仓库目录结构

```text
word-gravity/
├── .github/workflows/ci.yml    # GitHub Actions：JS/Python 语法校验 + 分层结构校验
├── docs/                       # 需求、设计、数据库、决策记录与交付说明文档
├── miniprogram/                # 微信小程序根目录（project.config.json -> miniprogramRoot）
│   ├── assets/                 #   自制双主题素材（bg / gear / icons / icons-mint / mascots / mascots-mint / tabbar / tabbar-mint）
│   ├── components/             #   6 个自定义组件（word-card / checkin-calendar / task-card / star-bar / progress-bar / mascot-avatar）
│   ├── config/                 #   全局配置（env.js / libraries.js / rules.js）
│   ├── pages/                  #   12 个小程序页面（含反重力专注舱 pages/focus）
│   ├── services/               #   前端业务服务层（背词、生词本、打卡、重力舱、反重力专注、吉祥物、统计、商店、AI/离线出题、风控日志）
│   ├── utils/                  #   通用工具（API 并发探测、本地存储、重力计算、日期格式化、洗牌、双主题切换 theme.js）
│   ├── wordlib/                #   词库分包 1（英语专八）
│   ├── wordlib2/               #   词库分包 2（六级、考研、雅思）
│   ├── wordlib3/               #   词库分包 3（高考、四级）
│   └── app.js / app.json / app.wxss / sitemap.json
├── scripts/                    # 词库压缩打包、规则开关、日志归档与校验脚本
├── server/                     # FastAPI 后端源码与 Dockerfile
├── .gitignore
├── LICENSE                     # MIT License
├── README.md
├── docker-compose.yml          # 根目录 Docker Compose 一键编排
└── project.config.json         # 微信开发者工具工程配置（指定 miniprogramRoot）
```

---

## 🧩 前后端模块与接口一览

### 前端服务层（`miniprogram/services/`）

| 文件 | 核心方法 | 说明 |
|---|---|---|
| `study.service.js` | `getSessionWords` / `submitWordResult` / `ensureWordLib` | 会话队列生成、背词上报、生词本同步与风控触发 |
| `wordbook.service.js` | `getWordbook` / `getWordbookAll` / `removeWord` | 分词库生词列表查询与移除 |
| `checkin.service.js` | `checkin` / `getTodayValidWordCount` | 有效学习门槛校验、防重复、防时间回拨、连续天数与星星发放 |
| `task.service.js` | `getTasks` / `getCabinOverview` / `createTask` / `applyThrust` / `finishTask` | 任务 CRUD、反重力推进减压、视界球体与舱体遥测聚合 |
| `focus.service.js` | `getFocusState` / `recordWordForBooster` / `completePomodoroSession` | 20 词推进器充能点火与番茄钟专注减压结算 |
| `mascot.service.js` | `getMascotProfile` / `feedStars` / `unlockGear` / `toggleEquipGear` / `evaluateMascotMood` | 吉祥物投喂升级、装备解锁穿戴与重力舱状态联动 |
| `stats.service.js` | `getStats` | 真实打卡日历、按词去重背词分布与生词统计 |
| `user.service.js` | `initUser` / `getUserInfo` / `setCurrentLib` / `setDailyNewCount` / `setShuffleMode` | 用户配置与单激活词库切换 |
| `reading.service.js` | `getTodayWords` / `fetchReading` / `sampleRandomWords` | 当日已学词随机抽样与 AI 阅读生成（自动回退内置短文） |
| `practice.service.js` | `fetchExercise` | 随机抽词调用语义 / 语法 / 拼写 AI 生成（自动回退离线题库） |
| `offline.practice.js` | `buildExercise` / `buildReading` | 断网或后端未启动时的本地词库即时出题引擎 |
| `shop.js` | `getSkins` / `getBadges` / `redeemSkin` / `equipSkin` / `redeemBoosterVoucher` | 6 款皮肤真实兑换佩戴、5 项徽章与反重力推进券 |
| `log.js` | `writeStudyLog` / `writeRiskLog` / `evaluateExtremeFast` / `evaluateReviewOnly` | 行为日志分区记录与规则判定 |

### 后端 FastAPI 接口（`server/main.py`）

| 方法与路径 | 说明 | 安全与健壮性策略 |
|---|---|---|
| `GET /api/health` | 服务健康检查与密钥配置状态 | 仅返回 `{status, keyConfigured}`，不暴露上游地址 |
| `POST /api/generate-reading` | 基于当日随机抽词生成短文 + 4 道选择题 | Pydantic 限长、IP 限流、可选 `X-API-Token` 鉴权、失败自动降级 |
| `POST /api/generate-exercise` | 生成 `semantic` / `grammar` / `spelling` 练习 | 题型白名单校验、分段结构校验与自动重试、失败自动降级 |

---

## ⚙️ 风控规则与存储分区

- **默认配置（`miniprogram/config/rules.js`）**：`enforce: false`（只写日志不拦截）、`minStayMs: 1000`、`extremeFastRatio: 0.4`、`reviewOnlyDays: 3`、`minValidWordsPerCheckin: 30`（每日打卡有效词数硬门槛）。
- **本地存储分区（`miniprogram/utils/storage.js`）**：业务分区 `word-gravity/biz/` 与日志分区 `word-gravity/log/` 隔离，单日志上限自动裁剪以适配微信单 Key 1 MB 限制。

---

## 📄 开源协议

本项目采用 [MIT License](./LICENSE) 开源。
