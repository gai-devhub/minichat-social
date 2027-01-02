"""
Migrate existing MiniChat Social data from a single PostgreSQL database
(`minichatDB`) into the three-tier PostgreSQL databases:
  - Tier 1 (`minichat_core_db`)      -> DATABASE_CORE_URL
  - Tier 2 (`minichat_users_db`)     -> DATABASE_USERS_URL
  - Tier 3 (`minichat_analytics_db`) -> DATABASE_ANALYTICS_URL

Usage:
  cd backend
  SOURCE_DATABASE_URL=postgresql://postgres@127.0.0.1:5432/minichatDB \
  DATABASE_CORE_URL=postgresql://postgres@127.0.0.1:5432/minichat_core_db \
  DATABASE_USERS_URL=postgresql://postgres@127.0.0.1:5432/minichat_users_db \
  DATABASE_ANALYTICS_URL=postgresql://postgres@127.0.0.1:5432/minichat_analytics_db \
  python3.14 scripts/migrate_to_three_tier_db.py

Safe to re-run: inserts use PostgreSQL `ON CONFLICT DO NOTHING`.
"""

import os
import sys
from pathlib import Path

from sqlalchemy import create_engine, inspect, select, text
from sqlalchemy.dialects.postgresql import insert as pg_insert

# Ensure `backend/` is on sys.path when invoked from any directory
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import models  # noqa: E402, F401  (registers all models on metadata)
from app.db.bases import AnalyticsBase, CoreBase, UsersBase, create_all_tables  # noqa: E402
from app.db.engines import (  # noqa: E402
    DATABASE_ANALYTICS_URL,
    DATABASE_CORE_URL,
    DATABASE_USERS_URL,
    analytics_engine,
    core_engine,
    users_engine,
)

BATCH_SIZE = 500


def _normalize_pg_url(url: str) -> str:
    cleaned = url.strip()
    if cleaned.startswith("postgresql://"):
        return cleaned.replace("postgresql://", "postgresql+psycopg2://", 1)
    return cleaned


def _copy_tier(source_engine, target_engine, base, tier_name: str) -> None:
    src_inspector = inspect(source_engine)
    existing_src_tables = set(src_inspector.get_table_names())

    print(f"\n=== Migrating tier: {tier_name} ({target_engine.url}) ===")
    for table in base.metadata.sorted_tables:
        if table.name not in existing_src_tables:
            print(f"  [skip] {table.name} (not present in source DB)")
            continue

        # Only select columns that actually exist in the source table
        src_cols = {col["name"] for col in src_inspector.get_columns(table.name)}
        common_cols = [c for c in table.columns if c.name in src_cols]
        if not common_cols:
            print(f"  [skip] {table.name} (no matching columns)")
            continue

        with source_engine.connect() as src_conn:
            rows = src_conn.execute(select(*common_cols)).mappings().all()

        if not rows:
            print(f"  [0 rows] {table.name}")
            continue

        inserted = 0
        with target_engine.begin() as dst_conn:
            # Handle self-referencing FKs (e.g. messages.reply_to_id / forwarded_from_id)
            if table.name == "messages":
                # First pass: insert with self-referential columns nulled if needed, or insert ordered by created_at
                rows = sorted(rows, key=lambda r: (r.get("created_at") is None, r.get("created_at")))

            for i in range(0, len(rows), BATCH_SIZE):
                batch = [dict(r) for r in rows[i:i + BATCH_SIZE]]
                stmt = pg_insert(table).values(batch).on_conflict_do_nothing()
                result = dst_conn.execute(stmt)
                inserted += result.rowcount if result.rowcount is not None and result.rowcount >= 0 else len(batch)

        with target_engine.connect() as dst_conn:
            dst_count = dst_conn.execute(text(f'SELECT COUNT(*) FROM "{table.name}"')).scalar() or 0
        print(f"  [ok] {table.name}: source={len(rows)}, newly_inserted={inserted}, target_total={dst_count}")


def main() -> None:
    source_url = _normalize_pg_url(
        os.getenv("SOURCE_DATABASE_URL", "")
        or os.getenv("DATABASE_URL", "")
        or "postgresql+psycopg2://postgres@127.0.0.1:5432/minichatDB"
    )

    print("Source DB   :", source_url)
    print("Core DB     :", DATABASE_CORE_URL)
    print("Users DB    :", DATABASE_USERS_URL)
    print("Analytics DB:", DATABASE_ANALYTICS_URL)

    if len({source_url, DATABASE_CORE_URL, DATABASE_USERS_URL, DATABASE_ANALYTICS_URL}) < 4:
        print(
            "\nNote: One or more target URLs match the source URL or each other. "
            "Set DATABASE_CORE_URL, DATABASE_USERS_URL, and DATABASE_ANALYTICS_URL "
            "to distinct databases to perform a full three-tier split."
        )

    source_engine = create_engine(source_url, pool_pre_ping=True)

    print("\nEnsuring all target tier schemas/tables exist...")
    create_all_tables()

    _copy_tier(source_engine, users_engine, UsersBase, "users (minichat_users_db)")
    _copy_tier(source_engine, core_engine, CoreBase, "core (minichat_core_db)")
    _copy_tier(source_engine, analytics_engine, AnalyticsBase, "analytics (minichat_analytics_db)")

    source_engine.dispose()
    print("\nThree-tier database migration finished successfully!")


if __name__ == "__main__":
    main()
