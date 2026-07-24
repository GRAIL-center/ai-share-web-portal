"""AI SHARE Web Portal — Backend API."""
import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .db.pool import close_pool, init_pool
from .routers import database, papers, questions, surveys, export, health_schema
from .middleware.portal_gate import PortalGateMiddleware
from .utils.cache_status import get_cache_meta, set_cache_status, set_counts
from .utils.caching import BULK_TTL_SECONDS, cache_get, cache_set, hydrate_bulk_caches_from_persistent

logger = logging.getLogger(__name__)

HOME_TOPIC_PREFETCH = ("Ethics", "Privacy", "Bias", "Governance", "Safety")


async def _warm_cache() -> None:
    """Refresh Airtable in the background. Never wipe a valid cache with empty/failed data."""
    import time

    meta = get_cache_meta()
    # Keep serving while refresh runs: "stale" if we already have data, else "warming".
    set_cache_status("stale" if meta["has_data"] else "warming")
    try:
        from .airtable_client import (
            fetch_all_records,
            papers_table,
            questions_table,
            surveys_table,
            table_kind_papers,
            table_kind_questions,
            table_kind_surveys,
        )

        t0 = time.monotonic()
        print("[cache] refreshing papers + questions + surveys from Airtable...")

        papers_raw, questions_raw, surveys_raw = await asyncio.gather(
            fetch_all_records(papers_table(), table_kind_papers()),
            fetch_all_records(questions_table(), table_kind_questions()),
            fetch_all_records(surveys_table(), table_kind_surveys()),
        )

        # Refuse empty overwrites (cache_set also guards this).
        if papers_raw:
            cache_set("papers:all", papers_raw, ttl_seconds=BULK_TTL_SECONDS)
        else:
            logger.warning("Airtable returned 0 papers — keeping existing cache")
        if questions_raw:
            cache_set("questions:all", questions_raw, ttl_seconds=BULK_TTL_SECONDS)
        else:
            logger.warning("Airtable returned 0 questions — keeping existing cache")
        if surveys_raw:
            cache_set("surveys:all", surveys_raw, ttl_seconds=BULK_TTL_SECONDS)
        else:
            logger.warning("Airtable returned 0 surveys — keeping existing cache")

        q_count = len(cache_get("questions:all") or [])
        p_count = len(cache_get("papers:all") or [])
        s_count = len(cache_get("surveys:all") or [])
        set_counts(papers=p_count, questions=q_count, surveys=s_count)

        if q_count > 0:
            set_cache_status("ready")
        elif p_count > 0 or s_count > 0:
            set_cache_status("stale")
        else:
            set_cache_status("unavailable", error="Airtable returned no records")

        elapsed = time.monotonic() - t0
        print(
            f"[cache] refresh done in {elapsed:.1f}s — "
            f"{p_count} papers, {q_count} questions, {s_count} surveys "
            f"(status={get_cache_meta()['cache_status']})"
        )
    except Exception as e:
        import traceback

        print(f"[cache] refresh ERROR: {e}")
        traceback.print_exc()
        # Keep serving stale data if we have it
        q_count = len(cache_get("questions:all") or [])
        if q_count > 0:
            set_cache_status("stale", error=str(e))
            print(f"[cache] serving stale cache ({q_count} questions) after refresh failure")
        else:
            set_cache_status("unavailable", error=str(e))
        raise


async def _prefetch_home_topics() -> None:
    """After questions are available, precompute homepage topic previews (non-blocking)."""
    try:
        # Wait briefly for ready/stale so we don't race empty memory
        for _ in range(120):
            meta = get_cache_meta()
            if meta["cache_status"] in ("ready", "stale") and meta["has_data"]:
                break
            if meta["cache_status"] == "unavailable":
                return
            await asyncio.sleep(1)

        from .routers.questions import build_home_topic_preview

        for topic in HOME_TOPIC_PREFETCH:
            try:
                payload = await build_home_topic_preview(topic, limit=3)
                if payload is not None:
                    cache_set(
                        f"questions:home:{topic.lower()}",
                        payload,
                        ttl_seconds=BULK_TTL_SECONDS,
                    )
                    print(f"[cache] prefetched home topic {topic} (total={payload.get('total')})")
            except Exception as e:
                logger.warning("Home topic prefetch failed for %s: %s", topic, e)
    except Exception as e:
        logger.warning("Home topic prefetch aborted: %s", e)


def _log_task_result(label: str):
    def _cb(task: asyncio.Task) -> None:
        try:
            err = task.exception()
        except asyncio.CancelledError:
            return
        if err is not None:
            print(f"[{label}] failed: {err}")

    return _cb


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await init_pool()
    print("[startup] lifespan started — hydrating persistent cache", flush=True)

    # Disk/Redis hydrate is sync and can be large — keep the event loop responsive.
    counts = await asyncio.to_thread(hydrate_bulk_caches_from_persistent)
    set_counts(
        papers=counts.get("papers:all", 0),
        questions=counts.get("questions:all", 0),
        surveys=counts.get("surveys:all", 0),
    )
    if counts.get("questions:all", 0) > 0:
        set_cache_status("stale")  # serve immediately while Airtable refresh runs
        print(
            f"[startup] serving stale cache immediately — "
            f"{counts.get('papers:all', 0)} papers, "
            f"{counts.get('questions:all', 0)} questions, "
            f"{counts.get('surveys:all', 0)} surveys",
            flush=True,
        )
    else:
        set_cache_status("cold")
        print("[startup] no persistent cache — waiting for Airtable warm-up", flush=True)

    warmup_task = asyncio.create_task(_warm_cache())
    warmup_task.add_done_callback(_log_task_result("cache"))
    prefetch_task = asyncio.create_task(_prefetch_home_topics())
    prefetch_task.add_done_callback(_log_task_result("topic-prefetch"))

    yield
    await close_pool()


app = FastAPI(
    title="AI SHARE API",
    description="Read-only API for AI SHARE survey metadata (papers, questions, export).",
    version="0.1.0",
    lifespan=lifespan,
)
app.add_middleware(PortalGateMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(papers.router)
app.include_router(questions.router)
app.include_router(surveys.router)
app.include_router(export.router)
app.include_router(health_schema.router)
app.include_router(database.router)


@app.get("/")
async def root():
    return {"service": "AI SHARE API", "docs": "/docs", "health": "ok", "ready": "/ready"}


@app.get("/health")
async def health():
    """Liveness probe — process is up. Does not wait for Airtable cache."""
    return {"status": "ok"}


def _ready_payload() -> tuple[dict, int]:
    meta = get_cache_meta()
    status = meta["cache_status"]
    # Ready for traffic whenever we can serve questions (fresh OR stale-while-revalidate).
    can_serve = bool(meta["has_data"])
    body = {
        "status": "ready" if can_serve else "not_ready",
        "cache_status": status,
        "has_data": meta["has_data"],
        "counts": meta["counts"],
        "last_error": meta["last_error"],
    }
    return body, 200 if can_serve else 503


@app.get("/ready")
async def ready():
    """Readiness probe — usable data available (fresh or stale-while-revalidate)."""
    body, code = _ready_payload()
    return JSONResponse(content=body, status_code=code)


@app.get("/api/ready")
async def ready_api():
    """Same as /ready, exposed under /api for the Next.js proxy."""
    body, code = _ready_payload()
    return JSONResponse(content=body, status_code=code)
