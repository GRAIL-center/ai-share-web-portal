"""Full refresh: Airtable -> PostgreSQL normalized tables."""
from __future__ import annotations

import json
import logging
from datetime import datetime
from typing import Any

import asyncpg

from ..airtable_client import (
    fetch_all_records,
    papers_table,
    questions_table,
    surveys_table,
    table_kind_papers,
    table_kind_questions,
    table_kind_surveys,
)
from ..utils.airtable_extract import (
    extract_geography_strings,
    extract_respondent_group_strings,
    extract_source_display_name,
    extract_technology_strings,
    extract_topic_strings,
)
from ..utils.normalize import normalize_paper, normalize_question, normalize_survey

logger = logging.getLogger(__name__)


def _jsonb(obj: Any) -> str:
    return json.dumps(obj, default=str)


def _year_from_value(value: Any) -> int | None:
    if value is None:
        return None
    if isinstance(value, int):
        return value if 1800 <= value <= 3000 else None
    s = str(value).strip()
    if not s:
        return None
    try:
        if len(s) == 4 and s.isdigit():
            y = int(s)
            return y if 1800 <= y <= 3000 else None
        return datetime.fromisoformat(s.replace("Z", "+00:00")).year
    except ValueError:
        for token in s.replace("/", "-").split("-"):
            if len(token) == 4 and token.isdigit():
                y = int(token)
                if 1800 <= y <= 3000:
                    return y
    return None


async def _lookup_id(conn: asyncpg.Connection, table: str, name: str) -> int:
    row = await conn.fetchrow(
        f"INSERT INTO {table} (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id",
        name,
    )
    assert row is not None
    return int(row["id"])


async def sync_airtable_to_postgres(pool: asyncpg.Pool) -> dict[str, int]:
    papers_raw = await fetch_all_records(papers_table(), table_kind_papers())
    surveys_raw = await fetch_all_records(surveys_table(), table_kind_surveys())
    questions_raw = await fetch_all_records(questions_table(), table_kind_questions())

    papers_norm: list[dict[str, Any]] = []
    for r in papers_raw:
        p = normalize_paper(r)
        p["_raw"] = r
        papers_norm.append(p)

    papers_by_id = {p["id"]: p for p in papers_norm}
    papers_by_document_id = {
        str(p["document_id"]).strip(): p for p in papers_norm if p.get("document_id")
    }

    surveys_norm: list[dict[str, Any]] = []
    for s in surveys_raw:
        sn = normalize_survey(s)
        sn["_raw"] = s
        surveys_norm.append(sn)
    surveys_by_id = {s["id"]: s for s in surveys_norm}
    questions_enriched: list[dict[str, Any]] = []
    for r in questions_raw:
        n = normalize_question(r)
        pid = n.get("paper_id")
        if isinstance(pid, list):
            pid = pid[0] if pid else None
        p = papers_by_id.get(pid) if pid else None
        if not p and pid:
            p = papers_by_document_id.get(str(pid).strip())
        if p:
            n.setdefault("year", p.get("year"))
            n.setdefault("paper_title", p.get("title"))
            n["paper_airtable_id"] = p["id"]
        else:
            n["paper_airtable_id"] = None
        sid = n.get("survey_id")
        if isinstance(sid, list):
            sid = sid[0] if sid else None
        if sid and sid in surveys_by_id:
            sn = surveys_by_id[sid]
            if n.get("sample_size") is None and sn.get("sample_size") is not None:
                n["sample_size"] = sn.get("sample_size")
            if n.get("year") is None and sn.get("fieldwork_date"):
                n["year"] = _year_from_value(sn.get("fieldwork_date"))
            if n.get("country") is None and sn.get("country"):
                n["country"] = sn.get("country")
        n["_raw"] = r
        questions_enriched.append(n)

    source_names: set[str] = set()
    geo_names: set[str] = set()
    resp_names: set[str] = set()
    tech_names: set[str] = set()
    topic_names: set[str] = set()

    for p in papers_norm:
        raw = p["_raw"].get("fields", {})
        sn = extract_source_display_name(raw) or p.get("source_title") or p.get("source_organization")
        if sn:
            source_names.add(sn.strip())
        for g in extract_geography_strings(raw):
            geo_names.add(g)
        for rg in extract_respondent_group_strings(raw):
            resp_names.add(rg)

    for s in surveys_raw:
        raw = s.get("fields", {})
        for g in extract_geography_strings(raw):
            geo_names.add(g)
        for rg in extract_respondent_group_strings(raw):
            resp_names.add(rg)

    for n in questions_enriched:
        raw = n["_raw"].get("fields", {})
        for g in extract_geography_strings(raw):
            geo_names.add(g)
        for rg in extract_respondent_group_strings(raw):
            resp_names.add(rg)
        for t in extract_technology_strings(raw):
            tech_names.add(t)
        for t in extract_topic_strings(n.get("category"), raw):
            topic_names.add(t)

    async with pool.acquire() as conn:
        async with conn.transaction():
            await conn.execute(
                "TRUNCATE question_technologies, question_topics, questions, surveys, papers, "
                "sources, technologies, topics, respondent_groups, geography "
                "RESTART IDENTITY CASCADE"
            )

            source_map: dict[str, int] = {}
            for name in sorted(source_names):
                source_map[name] = await _lookup_id(conn, "sources", name)

            geo_map: dict[str, int] = {}
            for name in sorted(geo_names):
                geo_map[name] = await _lookup_id(conn, "geography", name)

            resp_map: dict[str, int] = {}
            for name in sorted(resp_names):
                resp_map[name] = await _lookup_id(conn, "respondent_groups", name)

            tech_map: dict[str, int] = {}
            for name in sorted(tech_names):
                tech_map[name] = await _lookup_id(conn, "technologies", name)

            topic_map: dict[str, int] = {}
            for name in sorted(topic_names):
                topic_map[name] = await _lookup_id(conn, "topics", name)

            paper_db_by_airtable: dict[str, int] = {}
            survey_db_by_airtable: dict[str, int] = {}

            for p in papers_norm:
                raw = p["_raw"]
                fields = raw.get("fields", {})
                src_name = extract_source_display_name(fields) or p.get("source_title") or p.get("source_organization")
                source_id = source_map.get(src_name) if src_name else None
                geo_list = extract_geography_strings(fields)
                geography_id = geo_map.get(geo_list[0]) if geo_list else None
                rg_list = extract_respondent_group_strings(fields)
                respondent_group_id = resp_map.get(rg_list[0]) if rg_list else None

                row = await conn.fetchrow(
                    """
                    INSERT INTO papers (
                      airtable_record_id, title, source_id, source_name_snapshot, year,
                      geography_id, respondent_group_id, raw_json
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
                    RETURNING id
                    """,
                    p["id"],
                    p.get("title"),
                    source_id,
                    src_name,
                    p.get("year"),
                    geography_id,
                    respondent_group_id,
                    _jsonb(raw),
                )
                paper_db_by_airtable[p["id"]] = int(row["id"])

            for s in surveys_norm:
                raw = s["_raw"]
                fields = raw.get("fields", {})
                paper_airtable_id = s.get("paper_id")
                if isinstance(paper_airtable_id, list):
                    paper_airtable_id = paper_airtable_id[0] if paper_airtable_id else None
                paper_db_id = (
                    paper_db_by_airtable.get(paper_airtable_id) if paper_airtable_id else None
                )
                if paper_db_id is None and paper_airtable_id:
                    p_by_doc = papers_by_document_id.get(str(paper_airtable_id).strip())
                    if p_by_doc:
                        paper_db_id = paper_db_by_airtable.get(p_by_doc["id"])

                geo_list = extract_geography_strings(fields)
                geography_id = geo_map.get(geo_list[0]) if geo_list else None
                rg_list = extract_respondent_group_strings(fields)
                respondent_group_id = resp_map.get(rg_list[0]) if rg_list else None
                year = _year_from_value(s.get("fieldwork_date"))

                row = await conn.fetchrow(
                    """
                    INSERT INTO surveys (
                      airtable_record_id, paper_id, year, sample_size,
                      geography_id, respondent_group_id, raw_json
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
                    RETURNING id
                    """,
                    s["id"],
                    paper_db_id,
                    year,
                    s.get("sample_size"),
                    geography_id,
                    respondent_group_id,
                    _jsonb(raw),
                )
                survey_db_by_airtable[s["id"]] = int(row["id"])

            for n in questions_enriched:
                raw = n["_raw"]
                fields = raw.get("fields", {})
                pa_id = n.get("paper_airtable_id")
                paper_db_id = paper_db_by_airtable.get(pa_id) if pa_id else None
                survey_db_id: int | None = None
                sid = n.get("survey_id")
                if isinstance(sid, list):
                    sid = sid[0] if sid else None
                if sid:
                    survey_db_id = survey_db_by_airtable.get(sid)

                q_geo = extract_geography_strings(fields)
                geography_id = geo_map.get(q_geo[0]) if q_geo else None
                if geography_id is None and survey_db_id:
                    srow = await conn.fetchrow(
                        "SELECT geography_id FROM surveys WHERE id = $1", survey_db_id
                    )
                    if srow and srow["geography_id"]:
                        geography_id = int(srow["geography_id"])
                if geography_id is None and paper_db_id:
                    prow = await conn.fetchrow(
                        "SELECT geography_id FROM papers WHERE id = $1", paper_db_id
                    )
                    if prow and prow["geography_id"]:
                        geography_id = int(prow["geography_id"])

                rg_list = extract_respondent_group_strings(fields)
                respondent_group_id = resp_map.get(rg_list[0]) if rg_list else None
                if respondent_group_id is None and survey_db_id:
                    srow = await conn.fetchrow(
                        "SELECT respondent_group_id FROM surveys WHERE id = $1", survey_db_id
                    )
                    if srow and srow["respondent_group_id"]:
                        respondent_group_id = int(srow["respondent_group_id"])

                qtext = n.get("question_text") or n.get("question_text_snippet") or ""

                row = await conn.fetchrow(
                    """
                    INSERT INTO questions (
                      airtable_record_id, paper_id, survey_id, question_text, year, sample_size,
                      raw_category, geography_id, respondent_group_id, raw_json
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
                    RETURNING id
                    """,
                    n["id"],
                    paper_db_id,
                    survey_db_id,
                    qtext,
                    n.get("year"),
                    n.get("sample_size"),
                    n.get("category"),
                    geography_id,
                    respondent_group_id,
                    _jsonb(raw),
                )
                q_db_id = int(row["id"])

                for t in extract_technology_strings(fields):
                    tid = tech_map.get(t)
                    if tid is not None:
                        await conn.execute(
                            "INSERT INTO question_technologies (question_id, technology_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
                            q_db_id,
                            tid,
                        )
                for t in extract_topic_strings(n.get("category"), fields):
                    tid = topic_map.get(t)
                    if tid is not None:
                        await conn.execute(
                            "INSERT INTO question_topics (question_id, topic_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
                            q_db_id,
                            tid,
                        )

    return {
        "papers": len(papers_norm),
        "surveys": len(surveys_norm),
        "questions": len(questions_enriched),
        "sources": len(source_names),
        "technologies": len(tech_names),
        "topics": len(topic_names),
        "geography": len(geo_names),
        "respondent_groups": len(resp_names),
    }
