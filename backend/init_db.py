import secrets
from sqlalchemy import text
from app.database import engine, SessionLocal
from app import models


def migrate_fresh():
    """
    Drops all existing tables and types in PostgreSQL, recreates clean tables
    for MiniChat Social (direct chats, groups, broadcast channels, contacts, stories, calls),
    and seeds an official MiniChat Updates public channel.
    """
    print(f"Connecting to database: {engine.url}")

    with engine.begin() as conn:
        print("Dropping existing public schema...")
        conn.execute(text("DROP SCHEMA public CASCADE;"))
        conn.execute(text("CREATE SCHEMA public;"))
        conn.execute(text("GRANT ALL ON SCHEMA public TO postgres;"))
        conn.execute(text("GRANT ALL ON SCHEMA public TO public;"))
        print("Schema reset successfully.")

    print("Re-creating all database tables from SQLAlchemy models...")
    models.Base.metadata.create_all(bind=engine)
    print("Tables created successfully.")

    db = SessionLocal()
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

    print("Fresh migration completed successfully!")


if __name__ == "__main__":
    migrate_fresh()
