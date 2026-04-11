"""PostgreSQL-backed Database page API (normalized Airtable sync)."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Header, HTTPException, Query
from pydantic import BaseModel, Field

from ..config import DATABASE_SYNC_SECRET, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, DATABASE_URL
from ..db.pool import get_pool, pg_enabled
from ..services.airtable_pg_sync import sync_airtable_to_postgres

router = APIRouter(prefix="/api/database", tags=["database"])


class FilterOption(BaseModel):
    id: int
    name: str


class DatabaseMetaResponse(BaseModel):
    counts: dict[str, int] = Field(
        ...,
        description="Row counts: papers, surveys, questions, sources, technologies, topics, geography, respondent_groups",
    )
    sources: list[FilterOption]
    technologies: list[FilterOption]
    topics: list[FilterOption]
    geography: list[FilterOption]
    respondent_groups: list[FilterOption]


class DatabaseQuestionCard(BaseModel):
    id: int
    airtable_record_id: str
    question_text: str | None
    year: int | None
    sample_size: int | None
    raw_category: str | None
    paper_airtable_id: str | None = None
    paper_title: str | None = None
    source_name: str | None = None
    geography_name: str | None = None
    respondent_group_name: str | None = None
    technologies: list[str] = Field(default_factory=list)
    topics: list[str] = Field(default_factory=list)


class DatabaseQuestionListResponse(BaseModel):
    questions: list[DatabaseQuestionCard]
    total: int
    page: int
    page_size: int


class DatabaseStudyCard(BaseModel):
    id: int
    airtable_record_id: str
    title: str | None
    year: int | None
    source_name: str | None = None
    geography_name: str | None = None
    respondent_group_name: str | None = None
    question_count: int = 0


class DatabaseStudyListResponse(BaseModel):
    studies: list[DatabaseStudyCard]
    total: int
    page: int
    page_size: int


class SyncResponse(BaseModel):
    ok: bool = True
    inserted: dict[str, int]


class DatabaseStatusResponse(BaseModel):
    enabled: bool


@router.get("/status", response_model=DatabaseStatusResponse)
async def database_feature_status():
    """Whether PostgreSQL Database Explorer is configured (no DB connection)."""
    return DatabaseStatusResponse(enabled=bool(DATABASE_URL and DATABASE_URL.strip()))


def _require_pg():
    pool = get_pool()
    if not pg_enabled() or pool is None:
        raise HTTPException(
            status_code=503,
            detail="PostgreSQL is not configured (set DATABASE_URL and restart).",
        )
    return pool


WHERE_QUESTIONS = """
FROM questions q
LEFT JOIN papers p ON p.id = q.paper_id
LEFT JOIN sources src ON src.id = p.source_id
LEFT JOIN geography geo ON geo.id = q.geography_id
LEFT JOIN respondent_groups rg ON rg.id = q.respondent_group_id
WHERE ($1::text IS NULL OR (
    q.question_text ILIKE '%' || $1 || '%'
    OR p.title ILIKE '%' || $1 || '%'
    OR COALESCE(src.name, p.source_name_snapshot) ILIKE '%' || $1 || '%'
    OR q.raw_category ILIKE '%' || $1 || '%'
    OR EXISTS (
      SELECT 1 FROM question_topics qkw
      JOIN topics tkw ON tkw.id = qkw.topic_id
      WHERE qkw.question_id = q.id AND tkw.name ILIKE '%' || $1 || '%'
    )
    OR EXISTS (
      SELECT 1 FROM question_technologies qtw
      JOIN technologies ttw ON ttw.id = qtw.technology_id
      WHERE qtw.question_id = q.id AND ttw.name ILIKE '%' || $1 || '%'
    )
  ))
  AND ($2::bigint IS NULL OR p.source_id = $2)
  AND ($3::int IS NULL OR q.year >= $3)
  AND ($4::int IS NULL OR q.year <= $4)
  AND ($5::bigint IS NULL OR q.geography_id = $5)
  AND ($6::bigint IS NULL OR q.respondent_group_id = $6)
  AND ($7::bigint IS NULL OR EXISTS (
    SELECT 1 FROM question_technologies qt
    WHERE qt.question_id = q.id AND qt.technology_id = $7
  ))
  AND ($8::bigint IS NULL OR EXISTS (
    SELECT 1 FROM question_topics qtop
    WHERE qtop.question_id = q.id AND qtop.topic_id = $8
  ))
"""


@router.get("/meta", response_model=DatabaseMetaResponse)
async def database_meta():
    pool = _require_pg()
    async with pool.acquire() as conn:
        counts = await conn.fetchrow("SELECT * FROM v_database_counts")
        assert counts is not None
        src = await conn.fetch("SELECT id, name FROM v_database_sources")
        tech = await conn.fetch("SELECT id, name FROM v_database_technologies")
        top = await conn.fetch("SELECT id, name FROM v_database_topics")
        geo = await conn.fetch("SELECT id, name FROM v_database_geography")
        resp = await conn.fetch("SELECT id, name FROM v_database_respondent_groups")

    return DatabaseMetaResponse(
        counts={k: int(counts[k]) for k in counts.keys()},
        sources=[FilterOption(id=r["id"], name=r["name"]) for r in src],
        technologies=[FilterOption(id=r["id"], name=r["name"]) for r in tech],
        topics=[FilterOption(id=r["id"], name=r["name"]) for r in top],
        geography=[FilterOption(id=r["id"], name=r["name"]) for r in geo],
        respondent_groups=[FilterOption(id=r["id"], name=r["name"]) for r in resp],
    )


@router.get("/questions", response_model=DatabaseQuestionListResponse)
async def database_questions(
    q: str | None = Query(
        None,
        description="Keyword: matches question text, study title, source, category, topic names, technology names (ILIKE)",
    ),
    source_id: int | None = Query(None),
    technology_id: int | None = Query(None),
    topic_id: int | None = Query(None),
    geography_id: int | None = Query(None),
    respondent_group_id: int | None = Query(None),
    year_min: int | None = Query(None),
    year_max: int | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE),
):
    pool = _require_pg()
    offset = (page - 1) * page_size
    params: list[Any] = [
        q,
        source_id,
        year_min,
        year_max,
        geography_id,
        respondent_group_id,
        technology_id,
        topic_id,
    ]

    async with pool.acquire() as conn:
        total_row = await conn.fetchrow(
            f"SELECT COUNT(q.id)::int AS n {WHERE_QUESTIONS}",
            *params,
        )
        total = int(total_row["n"]) if total_row else 0

        rows = await conn.fetch(
            f"""
            SELECT
              q.id,
              q.airtable_record_id,
              q.question_text,
              q.year,
              q.sample_size,
              q.raw_category,
              p.airtable_record_id AS paper_airtable_id,
              p.title AS paper_title,
              COALESCE(src.name, p.source_name_snapshot) AS source_name,
              geo.name AS geography_name,
              rg.name AS respondent_group_name,
              ARRAY_AGG(DISTINCT t.name) FILTER (WHERE t.name IS NOT NULL) AS technologies,
              ARRAY_AGG(DISTINCT tp.name) FILTER (WHERE tp.name IS NOT NULL) AS topics
            FROM questions q
            LEFT JOIN papers p ON p.id = q.paper_id
            LEFT JOIN sources src ON src.id = p.source_id
            LEFT JOIN geography geo ON geo.id = q.geography_id
            LEFT JOIN respondent_groups rg ON rg.id = q.respondent_group_id
            LEFT JOIN question_technologies qt ON qt.question_id = q.id
            LEFT JOIN technologies t ON t.id = qt.technology_id
            LEFT JOIN question_topics qtp ON qtp.question_id = q.id
            LEFT JOIN topics tp ON tp.id = qtp.topic_id
            WHERE ($1::text IS NULL OR (
                q.question_text ILIKE '%' || $1 || '%'
                OR p.title ILIKE '%' || $1 || '%'
                OR COALESCE(src.name, p.source_name_snapshot) ILIKE '%' || $1 || '%'
                OR q.raw_category ILIKE '%' || $1 || '%'
                OR EXISTS (
                  SELECT 1 FROM question_topics qkw
                  JOIN topics tkw ON tkw.id = qkw.topic_id
                  WHERE qkw.question_id = q.id AND tkw.name ILIKE '%' || $1 || '%'
                )
                OR EXISTS (
                  SELECT 1 FROM question_technologies qtw
                  JOIN technologies ttw ON ttw.id = qtw.technology_id
                  WHERE qtw.question_id = q.id AND ttw.name ILIKE '%' || $1 || '%'
                )
              ))
              AND ($2::bigint IS NULL OR p.source_id = $2)
              AND ($3::int IS NULL OR q.year >= $3)
              AND ($4::int IS NULL OR q.year <= $4)
              AND ($5::bigint IS NULL OR q.geography_id = $5)
              AND ($6::bigint IS NULL OR q.respondent_group_id = $6)
              AND ($7::bigint IS NULL OR EXISTS (
                SELECT 1 FROM question_technologies qt2
                WHERE qt2.question_id = q.id AND qt2.technology_id = $7
              ))
              AND ($8::bigint IS NULL OR EXISTS (
                SELECT 1 FROM question_topics qtop2
                WHERE qtop2.question_id = q.id AND qtop2.topic_id = $8
              ))
            GROUP BY
              q.id, q.airtable_record_id, q.question_text, q.year, q.sample_size, q.raw_category,
              p.airtable_record_id, p.title, src.name, p.source_name_snapshot, geo.name, rg.name
            ORDER BY q.id
            LIMIT $9 OFFSET $10
            """,
            *params,
            page_size,
            offset,
        )

    cards: list[DatabaseQuestionCard] = []
    for r in rows:
        techs = r["technologies"]
        tops = r["topics"]
        if techs is None:
            techs = []
        if tops is None:
            tops = []
        cards.append(
            DatabaseQuestionCard(
                id=r["id"],
                airtable_record_id=r["airtable_record_id"],
                question_text=r["question_text"],
                year=r["year"],
                sample_size=r["sample_size"],
                raw_category=r["raw_category"],
                paper_airtable_id=r["paper_airtable_id"],
                paper_title=r["paper_title"],
                source_name=r["source_name"],
                geography_name=r["geography_name"],
                respondent_group_name=r["respondent_group_name"],
                technologies=list(techs),
                topics=list(tops),
            )
        )

    return DatabaseQuestionListResponse(
        questions=cards,
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/studies", response_model=DatabaseStudyListResponse)
async def database_studies(
    q: str | None = Query(
        None,
        description="Keyword: matches study title, source snapshot/name, linked question text, category, topic names, technology names (ILIKE)",
    ),
    source_id: int | None = Query(None),
    technology_id: int | None = Query(None),
    topic_id: int | None = Query(None),
    geography_id: int | None = Query(None),
    respondent_group_id: int | None = Query(None),
    year_min: int | None = Query(None),
    year_max: int | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE),
):
    pool = _require_pg()
    offset = (page - 1) * page_size
    params: list[Any] = [
        q,
        source_id,
        year_min,
        year_max,
        geography_id,
        respondent_group_id,
        technology_id,
        topic_id,
    ]
    where_studies = """
    FROM papers p
    WHERE ($1::text IS NULL OR (
        p.title ILIKE '%' || $1 || '%'
        OR p.source_name_snapshot ILIKE '%' || $1 || '%'
        OR EXISTS (
          SELECT 1 FROM sources sk
          WHERE sk.id = p.source_id AND sk.name ILIKE '%' || $1 || '%'
        )
        OR EXISTS (
          SELECT 1 FROM questions qk
          WHERE qk.paper_id = p.id AND qk.question_text ILIKE '%' || $1 || '%'
        )
        OR EXISTS (
          SELECT 1 FROM questions qk
          WHERE qk.paper_id = p.id AND qk.raw_category ILIKE '%' || $1 || '%'
        )
        OR EXISTS (
          SELECT 1 FROM questions qk
          JOIN question_topics qtopk ON qtopk.question_id = qk.id
          JOIN topics tpk ON tpk.id = qtopk.topic_id
          WHERE qk.paper_id = p.id AND tpk.name ILIKE '%' || $1 || '%'
        )
        OR EXISTS (
          SELECT 1 FROM questions qk
          JOIN question_technologies qtek ON qtek.question_id = qk.id
          JOIN technologies tek ON tek.id = qtek.technology_id
          WHERE qk.paper_id = p.id AND tek.name ILIKE '%' || $1 || '%'
        )
      ))
      AND ($2::bigint IS NULL OR p.source_id = $2)
      AND ($3::int IS NULL OR p.year >= $3)
      AND ($4::int IS NULL OR p.year <= $4)
      AND ($5::bigint IS NULL OR p.geography_id = $5)
      AND ($6::bigint IS NULL OR p.respondent_group_id = $6)
      AND ($7::bigint IS NULL OR EXISTS (
        SELECT 1
        FROM questions q
        JOIN question_technologies qt ON qt.question_id = q.id
        WHERE q.paper_id = p.id AND qt.technology_id = $7
      ))
      AND ($8::bigint IS NULL OR EXISTS (
        SELECT 1
        FROM questions q
        JOIN question_topics qtop ON qtop.question_id = q.id
        WHERE q.paper_id = p.id AND qtop.topic_id = $8
      ))
    """
    async with pool.acquire() as conn:
        total_row = await conn.fetchrow(
            f"SELECT COUNT(p.id)::int AS n {where_studies}",
            *params,
        )
        total = int(total_row["n"]) if total_row else 0
        rows = await conn.fetch(
            f"""
            SELECT
              p.id,
              p.airtable_record_id,
              p.title,
              p.year,
              COALESCE(src.name, p.source_name_snapshot) AS source_name,
              geo.name AS geography_name,
              rg.name AS respondent_group_name,
              COUNT(q.id)::int AS question_count
            FROM papers p
            LEFT JOIN sources src ON src.id = p.source_id
            LEFT JOIN geography geo ON geo.id = p.geography_id
            LEFT JOIN respondent_groups rg ON rg.id = p.respondent_group_id
            LEFT JOIN questions q ON q.paper_id = p.id
            WHERE ($1::text IS NULL OR (
                p.title ILIKE '%' || $1 || '%'
                OR p.source_name_snapshot ILIKE '%' || $1 || '%'
                OR EXISTS (
                  SELECT 1 FROM sources sk
                  WHERE sk.id = p.source_id AND sk.name ILIKE '%' || $1 || '%'
                )
                OR EXISTS (
                  SELECT 1 FROM questions qk
                  WHERE qk.paper_id = p.id AND qk.question_text ILIKE '%' || $1 || '%'
                )
                OR EXISTS (
                  SELECT 1 FROM questions qk
                  WHERE qk.paper_id = p.id AND qk.raw_category ILIKE '%' || $1 || '%'
                )
                OR EXISTS (
                  SELECT 1 FROM questions qk
                  JOIN question_topics qtopk ON qtopk.question_id = qk.id
                  JOIN topics tpk ON tpk.id = qtopk.topic_id
                  WHERE qk.paper_id = p.id AND tpk.name ILIKE '%' || $1 || '%'
                )
                OR EXISTS (
                  SELECT 1 FROM questions qk
                  JOIN question_technologies qtek ON qtek.question_id = qk.id
                  JOIN technologies tek ON tek.id = qtek.technology_id
                  WHERE qk.paper_id = p.id AND tek.name ILIKE '%' || $1 || '%'
                )
              ))
              AND ($2::bigint IS NULL OR p.source_id = $2)
              AND ($3::int IS NULL OR p.year >= $3)
              AND ($4::int IS NULL OR p.year <= $4)
              AND ($5::bigint IS NULL OR p.geography_id = $5)
              AND ($6::bigint IS NULL OR p.respondent_group_id = $6)
              AND ($7::bigint IS NULL OR EXISTS (
                SELECT 1
                FROM questions q2
                JOIN question_technologies qt ON qt.question_id = q2.id
                WHERE q2.paper_id = p.id AND qt.technology_id = $7
              ))
              AND ($8::bigint IS NULL OR EXISTS (
                SELECT 1
                FROM questions q3
                JOIN question_topics qtop ON qtop.question_id = q3.id
                WHERE q3.paper_id = p.id AND qtop.topic_id = $8
              ))
            GROUP BY
              p.id, p.airtable_record_id, p.title, p.year,
              src.name, p.source_name_snapshot, geo.name, rg.name
            ORDER BY p.id
            LIMIT $9 OFFSET $10
            """,
            *params,
            page_size,
            offset,
        )
    studies = [
        DatabaseStudyCard(
            id=r["id"],
            airtable_record_id=r["airtable_record_id"],
            title=r["title"],
            year=r["year"],
            source_name=r["source_name"],
            geography_name=r["geography_name"],
            respondent_group_name=r["respondent_group_name"],
            question_count=r["question_count"],
        )
        for r in rows
    ]
    return DatabaseStudyListResponse(
        studies=studies,
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post("/sync", response_model=SyncResponse)
async def database_sync(x_database_sync_secret: str | None = Header(None, alias="X-Database-Sync-Secret")):
    if not DATABASE_SYNC_SECRET:
        raise HTTPException(
            status_code=503,
            detail="DATABASE_SYNC_SECRET is not set; sync is disabled.",
        )
    if x_database_sync_secret != DATABASE_SYNC_SECRET:
        raise HTTPException(status_code=401, detail="Invalid or missing X-Database-Sync-Secret header.")

    pool = _require_pg()
    stats = await sync_airtable_to_postgres(pool)
    return SyncResponse(inserted=stats)
