"""word-gravity 本地演示后端：AI 阅读出题接口。

启动：
    cd server
    pip install -r requirements.txt
    python main.py

接口：
    GET  /api/health            健康检查与模型/密钥状态
    POST /api/generate-reading  根据当日已学词生成短文 + 4 道选择题
"""

import os

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import agnes_client
from sample import build_fallback

load_dotenv()

app = FastAPI(title="word-gravity reading service", version="1.0.0")

# 演示阶段仅在本机模拟器调用，放开跨域；上线前应收敛到具体来源
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class WordItem(BaseModel):
    word_en: str = Field(default="")
    word_zh: str = Field(default="")


class ReadingRequest(BaseModel):
    words: list[WordItem] = Field(default_factory=list)
    libName: str = Field(default="通用英语")


@app.get("/api/health")
def health():
    api_key, base_url, model = agnes_client._config()
    return {
        "status": "ok",
        "model": model,
        "baseUrl": base_url,
        "keyConfigured": bool(api_key),
    }


@app.post("/api/generate-reading")
async def generate_reading(req: ReadingRequest):
    words = [w.model_dump() for w in req.words]
    try:
        result = await agnes_client.generate_reading(words, req.libName)
        result["source"] = "agnes"
        result["focusWords"] = [w.get("word_en", "") for w in words[:6]]
        return result
    except Exception as exc:  # AI 不可用 / 超时 / 结构异常 → 降级本地样例
        fallback = build_fallback(words, req.libName)
        agnes_client._rebalance_answers(fallback["questions"])
        fallback["source"] = "fallback"
        fallback["error"] = f"{type(exc).__name__}: {exc}"
        return fallback


if __name__ == "__main__":
    import uvicorn

    host = os.environ.get("SERVER_HOST", "127.0.0.1")
    port = int(os.environ.get("SERVER_PORT", "8000"))
    uvicorn.run(app, host=host, port=port)
