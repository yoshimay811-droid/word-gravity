# word-gravity 本地演示后端

承接小程序「趁热打铁」练习中心：取当日已学词，调用 Agnes 开放 API 生成阅读短文、语义选词、语法的词形变化与介词填空、拼写辨析四类练习；AI 不可用时降级到本地样例，保证演示流程不中断。

## 目录结构

- `main.py` — FastAPI 应用与接口
- `agnes_client.py` — Agnes 开放 API 调用、返回 JSON 提取、答案位置轮转与阅读校验
- `exercises.py` — 练习类出题提示词、分段校验与本地降级（语义 / 词形 / 介词 / 拼写）
- `prompts.py` — 阅读出题提示词与输出结构约定
- `sample.py` — 阅读的本地降级样例
- `Dockerfile` / `.dockerignore` — 容器化构建配置（编排文件 `docker-compose.yml` 位于仓库根目录，不打包 `.env`）
- `.env.example` — 环境变量模板（提交进仓库）
- `.env` — 真实密钥（已被 git 忽略，严禁提交）

## 首次启动（Windows）

```powershell
cd server
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env
# 编辑 .env，填入 AGNES_API_KEY
.\.venv\Scripts\python main.py
```

服务默认监听 `http://127.0.0.1:8000`。

## Docker 启动（跨机部署 / 期末核验推荐）

在仓库根目录下执行（会自动读取 `server/.env` 注入密钥；即使没有 `.env` 也可直接启动，AI 不可用时自动降级到本地样例）：

```powershell
docker compose up -d --build
```

或使用原生 Docker 命令构建并运行：

```powershell
cd server
docker build -t word-gravity-server .
# 有 .env 时注入环境变量文件
docker run -d --name word-gravity-api -p 8000:8000 --env-file .env word-gravity-server
# 无 .env 时可直接启动（走本地降级样例，不会报错）
docker run -d --name word-gravity-api -p 8000:8000 word-gravity-server
```

验证服务是否就绪：访问 `http://127.0.0.1:8000/api/health`。

## 接口

### GET /api/health

健康检查，返回服务状态与是否已配置密钥：

```json
{ "status": "ok", "keyConfigured": true }
```

### POST /api/generate-reading

请求体：

```json
{
  "words": [{ "word_en": "abandon", "word_zh": "v. 遗弃；放弃" }],
  "libName": "高考英语"
}
```

返回：

```json
{
  "source": "agnes",
  "title": "The Power of Shared Reading",
  "passage": "……",
  "focusWords": ["abandon"],
  "questions": [
    {
      "type": "detail",
      "question": "……",
      "options": ["……", "……", "……", "……"],
      "answer": 1,
      "explanation": "中文解析"
    }
  ]
}
```

`source` 为 `agnes` 表示 AI 生成，`fallback` 表示本地降级样例。

### POST /api/generate-exercise

请求体（`type` 取 `semantic` / `grammar` / `spelling`）：

```json
{
  "type": "grammar",
  "words": [{ "word_en": "abandon", "word_zh": "v. 遗弃；放弃" }],
  "libName": "大学英语六级"
}
```

返回：

```json
{
  "source": "agnes",
  "type": "grammar",
  "title": "语法练习 · 词形与介词",
  "focusWords": ["abandon"],
  "questions": [
    {
      "kind": "form",
      "question": "She ____ (study) English for three years before the exam.",
      "options": ["had studied", "studies", "studying", "study"],
      "answer": 1,
      "explanation": "中文解析"
    }
  ]
}
```

约定：

- `kind`：`context` 语境选词、`form` 词形变化、`prep` 介词填空、`spell` 拼写辨析。
- 语法练习拆成「词形」与「介词」两次独立请求，各出 3 道与 2 道，任一校验失败即重试，仍失败则整体降级。
- 后端会做硬校验：每题 4 个选项且不重复、题干保留 `____` 占位符、解析不得引用 A/B/C/D、介词题的四个选项必须全是介词。
- 校验通过后按选项数轮转答案位置，避免正确答案集中在同一选项。

## 小程序演示注意事项

- 开发者工具详情页勾选「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」。
- 后端需在本机保持运行，模拟器通过 `http://127.0.0.1:8000` 访问（见 `miniprogram/utils/api.js` 的地址探测逻辑）。

## 安全约定

- API Key 只存于后端 `.env`，不得写入小程序代码、前端包、公开仓库、截图或日志。
- `.env` 已在 `.gitignore` 中忽略；若密钥泄露，需在 Agnes 控制台删除旧密钥并重新创建。
