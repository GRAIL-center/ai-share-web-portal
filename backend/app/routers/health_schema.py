"""Health and schema validation: GET /health/schema — validate Airtable connection and required fields.

Fails loudly with helpful error messages if token, base, table, or view is wrong.
"""
from fastapi import APIRouter, HTTPException

from ..config import (
    AIRTABLE_TOKEN,
    AIRTABLE_BASE_ID,
    AIRTABLE_TABLE_PAPERS,
    AIRTABLE_TABLE_SURVEYS,
    AIRTABLE_TABLE_QUESTIONS,
    AIRTABLE_VIEW_PAPERS,
    AIRTABLE_VIEW_SURVEYS,
    AIRTABLE_VIEW_QUESTIONS,
)
from ..airtable_client import fetch_records, papers_table, surveys_table, questions_table
from ..utils.normalize import (
    PAPER_FIELD_MAP,
    SURVEY_FIELD_MAP,
    QUESTION_FIELD_MAP,
)

router = APIRouter(prefix="/health", tags=["health"])

# Required for papers list and paper→survey→question linking
REQUIRED_PAPER_KEYS = ["document_id", "title"]
# Required for survey display (linking can be via Paper link or Document ID)
REQUIRED_SURVEY_KEYS = ["country"]
# Required for question list and detail
REQUIRED_QUESTION_KEYS = ["question_text", "category"]


def _check_config() -> list[str]:
    """Return list of configuration errors (empty if ok)."""
    errors = []
    if not AIRTABLE_TOKEN or AIRTABLE_TOKEN == "pat_xxx":
        errors.append("AIRTABLE_TOKEN is missing or placeholder. Set a read-only token (scopes: data.records:read, schema.bases:read).")
    if not AIRTABLE_BASE_ID or AIRTABLE_BASE_ID == "app_xxx":
        errors.append("AIRTABLE_BASE_ID is missing or placeholder. Find it in the Airtable base URL.")
    if not AIRTABLE_TABLE_PAPERS:
        errors.append("AIRTABLE_TABLE_PAPERS is empty. Use exact table name from the base (e.g. 'Paper-level Information').")
    if not AIRTABLE_TABLE_SURVEYS:
        errors.append("AIRTABLE_TABLE_SURVEYS is empty.")
    if not AIRTABLE_TABLE_QUESTIONS:
        errors.append("AIRTABLE_TABLE_QUESTIONS is empty.")
    return errors


async def _check_table(
    table_name: str,
    table_kind: str,
    view_name: str | None,
    required_api_fields: list[str],
    field_map: dict,
) -> dict:
    """Fetch one record (using view if set). Return ok, error message, and which fields exist."""
    try:
        records, _ = await fetch_records(
            table_name, table_kind=table_kind, page_size=1
        )
    except ValueError as e:
        return {
            "ok": False,
            "table": table_name,
            "view": view_name,
            "error": str(e),
            "hint": "Check AIRTABLE_TOKEN and AIRTABLE_BASE_ID.",
            "fields_found": [],
            "required_missing": required_api_fields,
        }
    except Exception as e:
        err = str(e).lower()
        hint = "Check table name (exact spelling/case) and that the token has data.records:read."
        if "401" in err or "unauthorized" in err:
            hint = "Token invalid or expired. Create a new read-only token (data.records:read + schema.bases:read)."
        elif "403" in err or "forbidden" in err:
            hint = "Token lacks permission or base is not shared with the token's scope."
        elif "404" in err or "not found" in err:
            hint = "Base ID or table name wrong. Table name must match exactly (e.g. 'Paper-level Information')."
        elif "422" in err or "invalid" in err:
            hint = "View name may be wrong. Use exact view name from Airtable or leave AIRTABLE_VIEW_* unset."
        return {
            "ok": False,
            "table": table_name,
            "view": view_name,
            "error": str(e),
            "hint": hint,
            "fields_found": [],
            "required_missing": required_api_fields,
        }
    if not records:
        return {
            "ok": True,
            "table": table_name,
            "view": view_name,
            "message": "no records in table (or view filters all out)",
            "fields_found": [],
            "required_missing": [] if not required_api_fields else required_api_fields,
        }
    raw_fields = records[0].get("fields", {})
    # Which API fields we can populate from Airtable columns
    found = []
    for api_name, candidates in field_map.items():
        for c in candidates:
            if c in raw_fields:
                found.append(api_name)
                break
        else:
            for key in raw_fields:
                if any(key.strip().lower() == c.lower() for c in candidates):
                    found.append(api_name)
                    break
    missing = [f for f in required_api_fields if f not in found]
    return {
        "ok": len(missing) == 0,
        "table": table_name,
        "view": view_name,
        "airtable_columns_seen": list(raw_fields.keys()),
        "fields_found": found,
        "required_missing": missing,
    }


@router.get("/schema")
async def health_schema():
    """
    Validate Airtable connection and that required AI-SHARE columns exist.

    - Checks AIRTABLE_TOKEN and AIRTABLE_BASE_ID are set (server-side only).
    - Fetches 1 record from each table (Paper-level, Survey-level, Question-level).
    - Returns status, and for each table: which columns were found (airtable_columns_seen,
      fields_found), which required API fields are missing (required_missing), and ok.

    Use this to confirm the base uses the expected column names before using /search and paper detail.
    """
    config_errors = _check_config()
    if config_errors:
        raise HTTPException(
            status_code=503,
            detail={
                "status": "configuration_error",
                "message": "Backend is not configured for Airtable.",
                "errors": config_errors,
                "tables": None,
            },
        )
    papers_result = await _check_table(
        papers_table(),
        "papers",
        AIRTABLE_VIEW_PAPERS or None,
        REQUIRED_PAPER_KEYS,
        PAPER_FIELD_MAP,
    )
    surveys_result = await _check_table(
        surveys_table(),
        "surveys",
        AIRTABLE_VIEW_SURVEYS or None,
        REQUIRED_SURVEY_KEYS,
        SURVEY_FIELD_MAP,
    )
    questions_result = await _check_table(
        questions_table(),
        "questions",
        AIRTABLE_VIEW_QUESTIONS or None,
        REQUIRED_QUESTION_KEYS,
        QUESTION_FIELD_MAP,
    )
    all_ok = (
        papers_result["ok"]
        and surveys_result["ok"]
        and questions_result["ok"]
    )
    return {
        "status": "ok" if all_ok else "schema_validation_failed",
        "base_id": AIRTABLE_BASE_ID,
        "tables": {
            "papers": papers_result,
            "surveys": surveys_result,
            "questions": questions_result,
        },
    }


@router.get("/duplicates/questions")
async def health_duplicates_questions():
    """Development-only duplicate diagnostics over the enriched question set.

    Compares raw (pre-dedupe) records against the shared dedupe logic and
    returns counts plus sample groups. No coder/internal fields are exposed.
    Disabled when ENVIRONMENT=production.
    """
    import os

    from ..utils.dedupe import duplicate_report
    from ..utils.caching import cache_get
    from ..utils.enrich import (
        build_paper_maps,
        build_survey_maps,
        enrich_question_year_source,
        resolve_question_source,
    )
    from ..utils.normalize import normalize_paper, normalize_question, normalize_survey

    if os.environ.get("ENVIRONMENT", "").strip().lower() == "production":
        raise HTTPException(status_code=404, detail="Not available in production")

    questions_raw = cache_get("questions:all")
    if questions_raw is None:
        raise HTTPException(status_code=503, detail="Question cache not ready yet")

    papers_norm = [normalize_paper(r) for r in (cache_get("papers:all") or [])]
    papers_by_id, papers_by_doc = build_paper_maps(papers_norm)
    surveys_norm = [normalize_survey(r) for r in (cache_get("surveys:all") or [])]
    surveys_by_id, surveys_by_code, surveys_by_doc = build_survey_maps(surveys_norm)

    normalized = [normalize_question(r) for r in questions_raw]
    for n in normalized:
        survey, paper, _ = resolve_question_source(
            n, surveys_by_id, surveys_by_code, surveys_by_doc, papers_by_id, papers_by_doc
        )
        enrich_question_year_source(n, survey, paper)

    return duplicate_report(normalized)
