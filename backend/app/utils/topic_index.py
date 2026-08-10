"""Precomputed homepage topic → question-id index.

Built once after cache warm so category=Ethics|Privacy|… requests avoid
scanning all 10k+ questions on every homepage tab click.
"""

from __future__ import annotations

import logging
import time
from typing import Any

from .filters import question_matches
from .topic_category_mapping import HOME_TOPIC_KEYS

logger = logging.getLogger(__name__)

TOPIC_INDEX_CACHE_KEY = "questions:topic_index"
QUESTIONS_BY_ID_CACHE_KEY = "questions:by_id"


def _topic_label(key: str) -> str:
    return key[:1].upper() + key[1:]


def build_topic_index(normalized: list[dict[str, Any]]) -> dict[str, list[str]]:
    """Return {ethics: [ids], privacy: [...], ...} using Topic 1/2/3 + aliases."""
    t0 = time.monotonic()
    index: dict[str, list[str]] = {k: [] for k in HOME_TOPIC_KEYS}
    for n in normalized:
        qid = n.get("id")
        if not qid:
            continue
        qid_s = str(qid)
        for key in HOME_TOPIC_KEYS:
            if question_matches(
                n, {}, None, None, None, None, _topic_label(key), None
            ):
                index[key].append(qid_s)
    elapsed_ms = (time.monotonic() - t0) * 1000
    counts = {k: len(v) for k, v in index.items()}
    logger.info(
        "[topic-index] built in %.0fms scanned=%d counts=%s",
        elapsed_ms,
        len(normalized),
        counts,
    )
    return index


def build_questions_by_id(normalized: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    return {str(n["id"]): n for n in normalized if n.get("id")}


def resolve_from_topic_index(
    index: dict[str, list[str]],
    by_id: dict[str, dict[str, Any]],
    category: str,
    *,
    page: int,
    page_size: int,
) -> tuple[list[dict[str, Any]], int]:
    """Slice enriched records for a home-topic category via the id index."""
    key = category.strip().lower()
    ids = index.get(key) or []
    total = len(ids)
    start = max(0, (page - 1) * page_size)
    page_ids = ids[start : start + page_size]
    page_recs = [by_id[i] for i in page_ids if i in by_id]
    return page_recs, total
