"""Shared question deduplication.

Two stages, applied to normalized (and enriched) question dicts:
  1. Exact-record dedupe by Airtable record ID — a record is never emitted twice.
  2. Logical dedupe of *different* records that are the same question:
     identical normalized wording within the same survey/document/country/
     year/response context. Same wording in a different survey, country,
     year, or response format is kept separate (never over-deduplicate).

When a logical group collapses, the record with the most complete metadata
wins; ties go to the smallest (stable) Airtable record ID. Values are never
merged across records.

Nothing is deleted from Airtable — this only affects API output.
"""

from __future__ import annotations

import logging
import re
import unicodedata
from typing import Any

logger = logging.getLogger(__name__)

_SMART_QUOTES = {
    "\u2018": "'", "\u2019": "'", "\u201a": "'", "\u201b": "'",
    "\u201c": '"', "\u201d": '"', "\u201e": '"',
    "\u2013": "-", "\u2014": "-", "\u2026": "...",
}
_TRAILING_PUNCT_RE = re.compile(r"[\s\.\!\?\;\:,]+$")
_WS_RE = re.compile(r"\s+")


def normalize_text_for_key(text: Any) -> str:
    """Lowercase, collapse whitespace, normalize unicode/smart quotes and trailing punctuation."""
    if text is None:
        return ""
    s = unicodedata.normalize("NFKC", str(text))
    for src, dst in _SMART_QUOTES.items():
        s = s.replace(src, dst)
    s = _WS_RE.sub(" ", s).strip().lower()
    s = _TRAILING_PUNCT_RE.sub("", s)
    return s


def _scalar(val: Any) -> str:
    """First value of linked-record lists; trimmed lowercase string otherwise."""
    if isinstance(val, list):
        val = val[0] if val else None
    if val is None:
        return ""
    return str(val).strip().lower()


def logical_key(question: dict) -> tuple | None:
    """Dedupe key: normalized text + survey + document + country + year + response format.

    Returns None when there is no question text (never collapse text-less records).
    """
    text = normalize_text_for_key(
        question.get("question_text") or question.get("question_text_snippet")
    )
    if not text:
        return None
    return (
        text,
        _scalar(question.get("survey_id")),
        _scalar(question.get("document_id")),
        _scalar(question.get("country")),
        _scalar(question.get("display_year") or question.get("year")),
        normalize_text_for_key(question.get("response_type")),
        normalize_text_for_key(question.get("response_scale")),
    )


_COMPLETENESS_FIELDS = (
    "question_text",
    "survey_id",
    "paper_id",
    "display_year",
    "country",
    "response_type",
    "response_scale",
    "sample_size",
)


def completeness_score(question: dict) -> int:
    """Count of populated metadata fields (used to pick the canonical record)."""
    score = 0
    for field in _COMPLETENESS_FIELDS:
        val = question.get(field)
        if val is None:
            continue
        if isinstance(val, (list, str)) and not str(val).strip():
            continue
        score += 1
    return score


def dedupe_questions(questions: list[dict], *, log: bool = False) -> list[dict]:
    """Return questions without exact-record or logical duplicates, order preserved.

    Must run before total counts, pagination, filter counts, and exports.
    """
    seen_ids: set[str] = set()
    # logical key -> (position of first occurrence, canonical record)
    groups: dict[tuple, list] = {}
    output: list[Any] = []  # entries are either a record dict or a group marker
    dup_id_count = 0
    logical_dup_count = 0

    for q in questions:
        rec_id = str(q.get("id") or "")
        if rec_id:
            if rec_id in seen_ids:
                dup_id_count += 1
                if log:
                    logger.info("[dedupe] exact record repeated: %s", rec_id)
                continue
            seen_ids.add(rec_id)

        key = logical_key(q)
        if key is None:
            output.append(q)
            continue
        group = groups.get(key)
        if group is None:
            marker = [q]  # mutable slot holding the current canonical record
            groups[key] = marker
            output.append(marker)
        else:
            logical_dup_count += 1
            current = group[0]
            q_score, cur_score = completeness_score(q), completeness_score(current)
            # Higher completeness wins; on tie, smaller record ID (stable, fetch-order independent)
            challenger_wins = q_score > cur_score or (
                q_score == cur_score
                and str(q.get("id") or "") < str(current.get("id") or "")
            )
            if challenger_wins:
                group[0] = q
            if log:
                logger.info(
                    "[dedupe] logical duplicate: kept=%s dropped=%s survey=%s text=%r",
                    group[0].get("id"),
                    (current if challenger_wins else q).get("id"),
                    _scalar(q.get("survey_id")),
                    key[0][:80],
                )

    if log and (dup_id_count or logical_dup_count):
        logger.info(
            "[dedupe] input=%d output=%d exact_id_dupes=%d logical_dupes=%d",
            len(questions),
            len(output),
            dup_id_count,
            logical_dup_count,
        )

    return [entry[0] if isinstance(entry, list) else entry for entry in output]


def duplicate_report(questions: list[dict], *, sample_limit: int = 10) -> dict:
    """Diagnostics for /health/duplicates/questions. Only public-safe fields."""
    id_counts: dict[str, int] = {}
    for q in questions:
        rec_id = str(q.get("id") or "")
        id_counts[rec_id] = id_counts.get(rec_id, 0) + 1
    exact_dupes = sum(c - 1 for c in id_counts.values() if c > 1)

    by_key: dict[tuple, list[dict]] = {}
    for q in questions:
        key = logical_key(q)
        if key is None:
            continue
        by_key.setdefault(key, []).append(q)
    dup_groups = {k: v for k, v in by_key.items() if len(v) > 1}

    unique = dedupe_questions(questions)

    samples = []
    for key, members in list(dup_groups.items())[:sample_limit]:
        samples.append(
            {
                "normalized_text": key[0][:160],
                "survey_id": key[1] or None,
                "document_id": key[2] or None,
                "country": key[3] or None,
                "display_year": key[4] or None,
                "response_type": key[5] or None,
                "times_seen": len(members),
                "record_ids": [m.get("id") for m in members],
                "question_ids": [m.get("question_id") for m in members],
            }
        )

    return {
        "total_raw": len(questions),
        "total_unique": len(unique),
        "exact_record_duplicates": exact_dupes,
        "logical_duplicate_groups": len(dup_groups),
        "logical_duplicate_extra_records": sum(len(v) - 1 for v in dup_groups.values()),
        "sample_groups": samples,
    }
