"""Minimal tests for filter logic."""
import pytest
from app.utils.filters import paper_matches, question_matches


def test_paper_matches_no_filters():
    norm = {"id": "1", "title": "AI Survey", "year": 2023, "country": "US"}
    assert paper_matches(norm, None, None, None, None, None) is True


def test_paper_matches_keyword():
    norm = {"title": "Attitudes toward AI", "year": 2022}
    assert paper_matches(norm, "AI", None, None, None, None) is True
    assert paper_matches(norm, "robotics", None, None, None, None) is False


def test_paper_matches_country():
    norm = {"title": "X", "country": "US"}
    assert paper_matches(norm, None, "US", None, None, None) is True
    assert paper_matches(norm, None, "UK", None, None, None) is False


def test_paper_matches_year_range():
    norm = {"title": "X", "year": 2022}
    assert paper_matches(norm, None, None, 2020, 2023, None) is True
    assert paper_matches(norm, None, None, 2023, 2025, None) is False
    norm_no_year = {"title": "X"}
    assert paper_matches(norm_no_year, None, None, 2020, 2023, None) is False


def test_question_matches_no_filters():
    norm = {"id": "1", "question_text": "Do you like AI?", "country": "US"}
    assert question_matches(norm, {}, None, None, None, None, None, None) is True


def test_question_matches_keyword():
    norm = {"question_text": "Do you trust AI?"}
    assert question_matches(norm, {}, "trust", None, None, None, None, None) is True
    assert question_matches(norm, {}, "robots", None, None, None, None, None) is False


def test_question_matches_category():
    norm = {"question_text": "X", "category": "Trust"}
    assert question_matches(norm, {}, None, None, None, None, "Trust", None) is True
    assert question_matches(norm, {}, None, None, None, None, "Risk", None) is False


def test_question_matches_category_across_topic_fields():
    """Home topics live in Question Topic 3 (list); Topic 1 is often a tech label."""
    norm = {
        "question_text": "Is AI ethical?",
        "category": '"Narrow" AI, or Domain Artificial Intelligence',
        "topics": [
            '"Narrow" AI, or Domain Artificial Intelligence',
            "Chatbots",
            "Ethics",
        ],
    }
    assert question_matches(norm, {}, None, None, None, None, "Ethics", None) is True
    assert question_matches(norm, {}, None, None, None, None, "ethics", None) is True
    assert question_matches(norm, {}, None, None, None, None, "Privacy", None) is False


def test_question_matches_category_governance_alias_regulation():
    norm = {
        "question_text": "Who should regulate AI?",
        "category": "General AI (i.e., AI without mentioning anything)",
        "topics": [
            "General AI (i.e., AI without mentioning anything)",
            "Regulation",
        ],
    }
    assert question_matches(norm, {}, None, None, None, None, "Governance", None) is True


def test_question_matches_category_list_and_null_safe():
    norm_list = {"question_text": "X", "category": ["Ethics", "Trust"]}
    assert question_matches(norm_list, {}, None, None, None, None, "Ethics", None) is True

    norm_missing = {"question_text": "X"}
    assert question_matches(norm_missing, {}, None, None, None, None, None, None) is True
    assert question_matches(norm_missing, {}, None, None, None, None, "Ethics", None) is False


def test_question_matches_category_no_match_returns_false_not_error():
    norm = {
        "question_text": "X",
        "category": "Other",
        "topics": ["Other", "Attitude toward certain technologies"],
    }
    assert question_matches(norm, {}, None, None, None, None, "Bias", None) is False


def test_question_matches_source_via_paper():
    norm = {"paper_id": "recP1", "question_text": "X"}
    papers_by_id = {"recP1": {"source_organization": "Pew"}}
    assert question_matches(norm, papers_by_id, None, None, None, None, None, "Pew") is True
    assert question_matches(norm, papers_by_id, None, None, None, None, None, "Ipsos") is False
