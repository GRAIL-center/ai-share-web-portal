"""Minimal tests for normalize module."""
import pytest
from app.utils.normalize import (
    normalize_paper,
    normalize_survey,
    normalize_question,
    resolve_question_paper_and_survey,
    year_from_value,
)


def test_normalize_paper_minimal():
    record = {"id": "recXXX", "fields": {}}
    out = normalize_paper(record)
    assert out["id"] == "recXXX"
    assert "title" not in out or out.get("title") is None


def test_normalize_paper_maps_title_and_year():
    record = {
        "id": "rec1",
        "fields": {"Title": "My Paper", "Year": 2023},
    }
    out = normalize_paper(record)
    assert out["id"] == "rec1"
    assert out["title"] == "My Paper"
    assert out["year"] == 2023


def test_normalize_paper_alternative_column_names():
    record = {
        "id": "rec2",
        "fields": {"Paper Title": "Another", "Publication Year": 2022},
    }
    out = normalize_paper(record)
    assert out["title"] == "Another"
    assert out["year"] == 2022


def test_normalize_survey():
    record = {
        "id": "recS1",
        "fields": {"Country": "US", "Fieldwork Date": "2023-01", "Sample Size": 1000},
    }
    out = normalize_survey(record)
    assert out["id"] == "recS1"
    assert out["country"] == "US"
    assert out["fieldwork_date"] == "2023-01"
    assert out["sample_size"] == 1000


def test_normalize_question_snippet():
    record = {
        "id": "recQ1",
        "fields": {"Question Text": "Do you agree that AI is beneficial?"},
    }
    out = normalize_question(record)
    assert out["id"] == "recQ1"
    assert out["question_text"] == "Do you agree that AI is beneficial?"
    assert "question_text_snippet" in out
    assert "beneficial" in out["question_text_snippet"]


def test_normalize_question_long_text_truncates_snippet():
    long_text = "A" * 250
    record = {"id": "recQ2", "fields": {"Question": long_text}}
    out = normalize_question(record)
    assert len(out["question_text_snippet"]) <= 200
    assert out["question_text_snippet"].endswith("...")


def test_normalize_paper_exact_ai_share_columns():
    """Exact AI-SHARE column names: Document ID, Title, Publication Year, Source Title, Authors, DOI/Link."""
    record = {
        "id": "recP",
        "fields": {
            "Document ID": "D001",
            "Title": "AI Attitudes 2023",
            "Publication Year": 2022,
            "Source Title": "Pew Research",
            "Authors": "Smith et al.",
            "DOI/Link": "https://example.com/doi",
        },
    }
    out = normalize_paper(record)
    assert out["document_id"] == "D001"
    assert out["title"] == "AI Attitudes 2023"
    assert out["year"] == 2022
    assert out["source_title"] == "Pew Research"
    assert out["authors"] == "Smith et al."
    assert out.get("doi") or out.get("link")


def test_normalize_survey_document_id_and_respondent_country():
    """Survey: Document ID (join key), Respondent Country."""
    record = {
        "id": "recS2",
        "fields": {"Document ID": "D001", "Respondent Country": "US", "Sample Size": 500},
    }
    out = normalize_survey(record)
    assert out["document_id"] == "D001"
    assert out["country"] == "US"
    assert out["sample_size"] == 500


def test_normalize_question_topic_1_and_respondent_country():
    """Question: Question (text), Question Topic 1 (category), Respondent Country."""
    record = {
        "id": "recQ3",
        "fields": {
            "Question": "How much do you trust AI?",
            "Question Topic 1": "Trust",
            "Respondent Country": "UK",
        },
    }
    out = normalize_question(record)
    assert out["question_text"] == "How much do you trust AI?"
    assert out["category"] == "Trust"
    assert out["country"] == "UK"


def test_normalize_question_does_not_mislabel_survey_link_as_paper_id():
    """Regression: a question linked only via 'Survey ID' must not get paper_id
    set to the Survey's record id — that broke paper/DOI lookup for ~99% of
    questions (Survey record ids were being looked up directly in the papers
    table and never matching)."""
    record = {
        "id": "recQ4",
        "fields": {"Question": "Some question", "Survey ID": ["recSurveyXYZ"]},
    }
    out = normalize_question(record)
    assert out.get("paper_id") is None
    assert out["survey_id"] == "recSurveyXYZ"


def test_normalize_paper_document_id_as_linked_record_does_not_crash():
    """Some AI SHARE 'paper' rows have Document ID as a linked-record field
    (a list) rather than plain text. Must normalize to a string, not a list,
    so callers doing .strip() on it don't crash (AttributeError)."""
    record = {"id": "recP9", "fields": {"Document ID": ["recOtherPaper123"]}}
    out = normalize_paper(record)
    assert isinstance(out["document_id"], str)
    assert out["document_id"] == "recOtherPaper123"


def test_resolve_question_paper_and_survey_falls_back_through_survey():
    """A question with no direct paper link, but a linked survey that itself
    links to a paper, should resolve paper_title/year via that chain, and
    inherit country/fieldwork_date/sample_size from the survey."""
    question = normalize_question(
        {"id": "recQ5", "fields": {"Question": "Q text", "Survey ID": ["recSvy1"]}}
    )
    papers_by_id = {"recPaperA": {"id": "recPaperA", "title": "The Paper", "year": 2021, "doi": "10.1/x"}}
    surveys_by_id = {
        "recSvy1": {
            "id": "recSvy1",
            "paper_id": "recPaperA",
            "country": "France",
            "fieldwork_date": "2021-03",
            "sample_size": 1200,
        }
    }
    paper, survey = resolve_question_paper_and_survey(question, papers_by_id, {}, surveys_by_id)
    assert paper is not None and paper["title"] == "The Paper"
    assert survey is not None
    assert question["paper_id"] == "recPaperA"
    assert question["paper_title"] == "The Paper"
    assert question["year"] == 2021
    assert question["country"] == "France"
    assert question["fieldwork_date"] == "2021-03"
    assert question["sample_size"] == 1200


def test_resolve_question_paper_and_survey_never_fabricates_when_unresolvable():
    """No direct paper, no matching survey/paper -> everything stays None, no crash."""
    question = normalize_question({"id": "recQ6", "fields": {"Question": "Q text"}})
    paper, survey = resolve_question_paper_and_survey(question, {}, {}, {})
    assert paper is None
    assert survey is None
    assert question.get("paper_title") is None
    assert question.get("country") is None


# ---- year_from_value ----

def test_year_from_value_plain_year():
    assert year_from_value(2023) == 2023
    assert year_from_value("2023") == 2023


def test_year_from_value_range_takes_first_year():
    assert year_from_value("2019 - 2020") == 2019
    assert year_from_value("2022-2023") == 2022


def test_year_from_value_iso_date():
    assert year_from_value("2021-06-15") == 2021


def test_year_from_value_na_like_returns_none_not_fabricated():
    """Coders mark unknown fieldwork years as literal 'NA'/'Not provided' text
    in this base rather than leaving the cell empty; must never be parsed as
    a fake year (e.g. never return 0 or some placeholder)."""
    assert year_from_value("NA") is None
    assert year_from_value("Not provided") is None
    assert year_from_value("Not Provided") is None
    assert year_from_value(None) is None
    assert year_from_value("") is None


def test_year_from_value_out_of_range_rejected():
    assert year_from_value("99") is None
    assert year_from_value(3) is None


# ---- normalize_survey: AI SHARE's actual "Survey Field Year" column ----

def test_normalize_survey_year_from_survey_field_year():
    record = {"id": "recS9", "fields": {"Survey Field Year": "2022"}}
    out = normalize_survey(record)
    assert out["year"] == 2022


def test_normalize_survey_year_na_stays_absent():
    record = {"id": "recS10", "fields": {"Survey Field Year": "NA"}}
    out = normalize_survey(record)
    assert out.get("year") is None


def test_normalize_survey_year_falls_back_to_month_start_when_year_field_na():
    record = {
        "id": "recS11",
        "fields": {"Survey Field Year": "NA", "Survey Month Start": "2020-03"},
    }
    out = normalize_survey(record)
    assert out["year"] == 2020


def test_normalize_survey_fieldwork_date_na_is_stripped_not_shown():
    record = {"id": "recS12", "fields": {"Fieldwork Date": "NA"}}
    out = normalize_survey(record)
    assert out.get("fieldwork_date") is None


# ---- resolve_question_paper_and_survey: year inherited from survey ----

def test_resolve_question_paper_and_survey_inherits_year_from_survey_field_year():
    """The AI SHARE Papers table has no year column at all — the survey's
    'Survey Field Year' (parsed by normalize_survey) is the real source of a
    question's year for the vast majority of questions."""
    question = normalize_question(
        {"id": "recQ7", "fields": {"Question": "Q text", "Survey ID": ["recSvy2"]}}
    )
    survey = normalize_survey(
        {"id": "recSvy2", "fields": {"Survey Field Year": "2021", "Sample Size": 300}}
    )
    surveys_by_id = {"recSvy2": survey}
    paper, resolved_survey = resolve_question_paper_and_survey(question, {}, {}, surveys_by_id)
    assert question["year"] == 2021


def test_resolve_question_paper_and_survey_leaves_year_none_when_survey_year_na():
    question = normalize_question(
        {"id": "recQ8", "fields": {"Question": "Q text", "Survey ID": ["recSvy3"]}}
    )
    survey = normalize_survey({"id": "recSvy3", "fields": {"Survey Field Year": "NA"}})
    surveys_by_id = {"recSvy3": survey}
    resolve_question_paper_and_survey(question, {}, {}, surveys_by_id)
    assert question.get("year") is None
