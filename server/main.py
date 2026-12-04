"""word-gravity 本地演示后端：AI 练题接口。

启动：
    cd server
    pip install -r requirements.txt
    python main.py

接口：
    GET  /api/health             健康检查与模型/密钥状态
    POST /api/generate-reading   根据当日已学词生成短文 + 4 道选择题
    POST /api/generate-exercise  生成 semantic / grammar / spelling 练习
"""

import hmac
import logging
import os
import time
from collections import defaultdict, deque
from typing import Literal

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import agnes_client
import exercises
from sample import build_fallback

load_dotenv()

logger = logging.getLogger("word-gravity")

app = FastAPI(title="word-gravity reading service", version="1.0.0")

# 演示阶段仅在本机或局域网调用，放开跨域；上线前应收敛到具体来源
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 轻量按 IP 滑动窗口限流（防止局域网内刷爆上游大模型额度）
_rate_buckets: dict[str, deque[float]] = defaultdict(deque)


def _check_api_token(request: Request) -> None:
    expected = os.environ.get("SERVER_API_TOKEN", "").strip()
    if not expected:
        return
    provided = request.headers.get("X-API-Token", "").strip()
    if not provided or not hmac.compare_digest(provided, expected):
        raise HTTPException(status_code=401, detail="未授权访问")


def _check_rate_limit(request: Request) -> None:
    try:
        limit = int(os.environ.get("RATE_LIMIT_PER_MIN", "30"))
    except ValueError:
        limit = 30
    if limit <= 0:
        return
    client_ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    bucket = _rate_buckets[client_ip]
    while bucket and now - bucket[0] >= 60.0:
        bucket.popleft()
    if len(bucket) >= limit:
        raise HTTPException(status_code=429, detail="请求过于频繁，请稍后再试")
    bucket.append(now)


class WordItem(BaseModel):
    word_en: str = Field(default="", max_length=64)
    word_zh: str = Field(default="", max_length=200)


class ReadingRequest(BaseModel):
    words: list[WordItem] = Field(default_factory=list, max_length=50)
    libName: str = Field(default="通用英语", max_length=64)


class ExerciseRequest(BaseModel):
    type: Literal["semantic", "grammar", "spelling"] = Field(default="semantic")
    words: list[WordItem] = Field(default_factory=list, max_length=50)
    libName: str = Field(default="通用英语", max_length=64)


@app.get("/api/health")
def health():
    api_key, _, _ = agnes_client._config()
    return {
        "status": "ok",
        "keyConfigured": bool(api_key),
    }


@app.post("/api/generate-reading")
async def generate_reading(req: ReadingRequest, request: Request):
    _check_api_token(request)
    _check_rate_limit(request)
    words = [w.model_dump() for w in req.words]
    try:
        result = await agnes_client.generate_reading(words, req.libName)
        result["source"] = "agnes"
        result["focusWords"] = [w.get("word_en", "") for w in words[:6]]
        return result
    except Exception as exc:  # AI 不可用 / 超时 / 结构异常 → 降级本地样例
        logger.warning("generate_reading failed: %s: %s", type(exc).__name__, exc)
        fallback = build_fallback(words, req.libName)
        agnes_client._rebalance_answers(fallback["questions"])
        fallback["source"] = "fallback"
        fallback["error"] = "AI 服务暂时不可用，已切换本地样例"
        return fallback


@app.post("/api/generate-exercise")
async def generate_exercise(req: ExerciseRequest, request: Request):
    _check_api_token(request)
    _check_rate_limit(request)
    words = [w.model_dump() for w in req.words]
    exercise_type = req.type
    try:
        result = await exercises.generate(exercise_type, words, req.libName)
        result["source"] = "agnes"
        result["focusWords"] = [w.get("word_en", "") for w in words[:6]]
        return result
    except Exception as exc:  # AI 不可用 / 超时 / 结构异常 → 降级本地样例
        logger.warning("generate_exercise failed: %s: %s", type(exc).__name__, exc)
        fallback = exercises.build_fallback(exercise_type, words, req.libName)
        fallback["source"] = "fallback"
        fallback["error"] = "AI 服务暂时不可用，已切换本地样例"
        return fallback


if __name__ == "__main__":
    import uvicorn

    host = os.environ.get("SERVER_HOST", "0.0.0.0")  # 真机需从局域网访问，默认监听所有网卡
    port = int(os.environ.get("SERVER_PORT", "8000"))
    uvicorn.run(app, host=host, port=port)
