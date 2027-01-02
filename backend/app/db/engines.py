"""
Three-tier PostgreSQL engine configuration for MiniChat Social.

Tiers:
  1. Core Master DB (`minichat_core_db`)      — messaging, conversations, stories, reels, notifications
     + optional Read Replica (`DATABASE_CORE_READ_URL` / `DATABASE_READ_URL`)
  2. Users DB (`minichat_users_db`)           — user accounts, auth/OTP/QR, sessions, contacts, settings
  3. Analytics DB (`minichat_analytics_db`)   — engagement events, interest profiles, story views, call logs

Fallback behavior:
  - If tier-specific URLs (`DATABASE_CORE_URL`, `DATABASE_USERS_URL`, `DATABASE_ANALYTICS_URL`)
    are set, each tier uses its own PostgreSQL engine and connection pool.
  - If a tier URL is omitted while legacy `DATABASE_URL` is set, that tier falls back to
    `DATABASE_URL` and shares its engine so existing single-DB environments keep working
    without wasted pools until migrated.
  - If neither tier URL nor `DATABASE_URL` is set, each tier defaults to its dedicated local DB.
"""

import os
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine


def _normalize_pg_url(url: str) -> str:
    cleaned = url.strip()
    if cleaned.startswith("postgresql://"):
        return cleaned.replace("postgresql://", "postgresql+psycopg2://", 1)
    return cleaned


_LEGACY_DATABASE_URL = _normalize_pg_url(os.getenv("DATABASE_URL", ""))

DATABASE_CORE_URL = _normalize_pg_url(
    os.getenv("DATABASE_CORE_URL", "")
    or _LEGACY_DATABASE_URL
    or "postgresql+psycopg2://postgres@127.0.0.1:5432/minichat_core_db"
)
DATABASE_CORE_READ_URL = _normalize_pg_url(
    os.getenv("DATABASE_CORE_READ_URL", "") or os.getenv("DATABASE_READ_URL", "")
)
DATABASE_USERS_URL = _normalize_pg_url(
    os.getenv("DATABASE_USERS_URL", "")
    or _LEGACY_DATABASE_URL
    or "postgresql+psycopg2://postgres@127.0.0.1:5432/minichat_users_db"
)
DATABASE_ANALYTICS_URL = _normalize_pg_url(
    os.getenv("DATABASE_ANALYTICS_URL", "")
    or _LEGACY_DATABASE_URL
    or "postgresql+psycopg2://postgres@127.0.0.1:5432/minichat_analytics_db"
)

DB_POOL_SIZE = int(os.getenv("DB_POOL_SIZE", "40"))
DB_MAX_OVERFLOW = int(os.getenv("DB_MAX_OVERFLOW", "60"))
DB_POOL_TIMEOUT = int(os.getenv("DB_POOL_TIMEOUT", "10"))

ANALYTICS_POOL_SIZE = int(os.getenv("ANALYTICS_DB_POOL_SIZE", "20"))
ANALYTICS_MAX_OVERFLOW = int(os.getenv("ANALYTICS_DB_MAX_OVERFLOW", "30"))


def _build_engine(
    url: str,
    pool_size: int = DB_POOL_SIZE,
    max_overflow: int = DB_MAX_OVERFLOW,
) -> Engine:
    return create_engine(
        url,
        pool_size=pool_size,
        max_overflow=max_overflow,
        pool_timeout=DB_POOL_TIMEOUT,
        pool_pre_ping=True,
        pool_recycle=1800,
        connect_args={"connect_timeout": 5},
    )


_engine_cache: dict[str, Engine] = {}


def _get_or_create_engine(
    url: str,
    pool_size: int = DB_POOL_SIZE,
    max_overflow: int = DB_MAX_OVERFLOW,
) -> Engine:
    if url not in _engine_cache:
        _engine_cache[url] = _build_engine(url, pool_size=pool_size, max_overflow=max_overflow)
    return _engine_cache[url]


core_engine: Engine = _get_or_create_engine(DATABASE_CORE_URL)
core_read_engine: Engine = (
    _get_or_create_engine(DATABASE_CORE_READ_URL) if DATABASE_CORE_READ_URL else core_engine
)
users_engine: Engine = _get_or_create_engine(DATABASE_USERS_URL)
analytics_engine: Engine = _get_or_create_engine(
    DATABASE_ANALYTICS_URL,
    pool_size=ANALYTICS_POOL_SIZE,
    max_overflow=ANALYTICS_MAX_OVERFLOW,
)

# Backward-compatible aliases
engine = core_engine
read_engine = core_read_engine
SQLALCHEMY_DATABASE_URL = DATABASE_CORE_URL
SQLALCHEMY_READ_DATABASE_URL = DATABASE_CORE_READ_URL


def dispose_all_engines() -> None:
    """Cleanly dispose all unique SQLAlchemy engines on shutdown."""
    seen: set[int] = set()
    for eng in (core_engine, core_read_engine, users_engine, analytics_engine):
        if id(eng) not in seen:
            eng.dispose()
            seen.add(id(eng))
