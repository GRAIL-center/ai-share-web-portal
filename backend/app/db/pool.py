"""asyncpg pool lifecycle."""
from __future__ import annotations

import logging
from typing import Optional

import asyncpg

from ..config import DATABASE_URL

logger = logging.getLogger(__name__)

_pool: Optional[asyncpg.Pool] = None


async def init_pool() -> None:
    global _pool  # noqa: PLW0603
    if not DATABASE_URL:
        logger.info("DATABASE_URL not set; PostgreSQL Database API disabled")
        return
    if _pool is not None:
        return
    _pool = await asyncpg.create_pool(DATABASE_URL, min_size=1, max_size=10)
    logger.info("PostgreSQL pool ready")


async def close_pool() -> None:
    global _pool  # noqa: PLW0603
    if _pool is not None:
        await _pool.close()
        _pool = None


def get_pool() -> Optional[asyncpg.Pool]:
    return _pool


def pg_enabled() -> bool:
    return bool(DATABASE_URL) and _pool is not None
