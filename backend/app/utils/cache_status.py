"""Bulk Airtable cache status for readiness probes and request handlers.

States:
  cold      — no data in memory/disk yet; warmup not started or just started
  warming   — background Airtable fetch in progress; may or may not have stale data
  ready     — fresh data loaded from Airtable this process
  stale     — serving last-known-good data while a refresh runs or after refresh failure
  unavailable — no usable data and Airtable refresh failed
"""

from __future__ import annotations

import threading
import time
from datetime import datetime, timezone
from typing import Literal

CacheStatus = Literal["cold", "warming", "ready", "stale", "unavailable"]

_lock = threading.Lock()
_status: CacheStatus = "cold"
_started_at: float | None = None
_ready_at: float | None = None
_last_successful_sync: float | None = None
_last_error: str | None = None
_counts: dict[str, int] = {"papers": 0, "questions": 0, "surveys": 0}


def get_cache_status() -> CacheStatus:
    with _lock:
        return _status


def _iso(ts: float | None) -> str | None:
    if ts is None:
        return None
    return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()


def get_cache_meta() -> dict:
    with _lock:
        return {
            "cache_status": _status,
            "started_at": _started_at,
            "ready_at": _ready_at,
            "last_successful_sync": _last_successful_sync,
            "last_successful_sync_iso": _iso(_last_successful_sync),
            "last_error": _last_error,
            "counts": dict(_counts),
            "has_data": (_counts.get("questions") or 0) > 0,
        }


def set_cache_status(status: CacheStatus, *, error: str | None = None) -> None:
    global _status, _started_at, _ready_at, _last_error, _last_successful_sync
    with _lock:
        _status = status
        if status == "warming" and _started_at is None:
            _started_at = time.time()
        if status == "ready":
            _ready_at = time.time()
            _last_successful_sync = _ready_at
            _last_error = None
        if error is not None:
            # Never echo secrets; callers should pass short safe messages.
            _last_error = str(error)[:300]
        if status == "cold":
            _started_at = None


def mark_successful_sync(ts: float | None = None) -> None:
    global _last_successful_sync, _ready_at
    with _lock:
        now = ts if ts is not None else time.time()
        _last_successful_sync = now
        if _status in ("ready", "stale"):
            _ready_at = now


def set_counts(
    *,
    papers: int | None = None,
    questions: int | None = None,
    surveys: int | None = None,
) -> None:
    with _lock:
        if papers is not None:
            _counts["papers"] = papers
        if questions is not None:
            _counts["questions"] = questions
        if surveys is not None:
            _counts["surveys"] = surveys


def has_questions_data() -> bool:
    with _lock:
        return (_counts.get("questions") or 0) > 0
