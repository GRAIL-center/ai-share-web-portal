"""Airtable API client. Reads from base using server-side token (no keys in frontend)."""
import asyncio
import logging
import time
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
    """Perform request with 429 retry/exponential backoff."""
    max_retries = max_retries if max_retries is not None else AIRTABLE_RATE_LIMIT_MAX_RETRIES
    base_delay = base_delay or AIRTABLE_RATE_LIMIT_BASE_DELAY
    last_exception: Optional[Exception] = None
    for attempt in range(max_retries + 1):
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
                logger.warning("Airtable request error %s, retrying in %.1fs", e, delay)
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
    """Fetch all records with full pagination (handles multiple pages and 429)."""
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
        # Small delay between pages to reduce rate-limit risk
        await asyncio.sleep(0.2)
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
