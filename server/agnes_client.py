"""Agnes 开放 API 调用封装（OpenAI 兼容 chat/completions）。"""

import json
import os
import random
import re

import httpx

from prompts import SYSTEM_PROMPT, build_user_message

DEFAULT_BASE_URL = "https://apihub.agnes-ai.com/v1"
DEFAULT_MODEL = "agnes-3.0-flash"

# 解析里出现「选 A / 选项 A / A 项」时不能随意轮转选项位置，避免解析字母与答案冲突
LETTER_REF = re.compile(r"(?:选|选项|答案)\s*[ABCD](?![A-Za-z])|[ABCD]\s*[项)）]")


def _config():
    api_key = os.environ.get("AGNES_API_KEY", "").strip()
    base_url = os.environ.get("AGNES_BASE_URL", DEFAULT_BASE_URL).strip() or DEFAULT_BASE_URL
    model = os.environ.get("AGNES_MODEL", DEFAULT_MODEL).strip() or DEFAULT_MODEL
    return api_key, base_url, model


def _extract_json(text):
    """从模型返回中提取 JSON 对象，兼容 ```json 围栏与前后缀噪声。"""
    cleaned = text.strip()
    fence = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, re.S)
    if fence:
        cleaned = fence.group(1)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError("返回内容中未找到 JSON 对象")
    return json.loads(cleaned[start : end + 1])


def _place_answer(question, target):
    """把正确选项交换到指定下标位置，answer 同步更新。"""
    options = question["options"]
    current = question["answer"]
    if target != current:
        options[target], options[current] = options[current], options[target]
    question["answer"] = target
    return question


def _rebalance_answers(questions):
    """组内轮转答案位置：按选项数循环（4 选项时 A/B/C/D 依次各一次），避免答案集中在同一选项。"""
    offset = random.randrange(4)
    for i, q in enumerate(questions):
        option_count = len(q.get("options") or [])
        if option_count == 0:
            continue
        if LETTER_REF.search(str(q.get("explanation", ""))):
            continue
        _place_answer(q, (i + offset) % option_count)
    return questions


def _validate(data):
    """校验阅读出题结构，补齐缺失的 type 字段。"""
    if not isinstance(data, dict):
        raise ValueError("返回不是对象")
    if not isinstance(data.get("title"), str) or not data["title"].strip():
        raise ValueError("缺少 title")
    if not isinstance(data.get("passage"), str) or not data["passage"].strip():
        raise ValueError("缺少 passage")
    questions = data.get("questions")
    if not isinstance(questions, list) or len(questions) != 4:
        raise ValueError("questions 必须为 4 道")

    normalized = []
    for i, q in enumerate(questions):
        options = q.get("options")
        answer = q.get("answer")
        if not isinstance(options, list) or len(options) != 4:
            raise ValueError(f"第 {i + 1} 题选项必须为 4 个")
        if isinstance(answer, bool) or not isinstance(answer, int) or answer not in (0, 1, 2, 3):
            raise ValueError(f"第 {i + 1} 题 answer 必须为 0-3 的整数")
        norm = {
            "type": q.get("type", "detail"),
            "question": str(q.get("question", "")).strip(),
            "options": [str(o).strip() for o in options],
            "answer": answer,
            "explanation": str(q.get("explanation", "")).strip(),
        }
        normalized.append(norm)

    _rebalance_answers(normalized)
    return {
        "title": data["title"].strip(),
        "passage": data["passage"].strip(),
        "questions": normalized,
    }


async def generate_reading(words, lib_name):
    """调用 Agnes 生成阅读短文与选择题，返回校验后的结构化 dict。"""
    api_key, base_url, model = _config()
    if not api_key:
        raise RuntimeError("未配置 AGNES_API_KEY")

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": build_user_message(words, lib_name)},
    ]
    payload = {
        "model": model,
        "messages": messages,
        "temperature": 0.7,
        "max_tokens": 1200,
        "stream": False,
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(f"{base_url}/chat/completions", json=payload, headers=headers)
        resp.raise_for_status()
        body = resp.json()

    content = body["choices"][0]["message"]["content"]
    parsed = _extract_json(content)
    return _validate(parsed)
