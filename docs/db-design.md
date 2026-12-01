# 数据库设计（word-gravity）

> 文档版本：v1.0  
> 更新日期：2026-11-03  
> 适用范围：MVP 阶段（本地存储模拟后端数据库）

---

## 设计说明

- 本项目 MVP 阶段采用「本地存储模拟后端数据库」，所有表以 JSON 数组形式存储在 `wx.setStorageSync` 中，分区见 §9。
- 代码层通过 `services/` 接口抽象读写，后续可平滑替换为微信云开发（云数据库 + 云函数），字段结构保持不变。
- 时间字段统一使用 `Date.now()` 毫秒时间戳，不信任用户设备时间。
- 字段名使用英文驼峰，注释使用简体中文。

---

## 表 1：单词表 `word`

说明：六套完整词库（高考英语 3743 词 / 大学英语四级 4544 词 / 大学英语六级 3991 词 / 考研英语 5047 词 / 雅思 5275 词 / 英语专八 12410 词，合计 3.4 万词）的单词静态数据，由独立分包 `wordlib/` 目录按需加载，不随用户数据变化，不占用主包 2MB 体积。词库清单统一在 `config/libraries.js` 维护，新增词库只改此文件。

数据来源：开源词表 `KyleBing/english-vocabulary`（BSD-3-Clause），由 `scripts/generate-mock-words.js` 生成，`syllable` 字段暂置空（词表未提供音节拆分，后续可补）。

| 字段名 | 类型 | 必填 | 说明 | 索引 |
|--------|------|------|------|------|
| `word_id` | string | 是 | 单词唯一 id，格式 `{lib_type}_{seq}`，如 `gaokao_001` | 主键 |
| `word_en` | string | 是 | 英文单词 | - |
| `word_zh` | string | 是 | 中文释义（主释义） | - |
| `syllable` | string | 是 | 音节划分，如 `a·gre·e` | - |
| `phrase` | string[] | 否 | 配套短语数组，如 `["agree with", "agree to"]` | - |
| `lib_type` | string | 是 | 词库代码：`gaokao` / `cet4` / `cet6` / `kaoyan` / `ielts` / `cet8`（以 `config/libraries.js` 为准，可扩展） | 二级索引 |

**示例**

```json
{
  "word_id": "gaokao_001",
  "word_en": "abandon",
  "word_zh": "放弃；抛弃",
  "syllable": "a·ban·don",
  "phrase": ["abandon hope", "abandon plan"],
  "lib_type": "gaokao"
}
```

---

## 表 2：用户表 `user`

说明：每个小程序用户一条记录，存储全局状态。

| 字段名 | 类型 | 必填 | 说明 | 索引 |
|--------|------|------|------|------|
| `user_id` | string | 是 | 用户唯一 id（MVP 阶段本地生成，如 `local_{hash}`） | 主键 |
| `current_lib` | string | 是 | 当前激活词库：`gaokao` / `cet6` / `ielts`（单激活语义，非激活词库进度冻结、数字保留） | - |
| `daily_new_word_count` | number | 是 | 每日生词量 N（默认 10，可自定义 1-999）；会话批量 = N 生词 + min(3N, 生词本实际数) 复习；进度分母 = N + 实际复习量 | - |
| `continue_checkin_days` | number | 是 | 连续打卡天数（整数，0 起） | - |
| `star_count` | number | 是 | 星星总数（支持 0.5 步进，两位小数） | - |
| `last_checkin_date` | string | 否 | 上次打卡日期，格式 `YYYY-MM-DD`（防重复打卡） | - |
| `last_study_date` | string | 否 | 上次有效学习日期，格式 `YYYY-MM-DD` | - |
| `created_at` | number | 是 | 用户创建时间戳（`Date.now()`） | - |

**示例**

```json
{
  "user_id": "local_a1b2c3",
  "current_lib": "gaokao",
  "continue_checkin_days": 5,
  "star_count": 4.5,
  "last_checkin_date": "2026-11-03",
  "last_study_date": "2026-11-03",
  "created_at": 1759027200000
}
```

---

## 表 3：词库进度表 `lib_progress`

说明：每个用户对每个词库的背词进度，独立保存。

| 字段名 | 类型 | 必填 | 说明 | 索引 |
|--------|------|------|------|------|
| `user_id` | string | 是 | 用户 id | 复合主键（user_id + lib_type） |
| `lib_type` | string | 是 | 词库代码：`gaokao` / `cet4` / `cet6` / `kaoyan` / `ielts` / `cet8`（以 `config/libraries.js` 为准） | 复合主键 |
| `last_word_index` | number | 是 | 上次背到的单词索引（从 0 开始，对应 `word` 表 `word_id` 序列） | - |
| `learned_count` | number | 是 | 该词库累计已背数量（含重复复习） | - |
| `updated_at` | number | 是 | 最后更新时间戳 | - |

**示例**

```json
{
  "user_id": "local_a1b2c3",
  "lib_type": "gaokao",
  "last_word_index": 42,
  "learned_count": 128,
  "updated_at": 1759027200000
}
```

---

## 表 4：生词表 `wordbook`

说明：用户标记的生词（点击「不认识」加入），每个词库独立。

| 字段名 | 类型 | 必填 | 说明 | 索引 |
|--------|------|------|------|------|
| `user_id` | string | 是 | 用户 id | 复合主键（user_id + lib_type + word_id） |
| `lib_type` | string | 是 | 词库代码：`gaokao` / `cet4` / `cet6` / `kaoyan` / `ielts` / `cet8`（以 `config/libraries.js` 为准） | 复合主键 |
| `word_id` | string | 是 | 关联 `word` 表 `word_id` | 复合主键 |
| `marked_at` | number | 是 | 标记为生词的时间戳 | - |
| `review_count` | number | 是 | 生词被复习次数（初始 0） | - |
| `last_review_at` | number | 否 | 上次复习时间戳 | - |

**说明**

- 用户点击「不认识」→ 插入/更新本表（`review_count` 不变）。
- 用户点击「认识」→ 若该词在生词本中存在，则删除对应记录（或标记移出）。
- 各词库生词隔离，`lib_type` 不同不混用。

**示例**

```json
{
  "user_id": "local_a1b2c3",
  "lib_type": "gaokao",
  "word_id": "gaokao_017",
  "marked_at": 1759027200000,
  "review_count": 3,
  "last_review_at": 1758940800000
}
```

---

## 表 5：学习行为表 `study_record`

说明：每次卡片判定的明细记录，用于有效学习判定与风控分析。

| 字段名 | 类型 | 必填 | 说明 | 索引 |
|--------|------|------|------|------|
| `user_id` | string | 是 | 用户 id | 二级索引 |
| `word_id` | string | 是 | 关联 `word` 表 `word_id` | 二级索引 |
| `lib_type` | string | 是 | 词库代码：`gaokao` / `cet4` / `cet6` / `kaoyan` / `ielts` / `cet8`（以 `config/libraries.js` 为准） | 二级索引 |
| `result` | string | 是 | 判定结果：`known`（认识）/ `unknown`（不认识） | - |
| `is_review` | boolean | 是 | 是否复习生词：`true`（生词本复习）/ `false`（新词学习） | - |
| `stay_ms` | number | 是 | 卡片停留时长（毫秒） | - |
| `study_date` | string | 是 | 学习日期，格式 `YYYY-MM-DD`（由 `Date.now()` 换算） | 二级索引 |
| `record_id` | string | 是 | 记录唯一 id（如 `sr_{user_id}_{timestamp}_{seq}`） | 主键 |

**示例**

```json
{
  "record_id": "sr_local_a1b2c3_1759027200000_001",
  "user_id": "local_a1b2c3",
  "word_id": "gaokao_001",
  "lib_type": "gaokao",
  "result": "unknown",
  "is_review": false,
  "stay_ms": 3200,
  "study_date": "2026-11-03"
}
```

---

## 表 6：任务表 `task`

说明：用户录入的任务，用于任务重力舱。

| 字段名 | 类型 | 必填 | 说明 | 索引 |
|--------|------|------|------|------|
| `task_id` | string | 是 | 任务唯一 id（如 `task_{timestamp}_{seq}`） | 主键 |
| `user_id` | string | 是 | 用户 id | 二级索引 |
| `title` | string | 是 | 任务标题 | - |
| `enddate` | string | 是 | 截止日期，格式 `YYYY-MM-DD` | 二级索引 |
| `task_type` | string | 否 | 可选任务类型（如：考试、作业、项目） | - |
| `create_time` | number | 是 | 创建时间戳（`Date.now()`） | - |
| `is_finish` | boolean | 是 | 是否已标记完成（默认 `false`） | - |
| `status` | string | 是 | 任务状态：`进行中` / `已完成` / `已逾期` | - |

**说明**

- `status` 由 `services/` 层根据 `enddate` 与 `is_finish` 动态计算，不手动维护。
- 已完成任务（`is_finish: true`）不再参与重力计算。

**示例**

```json
{
  "task_id": "task_1759027200000_001",
  "user_id": "local_a1b2c3",
  "title": "高考英语一刷",
  "enddate": "2026-11-15",
  "task_type": "考试",
  "create_time": 1759027200000,
  "is_finish": false,
  "status": "进行中"
}
```

---

## 表 7：行为日志表 `behavior_log`

说明：风控判定与卡片行为日志，**与业务数据分区存储**（见 §9）。

| 字段名 | 类型 | 必填 | 说明 | 索引 |
|--------|------|------|------|------|
| `log_id` | string | 是 | 日志唯一 id（如 `log_{timestamp}_{seq}`） | 主键 |
| `user_id` | string | 是 | 用户 id | 二级索引 |
| `log_type` | string | 是 | 日志类型：`extreme_fast`（极速刷操作）/ `review_only`（仅复习生词）/ `normal`（正常） | 二级索引 |
| `session_id` | string | 是 | 会话 id（单次背词会话唯一） | 二级索引 |
| `detail` | object(JSON) | 是 | 判定详情，如 `{ "fast_ratio": 0.45, "card_count": 20, "fast_count": 10 }` | - |
| `created_at` | number | 是 | 日志创建时间戳（`Date.now()`） | 二级索引（归档排序） |

**示例**

```json
{
  "log_id": "log_1759027200000_001",
  "user_id": "local_a1b2c3",
  "log_type": "extreme_fast",
  "session_id": "sess_1759027200000",
  "detail": { "fast_ratio": 0.45, "card_count": 20, "fast_count": 10 },
  "created_at": 1759027200000
}
```

---

## 表 8：规则配置表 `rules_config`

说明：对应 `config/rules.js` 的结构化配置，MVP 阶段直接读取 `config/rules.js` 文件，此表用于后续云开发迁移时的配置管理。

| 字段名 | 类型 | 必填 | 说明 | 索引 |
|--------|------|------|------|------|
| `rule_key` | string | 是 | 规则标识：`extreme_fast` / `review_only` | 主键 |
| `enforce` | boolean | 是 | 是否拦截（`true` = 正式限制生效，`false` = 只记录不拦截） | - |
| `threshold` | number | 是 | 阈值值（`extreme_fast` 为 0.4 即 40%；`review_only` 为 3 即连续 3 天） | - |
| `updated_at` | number | 否 | 最后更新时间戳 | - |

**对应 `config/rules.js` 示例**

```js
// config/rules.js
module.exports = {
  extreme_fast: {
    enforce: false,   // 默认只记录，不拦截
    threshold: 0.4,  // 超过 40% 卡片停留 < 1s 触发
  },
  review_only: {
    enforce: false,
    threshold: 3,    // 连续 3 天仅复习生词触发
  },
};
```

---

## 9. 存储与归档策略

### 9.1 分区设计

| 分区 | 存储内容 | `wx.setStorageSync` key 前缀 |
|------|----------|------------------------------|
| 业务分区 | 表 1–6（`word` / `user` / `lib_progress` / `wordbook` / `study_record` / `task`） | `word-gravity/biz/` |
| 日志分区 | 表 7（`behavior_log`） | `word-gravity/log/` |
| 归档区 | 超过 30 天的行为日志 | `word-gravity/log/archive/` |

**关键原则：主业务数据不因日志膨胀受影响。**

- 日志分区独立存储，业务查询不读取日志分区。
- 日志归档脚本定期将旧日志移入归档区，归档区日志不参与业务逻辑。
- 业务分区数据量与用户行为无关（`study_record` 按日期索引，查询高效）。

### 9.2 日志归档策略

| 时间阈值 | 操作 |
|----------|------|
| 日志 `created_at` 超过 **30 天** | 标记归档，移入 `word-gravity/log/archive/` |
| 日志 `created_at` 超过 **90 天** | 从归档区清理（永久删除） |

- 归档操作由 `scripts/archive-logs.js` 模拟执行（MVP 阶段手动触发或定时任务模拟）。
- 云开发迁移后，归档策略可改为云函数定时任务，逻辑不变。

### 9.3 数据量估算（MVP 参考）

| 表 | 预估行数（单用户 / 30 天） | 说明 |
|----|---------------------------|------|
| `word` | 固定（合计 3.4 万词，存 `wordlib` 分包） | 静态数据，不随用户增长；分包加载不进主包 |
| `user` | 1 | 单用户一条 |
| `lib_progress` | ≤ 6 | 每词库一条（当前 6 套，非激活词库冻结，数字保留） |
| `wordbook` | 100–500 | 用户标记生词数 |
| `study_record` | 1000–5000 | 每次背词产生多条记录 |
| `task` | 10–50 | 用户录入任务数 |
| `behavior_log` | 100–500 | 风控判定日志，30 天后归档 |

---

## 10. 索引汇总

| 表 | 主键 | 二级索引 |
|----|------|----------|
| `word` | `word_id` | `lib_type` |
| `user` | `user_id` | - |
| `lib_progress` | `user_id + lib_type` | - |
| `wordbook` | `user_id + lib_type + word_id` | - |
| `study_record` | `record_id` | `user_id`、`lib_type`、`study_date` |
| `task` | `task_id` | `user_id`、`enddate` |
| `behavior_log` | `log_id` | `user_id`、`log_type`、`session_id`、`created_at` |
| `rules_config` | `rule_key` | - |

---

## 11. 后续迁移说明

- MVP 阶段所有读写通过 `services/storage.js` 接口抽象，底层实现为 `wx.setStorageSync` / `wx.getStorageSync`。
- 迁移至微信云开发时，仅需替换 `services/storage.js` 的底层实现为 `wx.cloud.database()` 集合操作，字段结构与索引定义保持不变。
- `behavior_log` 分区对应云开发独立集合，归档策略改为云函数定时任务。
- 词库静态数据（`word` 表）当前存于 `wordlib` 分包本地文件，迁移后可改为云数据库集合 `word`，按需分页查询（每词库 3700–12400 词），彻底摆脱本地大文件。

---

## 12. 单激活词库规则

- 同一时间只有一套词库是「激活」状态（`user.current_lib`）。
- 只有激活词库接收新的学习记录并推进 `lib_progress.last_word_index`。
- 非激活词库的进度冻结：`lib_progress` 数字保留不清零，但不更新。
- 生词本（`wordbook`）六套都保留，不随激活切换删除。

**用户场景**：一个人同一时间只会主攻一套词库，「同时背多本词书」不现实。采用「择一激活」模型，切换 = 放弃当前 + 激活目标，进度保留。当前提供 6 套词库可切换。

---

## 13. 每日学习量规则

- 用户每次进入背词页前选择「本次生词量 N」（预设 10/20/30 + 自定义 1-999）。
- **复习词汇量永远是生词量 3 倍（3N）**，这是最健康的背单词模式。
  - 生词本总数 ≥ 3N → 复习 3N 个。
  - 生词本总数 < 3N（不满足 3 倍）→ 把之前学过的**所有生词**都当作复习词汇（即复习 = 生词本总数）。
  - 公式：`reviewCount = min(3 * N, 生词本总数)`。
- **进度分母** = N + 实际复习量。
  - 例：N = 60、生词本 ≥ 180 → 复习 180，进度分母 = 60 + 180 = 240。
  - 例：N = 60、生词本只有 100 → 不足 180，复习全部 100，进度分母 = 60 + 100 = 160。
- 选择保存到 `user.daily_new_word_count`，下次默认沿用。

---

## 14. 切换词库规则

- 切换 = 冻结当前激活词库 + 激活目标词库。
- 目标词库若有历史 `lib_progress` 记录则继续，否则从 0 开始。
- 切换需用户确认（`pages/lib-select` 弹确认弹窗：「将暂停 X，激活 Y，进度保留」）。
- 切换后：
  - 首页（`pages/index`）只展示当前激活词库卡片，其他词库隐藏。
  - `lib-select` 页仍展示六套，未激活的标注「已冻结」。
