#!/usr/bin/env python3
"""
Migration Script: Encrypt Existing Database Messages with AES-256-GCM
Scans existing rows in 'messages' and 'notifications' tables in PostgreSQL (`minichat_core_db`).
Any rows where 'text' or 'body' is not already encrypted (does not start with 'aes-gcm:v1:')
will be encrypted in-place using the configured AES-256-GCM key.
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
from app.db import CoreSessionLocal, core_engine as engine
from app.crypto import encrypt_text, encrypt_snapshot, CIPHER_PREFIX


def migrate_existing_data():
    print(f"Connecting to Core DB: {engine.url.render_as_string(hide_password=True)}")
    session = CoreSessionLocal()
    try:
        # 1. Encrypt existing unencrypted messages
        msg_rows = session.execute(
            text("SELECT id, text, reply_target_snapshot FROM messages WHERE text IS NOT NULL;")
        ).fetchall()

        encrypted_msgs = 0
        encrypted_snapshots = 0
        for row in msg_rows:
            msg_id, raw_text, snapshot = row[0], row[1], row[2]
            updates = {}
            if raw_text and not str(raw_text).startswith(CIPHER_PREFIX):
                updates["text"] = encrypt_text(str(raw_text))
                encrypted_msgs += 1

            if snapshot and isinstance(snapshot, dict) and "text" in snapshot:
                snap_text = snapshot.get("text")
                if snap_text and not str(snap_text).startswith(CIPHER_PREFIX):
                    new_snapshot = encrypt_snapshot(snapshot)
                    updates["reply_target_snapshot"] = new_snapshot
                    encrypted_snapshots += 1

            if updates:
                set_clauses = []
                params = {"msg_id": msg_id}
                if "text" in updates:
                    set_clauses.append("text = :enc_text")
                    params["enc_text"] = updates["text"]
                if "reply_target_snapshot" in updates:
                    set_clauses.append("reply_target_snapshot = CAST(:enc_snapshot AS jsonb)")
                    params["enc_snapshot"] = json.dumps(updates["reply_target_snapshot"])

                stmt = f"UPDATE messages SET {', '.join(set_clauses)} WHERE id = :msg_id;"
                session.execute(text(stmt), params)

        # 2. Encrypt existing unencrypted notification bodies
        notif_rows = session.execute(
            text("SELECT id, body FROM notifications WHERE body IS NOT NULL;")
        ).fetchall()

        encrypted_notifs = 0
        for row in notif_rows:
            notif_id, raw_body = row[0], row[1]
            if raw_body and not str(raw_body).startswith(CIPHER_PREFIX):
                enc_body = encrypt_text(str(raw_body))
                session.execute(
                    text("UPDATE notifications SET body = :enc_body WHERE id = :notif_id;"),
                    {"enc_body": enc_body, "notif_id": notif_id},
                )
                encrypted_notifs += 1

        session.commit()
        print(f"Successfully encrypted {encrypted_msgs} messages with AES-256-GCM.")
        print(f"Successfully encrypted {encrypted_snapshots} reply snapshots.")
        print(f"Successfully encrypted {encrypted_notifs} notification bodies.")
        print("Database migration complete!")
    except Exception as e:
        session.rollback()
        print(f"Migration error: {e}")
        raise
    finally:
        session.close()


if __name__ == "__main__":
    migrate_existing_data()
