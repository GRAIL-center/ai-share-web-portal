"""Tests for persistent cache + cache status behavior."""
from app.utils import caching
from app.utils.cache_status import get_cache_status, set_cache_status, set_counts
from app.utils.caching import (
    cache_get,
    cache_set,
    hydrate_bulk_caches_from_persistent,
    load_disk_cache,
)
from app.utils.topic_index import build_topic_index


import pytest


@pytest.fixture(autouse=True)
def _isolated_cache(tmp_path, monkeypatch):
    monkeypatch.setenv("AIRTABLE_CACHE_DIR", str(tmp_path))
    caching._memory.clear()
    caching._memory_keys_order.clear()
    caching._redis_client = None
    set_cache_status("cold")
    set_counts(papers=0, questions=0, surveys=0)
    yield
    caching._memory.clear()
    caching._memory_keys_order.clear()


def test_refuse_empty_overwrite_of_bulk_cache():
    cache_set("questions:all", [{"id": "rec1"}], ttl_seconds=60)
    assert len(cache_get("questions:all")) == 1
    cache_set("questions:all", [], ttl_seconds=60)
    assert len(cache_get("questions:all")) == 1


def test_persist_and_hydrate_from_disk(tmp_path):
    payload = [{"id": "recA"}, {"id": "recB"}]
    cache_set("questions:all", payload, ttl_seconds=60)
    disk = load_disk_cache("questions:all")
    assert disk is not None
    assert len(disk) == 2

    caching._memory.clear()
    caching._memory_keys_order.clear()
    assert cache_get("questions:all") is None

    counts = hydrate_bulk_caches_from_persistent()
    assert counts["questions:all"] == 2
    assert len(cache_get("questions:all")) == 2


def test_cache_status_transitions():
    set_cache_status("warming")
    assert get_cache_status() == "warming"
    set_counts(questions=10)
    set_cache_status("ready")
    assert get_cache_status() == "ready"


def test_build_topic_index_groups_by_topic_3():
    norms = [
        {
            "id": "q1",
            "question_text": "Ethics q",
            "category": "Tech",
            "topics": ["Tech", "Ethics"],
        },
        {
            "id": "q2",
            "question_text": "Privacy q",
            "category": "Tech",
            "topics": ["Tech", "Privacy"],
        },
        {
            "id": "q3",
            "question_text": "Other",
            "category": "Other",
            "topics": ["Other"],
        },
    ]
    index = build_topic_index(norms)
    assert index["ethics"] == ["q1"]
    assert index["privacy"] == ["q2"]
    assert index["bias"] == []
