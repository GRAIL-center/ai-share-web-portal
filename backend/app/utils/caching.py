"""Cache backend: in-memory + optional Redis + local file persistence for bulk tables.

Bulk keys (papers:all, questions:all, surveys:all) survive process restarts via:
  1. Redis when REDIS_URL is set and reachable
  2. Local JSON files under CACHE_DIR (dev fallback)

Never replaces a non-empty bulk cache with an empty/failed payload.
"""

from __future__ import annotations

import json
import logging
import os
import time
from pathlib import Path
from typing import Any, Optional

from ..config import CACHE_TTL_SECONDS, REDIS_URL, CACHE_MAX_KEYS

logger = logging.getLogger(__name__)

# In-memory store: key -> (value, expires_at_monotonic)
_memory: dict[str, tuple[Any, float]] = {}
_memory_keys_order: list[str] = []

_redis_client: Any = None

BULK_KEYS = ("papers:all", "questions:all", "surveys:all")
BULK_TTL_SECONDS = 7200  # 2h soft TTL for in-memory/redis; disk has no expiry

_hydrate_saved_at: float | None = None

# Local persistent cache directory (dev / no-Redis fallback)
_DEFAULT_CACHE_DIR = Path(__file__).resolve().parents[2] / ".airtable_cache"


def _cache_dir() -> Path:
    raw = os.environ.get("AIRTABLE_CACHE_DIR", "").strip()
    return Path(raw) if raw else _DEFAULT_CACHE_DIR


def _disk_path(key: str) -> Path:
    safe = key.replace(":", "__").replace("/", "_")
    return _cache_dir() / f"{safe}.json"


def _get_redis_sync():
    global _redis_client
    if _redis_client is False:
        return None
    if _redis_client is not None:
        return _redis_client
    if not REDIS_URL:
        return None
    try:
        import redis

        client = redis.from_url(REDIS_URL, decode_responses=True)
        client.ping()
        _redis_client = client
        return _redis_client
    except Exception as e:
        logger.warning("Redis unavailable (%s); using memory + disk cache", e)
        _redis_client = False  # type: ignore[assignment]
        return None


def _memory_evict_if_capped() -> None:
    if CACHE_MAX_KEYS <= 0 or len(_memory) <= CACHE_MAX_KEYS:
        return
    while len(_memory) > CACHE_MAX_KEYS and _memory_keys_order:
        k = _memory_keys_order.pop(0)
        _memory.pop(k, None)


def _is_empty_bulk(value: Any) -> bool:
    return isinstance(value, list) and len(value) == 0


def cache_get(key: str) -> Optional[Any]:
    # Prefer process memory (avoids Redis JSON round-trips for large derived indexes).
    if key in _memory:
        value, expires = _memory[key]
        if time.monotonic() > expires:
            if key in BULK_KEYS and value and not _is_empty_bulk(value):
                return value
            del _memory[key]
            if key in _memory_keys_order:
                _memory_keys_order.remove(key)
        else:
            return value

    client = _get_redis_sync()
    if client:
        try:
            raw = client.get(key)
            if raw is not None:
                value = json.loads(raw)
                # Hydrate memory so subsequent reads stay local.
                _memory[key] = (value, time.monotonic() + CACHE_TTL_SECONDS)
                if key not in _memory_keys_order:
                    _memory_keys_order.append(key)
                return value
        except Exception:
            pass
    return None


def cache_set(key: str, value: Any, ttl_seconds: Optional[int] = None) -> None:
    """Set cache entry. Bulk keys refuse empty overwrites of existing data."""
    if key in BULK_KEYS and _is_empty_bulk(value):
        existing = cache_get(key)
        if existing and not _is_empty_bulk(existing):
            logger.warning("Refusing to overwrite %s with empty list", key)
            return

    ttl = ttl_seconds if ttl_seconds is not None else CACHE_TTL_SECONDS

    # Derived indexes are process-local only (too large / rebuilt on warm).
    memory_only = key in (
        "questions:topic_index",
        "questions:by_id",
    ) or key.startswith("questions:home:")

    if not memory_only:
        client = _get_redis_sync()
        if client:
            try:
                client.set(key, json.dumps(value, default=str), ex=ttl)
            except Exception as e:
                logger.warning("Redis set failed for %s: %s", key, e)

    _memory[key] = (value, time.monotonic() + ttl)
    if key not in _memory_keys_order:
        _memory_keys_order.append(key)
    _memory_evict_if_capped()

    if key in BULK_KEYS and not _is_empty_bulk(value):
        _persist_disk(key, value)


def _persist_disk(key: str, value: Any) -> None:
    if _is_empty_bulk(value):
        return
    try:
        path = _disk_path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        payload = {
            "key": key,
            "saved_at": time.time(),
            "count": len(value) if isinstance(value, list) else None,
            "data": value,
        }
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(payload, f, default=str)
        tmp.replace(path)
        logger.info("Persisted %s to disk (%s records)", key, payload.get("count"))
    except Exception as e:
        logger.warning("Disk persist failed for %s: %s", key, e)


def load_disk_cache_meta(key: str) -> tuple[Any | None, float | None]:
    """Load bulk key + optional saved_at timestamp from disk."""
    path = _disk_path(key)
    if not path.exists():
        return None, None
    try:
        with open(path, "r", encoding="utf-8") as f:
            payload = json.load(f)
        if isinstance(payload, dict):
            data = payload.get("data")
            saved_at = payload.get("saved_at")
            if isinstance(saved_at, (int, float)):
                return (None if _is_empty_bulk(data) else data), float(saved_at)
            return (None if _is_empty_bulk(data) else data), None
        if isinstance(payload, list) and not _is_empty_bulk(payload):
            return payload, None
        return None, None
    except Exception as e:
        logger.warning("Disk load failed for %s: %s", key, e)
        return None, None


def load_disk_cache(key: str) -> Optional[Any]:
    """Load a bulk key from local disk (used when Redis is down / first boot)."""
    data, _saved = load_disk_cache_meta(key)
    return data


def hydrate_bulk_caches_from_persistent() -> dict[str, int]:
    """On startup: load last-known-good bulk tables into memory (and Redis if up).

    Returns counts loaded per key (0 if missing). Also sets
    `_hydrate_saved_at` to the newest disk saved_at seen (for readiness probes).
    """
    global _hydrate_saved_at
    _hydrate_saved_at = None
    counts: dict[str, int] = {}
    for key in BULK_KEYS:
        data = None
        saved_at: float | None = None
        client = _get_redis_sync()
        if client:
            try:
                raw = client.get(key)
                if raw is not None:
                    data = json.loads(raw)
            except Exception:
                data = None
        if data is None or _is_empty_bulk(data):
            data, saved_at = load_disk_cache_meta(key)
            if data is not None and client:
                try:
                    client.set(key, json.dumps(data, default=str), ex=BULK_TTL_SECONDS)
                except Exception:
                    pass
        if data is not None and not _is_empty_bulk(data):
            _memory[key] = (data, time.monotonic() + BULK_TTL_SECONDS)
            if key not in _memory_keys_order:
                _memory_keys_order.append(key)
            counts[key] = len(data) if isinstance(data, list) else 1
            if saved_at is not None and (
                _hydrate_saved_at is None or saved_at > _hydrate_saved_at
            ):
                _hydrate_saved_at = saved_at
            logger.info("Hydrated %s from persistent cache (%d records)", key, counts[key])
        else:
            counts[key] = 0
    return counts


def last_hydrate_saved_at() -> float | None:
    return _hydrate_saved_at


def cache_clear() -> None:
    _memory.clear()
    _memory_keys_order.clear()
    client = _get_redis_sync()
    if client:
        try:
            client.flushdb()
        except Exception:
            pass
