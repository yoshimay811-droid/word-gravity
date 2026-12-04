"""AI 不可用时的本地降级样例，保证演示流程不中断。"""


def build_fallback(words, lib_name):
    picked = [w.get("word_en", "") for w in words[:6] if w.get("word_en")]
    if picked:
        if len(picked) == 1:
            words_phrase = f"words such as {picked[0]}"
        else:
            joined = ", ".join(picked[:-1])
            words_phrase = f"words such as {joined} and {picked[-1]}"
        passage = (
            f"Learning English takes steady practice. Every day we meet new words, "
            f"and trying to use them in context helps us remember. In this short passage, "
            f"{words_phrase} appear naturally. Reading a simple text "
            f"after memorizing vocabulary is a good way to review what we have learned. "
            f"It turns isolated words into a living story, and the more we read, the more "
            f"confident we become."
        )
        focus = picked[0] if picked else "word"
        questions = [
            {
                "type": "detail",
                "question": "What does the writer say helps us remember new words?",
                "options": ["Writing them many times", "Using them in context", "Listening to music", "Skipping hard words"],
                "answer": 1,
                "explanation": "短文提到把单词放到语境（context）中使用有助于记忆。",
            },
            {
                "type": "guess",
                "question": 'The word "steady" in the first sentence most probably means:',
                "options": ["quick and sudden", "regular and continuing", "noisy", "careless"],
                "answer": 1,
                "explanation": "steady practice 指持续、稳定的练习，对应 regular and continuing。",
            },
            {
                "type": "detail",
                "question": "According to the passage, what happens when we read more?",
                "options": ["We forget faster", "We become more confident", "We stop reviewing", "We learn fewer words"],
                "answer": 1,
                "explanation": "短文结尾提到读得越多越自信。",
            },
            {
                "type": "main",
                "question": "What is the main idea of this passage?",
                "options": ["Why vocabulary review through reading helps", "How to pass a grammar exam", "The history of the English language", "Different ways to spell words"],
                "answer": 0,
                "explanation": "全文围绕背词后通过阅读巩固词汇展开，对应主旨项。",
            },
        ]
    else:
        passage = (
            "Welcome to your daily reading. A short text after memorizing words can "
            "help you review them in context. Try to read it carefully, then answer the "
            "questions below to check your understanding."
        )
        questions = [
            {
                "type": "detail",
                "question": "What is this short text mainly for?",
                "options": ["Reviewing words in context", "Recording exam scores", "Designing a poster", "Booking a trip"],
                "answer": 0,
                "explanation": "短文用于在语境中复习当天所学词汇。",
            },
            {
                "type": "guess",
                "question": 'The word "context" most probably refers to:',
                "options": ["the surrounding situation or sentence", "a kind of weather", "a math formula", "a music style"],
                "answer": 0,
                "explanation": "context 此处指单词所处的句子与语境。",
            },
            {
                "type": "detail",
                "question": "What should you do after reading the text?",
                "options": ["Answer the questions", "Close the app at once", "Delete your wordbook", "Change the password"],
                "answer": 0,
                "explanation": "读完后回答题目以检查理解。",
            },
            {
                "type": "main",
                "question": "The best title for this text would be:",
                "options": ["Daily Reading Review", "Online Shopping Guide", "City Traffic Map", "Recipe for Dinner"],
                "answer": 0,
                "explanation": "主旨为日常阅读复习，对应 Daily Reading Review。",
            },
        ]

    return {
        "title": f"Daily Reading · {lib_name or 'General'}",
        "passage": passage,
        "questions": questions,
        "focusWords": picked,
    }
