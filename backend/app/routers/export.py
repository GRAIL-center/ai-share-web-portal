"""Export API: CSV/JSON download for questions (same filters as list questions).

Uses the same enriched + deduplicated question loader as GET /api/questions,
so exports never contain accidental duplicates and carry resolved year/source.
"""
from fastapi import APIRouter, Query
from fastapi.responses import PlainTextResponse, JSONResponse

from ..utils.csv_export import build_csv_string
from ..utils.home_topic_filter import filter_question_records
from .questions import CacheNotReady, _load_enriched_questions, _warming_response

router = APIRouter(prefix="/api/export", tags=["export"])


async def _filtered_questions(
    q, country, year_min, year_max, category, source, search, response_scale
):
    normalized, papers_by_id, papers_by_document_id = await _load_enriched_questions()
    return filter_question_records(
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
    try:
        filtered = await _filtered_questions(
            q, country, year_min, year_max, category, source, search, response_scale
        )
    except CacheNotReady as e:
        return _warming_response(e.cache_status)
    # Use stable column set for CSV
    rows = [
        {
            "id": r["id"],
            "question_text": r.get("question_text") or r.get("question_text_snippet") or "",
            "country": r.get("country") or "",
            "year": r.get("display_year") or r.get("year") or "",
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
    try:
        filtered = await _filtered_questions(
            q, country, year_min, year_max, category, source, search, response_scale
        )
    except CacheNotReady as e:
        return _warming_response(e.cache_status)
    return JSONResponse(content={"questions": filtered, "total": len(filtered)})
