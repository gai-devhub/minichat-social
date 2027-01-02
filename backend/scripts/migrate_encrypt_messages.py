#!/usr/bin/env python3
"""
Migration Script: Sanitize & Encrypt All User-Generated Text with AES-256-GCM.

Scans existing plaintext rows across:
  - Core DB (`minichat_core_db`): messages, notifications, status_stories,
    status_comments, user_notes, ai_conversations, reels, reel_comments
  - Users DB (`minichat_users_db`): users.bio, contacts.nickname, blocked_users.reason

Any non-empty value not already prefixed with 'aes-gcm:v1:' is sanitized and
encrypted in-place using the configured AES-256-GCM key. Safe to re-run.
"""

import json
import sys
from pathlib import Path

# Ensure backend root is in sys.path when invoked from any directory
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from dotenv import load_dotenv
load_dotenv(BACKEND_DIR / ".env")

from sqlalchemy import text
from app.db import CoreSessionLocal, UsersSessionLocal, core_engine, users_engine
from app.crypto import CIPHER_PREFIX, encrypt_snapshot, encrypt_text
from app.security import sanitize_text


def _encrypt_text_columns(session, table: str, pk_col: str, columns: list[str]) -> int:
    col_sql = ", ".join(columns)
    rows = session.execute(text(f"SELECT {pk_col}, {col_sql} FROM {table};")).fetchall()
    updated_fields = 0

    for row in rows:
        pk_val = row[0]
        set_clauses = []
        params = {"pk": pk_val}
        for idx, col in enumerate(columns, start=1):
            val = row[idx]
            if val and isinstance(val, str) and not val.startswith(CIPHER_PREFIX):
                enc_val = encrypt_text(sanitize_text(val))
                set_clauses.append(f"{col} = :v_{col}")
                params[f"v_{col}"] = enc_val
                updated_fields += 1
        if set_clauses:
            session.execute(
                text(f"UPDATE {table} SET {', '.join(set_clauses)} WHERE {pk_col} = :pk;"),
                params,
            )
    return updated_fields


def migrate_existing_data():
    print(f"Core DB : {core_engine.url.render_as_string(hide_password=True)}")
    print(f"Users DB: {users_engine.url.render_as_string(hide_password=True)}")

    # Ensure VARCHAR columns are widened to TEXT before encrypting
    with core_engine.begin() as conn:
        conn.execute(text("ALTER TABLE user_notes ALTER COLUMN text TYPE TEXT;"))
        conn.execute(text("ALTER TABLE notifications ALTER COLUMN title TYPE TEXT;"))
    with users_engine.begin() as conn:
        conn.execute(text("ALTER TABLE contacts ALTER COLUMN nickname TYPE TEXT;"))

    # 1. Core DB tables
    core_session = CoreSessionLocal()
    try:
        core_targets = [
            ("messages", "id", ["text"]),
            ("notifications", "id", ["title", "body"]),
            ("status_stories", "id", ["text"]),
            ("status_comments", "id", ["text", "reply_to_text"]),
            ("user_notes", "id", ["text"]),
            ("ai_conversations", "user_id", ["messages_json"]),
            ("reels", "id", ["caption"]),
            ("reel_comments", "id", ["text", "reply_to_text"]),
        ]
        for tbl, pk, cols in core_targets:
            count = _encrypt_text_columns(core_session, tbl, pk, cols)
            print(f"  [core]  {tbl} ({', '.join(cols)}): encrypted {count} field(s)")

        # Encrypt JSONB reply_target_snapshot.text in messages
        snap_rows = core_session.execute(
            text("SELECT id, reply_target_snapshot FROM messages WHERE reply_target_snapshot IS NOT NULL;")
        ).fetchall()
        encrypted_snaps = 0
        for msg_id, snapshot in snap_rows:
            if isinstance(snapshot, dict) and isinstance(snapshot.get("text"), str):
                snap_text = snapshot["text"]
                if snap_text and not snap_text.startswith(CIPHER_PREFIX):
                    clean_snap = dict(snapshot)
                    clean_snap["text"] = sanitize_text(snap_text)
                    enc_snap = encrypt_snapshot(clean_snap)
                    core_session.execute(
                        text("UPDATE messages SET reply_target_snapshot = CAST(:s AS jsonb) WHERE id = :id;"),
                        {"s": json.dumps(enc_snap), "id": msg_id},
                    )
                    encrypted_snaps += 1
        print(f"  [core]  messages (reply_target_snapshot): encrypted {encrypted_snaps} snapshot(s)")
        core_session.commit()
    except Exception:
        core_session.rollback()
        raise
    finally:
        core_session.close()

    # 2. Users DB tables
    users_session = UsersSessionLocal()
    try:
        users_targets = [
            ("users", "id", ["bio"]),
            ("contacts", "id", ["nickname"]),
            ("blocked_users", "id", ["reason"]),
        ]
        for tbl, pk, cols in users_targets:
            count = _encrypt_text_columns(users_session, tbl, pk, cols)
            print(f"  [users] {tbl} ({', '.join(cols)}): encrypted {count} field(s)")
        users_session.commit()
    except Exception:
        users_session.rollback()
        raise
    finally:
        users_session.close()

    print("\nAll user-generated text fields are now sanitized and encrypted with AES-256-GCM!")


if __name__ == "__main__":
    migrate_existing_data()
