"""Questions API: list/search and detail."""
from fastapi import APIRouter, Query, HTTPException

from ..airtable_client import (
    fetch_all_records,
    fetch_record_by_id,
    papers_table,
    questions_table,
    table_kind_papers,
    table_kind_questions,
)
from ..config import DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE
from ..models.questions import QuestionSummary, QuestionDetail, QuestionListResponse
from ..utils.caching import cache_get, cache_set
from ..utils.normalize import normalize_question, normalize_paper
from ..utils.home_topic_filter import filter_question_records

router = APIRouter(prefix="/api/questions", tags=["questions"])


async def _load_enriched_questions(
) -> tuple[list[dict], dict, dict]:
    papers_raw = cache_get("papers:all")
    if papers_raw is None:
        papers_raw = await fetch_all_records(papers_table(), table_kind_papers())
        cache_set("papers:all", papers_raw)
    papers_norm = [normalize_paper(r) for r in papers_raw]
    papers_by_id = {p["id"]: p for p in papers_norm}
    papers_by_document_id = {
        str(p["document_id"]).strip(): p for p in papers_norm if p.get("document_id")
    }

    cache_key = "questions:all"
    raw = cache_get(cache_key)
    if raw is None:
        raw = await fetch_all_records(questions_table(), table_kind_questions())
        cache_set(cache_key, raw)
    normalized = [normalize_question(r) for r in raw]
    for n in normalized:
        pid = n.get("paper_id")
        if isinstance(pid, list):
            pid = pid[0] if pid else None
        p = papers_by_id.get(pid) if pid else None
        if not p and pid:
            p = papers_by_document_id.get(str(pid).strip())
        if p:
            n.setdefault("year", p.get("year"))
            n.setdefault("paper_title", p.get("title"))
            n["paper_id"] = pid
    return normalized, papers_by_id, papers_by_document_id


def _to_question_summaries(page_recs: list[dict]) -> list[QuestionSummary]:
    return [
        QuestionSummary(**{k: v for k, v in p.items() if k in QuestionSummary.model_fields})
        for p in page_recs
    ]


@router.get("", response_model=QuestionListResponse)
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
    normalized, papers_by_id, papers_by_document_id = await _load_enriched_questions()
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


@router.get("/{question_id}", response_model=QuestionDetail)
async def get_question(question_id: str):
    cache_key = f"question:{question_id}"
    cached = cache_get(cache_key)
    if cached:
        return QuestionDetail(**cached)
    record = await fetch_record_by_id(questions_table(), question_id)
    if not record:
        raise HTTPException(status_code=404, detail="Question not found")
    norm = normalize_question(record)
    pid = norm.get("paper_id")
    if isinstance(pid, list):
        pid = pid[0] if pid else None
    paper_title = paper_doi = None
    if pid:
        papers_raw = cache_get("papers:all")
        if papers_raw is None:
            papers_raw = await fetch_all_records(papers_table(), table_kind_papers())
            cache_set("papers:all", papers_raw)
        papers_norm = [normalize_paper(r) for r in papers_raw]
        papers_by_id = {p["id"]: p for p in papers_norm}
        papers_by_doc = {str(p["document_id"]).strip(): p for p in papers_norm if p.get("document_id")}
        pn = papers_by_id.get(pid) or (papers_by_doc.get(str(pid).strip()) if pid else None)
        if pn:
            paper_title = pn.get("title")
            paper_doi = pn.get("doi")
    detail = {
        **norm,
        "paper_id": pid,
        "paper_title": paper_title,
        "paper_doi": paper_doi,
    }
    cache_set(cache_key, detail)
    return QuestionDetail(**detail)
