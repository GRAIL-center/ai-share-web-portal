"""Question detail bundle: resolve question → survey → paper links and related questions.

Pure functions over normalized records so they are unit-testable without Airtable.
Only publicly approved fields are exposed (no Coder / Created By / assessment notes).
"""

from __future__ import annotations

from typing import Any

# Values Airtable coders use for "no data" — never shown to portal users.
_NA_VALUES = {"na", "n/a", "not provided", "not provided.", "not available", "none", "-"}

RELATED_QUESTIONS_LIMIT = 6


def clean_value(val: Any) -> Any:
    """Map coder placeholders (NA / Not provided / empty) to None."""
    if val is None:
        return None
    if isinstance(val, str):
        s = val.strip()
        if not s or s.lower() in _NA_VALUES:
            return None
        return s
    if isinstance(val, list):
        cleaned = [clean_value(x) for x in val]
        cleaned = [x for x in cleaned if x is not None]
        return cleaned or None
    return val


def clean_record(rec: dict[str, Any], keys: list[str]) -> dict[str, Any]:
    """Project rec onto keys, cleaning placeholder values."""
    return {k: clean_value(rec.get(k)) for k in keys}


# Public projection of each record type (order = display order).
QUESTION_PUBLIC_KEYS = [
    "id",
    "question_id",
    "question_text",
    "question_text_snippet",
    "topics",
    "category",
    "technology",
    "themes",
    "concept",
    "setting_target",
    "response_type",
    "response_scale",
    "response_choices",
    "dont_know_option",
    "composite_index",
    "country",
    "sample_size",
    "year",
    "question_year",
    "survey_year",
    "paper_year",
    "display_year",
    "survey_code",
    "paper_title",
    "source_title",
    "paper_doi",
    "paper_link",
]

SURVEY_PUBLIC_KEYS = [
    "id",
    "survey_code",
    "document_id",
    "country",
    "sample_size",
    "fieldwork_date",
    "fieldwork_year",
    "mode_of_interview",
    "sampling",
    "research_type",
    "respondent_group",
]

PAPER_PUBLIC_KEYS = [
    "id",
    "document_id",
    "title",
    "year",
    "authors",
    "source_title",
    "doi",
    "link",
    "raw_data_link",
    "paper_type",
    "journal_discipline",
    "keyword",
]


def _first_id(val: Any) -> str | None:
    if isinstance(val, list):
        val = val[0] if val else None
    if val is None:
        return None
    s = str(val).strip()
    return s or None


def resolve_question_links(
    question: dict[str, Any],
    surveys_by_id: dict[str, dict],
    papers_by_id: dict[str, dict],
    papers_by_document_id: dict[str, dict],
) -> tuple[dict | None, dict | None, str]:
    """Resolve linked survey and paper for a question.

    Hierarchy: question → linked survey (Survey ID linked record) → paper
    (via survey's linked Document ID record or document code), falling back to
    the question's own paper/document link.

    Returns (survey, paper, method) where method is one of
    "survey_link", "paper_link", "document_id", or "none".
    """
    survey = None
    paper = None
    method = "none"

    sid = _first_id(question.get("survey_id"))
    if sid and sid in surveys_by_id:
        survey = surveys_by_id[sid]
        # Paper via survey: linked record id first, then document code lookup.
        s_pid = _first_id(survey.get("paper_id"))
        if s_pid and s_pid in papers_by_id:
            paper = papers_by_id[s_pid]
            method = "survey_link"
        else:
            doc = _first_id(survey.get("document_id"))
            if doc and doc in papers_by_document_id:
                paper = papers_by_document_id[doc]
                method = "survey_link"
        if paper is None:
            method = "survey_link"  # survey resolved even if paper missing

    if paper is None:
        q_pid = _first_id(question.get("paper_id"))
        if q_pid:
            if q_pid in papers_by_id:
                paper = papers_by_id[q_pid]
                if method == "none":
                    method = "paper_link"
            elif q_pid in papers_by_document_id:
                paper = papers_by_document_id[q_pid]
                if method == "none":
                    method = "document_id"
        doc = _first_id(question.get("document_id"))
        if paper is None and doc and doc in papers_by_document_id:
            paper = papers_by_document_id[doc]
            if method == "none":
                method = "document_id"

    return survey, paper, method


def _topic_set(question: dict[str, Any]) -> set[str]:
    out: set[str] = set()
    topics = question.get("topics")
    if isinstance(topics, list):
        for t in topics:
            s = str(t).strip().lower()
            if s and s != "na":
                out.add(s)
    return out


def find_related_questions(
    current: dict[str, Any],
    all_questions: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Related questions from real records, by priority:

    1. same survey + same composite index group,
    2. same survey + same construct of interest,
    3. same paper/document + shared topic.

    Never includes the current question; returns [] when nothing matches.
    """
    cur_id = current.get("id")
    cur_survey = _first_id(current.get("survey_id"))
    cur_doc = _first_id(current.get("document_id")) or _first_id(current.get("paper_id"))
    cur_composite = clean_value(current.get("composite_index"))
    cur_construct = clean_value(current.get("concept") or current.get("construct"))
    cur_construct = cur_construct.lower() if isinstance(cur_construct, str) else None
    cur_topics = _topic_set(current)

    tier1: list[dict] = []
    tier2: list[dict] = []
    tier3: list[dict] = []

    for q in all_questions:
        if q.get("id") == cur_id:
            continue
        q_survey = _first_id(q.get("survey_id"))
        same_survey = cur_survey is not None and q_survey == cur_survey

        if same_survey and cur_composite is not None and clean_value(q.get("composite_index")) == cur_composite:
            tier1.append(q)
            continue
        if same_survey and cur_construct:
            q_construct = clean_value(q.get("concept") or q.get("construct"))
            if isinstance(q_construct, str) and q_construct.lower() == cur_construct:
                tier2.append(q)
                continue
        if cur_doc and cur_topics:
            q_doc = _first_id(q.get("document_id")) or _first_id(q.get("paper_id"))
            if q_doc == cur_doc and (_topic_set(q) & cur_topics):
                tier3.append(q)

    ranked = tier1 + tier2 + tier3
    out = []
    seen: set[str] = set()
    for q in ranked:
        qid = str(q.get("id"))
        if qid in seen:
            continue
        seen.add(qid)
        out.append(
            {
                "id": q.get("id"),
                "question_text_snippet": clean_value(q.get("question_text_snippet")),
                "year": q.get("year"),
                "concept": clean_value(q.get("concept") or q.get("construct")),
                "response_type": clean_value(q.get("response_type")),
            }
        )
        if len(out) >= RELATED_QUESTIONS_LIMIT:
            break
    return out


def build_question_detail_bundle(
    question: dict[str, Any],
    survey: dict[str, Any] | None,
    paper: dict[str, Any] | None,
    related: list[dict[str, Any]],
    link_method: str,
) -> dict[str, Any]:
    # Public fields already use "concept"; keep construct as alias for related matching.
    q = clean_record(question, QUESTION_PUBLIC_KEYS)
    if q.get("concept") is None and question.get("construct") is not None:
        q["concept"] = clean_value(question.get("construct"))
    # Fall back to survey/paper values for shared fields.
    if survey:
        if q.get("sample_size") is None:
            q["sample_size"] = clean_value(survey.get("sample_size"))
        if q.get("country") is None:
            q["country"] = clean_value(survey.get("country"))
        if q.get("survey_code") is None:
            q["survey_code"] = clean_value(survey.get("survey_code"))
    if paper:
        if q.get("year") is None:
            q["year"] = clean_value(paper.get("year"))
        if q.get("paper_title") is None:
            q["paper_title"] = clean_value(paper.get("title"))
    return {
        "question": q,
        "survey": clean_record(survey, SURVEY_PUBLIC_KEYS) if survey else None,
        "paper": clean_record(paper, PAPER_PUBLIC_KEYS) if paper else None,
        "related_questions": related,
        "link_method": link_method,
    }
