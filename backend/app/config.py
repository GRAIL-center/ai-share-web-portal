"""Application configuration from environment."""
import os
from dotenv import load_dotenv

load_dotenv()


def get_env(key: str, default: str = "") -> str:
    return os.environ.get(key, default).strip()


# Airtable
AIRTABLE_TOKEN = get_env("AIRTABLE_TOKEN")
AIRTABLE_BASE_ID = get_env("AIRTABLE_BASE_ID")
AIRTABLE_TABLE_PAPERS = get_env("AIRTABLE_TABLE_PAPERS", "Paper-level Information")
AIRTABLE_TABLE_SURVEYS = get_env("AIRTABLE_TABLE_SURVEYS", "Survey-level Information")
AIRTABLE_TABLE_QUESTIONS = get_env("AIRTABLE_TABLE_QUESTIONS", "Question-level Information")
# Optional: Airtable view names per table (query with view=)
AIRTABLE_VIEW_PAPERS = get_env("AIRTABLE_VIEW_PAPERS")
AIRTABLE_VIEW_SURVEYS = get_env("AIRTABLE_VIEW_SURVEYS")
AIRTABLE_VIEW_QUESTIONS = get_env("AIRTABLE_VIEW_QUESTIONS")
# 429 retry
AIRTABLE_RATE_LIMIT_MAX_RETRIES = int(get_env("AIRTABLE_RATE_LIMIT_MAX_RETRIES", "5"))
AIRTABLE_RATE_LIMIT_BASE_DELAY = float(get_env("AIRTABLE_RATE_LIMIT_BASE_DELAY", "1.0"))

# Pagination defaults
DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE = 100

# Cache TTL (seconds) for individual record lookups (5 min)
# Bulk "all" caches use 7200s (2h) set explicitly at warmup time
CACHE_TTL_SECONDS = 300
# Cache backend: "memory" (default) or "redis". If redis, set REDIS_URL.
REDIS_URL = get_env("REDIS_URL")
CACHE_MAX_KEYS = int(get_env("CACHE_MAX_KEYS", "0"))  # 0 = no cap for in-memory

# Optional portal access gate
PORTAL_PASSWORD = get_env("PORTAL_PASSWORD")

# PostgreSQL (optional): Airtable sync + Database page API
DATABASE_URL = get_env("DATABASE_URL")
DATABASE_SYNC_SECRET = get_env("DATABASE_SYNC_SECRET")
