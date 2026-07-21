"""Airtable API client. Reads from base using server-side token (no keys in frontend)."""
import asyncio
import logging
import httpx
from typing import Any, Optional

from .config import (
    AIRTABLE_TOKEN,
    AIRTABLE_BASE_ID,
    AIRTABLE_TABLE_PAPERS,
    AIRTABLE_TABLE_SURVEYS,
    AIRTABLE_TABLE_QUESTIONS,
    AIRTABLE_VIEW_PAPERS,
    AIRTABLE_VIEW_SURVEYS,
    AIRTABLE_VIEW_QUESTIONS,
    AIRTABLE_RATE_LIMIT_MAX_RETRIES,
    AIRTABLE_RATE_LIMIT_BASE_DELAY,
)

# Global rate limiter: max 3.5 req/s across all Airtable calls.
# Airtable allows 5 req/s per base; staying at 3.5 prevents 429 cascades
# that cause 30-second Retry-After waits.
_rate_lock: Optional[asyncio.Lock] = None
_last_request_at: float = 0.0
_MIN_REQUEST_INTERVAL = 1.0 / 3.5  # ~286ms between requests

# Deduplicate concurrent full-table fetches (warmup vs request handlers).
_inflight_lock: Optional[asyncio.Lock] = None
_inflight_fetches: dict[str, asyncio.Task] = {}


def _get_rate_lock() -> asyncio.Lock:
    global _rate_lock
    if _rate_lock is None:
        _rate_lock = asyncio.Lock()
    return _rate_lock


def _get_inflight_lock() -> asyncio.Lock:
    global _inflight_lock
    if _inflight_lock is None:
        _inflight_lock = asyncio.Lock()
    return _inflight_lock


async def _acquire_rate_slot() -> None:
    """Wait until we can safely fire another Airtable request."""
    global _last_request_at
    async with _get_rate_lock():
        now = asyncio.get_running_loop().time()
        wait = _MIN_REQUEST_INTERVAL - (now - _last_request_at)
        if wait > 0:
            await asyncio.sleep(wait)
        _last_request_at = asyncio.get_running_loop().time()

logger = logging.getLogger(__name__)

AIRTABLE_API_BASE = "https://api.airtable.com/v0"


def _headers() -> dict[str, str]:
    if not AIRTABLE_TOKEN:
        raise ValueError("AIRTABLE_TOKEN is not set")
    return {
        "Authorization": f"Bearer {AIRTABLE_TOKEN}",
        "Content-Type": "application/json",
    }


def _url(table_name: str, record_id: Optional[str] = None) -> str:
    base = f"{AIRTABLE_API_BASE}/{AIRTABLE_BASE_ID}/{table_name}"
    if record_id:
        return f"{base}/{record_id}"
    return base


async def _request_with_retry(
    method: str,
    url: str,
    *,
    params: Optional[dict[str, Any]] = None,
    max_retries: Optional[int] = None,
    base_delay: float = 1.0,
) -> httpx.Response:
    """Perform request with global rate limiting and 429 retry/exponential backoff."""
    max_retries = max_retries if max_retries is not None else AIRTABLE_RATE_LIMIT_MAX_RETRIES
    base_delay = base_delay or AIRTABLE_RATE_LIMIT_BASE_DELAY
    last_exception: Optional[Exception] = None
    for attempt in range(max_retries + 1):
        await _acquire_rate_slot()
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                r = await client.request(method, url, headers=_headers(), params=params)
            if r.status_code == 429:
                delay = base_delay * (2 ** attempt)
                retry_after = r.headers.get("Retry-After")
                if retry_after and retry_after.isdigit():
                    delay = max(delay, float(retry_after))
                logger.warning("Airtable 429 rate limit, retrying in %.1fs (attempt %d)", delay, attempt + 1)
                await asyncio.sleep(delay)
                continue
            return r
        except httpx.HTTPError as e:
            last_exception = e
            if attempt < max_retries:
                delay = base_delay * (2 ** attempt)
                logger.warning(
                    "Airtable request error [%s] %r, retrying in %.1fs (url=%s)",
                    type(e).__name__, e, delay, url,
                )
                await asyncio.sleep(delay)
            else:
                raise
    raise last_exception or RuntimeError("Airtable rate limit: max retries exceeded")


def _table_view(table_kind: str) -> Optional[str]:
    """Return view name for table kind if configured."""
    if table_kind == "papers":
        return AIRTABLE_VIEW_PAPERS or None
    if table_kind == "surveys":
        return AIRTABLE_VIEW_SURVEYS or None
    if table_kind == "questions":
        return AIRTABLE_VIEW_QUESTIONS or None
    return None


async def fetch_records(
    table_name: str,
    table_kind: Optional[str] = None,
    *,
    page_size: int = 100,
    offset: Optional[str] = None,
    filter_formula: Optional[str] = None,
    sort: Optional[list[dict[str, str]]] = None,
    view_name: Optional[str] = None,
) -> tuple[list[dict[str, Any]], Optional[str]]:
    """Fetch one page of records. Returns (records, next_offset or None).
    When view_name (or env view for table_kind) is set, requests use view= and Airtable returns view-filtered/sorted data.
    """
    params: dict[str, Any] = {"pageSize": min(page_size, 100)}
    if offset:
        params["offset"] = offset
    # Prefer explicit view_name, then env-based view for table_kind
    view = view_name or (table_kind and _table_view(table_kind))
    if view:
        params["view"] = view
    else:
        if filter_formula:
            params["filterByFormula"] = filter_formula
        if sort:
            params["sort"] = sort

    r = await _request_with_retry("GET", _url(table_name), params=params)
    r.raise_for_status()
    data = r.json()
    records = list(data.get("records", []))
    next_offset = data.get("offset")
    return records, next_offset


async def fetch_all_records(
    table_name: str,
    table_kind: Optional[str] = None,
    *,
    page_size: int = 100,
    filter_formula: Optional[str] = None,
    sort: Optional[list[dict[str, str]]] = None,
    view_name: Optional[str] = None,
) -> list[dict[str, Any]]:
    """Fetch all records with full pagination (handles multiple pages and 429).

    Concurrent unfiltered full-table fetches for the same table share one in-flight
    request so startup warmup and /api/questions do not double-hit Airtable.
    """
    if filter_formula or sort:
        return await _fetch_all_records_impl(
            table_name,
            table_kind=table_kind,
            page_size=page_size,
            filter_formula=filter_formula,
            sort=sort,
            view_name=view_name,
        )

    view = view_name or (table_kind and _table_view(table_kind)) or ""
    key = f"{table_name}|{view}"
    async with _get_inflight_lock():
        existing = _inflight_fetches.get(key)
        if existing is not None and not existing.done():
            task = existing
        else:
            task = asyncio.create_task(
                _fetch_all_records_impl(
                    table_name,
                    table_kind=table_kind,
                    page_size=page_size,
                    filter_formula=None,
                    sort=None,
                    view_name=view_name,
                )
            )
            _inflight_fetches[key] = task
    try:
        return await task
    finally:
        async with _get_inflight_lock():
            if _inflight_fetches.get(key) is task and task.done():
                _inflight_fetches.pop(key, None)


async def _fetch_all_records_impl(
    table_name: str,
    table_kind: Optional[str] = None,
    *,
    page_size: int = 100,
    filter_formula: Optional[str] = None,
    sort: Optional[list[dict[str, str]]] = None,
    view_name: Optional[str] = None,
) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    offset: Optional[str] = None
    while True:
        records, offset = await fetch_records(
            table_name,
            table_kind=table_kind,
            page_size=page_size,
            offset=offset,
            filter_formula=filter_formula,
            sort=sort,
            view_name=view_name,
        )
        out.extend(records)
        if not offset:
            break
    return out


async def fetch_record_by_id(table_name: str, record_id: str) -> Optional[dict[str, Any]]:
    """Fetch a single record by ID (with 429 retry)."""
    r = await _request_with_retry("GET", _url(table_name, record_id))
    if r.status_code == 404:
        return None
    r.raise_for_status()
    return r.json()


# Table name and kind helpers for use in routers
def papers_table() -> str:
    return AIRTABLE_TABLE_PAPERS


def surveys_table() -> str:
    return AIRTABLE_TABLE_SURVEYS


def questions_table() -> str:
    return AIRTABLE_TABLE_QUESTIONS


def table_kind_papers() -> str:
    return "papers"


def table_kind_surveys() -> str:
    return "surveys"


def table_kind_questions() -> str:
    return "questions"
