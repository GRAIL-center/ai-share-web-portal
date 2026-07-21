"""Minimal tests for normalize module."""
import pytest
from app.utils.normalize import normalize_paper, normalize_survey, normalize_question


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


def test_normalize_question_collects_topic_1_2_3():
    record = {
        "id": "recQ4",
        "fields": {
            "Question": "Should AI be regulated?",
            "Question Topic 1": '"Narrow" AI, or Domain Artificial Intelligence',
            "Question Topic 2": ["Chatbots"],
            "Question Topic 3": ["Governance", "Ethics"],
        },
    }
    out = normalize_question(record)
    assert out["category"] == '"Narrow" AI, or Domain Artificial Intelligence'
    assert '"Narrow" AI, or Domain Artificial Intelligence' in out["topics"]
    assert "Chatbots" in out["topics"]
    assert "Governance" in out["topics"]
    assert "Ethics" in out["topics"]
