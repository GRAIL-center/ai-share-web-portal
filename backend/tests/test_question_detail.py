"""Tests for question → survey → paper resolution and related questions."""
from app.utils.question_detail import (
    build_question_detail_bundle,
    clean_value,
    find_related_questions,
    resolve_question_links,
)

PAPER = {
    "id": "recPAPER1",
    "document_id": "D0100",
    "title": "AI Attitudes Study",
    "source_title": "Journal of AI",
    "link": "https://doi.org/10/xyz",
}
SURVEY = {
    "id": "recSURVEY1",
    "survey_code": "D0100S1",
    "paper_id": "recPAPER1",
    "document_id": "D0100",
    "country": "US",
    "sample_size": 500,
}
PAPERS_BY_ID = {"recPAPER1": PAPER}
PAPERS_BY_DOC = {"D0100": PAPER}
SURVEYS_BY_ID = {"recSURVEY1": SURVEY}


def test_question_linked_through_survey():
    q = {"id": "recQ1", "survey_id": "recSURVEY1", "paper_id": "recSURVEY1"}
    survey, paper, method = resolve_question_links(q, SURVEYS_BY_ID, PAPERS_BY_ID, PAPERS_BY_DOC)
    assert survey is SURVEY
    assert paper is PAPER
    assert method == "survey_link"


def test_question_linked_directly_to_paper():
    q = {"id": "recQ2", "paper_id": "recPAPER1"}
    survey, paper, method = resolve_question_links(q, SURVEYS_BY_ID, PAPERS_BY_ID, PAPERS_BY_DOC)
    assert survey is None
    assert paper is PAPER
    assert method == "paper_link"


def test_question_linked_by_document_id():
    q = {"id": "recQ3", "document_id": "D0100"}
    survey, paper, method = resolve_question_links(q, SURVEYS_BY_ID, PAPERS_BY_ID, PAPERS_BY_DOC)
    assert paper is PAPER
    assert method == "document_id"


def test_missing_survey_but_valid_paper():
    q = {"id": "recQ4", "survey_id": "recGONE", "paper_id": "recPAPER1"}
    survey, paper, method = resolve_question_links(q, SURVEYS_BY_ID, PAPERS_BY_ID, PAPERS_BY_DOC)
    assert survey is None
    assert paper is PAPER
    assert method == "paper_link"


def test_no_links_at_all():
    q = {"id": "recQ5"}
    survey, paper, method = resolve_question_links(q, SURVEYS_BY_ID, PAPERS_BY_ID, PAPERS_BY_DOC)
    assert survey is None and paper is None and method == "none"


def test_related_same_survey_composite_index():
    cur = {"id": "recA", "survey_id": "recS1", "composite_index": 7, "topics": []}
    others = [
        {"id": "recB", "survey_id": "recS1", "composite_index": 7, "question_text_snippet": "B"},
        {"id": "recC", "survey_id": "recS1", "composite_index": 2, "question_text_snippet": "C"},
        {"id": "recD", "survey_id": "recS2", "composite_index": 7, "question_text_snippet": "D"},
    ]
    rel = find_related_questions(cur, [cur] + others)
    ids = [r["id"] for r in rel]
    assert "recB" in ids
    assert "recC" not in ids
    assert "recD" not in ids
    assert "recA" not in ids  # never includes current


def test_related_same_survey_same_construct():
    cur = {"id": "recA", "survey_id": "recS1", "concept": "Attitude", "topics": []}
    others = [
        {"id": "recB", "survey_id": "recS1", "concept": "attitude", "question_text_snippet": "B"},
        {"id": "recC", "survey_id": "recS1", "concept": "Trust", "question_text_snippet": "C"},
    ]
    rel = find_related_questions(cur, [cur] + others)
    ids = [r["id"] for r in rel]
    assert ids == ["recB"]


def test_related_same_paper_shared_topic():
    cur = {"id": "recA", "document_id": "D0100", "topics": ["Ethics"]}
    others = [
        {"id": "recB", "document_id": "D0100", "topics": ["Ethics", "Trust"], "question_text_snippet": "B"},
        {"id": "recC", "document_id": "D0100", "topics": ["Privacy"], "question_text_snippet": "C"},
        {"id": "recD", "document_id": "D0999", "topics": ["Ethics"], "question_text_snippet": "D"},
    ]
    rel = find_related_questions(cur, [cur] + others)
    ids = [r["id"] for r in rel]
    assert ids == ["recB"]


def test_related_empty_state():
    cur = {"id": "recA", "survey_id": "recS1", "topics": []}
    rel = find_related_questions(cur, [cur])
    assert rel == []


def test_clean_value_placeholders():
    assert clean_value("NA") is None
    assert clean_value("Not provided") is None
    assert clean_value("  ") is None
    assert clean_value(["NA", "Real"]) == ["Real"]
    assert clean_value("US") == "US"
    assert clean_value(211) == 211


def test_bundle_missing_optional_fields_and_fallbacks():
    q = {"id": "recQ", "question_text": "Do you trust AI?", "question_text_snippet": "Do you trust AI?"}
    bundle = build_question_detail_bundle(q, SURVEY, PAPER, [], "survey_link")
    assert bundle["question"]["question_text"] == "Do you trust AI?"
    # Fallbacks pulled from survey/paper
    assert bundle["question"]["sample_size"] == 500
    assert bundle["question"]["country"] == "US"
    assert bundle["question"]["paper_title"] == "AI Attitudes Study"
    # Missing optionals are None, never fabricated
    assert bundle["question"]["response_type"] is None
    assert bundle["survey"]["mode_of_interview"] is None
    assert bundle["related_questions"] == []
    # No private workflow fields leak
    assert "Coder" not in str(bundle)
    assert "Created By" not in str(bundle)


def test_bundle_without_survey_or_paper():
    q = {"id": "recQ", "question_text_snippet": "X"}
    bundle = build_question_detail_bundle(q, None, None, [], "none")
    assert bundle["survey"] is None
    assert bundle["paper"] is None
    assert bundle["link_method"] == "none"
