"""AI SHARE Web Portal — Backend API."""
import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .db.pool import close_pool, init_pool
from .routers import database, papers, questions, surveys, export, health_schema
from .middleware.portal_gate import PortalGateMiddleware


async def _warm_cache() -> None:
    try:
        from .airtable_client import (
            fetch_all_records,
            papers_table,
            questions_table,
            table_kind_papers,
            table_kind_questions,
        )
        from .utils.caching import cache_set

        print("[cache] warming papers...")
        papers_raw = await fetch_all_records(papers_table(), table_kind_papers())
        cache_set("papers:all", papers_raw)
        print(f"[cache] cached {len(papers_raw)} papers")

        print("[cache] warming questions...")
        questions_raw = await fetch_all_records(questions_table(), table_kind_questions())
        cache_set("questions:all", questions_raw)
        print(f"[cache] cached {len(questions_raw)} questions")
    except Exception as e:
        import traceback

        print(f"[cache] warmup ERROR: {e}")
        traceback.print_exc()
        raise


def _log_warmup_result(task: asyncio.Task) -> None:
    try:
        err = task.exception()
    except asyncio.CancelledError:
        return
    if err is not None:
        print(f"[cache] warmup failed: {err}")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await init_pool()
    print("[startup] lifespan started — launching cache warmup task")
    warmup_task = asyncio.create_task(_warm_cache())
    warmup_task.add_done_callback(_log_warmup_result)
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
    return {"service": "AI SHARE API", "docs": "/docs", "health": "ok"}


@app.get("/health")
async def health():
    return {"status": "ok"}
