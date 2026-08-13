"""Papers API: list/search and detail."""
from typing import Any
from fastapi import APIRouter, Query, HTTPException

from ..airtable_client import (
    fetch_all_records,
    fetch_record_by_id,
    papers_table,
    surveys_table,
    questions_table,
    table_kind_papers,
    table_kind_surveys,
    table_kind_questions,
)
from ..config import DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE
from ..models.papers import PaperSummary, PaperDetail, PaperListResponse, SurveyRef, QuestionRef
from ..utils.caching import cache_get, cache_set
from ..utils.normalize import normalize_paper, normalize_survey, normalize_question
from ..utils.filters import paper_matches
from ..utils.topic_index import QUESTIONS_BY_ID_CACHE_KEY

router = APIRouter(prefix="/api/papers", tags=["papers"])


def _backfill_paper_country(normalized: list[dict], surveys_raw: list[dict] | None) -> None:
    """Papers carry no Country field of their own — pull it from a linked survey.

    Mutates `normalized` in place, filling `country` only where missing.
    """
    if not surveys_raw:
        return
    country_by_paper_id: dict[str, str] = {}
    for s in surveys_raw:
        sn = normalize_survey(s)
        pid = sn.get("paper_id")
        if isinstance(pid, list):
            pid = pid[0] if pid else None
        c = sn.get("country")
        if pid and c and str(pid) not in country_by_paper_id:
            country_by_paper_id[str(pid)] = c
    for n in normalized:
        if not n.get("country"):
            c = country_by_paper_id.get(n.get("id")) or country_by_paper_id.get(
                str(n.get("document_id") or "")
            )
            if c:
                n["country"] = c


@router.get("", response_model=PaperListResponse)
async def list_papers(
    q: str | None = Query(None, description="Keyword search in title"),
    country: str | None = Query(None),
    year_min: int | None = Query(None, alias="year_min"),
    year_max: int | None = Query(None, alias="year_max"),
    source: str | None = Query(None, description="Source organization"),
    page: int = Query(1, ge=1),
    page_size: int = Query(DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE),
):
    cache_key = "papers:all"
    raw = cache_get(cache_key)
    if raw is None:
        raw = await fetch_all_records(papers_table(), table_kind_papers())
        cache_set(cache_key, raw)
    normalized = [normalize_paper(r) for r in raw]
    if country:
        surveys_raw = cache_get("surveys:all")
        if surveys_raw is None:
            surveys_raw = await fetch_all_records(surveys_table(), table_kind_surveys())
            cache_set("surveys:all", surveys_raw)
        _backfill_paper_country(normalized, surveys_raw)
    filtered = [n for n in normalized if paper_matches(n, q, country, year_min, year_max, source)]
    total = len(filtered)
    start = (page - 1) * page_size
    page_recs = filtered[start : start + page_size]
    return PaperListResponse(
        papers=[PaperSummary(**{k: v for k, v in p.items() if k in PaperSummary.model_fields}) for p in page_recs],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{paper_id}", response_model=PaperDetail)
async def get_paper(paper_id: str):
    cache_key = f"paper:{paper_id}"
    cached = cache_get(cache_key)
    if cached:
        return PaperDetail(**cached)

    # Fast path: record is already in the warm bulk cache — no Airtable round-trip.
    papers_raw = cache_get("papers:all")
    record = (
        next((r for r in papers_raw if r.get("id") == paper_id), None)
        if papers_raw
        else None
    )

    # Last resort: not synced locally yet (e.g. brand-new Airtable record).
    if record is None:
        record = await fetch_record_by_id(papers_table(), paper_id)
        if not record:
            raise HTTPException(status_code=404, detail="Paper not found")
    norm = normalize_paper(record)
    # Load related surveys and questions (by linked record or shared document id)
    all_surveys = cache_get("surveys:all")
    if all_surveys is None:
        all_surveys = await fetch_all_records(surveys_table(), table_kind_surveys())
        cache_set("surveys:all", all_surveys)
    all_questions = cache_get("questions:all")
    if all_questions is None:
        all_questions = await fetch_all_records(questions_table(), table_kind_questions())
        cache_set("questions:all", all_questions)
    # Primary join key: Document ID. Also match by paper record id (recXXX) or linked record.
    doc_id = (norm.get("document_id") or "").strip()
    paper_id_lower = paper_id.lower()
    doc_id_lower = doc_id.lower() if doc_id else None

    def _linked_to_this_paper(linked: Any, their_document_id: str | None = None) -> bool:
        if their_document_id and doc_id and str(their_document_id).strip().lower() == doc_id_lower:
            return True
        if linked is None:
            return False
        if isinstance(linked, list):
            return paper_id in linked or (doc_id and doc_id in linked)
        s = str(linked).strip().lower()
        return s == paper_id_lower or (doc_id_lower and s == doc_id_lower)

    survey_refs = []
    paper_survey_ids: set[str] = set()
    for s in all_surveys:
        sn = normalize_survey(s)
        linked = sn.get("paper_id") or s.get("fields", {}).get("Paper") or s.get("fields", {}).get("Document ID")
        if _linked_to_this_paper(linked, sn.get("document_id")):
            survey_refs.append(SurveyRef(id=sn["id"], country=sn.get("country"), fieldwork_date=sn.get("fieldwork_date"), sample_size=sn.get("sample_size")))
            paper_survey_ids.add(sn["id"])
    # Most questions link to a Survey rather than directly to a Paper (see
    # utils/normalize.py). A question belongs to this paper if it links to it
    # directly, OR if it links to one of this paper's surveys.
    #
    # Prefer the already-normalized+resolved question map built for the topic
    # index over re-normalizing all raw records here — re-running
    # normalize_question() on 10k+ records per paper-detail request was the
    # dominant cost of this endpoint (~1s+). Falls back to raw normalization
    # only if that cache isn't populated yet (e.g. just after startup).
    questions_by_id = cache_get(QUESTIONS_BY_ID_CACHE_KEY)
    question_refs = []
    if questions_by_id:
        for qn in questions_by_id.values():
            linked = qn.get("paper_id")
            qsid = qn.get("survey_id")
            if isinstance(qsid, list):
                qsid = qsid[0] if qsid else None
            if _linked_to_this_paper(linked, qn.get("document_id")) or (qsid and qsid in paper_survey_ids):
                question_refs.append(QuestionRef(id=qn["id"], question_text_snippet=qn.get("question_text_snippet"), category=qn.get("category"), topics=qn.get("topics")))
    else:
        for q in all_questions:
            qn = normalize_question(q)
            linked = qn.get("paper_id") or q.get("fields", {}).get("Paper") or q.get("fields", {}).get("Document ID")
            qsid = qn.get("survey_id")
            if isinstance(qsid, list):
                qsid = qsid[0] if qsid else None
            if _linked_to_this_paper(linked, qn.get("document_id")) or (qsid and qsid in paper_survey_ids):
                question_refs.append(QuestionRef(id=qn["id"], question_text_snippet=qn.get("question_text_snippet"), category=qn.get("category"), topics=qn.get("topics")))
    detail = {
        **norm,
        "surveys": survey_refs,
        "questions": question_refs,
    }
    cache_set(cache_key, detail)
    return PaperDetail(**detail)
