"""Questions API: list/search and detail."""
import logging
import os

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
from ..models.questions import (
    QuestionSummary,
    QuestionDetail,
    QuestionListResponse,
    QuestionDetailBundle,
)
from ..utils.caching import BULK_TTL_SECONDS, cache_get, cache_set
from ..utils.cache_status import get_cache_meta, get_cache_status
from ..utils.dedupe import dedupe_questions
from ..utils.enrich import (
    build_paper_maps,
    build_survey_maps,
    enrich_question_year_source,
    resolve_question_source,
)
from ..utils.normalize import normalize_question, normalize_paper, normalize_survey
from ..utils.home_topic_filter import filter_question_records
from ..utils.question_detail import (
    build_question_detail_bundle,
    find_related_questions,
    resolve_question_links,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/questions", tags=["questions"])

_HOME_TOPICS = frozenset({"ethics", "privacy", "bias", "governance", "safety"})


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


async def _load_enriched_questions() -> tuple[list[dict], dict, dict]:
    """Load from cache only. Does not call Airtable (background warmup owns that)."""
    papers_raw = cache_get("papers:all")
    questions_raw = cache_get("questions:all")
    surveys_raw = cache_get("surveys:all")

    if questions_raw is None:
        raise CacheNotReady(get_cache_status())

    papers_norm = [normalize_paper(r) for r in (papers_raw or [])]
    papers_by_id, papers_by_document_id = build_paper_maps(papers_norm)
    surveys_norm = [normalize_survey(r) for r in (surveys_raw or [])]
    surveys_by_id, surveys_by_code, surveys_by_doc = build_survey_maps(surveys_norm)

    normalized = [normalize_question(r) for r in questions_raw]
    for n in normalized:
        survey, paper, _method = resolve_question_source(
            n, surveys_by_id, surveys_by_code, surveys_by_doc,
            papers_by_id, papers_by_document_id,
        )
        enrich_question_year_source(n, survey, paper)
    # Dedupe BEFORE any filtering/counting/pagination (shared by list, home, exports).
    normalized = dedupe_questions(normalized, log=_dedupe_logging_enabled())
    return normalized, papers_by_id, papers_by_document_id


def _dedupe_logging_enabled() -> bool:
    """Temporary development logging: set DEDUPE_DEBUG=1 to log duplicate drops."""
    return os.environ.get("DEDUPE_DEBUG", "").strip() == "1"


def _to_question_summaries(page_recs: list[dict]) -> list[QuestionSummary]:
    return [
        QuestionSummary(**{k: v for k, v in p.items() if k in QuestionSummary.model_fields})
        for p in page_recs
    ]


async def build_home_topic_preview(topic: str, limit: int = 3) -> dict | None:
    """Build a cached homepage topic payload. Returns None if cache not ready."""
    try:
        normalized, papers_by_id, papers_by_document_id = await _load_enriched_questions()
    except CacheNotReady:
        return None
    filtered = filter_question_records(
        normalized,
        papers_by_id,
        papers_by_document_id,
        None,
        None,
        None,
        None,
        topic,
        None,
        None,
    )
    page_recs = filtered[:limit]
    return {
        "questions": [
            s.model_dump() for s in _to_question_summaries(page_recs)
        ],
        "total": len(filtered),
        "page": 1,
        "page_size": limit,
    }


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
        description="Home topic filter: ethics, privacy, bias, governance, or safety (case-insensitive).",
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
    # Fast path: prefetched homepage topic cards
    cat_key = (category or "").strip().lower()
    if (
        cat_key in _HOME_TOPICS
        and limit is not None
        and limit <= 3
        and page == 1
        and not any([q, country, year_min, year_max, source, response_scale, search])
    ):
        cached = cache_get(f"questions:home:{cat_key}")
        if cached:
            return QuestionListResponse(**cached)

    try:
        normalized, papers_by_id, papers_by_document_id = await _load_enriched_questions()
    except CacheNotReady as e:
        return _warming_response(e.cache_status)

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
    effective_page_size = (
        min(limit, MAX_PAGE_SIZE) if limit is not None else min(page_size, MAX_PAGE_SIZE)
    )
    start = (page - 1) * effective_page_size
    page_recs = filtered[start : start + effective_page_size]
    return QuestionListResponse(
        questions=_to_question_summaries(page_recs),
        total=total,
        page=page,
        page_size=effective_page_size,
    )


async def _load_surveys_normalized() -> list[dict]:
    raw = cache_get("surveys:all")
    if raw is None:
        return []
    return [normalize_survey(r) for r in raw]


async def _load_papers_maps() -> tuple[dict, dict]:
    papers_raw = cache_get("papers:all")
    if papers_raw is None:
        return {}, {}
    papers_norm = [normalize_paper(r) for r in papers_raw]
    papers_by_id = {p["id"]: p for p in papers_norm}
    papers_by_doc = {
        str(p["document_id"]).strip(): p for p in papers_norm if p.get("document_id")
    }
    return papers_by_id, papers_by_doc


async def _find_question_record(lookup_key: str) -> dict | None:
    """Find a normalized question by Airtable record id or stable Question ID."""
    questions_raw = cache_get("questions:all")
    if questions_raw is not None:
        for r in questions_raw:
            if r.get("id") == lookup_key:
                return normalize_question(r)
        for r in questions_raw:
            n = normalize_question(r)
            if n.get("question_id") is not None and str(n["question_id"]) == lookup_key:
                return n
    # Single-record fetch only when we already have bulk cache (avoid cold-start stampede)
    if questions_raw is not None and lookup_key.startswith("rec"):
        record = await fetch_record_by_id(questions_table(), lookup_key)
        if record:
            return normalize_question(record)
    if questions_raw is None and lookup_key.startswith("rec"):
        # Allow detail by id even during warming via single-record fetch
        record = await fetch_record_by_id(questions_table(), lookup_key)
        if record:
            return normalize_question(record)
    return None


@router.get("/{question_id}", response_model=None)
async def get_question(question_id: str):
    """One real question + resolved survey/paper + related index questions."""
    cache_key = f"question_bundle:v4:{question_id}"
    cached = cache_get(cache_key)
    if cached:
        return QuestionDetailBundle(**cached)

    questions_raw = cache_get("questions:all")
    if questions_raw is None and get_cache_status() in ("cold", "warming"):
        # Prefer warming signal so the UI can show loading instead of a hard error
        # when related questions cannot be built yet. Still try single-record fetch.
        norm_early = await _find_question_record(question_id)
        if not norm_early:
            return _warming_response()

    papers_by_id, papers_by_doc = await _load_papers_maps()
    surveys_norm = await _load_surveys_normalized()
    surveys_by_id = {s["id"]: s for s in surveys_norm}

    if questions_raw is None:
        questions_raw = []

    norm = await _find_question_record(question_id)
    if not norm:
        if get_cache_status() in ("cold", "warming"):
            return _warming_response()
        raise HTTPException(status_code=404, detail="Question not found")

    survey, paper, method = resolve_question_links(
        norm, surveys_by_id, papers_by_id, papers_by_doc
    )
    enrich_question_year_source(norm, survey, paper)

    all_norm = dedupe_questions([normalize_question(r) for r in questions_raw])
    related = find_related_questions(norm, all_norm)

    logger.info(
        "[question-detail] lookup=%s question=%s survey=%s paper=%s method=%s related=%d",
        question_id,
        norm.get("id"),
        survey.get("id") if survey else None,
        paper.get("id") if paper else None,
        method,
        len(related),
    )

    bundle = build_question_detail_bundle(norm, survey, paper, related, method)
    cache_set(cache_key, bundle, ttl_seconds=BULK_TTL_SECONDS)
    return QuestionDetailBundle(**bundle)
