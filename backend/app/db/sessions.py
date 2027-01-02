"""
SQLAlchemy session factories and FastAPI dependencies for the three-tier DB setup.

- Tier-specific dependencies (`get_core_db`, `get_core_read_db`, `get_users_db`,
  `get_analytics_db`) bind directly to a single database tier.
- Unified multi-bind dependencies (`get_db`, `get_read_db`) automatically route
  each ORM model to its tier's engine (`CoreBase` -> `minichat_core_db`,
  `UsersBase` -> `minichat_users_db`, `AnalyticsBase` -> `minichat_analytics_db`).
"""

from sqlalchemy.orm import sessionmaker

from .bases import AnalyticsBase, CoreBase, UsersBase
from .engines import analytics_engine, core_engine, core_read_engine, users_engine

# Tier-specific session factories
CoreSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=core_engine)
CoreReadSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=core_read_engine)
UsersSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=users_engine)
AnalyticsSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=analytics_engine)

# Unified multi-bind session factories (auto-route each model class to its tier engine)
SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    binds={
        CoreBase: core_engine,
        UsersBase: users_engine,
        AnalyticsBase: analytics_engine,
    },
)
ReadSessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    binds={
        CoreBase: core_read_engine,
        UsersBase: users_engine,
        AnalyticsBase: analytics_engine,
    },
)


def get_core_db():
    """FastAPI dependency for the Core Master DB (`minichat_core_db`)."""
    db = CoreSessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_core_read_db():
    """FastAPI dependency for the Core Read Replica (falls back to Core Master)."""
    db = CoreReadSessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_users_db():
    """FastAPI dependency for Database A — App / Users DB (`minichat_users_db`)."""
    db = UsersSessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_analytics_db():
    """FastAPI dependency for Database B — Analytics / Logs DB (`minichat_analytics_db`)."""
    db = AnalyticsSessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_db():
    """Multi-bind FastAPI dependency that routes queries to core, users, or analytics DB automatically."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_read_db():
    """Multi-bind read dependency routing Core reads to the read replica when configured."""
    db = ReadSessionLocal()
    try:
        yield db
    finally:
        db.close()
