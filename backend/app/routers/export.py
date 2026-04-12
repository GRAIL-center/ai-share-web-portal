"""Export API: CSV/JSON download for questions (same filters as list questions)."""
from fastapi import APIRouter, Query
from fastapi.responses import PlainTextResponse, JSONResponse

from ..airtable_client import fetch_all_records, papers_table, questions_table, table_kind_papers, table_kind_questions
from ..utils.caching import cache_get, cache_set
from ..utils.normalize import normalize_question, normalize_paper
from ..utils.csv_export import build_csv_string
from ..utils.home_topic_filter import filter_question_records

router = APIRouter(prefix="/api/export", tags=["export"])


@router.get("/questions.csv", response_class=PlainTextResponse)
async def export_questions_csv(
    q: str | None = Query(None),
    country: str | None = Query(None),
    year_min: int | None = Query(None, alias="year_min"),
    year_max: int | None = Query(None, alias="year_max"),
    category: str | None = Query(None),
    source: str | None = Query(None),
    search: str | None = Query(
        None,
        description="Home topic filter: ethics, privacy, bias, governance, safety.",
    ),
    response_scale: str | None = Query(None),
):
    """Download filtered questions as CSV. Query params match GET /api/questions."""
    papers_raw = cache_get("papers:all")
    if papers_raw is None:
        papers_raw = await fetch_all_records(papers_table(), table_kind_papers())
        cache_set("papers:all", papers_raw)
    papers_norm = [normalize_paper(r) for r in papers_raw]
    papers_by_id = {p["id"]: p for p in papers_norm}
    papers_by_document_id = {str(p["document_id"]).strip(): p for p in papers_norm if p.get("document_id")}

    raw = cache_get("questions:all")
    if raw is None:
        raw = await fetch_all_records(questions_table(), table_kind_questions())
        cache_set("questions:all", raw)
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
    # Use stable column set for CSV
    rows = [
        {
            "id": r["id"],
            "question_text": r.get("question_text") or r.get("question_text_snippet") or "",
            "country": r.get("country") or "",
            "year": r.get("year") or "",
            "category": r.get("category") or "",
            "paper_id": r.get("paper_id") or "",
            "paper_title": r.get("paper_title") or "",
        }
        for r in filtered
    ]
    csv_str = build_csv_string(rows)
    return PlainTextResponse(csv_str, media_type="text/csv", headers={"Content-Disposition": "attachment; filename=questions.csv"})


@router.get("/questions.json", response_class=JSONResponse)
async def export_questions_json(
    q: str | None = Query(None),
    country: str | None = Query(None),
    year_min: int | None = Query(None, alias="year_min"),
    year_max: int | None = Query(None, alias="year_max"),
    category: str | None = Query(None),
    source: str | None = Query(None),
    search: str | None = Query(None),
    response_scale: str | None = Query(None),
):
    """Download filtered questions as JSON. Query params match GET /api/questions."""
    papers_raw = cache_get("papers:all")
    if papers_raw is None:
        papers_raw = await fetch_all_records(papers_table(), table_kind_papers())
        cache_set("papers:all", papers_raw)
    papers_norm = [normalize_paper(r) for r in papers_raw]
    papers_by_id = {p["id"]: p for p in papers_norm}
    papers_by_document_id = {str(p["document_id"]).strip(): p for p in papers_norm if p.get("document_id")}

    raw = cache_get("questions:all")
    if raw is None:
        raw = await fetch_all_records(questions_table(), table_kind_questions())
        cache_set("questions:all", raw)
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
    return JSONResponse(content={"questions": filtered, "total": len(filtered)})
