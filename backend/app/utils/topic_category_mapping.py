"""UI home-topic labels → Airtable Question Topic values.

Values are based on actual Question Topic 3 options in the AI SHARE base
(plus a few common aliases). Matching is case-insensitive / partial via
`question_matches`.
"""

from __future__ import annotations

# Keys are lowercase UI topic tabs. Values are accepted Airtable labels.
HOME_TOPIC_CATEGORY_ALIASES: dict[str, list[str]] = {
    "ethics": [
        "Ethics",
        "AI Ethics",
        "Ethical Concerns",
    ],
    "privacy": [
        "Privacy",
        "Data Privacy",
        "Safety, privacy, transparency",
    ],
    "bias": [
        "Bias",
        "Fairness and Bias",
        "Algorithmic Bias",
        "Bias, discrimination, stereotype, fairness",
    ],
    "governance": [
        "Governance",
        "AI Governance",
        "Regulation",
    ],
    "safety": [
        "Safety",
        "AI Safety",
        "Risk and Safety",
        "Safety, privacy, transparency",
        "Harm, concern",
    ],
}

HOME_TOPIC_KEYS = tuple(HOME_TOPIC_CATEGORY_ALIASES.keys())


def expand_category_filter(category: str | None) -> list[str]:
    """Return lowercase match needles for a category query param.

    Supports pipe-separated multi-values (portal convention). Home-topic
    labels expand to their Airtable aliases; other values pass through as-is.
    """
    if not category or not str(category).strip():
        return []
    parts = [p.strip() for p in str(category).split("|") if p.strip()]
    needles: list[str] = []
    seen: set[str] = set()
    for part in parts:
        aliases = HOME_TOPIC_CATEGORY_ALIASES.get(part.lower())
        values = aliases if aliases else [part]
        for v in values:
            n = str(v).strip().lower()
            if n and n not in seen:
                seen.add(n)
                needles.append(n)
    return needles


def is_home_topic_category(category: str | None) -> bool:
    if not category or not str(category).strip():
        return False
    return str(category).strip().lower() in HOME_TOPIC_CATEGORY_ALIASES
