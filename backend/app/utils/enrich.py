"""Batch year + source resolution for questions.

Resolution order (never fabricated):
  year:   question year → survey field/fieldwork year → paper Publication Year → None
  source: direct paper link → Document ID match → linked survey's paper → None

All lookups use prebuilt maps (no N+1 Airtable calls).
"""

from __future__ import annotations

import re
from typing import Any

_YEAR_RE = re.compile(r"(19|20)\d{2}")
_NA_STRINGS = {"na", "n/a", "not provided", "not provided.", "not available", "none", "-", ""}


def parse_year(val: Any) -> int | None:
    """Extract a plausible 4-digit year; None for NA/absent values."""
    if val is None:
        return None
    if isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        y = int(val)
        return y if 1900 <= y <= 2100 else None
    if isinstance(val, list):
        for x in val:
            y = parse_year(x)
            if y is not None:
                return y
        return None
    s = str(val).strip()
    if s.lower() in _NA_STRINGS:
        return None
    m = _YEAR_RE.search(s)
    return int(m.group(0)) if m else None


def _first_id(val: Any) -> str | None:
    if isinstance(val, list):
        val = val[0] if val else None
    if val is None:
        return None
    s = str(val).strip()
    return s or None


def build_paper_maps(papers_norm: list[dict]) -> tuple[dict, dict]:
    """Maps: by Airtable record id, by Document ID."""
    by_id = {p["id"]: p for p in papers_norm}
    by_doc = {
        str(p["document_id"]).strip(): p
        for p in papers_norm
        if p.get("document_id")
    }
    return by_id, by_doc


def build_survey_maps(surveys_norm: list[dict]) -> tuple[dict, dict, dict]:
    """Maps: by Airtable record id, by Survey ID code, by Document ID."""
    by_id = {s["id"]: s for s in surveys_norm}
    by_code = {
        str(s["survey_code"]).strip(): s
        for s in surveys_norm
        if s.get("survey_code")
    }
    by_doc: dict[str, dict] = {}
    for s in surveys_norm:
        doc = s.get("document_id")
        if doc and str(doc).strip() not in by_doc:
            by_doc[str(doc).strip()] = s
    return by_id, by_code, by_doc


def resolve_question_source(
    question: dict,
    surveys_by_id: dict,
    surveys_by_code: dict,
    surveys_by_doc: dict,
    papers_by_id: dict,
    papers_by_doc: dict,
) -> tuple[dict | None, dict | None, str]:
    """Resolve (survey, paper, method) for a question.

    Source order: direct paper link → Document ID → linked survey's paper.
    method ∈ {"paper_link", "document_id", "survey_link", "none"}.
    """
    pid = _first_id(question.get("paper_id"))
    sid = _first_id(question.get("survey_id"))
    doc = _first_id(question.get("document_id"))

    # Survey resolution (also needed for survey-year even when paper found directly)
    survey = None
    if sid:
        survey = surveys_by_id.get(sid) or surveys_by_code.get(sid)
    if survey is None and pid and pid in surveys_by_id:
        # In the AI SHARE base the question's linked record points at the survey
        survey = surveys_by_id[pid]
    if survey is None and doc:
        survey = surveys_by_doc.get(doc)

    # 1. Direct paper link
    paper = None
    method = "none"
    if pid and pid in papers_by_id:
        paper = papers_by_id[pid]
        method = "paper_link"
    # 2. Document ID match (question-level)
    if paper is None:
        for key in (doc, pid):
            if key and key in papers_by_doc:
                paper = papers_by_doc[key]
                method = "document_id"
                break
    # 3. Via linked survey
    if paper is None and survey is not None:
        s_pid = _first_id(survey.get("paper_id"))
        if s_pid and s_pid in papers_by_id:
            paper = papers_by_id[s_pid]
            method = "survey_link"
        else:
            s_doc = _first_id(survey.get("document_id"))
            if s_doc and s_doc in papers_by_doc:
                paper = papers_by_doc[s_doc]
                method = "survey_link"

    return survey, paper, method


def enrich_question_year_source(
    question: dict,
    survey: dict | None,
    paper: dict | None,
) -> dict:
    """Mutate question with resolved year + source fields; returns the question.

    Sets: question_year, survey_year, paper_year, display_year, year (compat),
    paper_id, paper_title, source_title, paper_doi, paper_link.
    """
    question_year = parse_year(question.get("year") or question.get("question_year"))
    survey_year = None
    if survey is not None:
        survey_year = parse_year(survey.get("fieldwork_year")) or parse_year(
            survey.get("fieldwork_date")
        )
    paper_year = parse_year(paper.get("year")) if paper is not None else None

    display_year = question_year or survey_year or paper_year

    question["question_year"] = question_year
    question["survey_year"] = survey_year
    question["paper_year"] = paper_year
    question["display_year"] = display_year
    question["year"] = display_year  # back-compat for existing consumers

    if paper is not None:
        question["paper_id"] = paper["id"]
        question["paper_title"] = paper.get("title") or question.get("paper_title")
        question["source_title"] = paper.get("source_title")
        question["paper_doi"] = paper.get("doi")
        question["paper_link"] = paper.get("link")
    else:
        question.setdefault("paper_title", None)
        question.setdefault("source_title", None)
        question.setdefault("paper_doi", None)
        question.setdefault("paper_link", None)

    if survey is not None:
        question.setdefault("country", survey.get("country"))
        question.setdefault("sample_size", survey.get("sample_size"))

    return question
