"""Tests for question year + source resolution (enrich.py)."""
from app.utils.enrich import (
    build_paper_maps,
    build_survey_maps,
    enrich_question_year_source,
    parse_year,
    resolve_question_source,
)

PAPER = {
    "id": "recPAPER",
    "document_id": "D0100",
    "title": "AI Attitudes Study",
    "source_title": "Journal of AI",
    "year": 2022,
    "doi": "https://doi.org/10/xyz",
    "link": "https://doi.org/10/xyz",
}
SURVEY = {
    "id": "recSURVEY",
    "survey_code": "D0100S1",
    "paper_id": "recPAPER",
    "document_id": "D0100",
    "country": "US",
    "sample_size": 500,
    "fieldwork_year": "2021",
    "fieldwork_date": "March 2021",
}

PAPERS_BY_ID, PAPERS_BY_DOC = build_paper_maps([PAPER])
SURVEYS_BY_ID, SURVEYS_BY_CODE, SURVEYS_BY_DOC = build_survey_maps([SURVEY])


def _resolve(question):
    return resolve_question_source(
        question, SURVEYS_BY_ID, SURVEYS_BY_CODE, SURVEYS_BY_DOC,
        PAPERS_BY_ID, PAPERS_BY_DOC,
    )


def test_parse_year_variants():
    assert parse_year(2021) == 2021
    assert parse_year("2021") == 2021
    assert parse_year("March 2021 - April 2021") == 2021
    assert parse_year("Not provided") is None
    assert parse_year("NA") is None
    assert parse_year(None) is None
    assert parse_year(["NA", "2019"]) == 2019


def test_question_with_direct_year():
    q = {"id": "recQ", "year": 2023, "survey_id": "recSURVEY"}
    survey, paper, _ = _resolve(q)
    enrich_question_year_source(q, survey, paper)
    assert q["question_year"] == 2023
    assert q["display_year"] == 2023  # direct year wins over survey/paper


def test_year_from_linked_survey():
    q = {"id": "recQ", "survey_id": "recSURVEY"}
    survey, paper, _ = _resolve(q)
    enrich_question_year_source(q, survey, paper)
    assert q["question_year"] is None
    assert q["survey_year"] == 2021
    assert q["display_year"] == 2021  # survey year before paper year


def test_year_from_paper_publication_year():
    # Question linked straight to paper, no survey
    q = {"id": "recQ", "paper_id": "recPAPER"}
    survey, paper, method = _resolve(q)
    assert survey is None
    assert method == "paper_link"
    enrich_question_year_source(q, survey, paper)
    assert q["paper_year"] == 2022
    assert q["display_year"] == 2022


def test_question_linked_directly_to_paper():
    q = {"id": "recQ", "paper_id": "recPAPER"}
    _, paper, method = _resolve(q)
    assert paper is PAPER
    assert method == "paper_link"


def test_question_linked_via_document_id():
    q = {"id": "recQ", "document_id": "D0100"}
    _, paper, method = _resolve(q)
    assert paper is PAPER
    assert method == "document_id"


def test_question_linked_through_survey():
    # AI SHARE base: question's linked record id points at the survey
    q = {"id": "recQ", "survey_id": "recSURVEY"}
    survey, paper, method = _resolve(q)
    assert survey is SURVEY
    assert paper is PAPER
    assert method == "survey_link"
    enrich_question_year_source(q, survey, paper)
    assert q["paper_id"] == "recPAPER"
    assert q["paper_title"] == "AI Attitudes Study"
    assert q["source_title"] == "Journal of AI"
    assert q["paper_doi"] == "https://doi.org/10/xyz"


def test_missing_source_and_missing_year():
    q = {"id": "recQ", "question_text_snippet": "orphan"}
    survey, paper, method = _resolve(q)
    assert survey is None and paper is None and method == "none"
    enrich_question_year_source(q, survey, paper)
    assert q["display_year"] is None
    assert q["year"] is None
    assert q["paper_title"] is None
    assert q["source_title"] is None


def test_survey_year_na_falls_through_to_paper():
    survey_na = {**SURVEY, "id": "recSNA", "fieldwork_year": "Not provided", "fieldwork_date": "NA"}
    s_by_id, s_by_code, s_by_doc = build_survey_maps([survey_na])
    q = {"id": "recQ", "survey_id": "recSNA"}
    survey, paper, _ = resolve_question_source(
        q, s_by_id, s_by_code, s_by_doc, PAPERS_BY_ID, PAPERS_BY_DOC
    )
    enrich_question_year_source(q, survey, paper)
    assert q["survey_year"] is None
    assert q["display_year"] == 2022  # paper Publication Year
