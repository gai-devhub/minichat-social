import secrets
from sqlalchemy import text
from app.db import (
    CoreSessionLocal,
    analytics_engine,
    core_engine,
    create_all_tables,
    users_engine,
)
from app import models


def migrate_fresh():
    """
    Drops all existing tables and types across the three PostgreSQL database tiers
    (minichat_core_db, minichat_users_db, minichat_analytics_db), re-enables required
    PostgreSQL extensions, recreates clean tables for each tier, and seeds the
    official MiniChat Updates public channel.
    """
    tier_configs = [
        ("users (minichat_users_db)", users_engine, ("uuid-ossp", "pg_trgm")),
        ("core (minichat_core_db)", core_engine, ("uuid-ossp", "pg_trgm")),
        ("analytics (minichat_analytics_db)", analytics_engine, ("uuid-ossp",)),
    ]
    seen_ids: set[int] = set()

    for label, eng, extensions in tier_configs:
        if id(eng) in seen_ids:
            continue
        seen_ids.add(id(eng))
        print(f"Resetting {label}: {eng.url.render_as_string(hide_password=True)}")
        with eng.begin() as conn:
            conn.execute(text("DROP SCHEMA public CASCADE;"))
            conn.execute(text("CREATE SCHEMA public;"))
            conn.execute(text("GRANT ALL ON SCHEMA public TO postgres;"))
            conn.execute(text("GRANT ALL ON SCHEMA public TO public;"))
            for ext in extensions:
                conn.execute(text(f'CREATE EXTENSION IF NOT EXISTS "{ext}";'))
        print(f"Schema & extensions reset successfully for {label}.")

    print("Re-creating all tables across the three database tiers...")
    create_all_tables()
    print("Tables created successfully.")

    db = CoreSessionLocal()
    try:
        existing = (
            db.query(models.Conversation)
            .filter(models.Conversation.handle == "minichat")
            .first()
        )
        if not existing:
            official_channel = models.Conversation(
                name="MiniChat Updates",
                handle="minichat",
                description="Official news, tips, and release notes from MiniChat.",
                conversation_type="channel",
                is_team=True,
                is_public=True,
                invite_code=secrets.token_urlsafe(8),
                members_can_message=False,
                media_sharing=True,
                allow_comments=True,
                avatar_tone="coral",
            )
            db.add(official_channel)
            db.commit()
            print("Seeded official public channel @minichat.")
    except Exception as e:
        db.rollback()
        print(f"Error seeding official channel: {e}")
    finally:
        db.close()

    print("Fresh three-tier migration completed successfully!")


if __name__ == "__main__":
    migrate_fresh()
