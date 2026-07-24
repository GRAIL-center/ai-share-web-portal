"""Normalize Airtable record 'fields' to stable API schema for AI SHARE.

Field names below use EXACT AI-SHARE base column names first; alternates follow
for backwards compatibility. Document ID is the primary join key for papers → surveys → questions.
"""
from typing import Any

from .airtable_extract import extract_topic_strings


# ---- Papers (Paper-level Information) ----
# Exact AI-SHARE columns (verified against live base): Document ID, Title, Outlet,
# Link, Raw Data Link, Type, Journal Discipline, Keyword. Alternates kept for compat.
PAPER_FIELD_MAP = {
    "document_id": ["Document ID", "DocumentId", "document_id"],
    "title": ["Title", "Paper Title", "Document Title", "title"],
    "year": ["Publication Year", "Year", "year"],
    "source_title": ["Outlet", "Source Title", "Source", "source_title"],
    "source_organization": ["Outlet", "Source Title", "Source Organization", "Organization", "Source", "source_organization"],
    "authors": ["Authors", "Author", "authors"],
    "doi": ["DOI/Link", "DOI", "doi", "Link", "link"],
    "link": ["DOI/Link", "Link", "URL", "DOI", "link", "url"],
    "country": ["Country", "Region", "country"],
    "raw_data_link": ["Raw Data Link"],
    "paper_type": ["Type"],
    "journal_discipline": ["Journal Discipline"],
    "keyword": ["Keyword"],
}

# ---- Surveys (Survey-level Information) ----
# Exact AI-SHARE columns (verified): Survey ID (string code e.g. D0721S1),
# Document ID (LINKED RECORD to paper), Document ID (from Paper-level Information)
# (lookup: string code e.g. D0721), Respondent Country, Sample Size, Mode of Interview,
# Sampling, Research Type, Survey Field Dates/Year, Respondent Group.
SURVEY_FIELD_MAP = {
    "document_id": ["Document ID (from Paper-level Information)", "DocumentId", "document_id"],
    "paper_id": ["Paper", "Document ID", "Paper ID", "Linked Record", "paper_id"],
    "survey_code": ["Survey ID"],
    "country": ["Respondent Country", "Country", "country"],
    "fieldwork_date": ["Survey Field Dates", "Fieldwork Date", "Fieldwork Dates", "Date", "fieldwork_date"],
    "fieldwork_year": ["Survey Field Year", "Survey Year", "Year"],
    "sample_size": ["Sample Size", "N", "n", "sample_size"],
    "mode_of_interview": ["Mode of Interview"],
    "sampling": ["Sampling"],
    "research_type": ["Research Type"],
    "respondent_group": ["Respondent Group"],
}

# ---- Questions (Question-level Information) ----
# Exact AI-SHARE columns (verified): Question, Survey ID (LINKED RECORD to survey),
# Survey ID (from Survey-level Information) (lookup: e.g. D0381S1), Question Topic 1/2/3,
# Construct of Interest, Response Type, Response Option, Response Choice,
# Don't Know or Not Sure, Composite Index, Setting/Target/Entity.
QUESTION_FIELD_MAP = {
    "document_id": ["Document ID", "DocumentId", "document_id"],
    "paper_id": ["Paper", "Paper ID", "Linked Record", "paper_id"],
    "survey_id": ["Survey", "Survey ID", "survey_id"],
    "survey_code": ["Survey ID (from Survey-level Information)"],
    "question_id": ["Question ID", "QuestionId", "question_id"],
    "question_text": ["Question", "Question Text", "Question Wording", "Text", "question_text"],
    "response_scale": ["Response Option", "Response scale", "Response Scale", "Scale", "Response Options", "Options", "response_scale"],
    "response_type": ["Response Type"],
    "response_choices": ["Response Choice"],
    "dont_know_option": ["Don't Know or Not Sure"],
    "concept": ["Construct of Interest"],
    "setting_target": ["Setting/Target/Entity"],
    "composite_index": ["Composite Index"],
    "technology": ["Question Topic 2"],
    "themes": ["Question Topic 3"],
    "category": ["Question Topic 1", "Category", "Topic", "Topics", "category"],
    "country": ["Respondent Country", "Country", "country"],
    "fieldwork_date": ["Fieldwork Date", "Date", "fieldwork_date"],
    "sample_size": ["Sample Size", "N", "sample_size"],
    "year": ["Year", "Survey Year", "Question Year", "year"],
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
                if api_name in ("paper_id", "survey_id") and isinstance(val, list):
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
                    if api_name in ("paper_id", "survey_id") and isinstance(val, list):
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


def _flatten_lookup(val: Any) -> Any:
    """Airtable lookup fields return lists; flatten single scalars, join multi."""
    if isinstance(val, list):
        parts = [str(x).strip() for x in val if x is not None and str(x).strip()]
        if not parts:
            return None
        return parts[0] if len(parts) == 1 else ", ".join(parts)
    return val


def normalize_survey(record: dict[str, Any]) -> dict[str, Any]:
    """Normalize a survey record from AI SHARE Survey-level Information table."""
    rid = record.get("id", "")
    fields = record.get("fields", {})
    out = _get_field(fields, SURVEY_FIELD_MAP)
    out["id"] = rid
    # Compat: bases where "Document ID" is a plain string code (not a linked record).
    if not out.get("document_id"):
        raw_doc = fields.get("Document ID")
        if isinstance(raw_doc, str) and raw_doc.strip() and not raw_doc.startswith("rec"):
            out["document_id"] = raw_doc.strip()
    for key in ("document_id", "survey_code", "sampling", "respondent_group", "fieldwork_year"):
        if key in out:
            out[key] = _flatten_lookup(out[key])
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
    # Snippet: first 200 chars of question text
    qt = out.get("question_text") or fields.get("Question") or fields.get("Question Text") or ""
    if isinstance(qt, str) and len(qt) > 200:
        out["question_text_snippet"] = qt[:197] + "..."
    else:
        out["question_text_snippet"] = qt if isinstance(qt, str) else ""
    # Keep raw Topic 1 (possibly list) for topic extraction, then expose string category.
    category_raw = out.get("category")
    out["topics"] = extract_topic_strings(category_raw, fields)
    out["category"] = _coerce_category_str(category_raw)
    for key in ("survey_code", "setting_target"):
        if key in out:
            out[key] = _flatten_lookup(out[key])
    return out
