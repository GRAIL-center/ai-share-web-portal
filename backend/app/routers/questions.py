"""Questions API: list/search and detail."""
import logging
import time

from fastapi import APIRouter, Query, HTTPException
from fastapi.responses import JSONResponse

from ..airtable_client import (
    fetch_all_records,
    fetch_record_by_id,
    papers_table,
    questions_table,
    surveys_table,
    table_kind_papers,
    table_kind_questions,
    table_kind_surveys,
)
from ..config import DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE
from ..models.questions import QuestionSummary, QuestionDetail, QuestionListResponse
from ..utils.caching import BULK_TTL_SECONDS, cache_get, cache_set
from ..utils.cache_status import get_cache_meta, get_cache_status
from ..utils.normalize import (
    normalize_question,
    normalize_paper,
    normalize_survey,
    resolve_question_paper_and_survey,
)
from ..utils.home_topic_filter import filter_question_records
from ..utils.topic_category_mapping import is_home_topic_category
from ..utils.topic_index import (
    QUESTIONS_BY_ID_CACHE_KEY,
    TOPIC_INDEX_CACHE_KEY,
    build_questions_by_id,
    build_topic_index,
    resolve_from_topic_index,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/questions", tags=["questions"])


class CacheNotReady(Exception):
    """Raised when questions cannot be served yet (no cached data)."""

    def __init__(self, cache_status: str):
        self.cache_status = cache_status
        super().__init__(cache_status)


def _warming_response(cache_status: str | None = None) -> JSONResponse:
    meta = get_cache_meta()
    status = cache_status or meta["cache_status"]
    return JSONResponse(
        status_code=503,
        content={
            "detail": "Cache is warming",
            "cache_status": status,
            "has_data": meta["has_data"],
            "message": "Loading the AI SHARE research database…",
        },
        headers={"Retry-After": "2"},
    )


def _enrich_questions(
    raw: list[dict],
    papers_raw: list[dict] | None,
    surveys_raw: list[dict] | None = None,
) -> tuple[list[dict], dict, dict]:
    papers_norm = [normalize_paper(r) for r in (papers_raw or [])]
    papers_by_id = {p["id"]: p for p in papers_norm}
    papers_by_document_id = {
        str(p["document_id"]).strip(): p for p in papers_norm if p.get("document_id")
    }
    surveys_by_id = {s["id"]: s for s in (normalize_survey(r) for r in (surveys_raw or []))}
    normalized = [normalize_question(r) for r in raw]
    for n in normalized:
        resolve_question_paper_and_survey(n, papers_by_id, papers_by_document_id, surveys_by_id)
    return normalized, papers_by_id, papers_by_document_id


async def _load_enriched_questions() -> tuple[list[dict], dict, dict]:
    """Load from cache only. Background warmup owns Airtable fetches."""
    papers_raw = cache_get("papers:all")
    surveys_raw = cache_get("surveys:all")
    questions_raw = cache_get("questions:all")

    if questions_raw is None:
        raise CacheNotReady(get_cache_status())

    return _enrich_questions(questions_raw, papers_raw, surveys_raw)


def rebuild_topic_index_from_cache() -> dict[str, int] | None:
    """Normalize cached questions, build topic id index + by-id map. Returns counts."""
    questions_raw = cache_get("questions:all")
    if not questions_raw:
        return None
    papers_raw = cache_get("papers:all")
    surveys_raw = cache_get("surveys:all")
    normalized, _papers_by_id, _doc = _enrich_questions(questions_raw, papers_raw, surveys_raw)
    index = build_topic_index(normalized)
    by_id = build_questions_by_id(normalized)
    cache_set(TOPIC_INDEX_CACHE_KEY, index, ttl_seconds=BULK_TTL_SECONDS)
    cache_set(QUESTIONS_BY_ID_CACHE_KEY, by_id, ttl_seconds=BULK_TTL_SECONDS)
    return {k: len(v) for k, v in index.items()}


def _to_question_summaries(page_recs: list[dict]) -> list[QuestionSummary]:
    return [
        QuestionSummary(**{k: v for k, v in p.items() if k in QuestionSummary.model_fields})
        for p in page_recs
    ]


def _log_topic_request(
    *,
    category: str,
    cache_status: str,
    cache_hit: bool,
    scanned: int,
    returned: int,
    total: int,
    elapsed_ms: float,
) -> None:
    msg = (
        f"[topic-request] category={category} cache_status={cache_status} "
        f"cache_hit={cache_hit} scanned={scanned} returned={returned} "
        f"total={total} elapsed_ms={elapsed_ms:.1f}"
    )
    print(msg, flush=True)
    logger.info(msg)


@router.get("", response_model=None)
async def list_questions(
    q: str | None = Query(None, description="Keyword search in question text"),
    country: str | None = Query(None),
    year_min: int | None = Query(None, alias="year_min"),
    year_max: int | None = Query(None, alias="year_max"),
    category: str | None = Query(None),
    source: str | None = Query(None, description="Source organization (paper-level)"),
    response_scale: str | None = Query(
        None,
        description="Filter by response scale; multiple values joined with | (substring match).",
    ),
    search: str | None = Query(
        None,
        description="Legacy home topic keyword filter (prefer category= for homepage tabs).",
    ),
    limit: int | None = Query(
        None,
        ge=1,
        le=MAX_PAGE_SIZE,
        description="When set, caps page size (e.g. homepage preview with limit=3).",
    ),
    page: int = Query(1, ge=1),
    page_size: int = Query(DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE),
):
    t0 = time.monotonic()
    meta = get_cache_meta()
    effective_page_size = (
        min(limit, MAX_PAGE_SIZE) if limit is not None else min(page_size, MAX_PAGE_SIZE)
    )

    # Fast path: home-topic category via precomputed id index (no full scan).
    home_category_only = (
        is_home_topic_category(category)
        and not any([q, country, year_min, year_max, source, response_scale, search])
    )
    if home_category_only and category is not None:
        index = cache_get(TOPIC_INDEX_CACHE_KEY)
        by_id = cache_get(QUESTIONS_BY_ID_CACHE_KEY)
        if index is not None and by_id is not None:
            page_recs, total = resolve_from_topic_index(
                index, by_id, category, page=page, page_size=effective_page_size
            )
            elapsed_ms = (time.monotonic() - t0) * 1000
            _log_topic_request(
                category=category,
                cache_status=meta["cache_status"],
                cache_hit=True,
                scanned=0,
                returned=len(page_recs),
                total=total,
                elapsed_ms=elapsed_ms,
            )
            return QuestionListResponse(
                questions=_to_question_summaries(page_recs),
                total=total,
                page=page,
                page_size=effective_page_size,
            )

    try:
        normalized, papers_by_id, papers_by_document_id = await _load_enriched_questions()
    except CacheNotReady as e:
        return _warming_response(e.cache_status)

    # Opportunistically build index when missing so subsequent tab clicks are fast.
    if home_category_only and cache_get(TOPIC_INDEX_CACHE_KEY) is None:
        index = build_topic_index(normalized)
        by_id = build_questions_by_id(normalized)
        cache_set(TOPIC_INDEX_CACHE_KEY, index, ttl_seconds=BULK_TTL_SECONDS)
        cache_set(QUESTIONS_BY_ID_CACHE_KEY, by_id, ttl_seconds=BULK_TTL_SECONDS)
        if category is not None:
            page_recs, total = resolve_from_topic_index(
                index, by_id, category, page=page, page_size=effective_page_size
            )
            elapsed_ms = (time.monotonic() - t0) * 1000
            _log_topic_request(
                category=category,
                cache_status=meta["cache_status"],
                cache_hit=False,
                scanned=len(normalized),
                returned=len(page_recs),
                total=total,
                elapsed_ms=elapsed_ms,
            )
            return QuestionListResponse(
                questions=_to_question_summaries(page_recs),
                total=total,
                page=page,
                page_size=effective_page_size,
            )

    filtered = filter_question_records(
        normalized,
        papers_by_id,
        papers_by_document_id,
        q,
        country,
        year_min,
        year_max,
        category,
        source,
        search,
        response_scale=response_scale,
    )
    total = len(filtered)
    start = (page - 1) * effective_page_size
    page_recs = filtered[start : start + effective_page_size]
    elapsed_ms = (time.monotonic() - t0) * 1000
    if category and is_home_topic_category(category):
        _log_topic_request(
            category=category,
            cache_status=meta["cache_status"],
            cache_hit=False,
            scanned=len(normalized),
            returned=len(page_recs),
            total=total,
            elapsed_ms=elapsed_ms,
        )
    return QuestionListResponse(
        questions=_to_question_summaries(page_recs),
        total=total,
        page=page,
        page_size=effective_page_size,
    )


@router.get("/{question_id}", response_model=QuestionDetail)
async def get_question(question_id: str):
    cache_key = f"question:{question_id}"
    cached = cache_get(cache_key)
    if cached:
        return QuestionDetail(**cached)

    # Fast path: already fully resolved in the topic-index by-id map (built
    # from the warm bulk cache) — no Airtable round-trip needed.
    by_id = cache_get(QUESTIONS_BY_ID_CACHE_KEY)
    if by_id and question_id in by_id:
        detail = by_id[question_id]
        cache_set(cache_key, detail)
        return QuestionDetail(
            **{k: v for k, v in detail.items() if k in QuestionDetail.model_fields}
        )

    # Next-fastest: record is in the warm bulk cache but the by-id index
    # hasn't been built yet (e.g. right after startup).
    questions_raw = cache_get("questions:all")
    record = (
        next((r for r in questions_raw if r.get("id") == question_id), None)
        if questions_raw
        else None
    )

    # Last resort: not synced locally yet (e.g. brand-new Airtable record) —
    # only now do we pay for a live Airtable lookup.
    if record is None:
        record = await fetch_record_by_id(questions_table(), question_id)
        if not record:
            raise HTTPException(status_code=404, detail="Question not found")
    norm = normalize_question(record)

    papers_raw = cache_get("papers:all")
    if papers_raw is None:
        papers_raw = await fetch_all_records(papers_table(), table_kind_papers())
        cache_set("papers:all", papers_raw)
    papers_norm = [normalize_paper(r) for r in papers_raw]
    papers_by_id = {p["id"]: p for p in papers_norm}
    papers_by_doc = {
        str(p["document_id"]).strip(): p for p in papers_norm if p.get("document_id")
    }

    surveys_raw = cache_get("surveys:all")
    if surveys_raw is None:
        surveys_raw = await fetch_all_records(surveys_table(), table_kind_surveys())
        cache_set("surveys:all", surveys_raw)
    surveys_by_id = {s["id"]: s for s in (normalize_survey(r) for r in surveys_raw)}

    # Most questions link to a Survey rather than directly to a Paper — resolve
    # through the survey when there's no direct paper link (see normalize.py).
    resolve_question_paper_and_survey(norm, papers_by_id, papers_by_doc, surveys_by_id)
    cache_set(cache_key, norm)
    return QuestionDetail(**{k: v for k, v in norm.items() if k in QuestionDetail.model_fields})
