"""Homepage topic tabs: keyword match on question snippet + paper title + category.

Aligned with frontend `lib/topicMapping.ts` TOPIC_KEYWORDS.
"""

from __future__ import annotations

from .filters import question_matches

HOME_TOPICS = frozenset({"Ethics", "Privacy", "Bias", "Governance", "Safety"})

HOME_TOPIC_KEYWORDS: dict[str, list[str]] = {
    "Ethics": [
        "ethics",
        "ethical",
        "moral",
        "fairness",
        "accountability",
    ],
    "Privacy": [
        "privacy",
        "data",
        "surveillance",
        "personal information",
        "tracking",
    ],
    "Bias": [
        "bias",
        "discrimination",
        "fairness",
        "stereotype",
        "race",
        "gender",
    ],
    "Governance": [
        "governance",
        "regulation",
        "policy",
        "law",
        "government",
        "oversight",
    ],
    "Safety": [
        "safety",
        "risk",
        "harm",
        "dangerous",
        "threat",
        "security",
    ],
}

_SEARCH_TO_TOPIC: dict[str, str] = {
    "ethics": "Ethics",
    "privacy": "Privacy",
    "bias": "Bias",
    "governance": "Governance",
    "safety": "Safety",
}


def resolve_topic_from_search(search: str | None) -> str | None:
    if not search or not str(search).strip():
        return None
    key = str(search).strip().lower()
    return _SEARCH_TO_TOPIC.get(key)


def filter_question_records(
    normalized: list[dict],
    papers_by_id: dict,
    papers_by_document_id: dict | None,
    q: str | None,
    country: str | None,
    year_min: int | None,
    year_max: int | None,
    category: str | None,
    source: str | None,
    search: str | None,
    response_scale: str | None = None,
) -> list[dict]:
    topic = resolve_topic_from_search(search)
    doc_id_map = papers_by_document_id or {}
    return [
        n
        for n in normalized
        if (not topic or question_matches_home_topic(topic, n))
        and question_matches(
            n,
            papers_by_id,
            q,
            country,
            year_min,
            year_max,
            category,
            source,
            doc_id_map,
            response_scale=response_scale,
        )
    ]


def _category_as_string(category: object) -> str:
    if isinstance(category, str):
        return category
    if category is None:
        return ""
    if isinstance(category, (int, float, bool)):
        return str(category)
    if isinstance(category, list):
        return " ".join(str(x) for x in category if x is not None)
    return ""


def topic_haystack(norm: dict) -> str:
    snip = norm.get("question_text_snippet") or norm.get("question_text") or ""
    title = norm.get("paper_title") or ""
    cat = _category_as_string(norm.get("category"))
    topics = norm.get("topics")
    topics_s = ""
    if isinstance(topics, list):
        topics_s = " ".join(str(t) for t in topics if t is not None)
    return f"{snip} {title} {cat} {topics_s}".lower()


def question_matches_home_topic(topic: str, norm: dict) -> bool:
    if topic not in HOME_TOPICS:
        return False
    hay = topic_haystack(norm)
    return any(kw.lower() in hay for kw in HOME_TOPIC_KEYWORDS[topic])
