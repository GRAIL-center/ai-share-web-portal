"""Cache backend: in-memory (dev, optional cap) or Redis (prod)."""
import json
import time
from typing import Any, Optional

from ..config import CACHE_TTL_SECONDS, REDIS_URL, CACHE_MAX_KEYS

# In-memory store: key -> (value, expires_at_monotonic)
_memory: dict[str, tuple[Any, float]] = {}
_memory_keys_order: list[str] = []

_redis_client: Any = None


def _get_redis_sync():
    global _redis_client
    if _redis_client is not None:
        return _redis_client
    if not REDIS_URL:
        return None
    try:
        import redis
        _redis_client = redis.from_url(REDIS_URL, decode_responses=True)
        return _redis_client
    except Exception:
        return None


def _memory_evict_if_capped() -> None:
    if CACHE_MAX_KEYS <= 0 or len(_memory) <= CACHE_MAX_KEYS:
        return
    while len(_memory) > CACHE_MAX_KEYS and _memory_keys_order:
        k = _memory_keys_order.pop(0)
        _memory.pop(k, None)


def cache_get(key: str) -> Optional[Any]:
    client = _get_redis_sync()
    if client:
        try:
            raw = client.get(key)
            if raw is None:
                return None
            return json.loads(raw)
        except Exception:
            pass
    if key not in _memory:
        return None
    value, expires = _memory[key]
    if time.monotonic() > expires:
        del _memory[key]
        if key in _memory_keys_order:
            _memory_keys_order.remove(key)
        return None
    return value


def cache_set(key: str, value: Any, ttl_seconds: Optional[int] = None) -> None:
    ttl = ttl_seconds if ttl_seconds is not None else CACHE_TTL_SECONDS
    client = _get_redis_sync()
    if client:
        try:
            client.set(key, json.dumps(value, default=str), ex=ttl)
            return
        except Exception:
            pass
    _memory[key] = (value, time.monotonic() + ttl)
    if key not in _memory_keys_order:
        _memory_keys_order.append(key)
    _memory_evict_if_capped()


def cache_clear() -> None:
    _memory.clear()
    _memory_keys_order.clear()
    client = _get_redis_sync()
    if client:
        try:
            client.flushdb()
        except Exception:
            pass
