"""Tests for question deduplication (dedupe.py) and its use in list/export endpoints."""
import asyncio

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.utils.dedupe import (
    completeness_score,
    dedupe_questions,
    duplicate_report,
    logical_key,
    normalize_text_for_key,
)


def q(rec_id, text="Do you trust AI?", survey="recS1", country="US",
      year=2021, rtype="Likert", scale="1-5", **extra):
    base = {
        "id": rec_id,
        "question_text": text,
        "question_text_snippet": text,
        "survey_id": survey,
        "country": country,
        "display_year": year,
        "response_type": rtype,
        "response_scale": scale,
    }
    base.update(extra)
    return base


def test_normalize_text_for_key():
    assert normalize_text_for_key("  Do you  trust\u00a0AI?  ") == "do you trust ai"
    assert normalize_text_for_key("\u201cSmart quotes\u201d and \u2019apostrophes\u2019") == '"smart quotes" and \'apostrophes\''
    assert normalize_text_for_key("Trailing punctuation!!! ") == "trailing punctuation"
    assert normalize_text_for_key(None) == ""


def test_same_record_added_twice_is_dropped():
    a = q("rec1")
    result = dedupe_questions([a, a, dict(a)])
    assert [r["id"] for r in result] == ["rec1"]


def test_same_text_same_survey_collapses():
    result = dedupe_questions([q("rec1"), q("rec2")])
    assert len(result) == 1


def test_same_wording_different_surveys_kept():
    result = dedupe_questions([q("rec1", survey="recS1"), q("rec2", survey="recS2")])
    assert len(result) == 2


def test_same_wording_different_countries_kept():
    result = dedupe_questions([q("rec1", country="US"), q("rec2", country="DE")])
    assert len(result) == 2


def test_same_wording_different_years_kept():
    result = dedupe_questions([q("rec1", year=2020), q("rec2", year=2023)])
    assert len(result) == 2


def test_same_wording_different_response_scales_kept():
    result = dedupe_questions([q("rec1", scale="1-5"), q("rec2", scale="Yes/No")])
    assert len(result) == 2


def test_case_and_whitespace_insensitive_matching():
    result = dedupe_questions([
        q("rec1", text="Do you trust AI?"),
        q("rec2", text="  do you  TRUST ai  "),
    ])
    assert len(result) == 1


def test_canonical_record_prefers_most_complete():
    sparse = q("recAAA", country=None, scale=None, rtype=None)
    complete = q("recZZZ", country=None, scale=None, rtype=None, sample_size=500, paper_id="recP1")
    result = dedupe_questions([sparse, complete])
    assert len(result) == 1
    assert result[0]["id"] == "recZZZ"
    assert completeness_score(complete) > completeness_score(sparse)


def test_canonical_tie_uses_smaller_record_id():
    result = dedupe_questions([q("recBBB"), q("recAAA")])
    assert len(result) == 1
    assert result[0]["id"] == "recAAA"


def test_textless_records_never_collapse():
    a = {"id": "rec1", "question_text": None}
    b = {"id": "rec2", "question_text": ""}
    assert logical_key(a) is None
    assert len(dedupe_questions([a, b])) == 2


def test_duplicate_report_counts():
    rows = [q("rec1"), q("rec1"), q("rec2"), q("rec3", survey="recS2")]
    report = duplicate_report(rows)
    assert report["total_raw"] == 4
    assert report["exact_record_duplicates"] == 1
    assert report["logical_duplicate_groups"] == 1  # rec1+rec2 same survey/text
    assert report["total_unique"] == 2  # one per survey
    assert report["sample_groups"][0]["times_seen"] >= 2


# ---- endpoint-level: dedupe happens before total count, pagination, and exports ----

RAW_QUESTIONS = [
    # rec1/rec2: identical wording, same survey -> collapse to one
    {"id": "rec1", "fields": {"Question": "Do you trust AI?", "Survey ID": ["recS1"], "Question Topic 1": "Trust"}},
    {"id": "rec2", "fields": {"Question": "do you  trust ai?", "Survey ID": ["recS1"], "Question Topic 1": "Trust"}},
    # rec3: same wording, different survey -> kept
    {"id": "rec3", "fields": {"Question": "Do you trust AI?", "Survey ID": ["recS2"], "Question Topic 1": "Trust"}},
    # rec4: distinct question
    {"id": "rec4", "fields": {"Question": "Is AI safe?", "Survey ID": ["recS1"], "Question Topic 1": "Safety"}},
]


@pytest.fixture()
def client(monkeypatch):
    from app.routers import questions as questions_router
    from app.routers import export as export_router

    def fake_cache_get(key):
        if key == "questions:all":
            return RAW_QUESTIONS
        if key in ("papers:all", "surveys:all"):
            return []
        return None

    monkeypatch.setattr(questions_router, "cache_get", fake_cache_get)

    app = FastAPI()
    app.include_router(questions_router.router)
    app.include_router(export_router.router)
    return TestClient(app)


def test_list_dedupes_before_total_and_pagination(client):
    res = client.get("/api/questions", params={"page_size": 2, "page": 1})
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 3  # 4 raw -> 3 unique
    ids_page1 = [r["id"] for r in body["questions"]]
    res2 = client.get("/api/questions", params={"page_size": 2, "page": 2})
    ids_page2 = [r["id"] for r in res2.json()["questions"]]
    all_ids = ids_page1 + ids_page2
    assert len(all_ids) == len(set(all_ids)) == 3
    assert "rec2" not in all_ids  # rec1 wins the tie (smaller id)


def test_exports_use_same_unique_results(client):
    listing = client.get("/api/questions", params={"page_size": 100}).json()
    list_ids = sorted(r["id"] for r in listing["questions"])

    js = client.get("/api/export/questions.json").json()
    json_ids = sorted(r["id"] for r in js["questions"])
    assert js["total"] == listing["total"] == 3
    assert json_ids == list_ids

    csv_text = client.get("/api/export/questions.csv").text
    csv_ids = sorted(line.split(",")[0] for line in csv_text.strip().splitlines()[1:])
    assert csv_ids == list_ids
