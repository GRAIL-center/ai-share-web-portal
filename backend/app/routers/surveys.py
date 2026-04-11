"""Surveys API (minimal: used mainly via paper detail)."""
from fastapi import APIRouter

from ..airtable_client import fetch_all_records, surveys_table, table_kind_surveys
from ..utils.caching import cache_get, cache_set
from ..utils.normalize import normalize_survey
from ..models.surveys import SurveySummary

router = APIRouter(prefix="/api/surveys", tags=["surveys"])


@router.get("", response_model=list[SurveySummary])
async def list_surveys():
    """List all surveys (for admin/debug or future filters)."""
    cache_key = "surveys:all"
    raw = cache_get(cache_key)
    if raw is None:
        raw = await fetch_all_records(surveys_table(), table_kind_surveys())
        cache_set(cache_key, raw)
    normalized = [normalize_survey(r) for r in raw]
    return [SurveySummary(**{k: v for k, v in s.items() if k in SurveySummary.model_fields}) for s in normalized]
