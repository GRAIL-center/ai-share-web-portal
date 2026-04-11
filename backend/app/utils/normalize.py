"""Normalize Airtable record 'fields' to stable API schema for AI SHARE.

Field names below use EXACT AI-SHARE base column names first; alternates follow
for backwards compatibility. Document ID is the primary join key for papers → surveys → questions.
"""
from typing import Any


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
SURVEY_FIELD_MAP = {
    "document_id": ["Document ID", "DocumentId", "document_id"],
    "paper_id": ["Paper", "Document ID", "Paper ID", "Linked Record", "paper_id"],
    "country": ["Respondent Country", "Country", "country"],
    "fieldwork_date": ["Fieldwork Date", "Fieldwork Dates", "Date", "fieldwork_date"],
    "sample_size": ["Sample Size", "N", "n", "sample_size"],
}

# ---- Questions (Question-level Information) ----
# Question (text), Response scale, Question Topic 1 (category), Respondent Country, linked Survey/Paper
QUESTION_FIELD_MAP = {
    "document_id": ["Document ID", "DocumentId", "document_id"],
    "paper_id": ["Paper", "Survey", "Document ID", "Paper ID", "Survey ID", "Linked Record", "paper_id"],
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


def normalize_survey(record: dict[str, Any]) -> dict[str, Any]:
    """Normalize a survey record from AI SHARE Survey-level Information table."""
    rid = record.get("id", "")
    fields = record.get("fields", {})
    out = _get_field(fields, SURVEY_FIELD_MAP)
    out["id"] = rid
    return out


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
    return out
