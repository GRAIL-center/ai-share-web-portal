"""Extract optional multi-value / label fields from raw Airtable `fields` for PostgreSQL sync.

Current AI SHARE normalize maps do not include dedicated Technology columns; these keys are
tried in order. If none match, technologies list is empty (no invented data).
"""
from __future__ import annotations

from typing import Any


def _as_str_list(val: Any) -> list[str]:
    if val is None:
        return []
    if isinstance(val, list):
        return [str(x).strip() for x in val if x is not None and str(x).strip()]
    if isinstance(val, str) and val.strip():
        return [val.strip()]
    return []


def extract_source_display_name(fields: dict[str, Any]) -> str | None:
    for key in ("Source Title", "Source", "Source Organization", "Organization"):
        v = fields.get(key)
        if isinstance(v, str) and v.strip():
            return v.strip()
    return None


def extract_geography_strings(*field_dicts: dict[str, Any]) -> list[str]:
    out: list[str] = []
    keys = ("Respondent Country", "Country", "Region", "Geography")
    for d in field_dicts:
        for k in keys:
            v = d.get(k)
            out.extend(_as_str_list(v))
    return list(dict.fromkeys(out))


def extract_respondent_group_strings(fields: dict[str, Any]) -> list[str]:
    keys = (
        "Respondent Group",
        "Participant Group",
        "Participants",
        "Sample",
        "Population",
    )
    for k in keys:
        v = fields.get(k)
        if v is not None and v != "":
            return _as_str_list(v)
    return []


def extract_technology_strings(fields: dict[str, Any]) -> list[str]:
    """Unique technology labels from Airtable; empty if no known column exists."""
    keys = (
        "Technology",
        "Technologies",
        "AI Technology",
        "Technology mentioned",
        "Technologies mentioned",
        "AI System",
    )
    seen: dict[str, None] = {}
    for k in keys:
        if k not in fields:
            continue
        for s in _as_str_list(fields[k]):
            seen[s] = None
    return list(seen.keys())


def extract_topic_strings(category_normalized: str | None, fields: dict[str, Any]) -> list[str]:
    """Collect unique topic labels from normalized category + Question Topic 1/2/3."""
    out: list[str] = []
    if category_normalized is not None:
        out.extend(_as_str_list(category_normalized))
    for k in (
        "Question Topic 1",
        "Question Topic 2",
        "Question Topic 3",
        "Category",
        "Topic",
        "Topics",
    ):
        if k in fields:
            out.extend(_as_str_list(fields[k]))
    return list(dict.fromkeys(out))
