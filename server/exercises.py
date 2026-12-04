"""趁热打铁 · 拓展练习：语义选词 / 语法（词形 + 介词）/ 拼写辨析。

统一输出结构：
{
  "type": "semantic | grammar | spelling",
  "title": "练习标题",
  "questions": [
    {"kind": "context | form | prep | spell", "question": "...", "options": ["A","B","C","D"],
     "answer": 0, "explanation": "中文解析"}
  ]
}

设计要点：
1. 语法练习拆成「词形」与「介词」两次独立请求，各自校验，避免一次生成里两类题互相挤占；
2. 中文解析禁止引用选项字母（A/B/C/D），因为答案位置会被轮转打乱；
3. 任何一段校验不过就重试，最终仍失败由调用方降级到本地样例。
"""

import asyncio
import re

import agnes_client

PREPOSITIONS = {
    "at", "in", "on", "of", "for", "to", "with", "by", "from", "about",
    "into", "over", "under", "against", "among", "between", "through",
    "during", "before", "after", "despite", "except", "beyond", "within",
    "without", "across", "along", "around", "beside", "upon", "toward",
    "towards", "behind", "below", "above", "near", "off", "out", "up",
    "down", "than", "as", "per", "via", "till", "until", "past", "inside",
    "outside", "onto", "throughout", "concerning", "regarding", "including",
}

# 解析里出现「选 A / 选项 A / A 项」即视为不合格：选项位置会被打乱
LETTER_REF = re.compile(r"(?:选|选项|答案)\s*[ABCD](?![A-Za-z])|[ABCD]\s*[项)）]")
# 题干必须保留挖空占位符，严禁把正确答案直接写进句子
BLANK = re.compile(r"_{2,}")

PROMPTS = {
    "semantic": """你是一名英语词汇教学专家。根据学生当天背过的词汇，设计语境选词练习。

硬性要求：
1. 出 6 道题。每题给出一个完整英文句子（12-22 词），句中必须保留 ____（四个下划线）占位符并挖掉目标词，**严禁把正确选项直接写进句子**；缺占位符即视为不合格。
2. 正确选项必须是给定词汇之一；同一题 4 个选项的时态与词性必须一致（例如都填动词原形，或都填过去式），不要混入形容词、名词等其它词性。
3. 其余 3 个干扰项与正确项词性一致、难度相当，但填入后句子语义不成立或明显不通顺。
4. explanation 用中文说明为什么选它、其余为什么不行；**只能直接写正确选项的单词本身**（例如「abandon 表示放弃…」），严禁出现「选 A」「选项 B」「C 项」这类引用选项字母的表述，因为选项顺序会被打乱。
5. 只输出一个合法 JSON 对象，不要 Markdown 围栏，不要任何额外文字。

JSON 结构：
{"title": "语义练习 · 语境选词", "questions": [{"question": "... ___ ...", "options": ["...","...","...","..."], "answer": 0, "explanation": "..."}]}""",
    "form": """你是一名英语语法教师，设计「词形变化」选择题。

硬性要求：
1. 出 3 道题。题干是一句完整英文句子（12-22 词），句中必须保留 ____（四个下划线）占位符，并紧邻写出括号内的单词原形，例如 "She ____ (decide) to leave last week."，**严禁把正确形态直接写进句子**；缺占位符即视为不合格。
2. 四个选项必须是同一词根的不同形态（时态、语态、比较级、名词化、副词化等），**不能出现任何介词**，也不能出现与词根无关的词。
3. 尽量把学生当天背过的词作为考点词。
4. explanation 用中文讲清语法依据；**只能直接写正确选项的单词本身**，严禁出现「选 A」「选项 B」「C 项」这类引用选项字母的表述。
5. 只输出一个合法 JSON 对象，不要 Markdown 围栏，不要任何额外文字。

JSON 结构：
{"title": "词形变化", "questions": [{"question": "She ____ (decide) to leave last week.", "options": ["decide","decided","deciding","decides"], "answer": 1, "explanation": "..."}]}""",
    "prep": """你是一名英语语法教师，设计「介词填空」选择题。

硬性要求：
1. 出 2 道题。题干是一句完整英文句子（12-22 词），句中必须保留 ____（四个下划线）占位符并挖掉目标介词，**严禁把正确介词直接写进句子**；缺占位符即视为不合格。
2. **四个选项必须全部是介词**（如 in / on / at / of / for / with / from / to / about / into / against），一个非介词都不能出现。
3. 正确答案要与题干构成地道固定搭配，填入后语法与搭配都成立；其余 3 个介词填入后必须语义或搭配明显不成立。
4. 尽量把学生当天背过的词放进句子。
5. explanation 用中文说明搭配依据；**只能直接写正确选项的介词本身**，严禁出现「选 A」「选项 B」「C 项」这类引用选项字母的表述。
6. 只输出一个合法 JSON 对象，不要 Markdown 围栏，不要任何额外文字。

JSON 结构：
{"title": "介词填空", "questions": [{"question": "She is good ____ solving hard problems.", "options": ["at","in","on","with"], "answer": 0, "explanation": "..."}]}""",
    "spelling": """你是一名英语拼写教练，设计「拼写辨析」选择题。

硬性要求：
1. 出 6 道题。每题给出中文释义与首字母提示，学生从 4 个拼写中选出正确的那一个。
2. 正确选项必须是给定词汇。3 个干扰项是与正确拼写高度形近的错误拼写（少字母、双写辅音、i/e 互换、词尾误写），都不是真实单词或与释义不符。
3. explanation 用中文点明易错位置；**只能直接写正确拼写**，严禁出现「选 A」「选项 B」「C 项」这类引用选项字母的表述。
4. 只输出一个合法 JSON 对象，不要 Markdown 围栏，不要任何额外文字。

JSON 结构：
{"title": "拼写辨析 · 形近拼写", "questions": [{"question": "放弃（首字母 a）", "options": ["...","...","...","..."], "answer": 0, "explanation": "..."}]}""",
}

# 对外类型 → [(内部题型, 需要的题量)]
SPEC = {
    "semantic": [("semantic", 6)],
    "grammar": [("form", 3), ("prep", 2)],
    "spelling": [("spelling", 6)],
}

KIND_OF = {
    "semantic": "context",
    "form": "form",
    "prep": "prep",
    "spelling": "spell",
}

DEFAULT_TITLE = {
    "semantic": "语义练习 · 语境选词",
    "grammar": "语法练习 · 词形与介词",
    "spelling": "拼写辨析 · 形近拼写",
}


def build_messages(part, words, lib_name):
    word_lines = "\n".join(
        f"- {w.get('word_en', '')}：{w.get('word_zh', '')}" for w in words
    ) or "（今日暂未提供具体单词，请使用该等级的通用核心词汇）"

    user = f"""词库等级：{lib_name or '通用英语'}
当日已学词汇（英文：释义）：
{word_lines}

请严格按系统约定只输出一个 JSON 对象。"""
    return [
        {"role": "system", "content": PROMPTS[part]},
        {"role": "user", "content": user},
    ]


def _is_prep(word):
    return word.lower().strip(" .(),") in PREPOSITIONS


def _repair_blank(question, answer_word):
    """模型偶尔把正确答案直接写进句子，这里把该词首次出现处替换成 ____ 占位符。"""
    if BLANK.search(question) or not answer_word:
        return question
    pattern = re.compile(rf"(?<![A-Za-z]){re.escape(answer_word)}(?![A-Za-z])", re.I)
    if not pattern.search(question):
        return question
    return pattern.sub("____", question, count=1)


def validate(data, part):
    """通用结构校验 + 分题型硬校验，不合格抛 ValueError 触发重试。"""
    if not isinstance(data, dict):
        raise ValueError("返回不是对象")
    questions = data.get("questions")
    if not isinstance(questions, list) or len(questions) < 2:
        raise ValueError("questions 数量不足")

    normalized = []
    for i, q in enumerate(questions):
        options = q.get("options")
        answer = q.get("answer")
        if not isinstance(options, list) or len(options) != 4:
            raise ValueError(f"第 {i + 1} 题选项必须为 4 个")
        opts = [str(o).strip() for o in options]
        if len({o.lower() for o in opts}) != 4:
            raise ValueError(f"第 {i + 1} 题选项存在重复")
        if isinstance(answer, bool) or not isinstance(answer, int) or answer not in (0, 1, 2, 3):
            raise ValueError(f"第 {i + 1} 题 answer 必须为 0-3 的整数")

        explanation = str(q.get("explanation", "")).strip()
        if LETTER_REF.search(explanation):
            raise ValueError(f"第 {i + 1} 题解析引用了选项字母")

        question = str(q.get("question", "")).strip()
        if part == "spelling":
            question = question
        else:
            question = _repair_blank(question, opts[answer])
            if not BLANK.search(question):
                raise ValueError(f"第 {i + 1} 题题干缺少 ____ 占位符")

        if part == "prep":
            if not all(_is_prep(o) for o in opts):
                raise ValueError(f"第 {i + 1} 题存在非介词选项")
        elif part == "form":
            if sum(1 for o in opts if not _is_prep(o)) < 3:
                raise ValueError(f"第 {i + 1} 题混入了过多介词")

        normalized.append(
            {
                "kind": KIND_OF[part],
                "question": question,
                "options": opts,
                "answer": answer,
                "explanation": explanation,
            }
        )

    return {
        "title": str(data.get("title") or DEFAULT_TITLE.get(part, "练习")).strip(),
        "questions": normalized,
    }


async def _request_part(client, base_url, part, words, lib_name, headers, model):
    last_error = None
    for temperature in (0.5, 0.75, 1.0):
        payload = {
            "model": model,
            "messages": build_messages(part, words, lib_name),
            "temperature": temperature,
            "max_tokens": 1200,
            "stream": False,
        }
        resp = await client.post(f"{base_url}/chat/completions", json=payload, headers=headers)
        resp.raise_for_status()
        body = resp.json()
        content = body["choices"][0]["message"]["content"]
        try:
            return validate(agnes_client._extract_json(content), part)
        except ValueError as exc:
            last_error = exc
    raise RuntimeError(f"{part} 生成校验失败：{last_error}")


async def generate(exercise_type, words, lib_name):
    """按 SPEC 逐段生成并合并；任一段失败整体抛出，由端点降级。"""
    if exercise_type not in SPEC:
        raise ValueError("不支持的练习类型")

    api_key, base_url, model = agnes_client._config()
    if not api_key:
        raise RuntimeError("未配置 AGNES_API_KEY")

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    async with agnes_client.httpx.AsyncClient(timeout=30.0) as client:
        parts = await asyncio.gather(
            *(
                _request_part(client, base_url, part, words, lib_name, headers, model)
                for part, _ in SPEC[exercise_type]
            )
        )

    questions = []
    for (part, count), result in zip(SPEC[exercise_type], parts):
        questions.extend(result["questions"][:count])

    agnes_client._rebalance_answers(questions)

    return {
        "type": exercise_type,
        "title": DEFAULT_TITLE[exercise_type],
        "questions": questions,
        "focusWords": [w.get("word_en", "") for w in words[:6]],
    }


def build_fallback(exercise_type, words, lib_name):
    """本地降级样例：不依赖模型，保证演示流程可走完。"""
    if exercise_type == "semantic":
        questions = [
            {
                "kind": "context",
                "question": "The students were asked to ____ the main idea of the passage in one sentence.",
                "options": ["summarize", "consume", "resemble", "interrupt"],
                "answer": 0,
                "explanation": "summarize 意为概括，符合「用一句话概括主旨」的语境。",
            },
            {
                "kind": "context",
                "question": "Her explanation was so ____ that everyone understood the rule at once.",
                "options": ["clear", "narrow", "bitter", "silent"],
                "answer": 0,
                "explanation": "clear 意为清晰的，与「大家立刻听懂」一致。",
            },
            {
                "kind": "context",
                "question": "He decided to ____ his old habits and start a healthier daily routine.",
                "options": ["abandon", "admire", "borrow", "announce"],
                "answer": 0,
                "explanation": "abandon 意为放弃，与「改掉旧习惯」搭配。",
            },
            {
                "kind": "context",
                "question": "The library provides ____ resources for students who want to read more.",
                "options": ["abundant", "ancient", "angry", "absent"],
                "answer": 0,
                "explanation": "abundant 意为丰富的，修饰资源数量多。",
            },
        ]
    elif exercise_type == "grammar":
        questions = [
            {
                "kind": "form",
                "question": "She ____ (study) English for three years before the exam.",
                "options": ["had studied", "studies", "studying", "study"],
                "answer": 0,
                "explanation": "「for three years before the exam」表示过去某点之前持续，用过去完成时 had studied。",
            },
            {
                "kind": "form",
                "question": "This is the most ____ (use) tool I have ever bought.",
                "options": ["useful", "use", "using", "used"],
                "answer": 0,
                "explanation": "修饰名词 tool 需要形容词，最高级用 the most useful。",
            },
            {
                "kind": "form",
                "question": "The bridge ____ (build) in 1998 and is still in good condition.",
                "options": ["was built", "built", "is building", "builds"],
                "answer": 0,
                "explanation": "桥是被建造的，且时间明确为过去，用一般过去时的被动语态。",
            },
            {
                "kind": "prep",
                "question": "She is good ____ solving difficult math problems.",
                "options": ["at", "in", "on", "with"],
                "answer": 0,
                "explanation": "固定搭配 be good at doing sth，表示擅长做某事。",
            },
            {
                "kind": "prep",
                "question": "The success of the project depends ____ careful planning.",
                "options": ["on", "of", "for", "to"],
                "answer": 0,
                "explanation": "depend on 是固定搭配，表示取决于。",
            },
        ]
    else:
        questions = [
            {
                "kind": "spell",
                "question": "放弃；遗弃（首字母 a）",
                "options": ["abandon", "abandan", "abanddon", "abandonn"],
                "answer": 0,
                "explanation": "abandon 结尾只有一个 n，中间是 a-n-d-o-n。",
            },
            {
                "kind": "spell",
                "question": "丰富的；大量的（首字母 a）",
                "options": ["abundant", "abundent", "abbundant", "abundand"],
                "answer": 0,
                "explanation": "abundant 中间为 bun，词尾为 ant。",
            },
            {
                "kind": "spell",
                "question": "吸收；吸引（首字母 a）",
                "options": ["absorb", "absorbe", "asorb", "absorbb"],
                "answer": 0,
                "explanation": "absorb 是 b-s-o-r-b 结构，没有多余字母。",
            },
            {
                "kind": "spell",
                "question": "抽象的；摘要（首字母 a）",
                "options": ["abstract", "abstrakt", "abstact", "abstrct"],
                "answer": 0,
                "explanation": "abstract 含 str 三段，注意不要漏 r 或把 c 写成 k。",
            },
        ]

    agnes_client._rebalance_answers(questions)
    return {
        "type": exercise_type,
        "title": DEFAULT_TITLE.get(exercise_type, "拓展练习"),
        "questions": questions,
        "focusWords": [w.get("word_en", "") for w in words[:6]],
    }
