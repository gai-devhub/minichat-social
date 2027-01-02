"""
Declarative base classes for the three-tier database architecture.

Each tier has its own `MetaData()` instance so `create_all()` creates ONLY that
tier's tables on its respective PostgreSQL database, while sharing a single
SQLAlchemy `registry` so cross-tier `viewonly=True` relationships and
`selectinload()` work seamlessly through multi-bind sessions.
"""

from sqlalchemy import MetaData
from sqlalchemy.orm import DeclarativeBase, registry

from .engines import analytics_engine, core_engine, users_engine

shared_registry = registry()


class CoreBase(DeclarativeBase):
    """Main / Central Master DB (`minichat_core_db`)."""

    registry = shared_registry
    metadata = MetaData()


class UsersBase(DeclarativeBase):
    """Database A — App / Users DB (`minichat_users_db`)."""

    registry = shared_registry
    metadata = MetaData()


class AnalyticsBase(DeclarativeBase):
    """Database B — Analytics / Logs DB (`minichat_analytics_db`)."""

    registry = shared_registry
    metadata = MetaData()


# Backward-compatible alias
Base = CoreBase


def create_all_tables() -> None:
    """Create tables on each tier's respective PostgreSQL engine."""
    UsersBase.metadata.create_all(bind=users_engine)
    CoreBase.metadata.create_all(bind=core_engine)
    AnalyticsBase.metadata.create_all(bind=analytics_engine)
