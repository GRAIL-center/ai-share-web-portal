"""Normalize Airtable record 'fields' to stable API schema for AI SHARE.

Field names below use EXACT AI-SHARE base column names first; alternates follow
for backwards compatibility. Document ID is the primary join key for papers → surveys → questions.
"""
from datetime import datetime
from typing import Any

from .airtable_extract import extract_topic_strings

# Coders sometimes literally type these instead of leaving a field blank.
_NA_LIKE = {"na", "n/a", "not provided", "unknown", "tbd", "-", ""}


def _is_na_like(value: Any) -> bool:
    return value is None or str(value).strip().lower() in _NA_LIKE


def year_from_value(value: Any) -> int | None:
    """Extract a 4-digit year from a messy Airtable value.

    Handles plain years (2023), ranges ("2019 - 2020", "2022-2023" — takes the
    first/earliest year), ISO dates, and "NA"/"Not provided"/blank sentinels
    (returns None rather than fabricating a year).
    """
    if _is_na_like(value):
        return None
    if isinstance(value, (int, float)):
        y = int(value)
        return y if 1800 <= y <= 3000 else None
    s = str(value).strip()
    if len(s) == 4 and s.isdigit():
        y = int(s)
        return y if 1800 <= y <= 3000 else None
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).year
    except ValueError:
        pass
    for token in s.replace("/", "-").split("-"):
        token = token.strip()
        if len(token) == 4 and token.isdigit():
            y = int(token)
            if 1800 <= y <= 3000:
                return y
    return None


# ---- Papers (Paper-level Information) ----
# Exact AI-SHARE columns: Document ID, Title, Publication Year, Source Title, Authors, DOI/Link
PAPER_FIELD_MAP = {
    "document_id": ["Document ID", "DocumentId", "document_id"],
    "title": ["Title", "Paper Title", "Document Title", "title"],
    "year": ["Publication Year", "Year", "year"],
    "source_title": ["Source Title", "Source", "source_title"],
    "source_organization": ["Source Title", "Source Organization", "Organization", "Source", "source_organization"],
    "authors": ["Authors", "Author", "authors"],
    "doi": ["DOI/Link", "DOI", "doi", "Link", "link"],
    "link": ["DOI/Link", "Link", "URL", "DOI", "link", "url"],
    "country": ["Country", "Region", "country"],
}

# ---- Surveys (Survey-level Information) ----
# Survey ID (record id), Document ID or linked Paper, Respondent Country, Fieldwork Date, Sample Size
#
# This base has no generic "Fieldwork Date" column — it uses "Survey Field
# Dates" / "Survey Field Year" / "Survey Month Start" / "Survey Month End".
# The AI SHARE Papers table has NO year column at all, so the Survey's year
# fields (see normalize_survey) are the primary source of a question's year.
SURVEY_FIELD_MAP = {
    "document_id": ["Document ID", "DocumentId", "document_id"],
    "paper_id": ["Paper", "Document ID", "Paper ID", "Linked Record", "paper_id"],
    "country": ["Respondent Country", "Country", "country"],
    "fieldwork_date": ["Fieldwork Date", "Fieldwork Dates", "Survey Field Dates", "Date", "fieldwork_date"],
    "sample_size": ["Sample Size", "N", "n", "sample_size"],
}

# Columns that can yield a survey's fieldwork year, in priority order.
_SURVEY_YEAR_COLUMNS = (
    "Survey Field Year",
    "Survey Field Dates",
    "Survey Month Start",
    "Survey Month End",
    "Fieldwork Date",
    "Fieldwork Dates",
    "Date",
)

# ---- Questions (Question-level Information) ----
# Question (text), Response scale, Question Topic 1 (category), Respondent Country, linked Survey/Paper
#
# Most AI SHARE questions link to a Survey, not directly to a Paper — the Survey
# record itself carries the actual Paper link (see SURVEY_FIELD_MAP). "Survey"/
# "Survey ID" must NOT be treated as paper_id candidates: that would mislabel a
# Survey record id as if it were a Paper record id, which breaks paper/DOI lookup
# for virtually every question. Use `resolve_question_paper_and_survey` below to
# chain through the linked survey to find the real paper.
QUESTION_FIELD_MAP = {
    "document_id": ["Document ID", "DocumentId", "document_id"],
    "paper_id": ["Paper", "Document ID", "Paper ID", "Linked Record", "paper_id"],
    "survey_id": ["Survey", "Survey ID", "survey_id"],
    "question_text": ["Question", "Question Text", "Question Wording", "Text", "question_text"],
    "response_scale": ["Response scale", "Response Scale", "Scale", "Response Options", "Options", "response_scale"],
    "category": ["Question Topic 1", "Category", "Topic", "Topics", "category"],
    "country": ["Respondent Country", "Country", "country"],
    "fieldwork_date": ["Fieldwork Date", "Date", "fieldwork_date"],
    "sample_size": ["Sample Size", "N", "sample_size"],
}


def _get_field(fields: dict[str, Any], field_map: dict[str, list[str]]) -> dict[str, Any]:
    """Extract normalized fields from Airtable 'fields' dict."""
    result: dict[str, Any] = {}
    for api_name, candidates in field_map.items():
        for c in candidates:
            if c in fields:
                val = fields[c]
                if val is None or val == "":
                    break
                # Airtable linked record fields are lists of record ids
                if api_name in ("paper_id", "survey_id", "document_id") and isinstance(val, list):
                    val = val[0] if val else None
                if val is not None and val != "":
                    result[api_name] = val
                break
        if api_name not in result:
            for key in fields:
                if any(key.strip().lower() == c.lower() for c in candidates):
                    val = fields[key]
                    if val is None or val == "":
                        break
                    if api_name in ("paper_id", "survey_id", "document_id") and isinstance(val, list):
                        val = val[0] if val else None
                    if val is not None and val != "":
                        result[api_name] = val
                    break
    return result


def normalize_paper(record: dict[str, Any]) -> dict[str, Any]:
    """Normalize a paper record from AI SHARE Paper-level Information table."""
    rid = record.get("id", "")
    fields = record.get("fields", {})
    out = _get_field(fields, PAPER_FIELD_MAP)
    out["id"] = rid
    # Ensure we have at least document_id or id for display
    if not out.get("document_id") and rid:
        out.setdefault("document_id", rid)
    return out


def normalize_survey(record: dict[str, Any]) -> dict[str, Any]:
    """Normalize a survey record from AI SHARE Survey-level Information table."""
    rid = record.get("id", "")
    fields = record.get("fields", {})
    out = _get_field(fields, SURVEY_FIELD_MAP)
    out["id"] = rid
    if _is_na_like(out.get("fieldwork_date")):
        out.pop("fieldwork_date", None)
    # Year: try the most specific real column first; coders often mark unknown
    # years as "NA"/"Not provided" rather than leaving the cell empty.
    for col in _SURVEY_YEAR_COLUMNS:
        y = year_from_value(fields.get(col))
        if y is not None:
            out["year"] = y
            break
    return out


def _coerce_category_str(val: Any) -> str | None:
    """API `category` is a string; Airtable may return a multi-select list."""
    if val is None or val == "":
        return None
    if isinstance(val, str):
        return val.strip() or None
    if isinstance(val, list):
        parts = [str(x).strip() for x in val if x is not None and str(x).strip()]
        return ", ".join(parts) if parts else None
    return str(val).strip() or None


def normalize_question(record: dict[str, Any]) -> dict[str, Any]:
    """Normalize a question record from AI SHARE Question-level Information table."""
    rid = record.get("id", "")
    fields = record.get("fields", {})
    out = _get_field(fields, QUESTION_FIELD_MAP)
    out["id"] = rid
    if _is_na_like(out.get("fieldwork_date")):
        out.pop("fieldwork_date", None)
    # Snippet: first 200 chars of question text
    qt = out.get("question_text") or fields.get("Question") or fields.get("Question Text") or ""
    if isinstance(qt, str) and len(qt) > 200:
        out["question_text_snippet"] = qt[:197] + "..."
    else:
        out["question_text_snippet"] = qt if isinstance(qt, str) else ""
    # Keep Topic 1/2/3 for category filtering; expose category as a string.
    category_raw = out.get("category")
    cat_for_topics = category_raw if isinstance(category_raw, str) else None
    out["topics"] = extract_topic_strings(cat_for_topics, fields)
    if isinstance(category_raw, list):
        for x in category_raw:
            if x is None:
                continue
            s = str(x).strip()
            if s and s not in out["topics"]:
                out["topics"].append(s)
    out["category"] = _coerce_category_str(category_raw)
    return out


def resolve_question_paper_and_survey(
    n: dict[str, Any],
    papers_by_id: dict[str, Any],
    papers_by_document_id: dict[str, Any] | None,
    surveys_by_id: dict[str, Any] | None = None,
) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    """Resolve the paper (and survey) behind a normalized question, in place.

    Most questions link to a Survey rather than directly to a Paper. Tries the
    question's own paper_id first (direct Paper/Document ID link); if that
    doesn't resolve, falls back to the linked Survey's own paper_id. Also
    backfills year/paper_title from the resolved paper, and country/
    fieldwork_date/sample_size from the resolved survey, when the question
    doesn't carry those fields directly (mirrors AI SHARE's actual schema,
    where those fields normally live on the Survey record).

    Mutates `n` for the common fields and returns (paper, survey) so callers
    can pull additional fields (e.g. paper DOI) themselves. Never fabricates
    data — leaves fields as None when nothing resolves.
    """
    doc_map = papers_by_document_id or {}

    def _lookup_paper(pid: Any) -> dict[str, Any] | None:
        if isinstance(pid, list):
            pid = pid[0] if pid else None
        if not pid:
            return None
        return papers_by_id.get(pid) or doc_map.get(str(pid).strip())

    pid = n.get("paper_id")
    if isinstance(pid, list):
        pid = pid[0] if pid else None
    p = _lookup_paper(pid)

    sid = n.get("survey_id")
    if isinstance(sid, list):
        sid = sid[0] if sid else None
    survey = surveys_by_id.get(sid) if (surveys_by_id and sid) else None

    if not p and survey:
        spid = survey.get("paper_id")
        resolved = _lookup_paper(spid)
        if resolved:
            p = resolved
            pid = spid[0] if isinstance(spid, list) else spid

    if p:
        n["paper_id"] = pid
        # AI SHARE's Papers table has no year column at all — this only fires
        # for other deployments where it does. `n.get(...) is None` (not
        # setdefault) so a None paper year doesn't block the survey fallback
        # below from filling it in.
        if n.get("year") is None:
            n["year"] = p.get("year")
        n.setdefault("paper_title", p.get("title"))
        n["paper_doi"] = p.get("doi")
    if survey:
        if not n.get("country") and survey.get("country"):
            n["country"] = survey.get("country")
        if not n.get("fieldwork_date") and survey.get("fieldwork_date"):
            n["fieldwork_date"] = survey.get("fieldwork_date")
        if n.get("sample_size") is None and survey.get("sample_size") is not None:
            n["sample_size"] = survey.get("sample_size")
        # Primary year source: Papers has no year column in this base, so the
        # survey's fieldwork year (parsed in normalize_survey) is what most
        # questions actually get their year from.
        if n.get("year") is None and survey.get("year") is not None:
            n["year"] = survey.get("year")
    return p, survey
