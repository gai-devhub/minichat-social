import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Dict, Optional
from uuid import UUID
from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from starlette.websockets import WebSocketState
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

import os
from fastapi.staticfiles import StaticFiles
from . import cache, models, storage, system_messenger
from .rate_limit import RateLimitMiddleware
from .security import SecurityMiddleware
from .db import (
    SessionLocal,
    analytics_engine,
    core_engine,
    create_all_tables,
    dispose_all_engines,
    users_engine,
)
from .routers import (
    ai,
    auth as auth_router,
    chats,
    cloud_backup,
    contacts,
    link_preview,
    notifications,
    reels,
    status,
    upload,
)

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)


async def cleanup_inactive_accounts_loop():
    """
    Background worker that runs periodically to delete accounts that have been inactive
    past their 'delete_account_away_for' period (1 month = 30 days, 6 months = 180 days, 1 year = 365 days).
    """
    while True:
        try:
            if not cache.acquire_distributed_lock("cleanup_inactive_accounts", ttl_seconds=3600):
                await asyncio.sleep(6 * 3600)
                continue
            db = SessionLocal()
            try:
                now = datetime.now(timezone.utc)
                users = db.query(models.UserAccount).filter(models.UserAccount.is_online.is_(False)).all()
                for u in users:
                    last_seen = u.last_seen_at
                    if not last_seen:
                        continue
                    if last_seen.tzinfo is None:
                        last_seen = last_seen.replace(tzinfo=timezone.utc)

                    away_period = (u.delete_account_away_for or "6 months").lower()
                    threshold_days = 180
                    if "1 month" in away_period:
                        threshold_days = 30
                    elif "1 year" in away_period:
                        threshold_days = 365

                    diff_days = (now - last_seen).total_seconds() / 86400
                    if diff_days >= threshold_days:
                        print(f"Auto-deleting inactive account {u.username} ({u.id}) inactive for {diff_days:.1f} days (policy: {away_period})")
                        auth_router.delete_user_account_and_data(u.id, db)
            finally:
                db.close()
        except asyncio.CancelledError:
            break
        except Exception as e:
            print(f"Error in inactive account cleanup task: {e}")

        # Re-check every 6 hours
        await asyncio.sleep(6 * 3600)


async def cleanup_expired_messages_loop():
    import re as _re
    _ephemeral_re = _re.compile(r"^\s*\[\[view:([12])\]\]")
    while True:
        if not cache.acquire_distributed_lock("cleanup_expired_messages", ttl_seconds=55):
            await asyncio.sleep(60)
            continue
        db = SessionLocal()
        try:
            expired = (
                db.query(models.Message)
                .filter(
                    models.Message.expires_at.isnot(None),
                    models.Message.expires_at <= datetime.now(timezone.utc),
                )
                .all()
            )
            purged_events = []
            for message in expired:
                member_ids = [
                    str(row.user_id)
                    for row in db.query(models.ConversationMember.user_id)
                    .filter_by(conversation_id=message.conversation_id)
                    .all()
                ]
                is_ephemeral = bool(message.text and _ephemeral_re.match(str(message.text)))
                if is_ephemeral:
                    # Keep the "Opened" / "Viewed" message bubble in the chat;
                    # only delete the media file from S3/storage and clear media_url.
                    if message.media_url:
                        storage.delete_file(message.media_url)
                        message.media_url = None
                    message.expires_at = None
                    db.add(message)
                    purged_events.append((
                        member_ids,
                        {
                            "type": "message_updated",
                            "conversation_id": str(message.conversation_id),
                            "message": {
                                "id": str(message.id),
                                "conversation_id": str(message.conversation_id),
                                "sender_id": str(message.sender_id),
                                "media_url": None,
                                "ephemeral_views_used": int(getattr(message, "ephemeral_views_used", 0) or 0),
                                "is_deleted": False,
                            },
                        },
                    ))
                else:
                    purged_events.append((
                        member_ids,
                        {
                            "type": "message_updated",
                            "conversation_id": str(message.conversation_id),
                            "message": {
                                "id": str(message.id),
                                "conversation_id": str(message.conversation_id),
                                "sender_id": str(message.sender_id),
                                "is_deleted": True,
                            },
                        },
                    ))
                    # Delete regular disappearing message from DB (storage hook also purges S3/local file)
                    db.delete(message)
            if expired:
                db.commit()
                from .ws_manager import schedule_targeted_broadcast
                for member_ids, payload in purged_events:
                    if member_ids:
                        schedule_targeted_broadcast(member_ids, payload)
        except asyncio.CancelledError:
            db.rollback()
            raise
        except Exception:
            db.rollback()
            import logging
            logging.getLogger(__name__).exception("Expired message cleanup failed")
        finally:
            db.close()
        await asyncio.sleep(60)


def cleanup_expired_statuses_once() -> int:
    db = SessionLocal()
    try:
        return storage.cleanup_expired_statuses(db)
    except Exception:
        db.rollback()
        import logging
        logging.getLogger(__name__).exception("Expired story cleanup failed")
        return 0
    finally:
        db.close()


async def cleanup_expired_statuses_loop():
    """Remove expired story records and their managed media continuously."""
    while True:
        try:
            if cache.acquire_distributed_lock("cleanup_expired_statuses", ttl_seconds=25):
                await asyncio.to_thread(cleanup_expired_statuses_once)
        except asyncio.CancelledError:
            raise
        except Exception:
            import logging
            logging.getLogger(__name__).exception("Expired story cleanup worker failed")
        await asyncio.sleep(30)


def _run_official_messages_once() -> None:
    db = SessionLocal()
    try:
        stats = system_messenger.run_scheduled_official_messages(db)
        if any(stats.values()):
            print(f"[MiniChat Official] Delivered automated DMs: {stats}")
    except Exception:
        db.rollback()
        import logging
        logging.getLogger(__name__).exception("Official MiniChat occasion/birthday delivery failed")
    finally:
        db.close()


async def official_occasions_and_birthdays_loop():
    """Deliver personalized MiniChat Welcome, Occasion, and Birthday DMs periodically."""
    while True:
        try:
            if cache.acquire_distributed_lock("official_occasions_loop", ttl_seconds=3500):
                await asyncio.to_thread(_run_official_messages_once)
        except asyncio.CancelledError:
            raise
        except Exception:
            import logging
            logging.getLogger(__name__).exception("Official MiniChat occasions worker failed")
        await asyncio.sleep(3600)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: create all tables across the three database tiers
    create_all_tables()
    from sqlalchemy import text

    # Tier 1: Core Master DB (minichat_core_db)
    with core_engine.begin() as conn:
        try:
            conn.execute(text("ALTER TYPE message_status_enum ADD VALUE IF NOT EXISTS 'blocked';"))
            conn.execute(text("ALTER TABLE conversations ADD COLUMN IF NOT EXISTS disappearing_seconds INTEGER NOT NULL DEFAULT 0;"))
            conn.execute(text("ALTER TABLE conversations ADD COLUMN IF NOT EXISTS handle VARCHAR(64);"))
            conn.execute(text("ALTER TABLE conversations ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT FALSE;"))
            conn.execute(text("ALTER TABLE conversations ADD COLUMN IF NOT EXISTS invite_code VARCHAR(64);"))
            conn.execute(text("ALTER TABLE conversations ADD COLUMN IF NOT EXISTS description TEXT;"))
            conn.execute(text("ALTER TABLE conversations ADD COLUMN IF NOT EXISTS cover_url VARCHAR(512);"))
            conn.execute(text("ALTER TABLE conversations ADD COLUMN IF NOT EXISTS allow_comments BOOLEAN NOT NULL DEFAULT TRUE;"))
            conn.execute(text("ALTER TABLE conversation_members ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE;"))
            conn.execute(text("ALTER TABLE conversation_members ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;"))
            conn.execute(text("ALTER TABLE conversation_members ADD COLUMN IF NOT EXISTS is_request BOOLEAN NOT NULL DEFAULT FALSE;"))
            conn.execute(text("ALTER TABLE conversation_members ADD COLUMN IF NOT EXISTS folder VARCHAR(50);"))
            conn.execute(text("ALTER TABLE messages ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITH TIME ZONE;"))
            conn.execute(text("ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_edited BOOLEAN NOT NULL DEFAULT FALSE;"))
            conn.execute(text("ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE;"))
            conn.execute(text("ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;"))
            conn.execute(text("ALTER TABLE messages ADD COLUMN IF NOT EXISTS ephemeral_views_used INTEGER NOT NULL DEFAULT 0;"))
            conn.execute(text("ALTER TABLE messages ADD COLUMN IF NOT EXISTS audio_waveform JSONB;"))
            conn.execute(text("ALTER TABLE messages ADD COLUMN IF NOT EXISTS audio_duration INTEGER;"))
            conn.execute(text("ALTER TABLE messages ADD COLUMN IF NOT EXISTS poll_data JSONB;"))
            conn.execute(text("ALTER TABLE messages ADD COLUMN IF NOT EXISTS location_data JSONB;"))
            conn.execute(text("ALTER TABLE messages ADD COLUMN IF NOT EXISTS forwarded_from_id UUID REFERENCES messages(id) ON DELETE SET NULL;"))
            conn.execute(text("ALTER TABLE messages ADD COLUMN IF NOT EXISTS forwarded_from_name VARCHAR(120);"))
            conn.execute(text("ALTER TABLE status_stories ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]'::jsonb;"))
            conn.execute(text("ALTER TABLE status_stories ADD COLUMN IF NOT EXISTS stickers JSONB DEFAULT '[]'::jsonb;"))
            conn.execute(text("ALTER TABLE status_stories ADD COLUMN IF NOT EXISTS reactions JSONB DEFAULT '{}'::jsonb;"))
            # Widen columns that now store AES-256-GCM ciphertext so base64 payloads never truncate
            conn.execute(text("ALTER TABLE user_notes ALTER COLUMN text TYPE TEXT;"))
            conn.execute(text("ALTER TABLE notifications ALTER COLUMN title TYPE TEXT;"))
            # High-throughput composite indexes for hot chat, stories, reels, and notes queries
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_messages_conv_created ON messages(conversation_id, created_at DESC);"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_messages_sender_created ON messages(sender_id, created_at DESC);"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_conv_members_user_conv ON conversation_members(user_id, conversation_id);"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_conv_members_conv_user ON conversation_members(conversation_id, user_id);"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_status_expires_created ON status_stories(expires_at, created_at DESC);"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_status_user_created ON status_stories(user_id, created_at DESC);"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_reels_created_desc ON reels(created_at DESC);"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_reels_user_created ON reels(user_id, created_at DESC);"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_reel_likes_reel_user ON reel_likes(reel_id, user_id);"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_reel_comments_reel_created ON reel_comments(reel_id, created_at DESC);"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_user_notes_expires_created ON user_notes(expires_at, created_at DESC);"))
        except Exception as col_err:
            print(f"Warning verifying core DB columns/indexes: {col_err}")

    # Tier 2: App / Users DB (minichat_users_db)
    with users_engine.begin() as conn:
        try:
            conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS delete_account_away_for VARCHAR(50) DEFAULT '6 months';"))
            conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS two_step_verification BOOLEAN DEFAULT FALSE;"))
            conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS two_step_pin_hash VARCHAR(255);"))
            conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS recovery_email VARCHAR(120);"))
            conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS qr_code VARCHAR(128);"))
            conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS website VARCHAR(255);"))
            conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS cover_url VARCHAR(512);"))
            conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS birthday VARCHAR(16);"))
            conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS education JSONB DEFAULT '[]'::jsonb;"))
            conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS social_links JSONB DEFAULT '[]'::jsonb;"))
            conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS interests JSONB DEFAULT '[]'::jsonb;"))
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_qr_code ON users(qr_code);"))
            # Widen columns that now store AES-256-GCM ciphertext
            conn.execute(text("ALTER TABLE contacts ALTER COLUMN nickname TYPE TEXT;"))
            conn.execute(text("ALTER TABLE user_backup_settings ADD COLUMN IF NOT EXISTS e2e_secret_type VARCHAR(16) NOT NULL DEFAULT 'none';"))
            conn.execute(text("ALTER TABLE user_backup_settings ADD COLUMN IF NOT EXISTS e2e_secret_hash VARCHAR(255);"))
            conn.execute(text("ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS language VARCHAR(32) DEFAULT 'en';"))
            conn.execute(text("ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS notification_settings JSONB DEFAULT '{}'::jsonb;"))
            conn.execute(text("ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS connected_accounts JSONB DEFAULT '{}'::jsonb;"))
            conn.execute(text("ALTER TABLE user_status_settings ADD COLUMN IF NOT EXISTS excluded_contact_ids VARCHAR[] DEFAULT ARRAY[]::VARCHAR[];"))
            conn.execute(text("ALTER TABLE user_status_settings ADD COLUMN IF NOT EXISTS included_contact_ids VARCHAR[] DEFAULT ARRAY[]::VARCHAR[];"))
            # Indexed normalized phone columns for O(1) contact matching at 200k+ users
            conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_digits VARCHAR(32);"))
            conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_last9 VARCHAR(16);"))
            conn.execute(text("""
                UPDATE users
                SET phone_digits = NULLIF(regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g'), ''),
                    phone_last9 = NULLIF(RIGHT(regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g'), 9), '')
                WHERE phone IS NOT NULL AND (phone_digits IS NULL OR phone_last9 IS NULL);
            """))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_users_phone_digits ON users(phone_digits);"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_users_phone_last9 ON users(phone_last9);"))
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_offline_quota_user_month ON user_offline_quotas(user_id, month_key);"))
            # Enable pg_trgm trigram GIN indexes for sub-15ms substring search on 200k+ users
            try:
                conn.execute(text("CREATE EXTENSION IF NOT EXISTS pg_trgm;"))
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_users_username_trgm ON users USING gin (username gin_trgm_ops);"))
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_users_full_name_trgm ON users USING gin (full_name gin_trgm_ops);"))
            except Exception as trgm_err:
                print(f"Info: pg_trgm indexes skipped ({trgm_err})")
        except Exception as col_err:
            print(f"Warning verifying users DB columns/indexes: {col_err}")

    # Tier 3: Analytics / Logs DB (minichat_analytics_db)
    with analytics_engine.begin() as conn:
        try:
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_engagement_user_created ON user_engagement_events(user_id, created_at DESC);"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_engagement_story_created ON user_engagement_events(story_id, created_at DESC);"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_status_views_status_viewer ON status_views(status_id, viewer_id);"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_call_sessions_caller_started ON call_sessions(caller_id, started_at DESC);"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_call_sessions_receiver_started ON call_sessions(receiver_id, started_at DESC);"))
        except Exception as col_err:
            print(f"Warning verifying analytics DB indexes: {col_err}")

    # Ensure official public channel exists
    db = SessionLocal()
    try:
        import secrets
        if not db.query(models.Conversation).filter_by(handle="minichat").first():
            db.add(
                models.Conversation(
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
            )
            db.commit()
    except Exception as err:
        db.rollback()
        print(f"Warning ensuring default channel: {err}")
    finally:
        db.close()

    # Start background cleaner tasks + cross-node Redis Pub/Sub bridge (if REDIS_URL is set)
    from .ws_manager import start_redis_pubsub, stop_redis_pubsub
    await start_redis_pubsub()
    cleaner_task = asyncio.create_task(cleanup_inactive_accounts_loop())
    expired_messages_task = asyncio.create_task(cleanup_expired_messages_loop())
    expired_statuses_task = asyncio.create_task(cleanup_expired_statuses_loop())
    official_occasions_task = asyncio.create_task(official_occasions_and_birthdays_loop())

    yield

    # Shutdown
    await stop_redis_pubsub()
    cleaner_task.cancel()
    expired_messages_task.cancel()
    expired_statuses_task.cancel()
    official_occasions_task.cancel()
    try:
        await asyncio.gather(
            cleaner_task,
            expired_messages_task,
            expired_statuses_task,
            official_occasions_task,
        )
    except asyncio.CancelledError:
        pass
    dispose_all_engines()


app = FastAPI(title="MiniChat Social API", lifespan=lifespan)

app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(RateLimitMiddleware)
app.add_middleware(SecurityMiddleware)

# Allow Cross-Origin requests from web, desktop & mobile clients
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router.router)
app.include_router(contacts.router)
app.include_router(chats.router)
app.include_router(notifications.router)
app.include_router(status.router)
app.include_router(reels.router)
app.include_router(upload.router)
app.include_router(ai.router)
app.include_router(link_preview.router)
app.include_router(cloud_backup.router)

class CachedStaticFiles(StaticFiles):
    async def get_response(self, path: str, scope):
        response = await super().get_response(path, scope)
        if response.status_code == 200:
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return response


app.mount("/uploads", CachedStaticFiles(directory=UPLOAD_DIR), name="uploads")

from .ws_manager import connected_clients, socket_devices, socket_client_ids, broadcast_all_async

MAX_ACTIVE_SESSIONS = 3


def _detect_ws_device(websocket: WebSocket) -> str:
    explicit = (websocket.query_params.get("device") or "").strip().lower()
    if explicit in {"mobile", "web", "desktop"}:
        return explicit
    ua = (websocket.headers.get("user-agent") or "").lower()
    if "electron" in ua:
        return "desktop"
    if any(token in ua for token in ("expo", "cfnetwork", "okhttp", "android", "iphone", "ipad", "mobile")):
        return "mobile"
    return "web"


def _connected_device_labels(identity_key: str) -> list[str]:
    sockets = connected_clients.get(identity_key, set())
    seen: list[str] = []
    for ws in sockets:
        label = socket_devices.get(ws, "web")
        if label not in seen:
            seen.append(label)
    return seen


def _format_connected_devices(identity_key: str) -> str:
    labels = _connected_device_labels(identity_key)
    return " & ".join(labels) if labels else "none"

# Authoritative backend call sessions
active_calls: Dict[str, dict] = {}


async def broadcast_presence(
    user_id: UUID,
    username: str,
    online: bool,
    availability_status: Optional[str] = None,
) -> None:
    """Send a user's connection state to the people in their conversations."""
    db = SessionLocal()
    try:
        if availability_status is None:
            sender_user = db.query(models.UserAccount).filter_by(id=user_id).first()
            availability_status = (sender_user.availability_status if sender_user else None) or "Show Active"
        avail_clean = availability_status.strip() or "Show Active"
        effective_online = False if avail_clean.lower() == "appear offline" else bool(online)

        memberships = db.query(models.ConversationMember).filter_by(user_id=user_id).all()
        recipient_sockets = set()
        for membership in memberships:
            peers = (
                db.query(models.ConversationMember)
                .filter(
                    models.ConversationMember.conversation_id == membership.conversation_id,
                    models.ConversationMember.user_id != user_id,
                )
                .all()
            )
            for peer in peers:
                peer_user = db.query(models.UserAccount).filter_by(id=peer.user_id).first()
                peer_keys = {str(peer.user_id).lower()}
                if peer_user:
                    peer_keys.update({peer_user.username.lower(), f"@{peer_user.username.lower()}"})
                for peer_key in peer_keys:
                    recipient_sockets.update(connected_clients.get(peer_key, set()))
    finally:
        db.close()

    payload = {
        "type": "presence_update",
        "user_id": str(user_id),
        "username": username,
        "online": effective_online,
        "availability_status": avail_clean,
    }
    for recipient_socket in list(recipient_sockets):
        if recipient_socket.client_state != WebSocketState.CONNECTED:
            continue
        try:
            await recipient_socket.send_json(payload)
        except (WebSocketDisconnect, RuntimeError):
            # Peer disconnected concurrently (e.g. during server shutdown)
            continue
        except Exception as send_err:
            print(f"Error broadcasting presence for {username}: {send_err!r}")


async def send_peer_presence_snapshot(websocket: WebSocket, user_id: UUID) -> None:
    """Send current conversation members' connection state to a new client."""
    db = SessionLocal()
    try:
        memberships = db.query(models.ConversationMember).filter_by(user_id=user_id).all()
        peers_by_id = {}
        for membership in memberships:
            peers = (
                db.query(models.ConversationMember)
                .filter(
                    models.ConversationMember.conversation_id == membership.conversation_id,
                    models.ConversationMember.user_id != user_id,
                )
                .all()
            )
            for peer in peers:
                peer_user = db.query(models.UserAccount).filter_by(id=peer.user_id).first()
                if peer_user:
                    peers_by_id[str(peer_user.id)] = peer_user

        for peer_user in peers_by_id.values():
            peer_avail = (peer_user.availability_status or "Show Active").strip()
            peer_is_online = (
                False
                if peer_avail.lower() == "appear offline"
                else bool(
                    connected_clients.get(str(peer_user.id).lower())
                    or connected_clients.get(peer_user.username.lower())
                )
            )
            await websocket.send_json({
                "type": "presence_update",
                "user_id": str(peer_user.id),
                "username": peer_user.username,
                "online": peer_is_online,
                "availability_status": peer_avail,
            })
    finally:
        db.close()


@app.get("/")
def read_root():
    return {"message": "Welcome to Mini Chat API"}


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "database_tiers": ["core", "users", "analytics"],
        "cache": cache.get_cache_status(),
    }


@app.post("/api/system/broadcast-update")
def broadcast_system_update(payload: dict, request: Request):
    """
    Admin-only endpoint to broadcast a personalized product update or new feature
    announcement into every user's read-only official MiniChat DM thread.
    Requires header `X-Admin-Key` matching `SYSTEM_ADMIN_KEY` (or `SECRET_KEY`).
    Supports `{full_name}` placeholder in `title` and `body`.
    """
    from fastapi import HTTPException
    expected_key = (os.getenv("SYSTEM_ADMIN_KEY") or os.getenv("SECRET_KEY") or "").strip()
    provided_key = (request.headers.get("x-admin-key") or "").strip()
    if not expected_key or provided_key != expected_key:
        raise HTTPException(status_code=403, detail="Invalid or missing admin key.")

    update_key = str(payload.get("update_key") or "").strip()
    title = str(payload.get("title") or "").strip()
    body = str(payload.get("body") or "").strip()
    if not update_key or not body:
        raise HTTPException(status_code=400, detail="update_key and body are required.")

    db = SessionLocal()
    try:
        delivered = system_messenger.broadcast_official_update(
            db=db,
            update_key=update_key,
            title=title,
            body=body,
        )
        return {"ok": True, "update_key": update_key, "delivered_count": delivered}
    finally:
        db.close()


@app.websocket("/ws/chat/{user_id}")
@app.websocket("/ws/signaling/{user_id}")
@app.websocket("/ws/{user_id}")
async def websocket_endpoint(websocket: WebSocket, user_id: str):
    """
    Unified WebSocket endpoint for:
    1. Real-time End-to-End Encrypted chat messaging & typing receipts
    2. Real-time WebRTC audio/video call signaling & call logging
    """
    await websocket.accept()

    # Register client by user_id and look up user record
    db = SessionLocal()
    user_account = None
    try:
        from . import models
        try:
            u_uuid = UUID(user_id)
            user_account = db.query(models.UserAccount).filter_by(id=u_uuid).first()
        except Exception:
            clean_u = user_id.lstrip("@").strip()
            user_account = db.query(models.UserAccount).filter(models.UserAccount.username.ilike(clean_u)).first()
    finally:
        db.close()

    clean_raw = user_id.lstrip("@").strip().lower()
    reg_keys = {user_id, clean_raw, f"@{clean_raw}"}
    if user_account:
        reg_keys.add(str(user_account.id).lower())
        reg_keys.add(user_account.username.lower())
        reg_keys.add(f"@{user_account.username.lower()}")
        if user_account.full_name:
            reg_keys.add(user_account.full_name.lower())

    identity_key = user_account.username.lower() if user_account else clean_raw
    client_id = (websocket.query_params.get("client_id") or "").strip()
    if client_id:
        stale_same_tab = [
            ws for ws in list(connected_clients.get(identity_key, set()))
            if ws != websocket and socket_client_ids.get(ws) == client_id
        ]
        for old_ws in stale_same_tab:
            socket_devices.pop(old_ws, None)
            socket_client_ids.pop(old_ws, None)
            for registered_key, sockets in list(connected_clients.items()):
                sockets.discard(old_ws)
                if not sockets:
                    connected_clients.pop(registered_key, None)
            try:
                await old_ws.close(code=4001, reason="Tab refreshed")
            except Exception:
                pass

    active_sockets = connected_clients.get(identity_key, set())
    if len(active_sockets) >= MAX_ACTIVE_SESSIONS:
        devices = _connected_device_labels(identity_key)
        devices_str = " & ".join(devices) if devices else "none"
        try:
            await websocket.send_json({
                "type": "session_limit_reached",
                "reason": (
                    f"Maximum of {MAX_ACTIVE_SESSIONS} active sessions reached ({devices_str}). "
                    "Please close another session to connect."
                ),
                "devices": devices,
            })
        except Exception:
            pass
        await websocket.close(code=4003, reason=f"Maximum active sessions ({MAX_ACTIVE_SESSIONS}) reached")
        print(f"⛔ Session limit reached for {user_id} [{devices_str}] ({len(active_sockets)}/{MAX_ACTIVE_SESSIONS})")
        return

    from .ws_manager import subscribe_redis_keys, unsubscribe_redis_keys

    socket_devices[websocket] = _detect_ws_device(websocket)
    if client_id:
        socket_client_ids[websocket] = client_id
    newly_added_keys = []
    for k in reg_keys:
        if k not in connected_clients:
            connected_clients[k] = set()
            newly_added_keys.append(k)
        connected_clients[k].add(websocket)
    if newly_added_keys:
        await subscribe_redis_keys(newly_added_keys)

    if user_account:
        presence_db = SessionLocal()
        try:
            connected_user = presence_db.query(models.UserAccount).filter_by(id=user_account.id).first()
            if connected_user:
                connected_avail = (connected_user.availability_status or "Show Active").strip()
                effective_online = connected_avail.lower() != "appear offline"
                connected_user.is_online = effective_online
                presence_db.commit()
                await broadcast_presence(
                    connected_user.id,
                    connected_user.username,
                    effective_online,
                    connected_avail,
                )
                await send_peer_presence_snapshot(websocket, connected_user.id)
        except Exception as presence_err:
            presence_db.rollback()
            print(f"Error updating online status for {user_id}: {presence_err}")
        finally:
            presence_db.close()

    user_label = f"@{user_account.username} ({user_id})" if user_account else user_id
    active_count = len(connected_clients.get(identity_key, set()))
    devices_str = _format_connected_devices(identity_key)
    if active_count <= 1:
        print(f"🟢 Client connected: {user_label}\n   ↳ devices: [{devices_str}] ({active_count}/{MAX_ACTIVE_SESSIONS})")
    else:
        print(f"   ↳ devices: [{devices_str}] ({active_count}/{MAX_ACTIVE_SESSIONS})")

    try:
        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type", "")

            if msg_type in {"typing_start", "typing_stop"}:
                typing_db = SessionLocal()
                try:
                    from . import models
                    from .routers.chats import has_blocked_relationship

                    conversation_id = UUID(str(data.get("conversation_id", "")))
                    sender_id = user_account.id if user_account else UUID(user_id)
                    conversation = typing_db.query(models.Conversation).filter_by(id=conversation_id).first()
                    members = typing_db.query(models.ConversationMember).filter_by(
                        conversation_id=conversation_id,
                    ).all()
                    member_ids = [member.user_id for member in members]
                    if (
                        conversation
                        and sender_id in member_ids
                        and not (
                            not conversation.is_team
                            and any(has_blocked_relationship(typing_db, sender_id, peer_id)
                                    for peer_id in member_ids if peer_id != sender_id)
                        )
                    ):
                        typing_event = {
                            "type": "typing",
                            "conversation_id": str(conversation_id),
                            "user_id": str(sender_id),
                            "is_typing": msg_type == "typing_start",
                        }
                        for member_id in member_ids:
                            if member_id == sender_id:
                                continue
                            for peer_socket in connected_clients.get(str(member_id).lower(), set()):
                                try:
                                    await peer_socket.send_json(typing_event)
                                except Exception:
                                    pass
                except Exception as typing_err:
                    print(f"Error forwarding typing state: {typing_err}")
                finally:
                    typing_db.close()
                continue

            # 1. Chat Message Broadcast & Database Persistence
            if msg_type == "chat_message":
                conv_id_str = data.get("conversation_id")
                text = data.get("text")
                media_url = data.get("media_url")
                media_type = data.get("media_type")
                audio_waveform = data.get("audio_waveform")
                audio_duration = data.get("audio_duration")
                reply_target_snapshot = data.get("reply_target_snapshot") or data.get("reply_to")
                reply_to_id = None
                if reply_target_snapshot and isinstance(reply_target_snapshot, dict):
                    raw_rid = reply_target_snapshot.get("id")
                    if raw_rid:
                        try:
                            reply_to_id = UUID(str(raw_rid))
                        except Exception:
                            reply_to_id = None

                # Store message in PostgreSQL database
                db = SessionLocal()
                try:
                    from . import models
                    from .routers.chats import find_user_by_name_or_username, has_blocked_relationship

                    # Parse sender UUID
                    s_uuid = user_account.id if user_account else None
                    if not s_uuid:
                        try:
                            s_uuid = UUID(user_id)
                        except Exception:
                            clean_u = user_id.lstrip("@").strip()
                            found_u = db.query(models.UserAccount).filter(models.UserAccount.username.ilike(clean_u)).first()
                            s_uuid = found_u.id if found_u else None

                    # Parse conversation
                    c_uuid = None
                    conv = None
                    if conv_id_str:
                        try:
                            c_uuid = UUID(conv_id_str)
                            conv = db.query(models.Conversation).filter_by(id=c_uuid).first()
                        except Exception:
                            c_uuid = None

                    # If conversation not found by UUID, resolve via peer or auto-create in PostgreSQL
                    if not conv and s_uuid:
                        peer_hint = data.get("peer_username") or data.get("target_id") or data.get("target_user_id") or conv_id_str
                        peer_u = None
                        if peer_hint:
                            peer_u = find_user_by_name_or_username(db, str(peer_hint), str(peer_hint))

                        if peer_u and peer_u.id != s_uuid:
                            # Check existing direct chat between sender and peer
                            my_conv_ids = [m.conversation_id for m in db.query(models.ConversationMember).filter_by(user_id=s_uuid).all()]
                            peer_conv_ids = [m.conversation_id for m in db.query(models.ConversationMember).filter_by(user_id=peer_u.id).all()]
                            shared_conv_ids = set(my_conv_ids).intersection(peer_conv_ids)
                            for shared_conv_id in shared_conv_ids:
                                candidate = db.query(models.Conversation).filter_by(id=shared_conv_id).first()
                                if candidate and not candidate.is_team:
                                    conv = candidate
                                    break

                        # If still no conversation record exists, create one in PostgreSQL
                        if not conv:
                            import uuid as py_uuid
                            new_conv_id = c_uuid or py_uuid.uuid4()
                            conv = models.Conversation(
                                id=new_conv_id,
                                name=peer_u.full_name if peer_u else (data.get("conversation_name") or "Direct Chat"),
                                username=peer_u.username if peer_u else None,
                                avatar_url=peer_u.avatar_url if peer_u else None,
                                is_team=False,
                                created_by=s_uuid,
                            )
                            db.add(conv)
                            db.flush()

                            db.add(models.ConversationMember(conversation_id=conv.id, user_id=s_uuid, role="member"))
                            if peer_u and peer_u.id != s_uuid:
                                db.add(models.ConversationMember(conversation_id=conv.id, user_id=peer_u.id, role="member"))
                            db.commit()
                            db.refresh(conv)

                    if conv and s_uuid:
                        c_uuid = conv.id
                        blocked_by_recipient = False
                        if not conv.is_team:
                            peer_ids = [member.user_id for member in db.query(models.ConversationMember).filter_by(conversation_id=c_uuid).all() if member.user_id != s_uuid]
                            sender_blocked_peer = any(db.query(models.BlockedUser.id).filter_by(user_id=s_uuid, blocked_user_id=peer_id).first() for peer_id in peer_ids)
                            if sender_blocked_peer:
                                await websocket.send_json({
                                    "type": "message_rejected",
                                    "conversation_id": str(c_uuid),
                                    "client_message_id": data.get("client_message_id"),
                                    "reason": "Messaging is unavailable while one of you has blocked the other",
                                })
                                continue
                            blocked_by_recipient = bool(peer_ids and db.query(models.BlockedUser.id).filter(
                                models.BlockedUser.user_id.in_(peer_ids),
                                models.BlockedUser.blocked_user_id == s_uuid,
                            ).first())
                        if conv.is_team or not conv.members_can_message:
                            sender_membership = db.query(models.ConversationMember).filter_by(
                                conversation_id=c_uuid,
                                user_id=s_uuid,
                            ).first()
                            rejection_reason = None
                            if not sender_membership:
                                rejection_reason = "Not a member of this conversation"
                            elif sender_membership.role not in {"owner", "admin"} and not conv.members_can_message:
                                rejection_reason = (
                                    "Only team admins can send messages"
                                    if conv.is_team
                                    else "Only MiniChat can send messages in this conversation."
                                )
                            elif conv.is_team and not conv.media_sharing and (
                                media_type in {"image", "video", "audio", "document"}
                                or (media_url and media_type != "contact")
                            ):
                                rejection_reason = "Media sharing is disabled for this team"
                            if rejection_reason:
                                await websocket.send_json({
                                    "type": "message_rejected",
                                    "conversation_id": str(c_uuid),
                                    "client_message_id": data.get("client_message_id"),
                                    "reason": rejection_reason,
                                })
                                continue
                        # reply_target_snapshot may refer to a status/story ID,
                        # while reply_to_id is a foreign key to messages.id.
                        # Keep the FK only for a real message in this chat.
                        if reply_to_id and not db.query(models.Message).filter_by(
                            id=reply_to_id,
                            conversation_id=c_uuid,
                        ).first():
                            reply_to_id = None

                        new_msg = models.Message(
                            conversation_id=c_uuid,
                            sender_id=s_uuid,
                            text=text,
                            media_url=media_url,
                            media_type=media_type,
                            audio_waveform=audio_waveform,
                            audio_duration=audio_duration,
                            reply_to_id=reply_to_id,
                            reply_target_snapshot=reply_target_snapshot,
                            status="blocked" if blocked_by_recipient else "sent",
                            expires_at=(
                                models.utcnow() + timedelta(seconds=conv.disappearing_seconds)
                                if conv.disappearing_seconds
                                else None
                            ),
                        )
                        db.add(new_msg)

                        # Update conversation timestamp
                        setattr(conv, "updated_at", models.utcnow())
                        db.add(conv)

                        db.commit()
                        db.refresh(new_msg)

                        # Ensure peer is linked if only 1 member exists
                        members = db.query(models.ConversationMember).filter_by(conversation_id=c_uuid).all()
                        if len(members) < 2 and not conv.is_team and conv.conversation_type != "saved":
                            peer_u = find_user_by_name_or_username(db, conv.name, conv.username)
                            if peer_u and peer_u.id != s_uuid:
                                new_peer_m = models.ConversationMember(conversation_id=c_uuid, user_id=peer_u.id, role="member")
                                db.add(new_peer_m)
                                db.commit()
                                members.append(new_peer_m)

                        # Create or update notification for recipient members (keeping only the latest message)
                        for m in members:
                            if m.user_id != s_uuid:
                                if blocked_by_recipient:
                                    continue
                                if m.is_muted:
                                    continue
                                notif_title = conv.name if conv.is_team else (user_account.full_name if user_account else "Direct Message")
                                notif_body = text or (f"Sent an attachment ({media_type})" if media_type else "Sent a message")
                                existing_notif = (
                                    db.query(models.Notification)
                                    .filter(
                                        models.Notification.user_id == m.user_id,
                                        models.Notification.type == "message",
                                        models.Notification.action_route == f"/chat/{c_uuid}",
                                    )
                                    .first()
                                )
                                if existing_notif:
                                    existing_notif.title = notif_title
                                    existing_notif.body = notif_body
                                    existing_notif.is_read = False
                                    existing_notif.created_at = datetime.now(timezone.utc)
                                else:
                                    db.add(
                                        models.Notification(
                                            user_id=m.user_id,
                                            sender_id=s_uuid,
                                            title=notif_title,
                                            body=notif_body,
                                            type="message",
                                            action_route=f"/chat/{c_uuid}",
                                            icon_name="chatbubble-ellipses",
                                            icon_bg="rgba(255, 107, 85, 0.18)",
                                            icon_color="#FF6B55",
                                            is_read=False,
                                        )
                                    )
                        db.commit()

                        # Broadcast to all connected participants for this conversation
                        target_sockets = set()
                        for m in members:
                            if blocked_by_recipient and m.user_id != s_uuid:
                                continue
                            m_user_id = str(m.user_id).lower()
                            m_user = db.query(models.UserAccount).filter_by(id=m.user_id).first()
                            member_keys = {m_user_id, str(m.user_id)}
                            if m_user:
                                member_keys.add(m_user.username.lower())
                                member_keys.add(m_user.username)
                                member_keys.add(f"@{m_user.username.lower()}")
                                member_keys.add(f"@{m_user.username}")

                            for mk in member_keys:
                                if mk not in reg_keys and mk in connected_clients:
                                    for ws in connected_clients[mk]:
                                        target_sockets.add(ws)

                        for client_ws in target_sockets:
                            try:
                                await client_ws.send_json({
                                    "type": "new_message",
                                    "conversation_id": str(c_uuid),
                                    "message": {
                                        "id": str(new_msg.id),
                                        "client_message_id": data.get("client_message_id"),
                                        "conversation_id": str(c_uuid),
                                        "sender_id": str(s_uuid),
                                        "sender_username": user_account.username if user_account else None,
                                        "text": text,
                                        "media_url": media_url,
                                        "media_type": media_type,
                                        "audio_waveform": audio_waveform,
                                        "audio_duration": audio_duration,
                                        "reply_to_id": str(new_msg.reply_to_id) if new_msg.reply_to_id else None,
                                        "reply_target_snapshot": new_msg.reply_target_snapshot,
                                        "status": "blocked" if blocked_by_recipient else "delivered",
                                        "created_at": new_msg.created_at.isoformat(),
                                        "expires_at": new_msg.expires_at.isoformat() if new_msg.expires_at else None,
                                    }
                                })
                            except Exception as send_err:
                                print(f"Error sending message over websocket: {send_err}")
                except Exception as err:
                    print(f"Error persisting socket message: {err}")
                finally:
                    db.close()

            # Persist and broadcast one call-log message to every participant
            # over the same socket used for live chat messages.
            elif msg_type == "call_log":
                db = SessionLocal()
                try:
                    conversation_id = UUID(str(data.get("conversation_id")))
                    conversation = db.query(models.Conversation).filter_by(id=conversation_id).first()
                    sender_id = user_account.id if user_account else None
                    if not conversation or not sender_id:
                        continue

                    members = db.query(models.ConversationMember).filter_by(conversation_id=conversation_id).all()
                    if not any(member.user_id == sender_id for member in members):
                        continue

                    if not conversation.is_team:
                        peer_ids = [member.user_id for member in members if member.user_id != sender_id]
                        if any(chats.has_blocked_relationship(db, sender_id, peer_id) for peer_id in peer_ids):
                            continue

                    call_type = "video" if "video" in str(data.get("call_type", "voice")).lower() else "voice"
                    media_type = "video_call" if call_type == "video" else "voice_call"
                    duration_seconds = max(0, int(data.get("duration_seconds") or 0))
                    raw_status = str(data.get("status") or "").strip().lower()
                    if duration_seconds > 0 or raw_status in {"connected", "completed", "ended", "answered"}:
                        call_status = "connected"
                    elif raw_status in {"missed", "declined"}:
                        call_status = raw_status
                    else:
                        call_status = "missed"

                    receiver_id = next((member.user_id for member in members if member.user_id != sender_id), None)
                    call = models.CallSession(
                        conversation_id=conversation_id,
                        caller_id=sender_id,
                        receiver_id=receiver_id,
                        call_type=call_type,
                        status=call_status,
                        duration_seconds=duration_seconds,
                    )
                    call_message = models.Message(
                        conversation_id=conversation_id,
                        sender_id=sender_id,
                        media_type=media_type,
                        call_duration=duration_seconds,
                        call_status=call_status,
                        status="read" if duration_seconds > 0 else "sent",
                        expires_at=(
                            models.utcnow() + timedelta(seconds=conversation.disappearing_seconds)
                            if conversation.disappearing_seconds
                            else None
                        ),
                    )
                    db.add(call)
                    db.add(call_message)
                    setattr(conversation, "updated_at", models.utcnow())
                    db.add(conversation)
                    db.commit()
                    db.refresh(call_message)

                    message_payload = {
                        "id": str(call_message.id),
                        "conversation_id": str(conversation_id),
                        "sender_id": str(sender_id),
                        "text": None,
                        "media_url": None,
                        "media_type": media_type,
                        "call_duration": duration_seconds,
                        "call_status": call_status,
                        "status": call_message.status,
                        "created_at": call_message.created_at.isoformat(),
                        "expires_at": call_message.expires_at.isoformat() if call_message.expires_at else None,
                    }

                    participant_sockets = set()
                    for member in members:
                        member_user = db.query(models.UserAccount).filter_by(id=member.user_id).first()
                        member_keys = {str(member.user_id).lower()}
                        if member_user:
                            member_keys.update({
                                member_user.username.lower(),
                                f"@{member_user.username.lower()}",
                            })
                        for member_key in member_keys:
                            participant_sockets.update(connected_clients.get(member_key, set()))

                    for client_ws in participant_sockets:
                        try:
                            await client_ws.send_json({
                                "type": "new_message",
                                "conversation_id": str(conversation_id),
                                "message": message_payload,
                            })
                        except Exception as send_err:
                            print(f"Error broadcasting call log: {send_err}")
                except Exception as err:
                    db.rollback()
                    print(f"Error persisting call log over websocket: {err}")
                finally:
                    db.close()

            # 2. Authoritative Call Signaling & Session Management (1-on-1 & Group up to 300 members)
            elif msg_type in [
                "call_offer",
                "incoming_call",
                "call_answer",
                "call_accepted",
                "call_decline",
                "call_end",
                "call_ended",
                "call_participant_state",
                "call_mute_all",
                "ice_candidate",
                "offer",
                "answer",
                "ice-candidate",
                "video_switch_request",
                "video_switch_accepted",
                "video_switch_declined",
            ]:
                MAX_GROUP_CALL_PARTICIPANTS = 300
                call_id = data.get("call_id") or str(int(datetime.now().timestamp() * 1000))
                target_id = data.get("target_id") or data.get("target_user_id") or data.get("target_handle") or data.get("target_name")
                conv_id_str = data.get("conversation_id")
                blocked_call = False
                if user_account:
                    check_db = SessionLocal()
                    try:
                        call_conversation = None
                        if conv_id_str:
                            try:
                                call_conversation = check_db.query(models.Conversation).filter_by(id=UUID(str(conv_id_str))).first()
                            except Exception:
                                pass
                        if not call_conversation or not call_conversation.is_team:
                            target_user = None
                            if target_id:
                                from .routers.chats import find_user_by_name_or_username
                                target_user = find_user_by_name_or_username(check_db, str(target_id), str(target_id))
                            if target_user:
                                blocked_call = chats.has_blocked_relationship(check_db, user_account.id, target_user.id)
                            elif call_conversation:
                                peer_ids = [member.user_id for member in check_db.query(models.ConversationMember).filter_by(conversation_id=call_conversation.id).all() if member.user_id != user_account.id]
                                blocked_call = any(chats.has_blocked_relationship(check_db, user_account.id, peer_id) for peer_id in peer_ids)
                    finally:
                        check_db.close()
                if blocked_call:
                    await websocket.send_json({
                        "type": "call_rejected",
                        "call_id": call_id,
                        "reason": "Calls are unavailable while one of you has blocked the other",
                    })
                    continue
                target_sockets = set()
                conversation_member_count = 0

                # Authoritative sender metadata
                s_id = str(user_account.id) if user_account else user_id
                s_uname = user_account.username if user_account else user_id
                s_name = user_account.full_name if user_account else (data.get("caller_name") or user_id)
                s_avatar = user_account.avatar_url if user_account else data.get("caller_avatar")

                data["sender_id"] = s_id
                data["sender_username"] = s_uname
                data["sender_name"] = s_name
                data["sender_avatar"] = s_avatar

                def _make_participant(role: str = "speaker") -> dict:
                    return {
                        "id": s_id,
                        "name": s_name,
                        "handle": f"@{str(s_uname).lstrip('@')}",
                        "avatarUrl": s_avatar or "",
                        "isMuted": bool(data.get("is_muted", False)),
                        "isVideoOff": bool(data.get("is_video_off", data.get("call_type", "voice") != "video")),
                        "isSpeaking": bool(data.get("is_speaking", False)),
                        "handRaised": bool(data.get("hand_raised", False)),
                        "role": role,
                        "status": "joined",
                        "joinedAt": int(datetime.now().timestamp() * 1000),
                    }

                # Update or track active call state
                if msg_type in ["call_offer", "incoming_call"]:
                    active_calls[call_id] = {
                        "call_id": call_id,
                        "type": data.get("call_type", "voice"),
                        "status": "ringing",
                        "caller_id": s_id,
                        "caller_username": s_uname,
                        "caller_name": s_name,
                        "target_id": target_id,
                        "conversation_id": conv_id_str,
                        "participants": {
                            s_id: _make_participant(role="host"),
                        },
                    }
                elif msg_type in ["call_answer", "call_accepted"]:
                    call_entry = active_calls.get(call_id)
                    if call_entry is not None:
                        call_participants = call_entry.setdefault("participants", {})
                        if s_id not in call_participants and len(call_participants) >= MAX_GROUP_CALL_PARTICIPANTS:
                            await websocket.send_json({
                                "type": "call_rejected",
                                "call_id": call_id,
                                "reason": f"This group call has reached the maximum of {MAX_GROUP_CALL_PARTICIPANTS} participants.",
                            })
                            continue
                        call_entry["status"] = "connected"
                        call_participants[s_id] = _make_participant(
                            role="host" if call_entry.get("caller_id") == s_id else "speaker"
                        )
                        data["participants"] = list(call_participants.values())
                        try:
                            await websocket.send_json({
                                "type": "call_participants_sync",
                                "call_id": call_id,
                                "conversation_id": conv_id_str,
                                "participants": list(call_participants.values()),
                            })
                        except Exception:
                            pass
                elif msg_type == "call_participant_state":
                    call_entry = active_calls.get(call_id)
                    if call_entry is not None:
                        call_participants = call_entry.setdefault("participants", {})
                        existing = call_participants.get(s_id) or _make_participant()
                        if "is_muted" in data:
                            existing["isMuted"] = bool(data["is_muted"])
                        if "is_video_off" in data:
                            existing["isVideoOff"] = bool(data["is_video_off"])
                        if "is_speaking" in data:
                            existing["isSpeaking"] = bool(data["is_speaking"])
                        if "hand_raised" in data:
                            existing["handRaised"] = bool(data["hand_raised"])
                        call_participants[s_id] = existing
                        data["participant"] = existing
                        data["participants"] = list(call_participants.values())
                elif msg_type == "call_mute_all":
                    call_entry = active_calls.get(call_id)
                    if call_entry is not None:
                        call_participants = call_entry.setdefault("participants", {})
                        for pid, pinfo in call_participants.items():
                            if pid != s_id:
                                pinfo["isMuted"] = True
                        data["participants"] = list(call_participants.values())

                # 1. Direct target matching (case-insensitive + DB user lookup)
                if target_id:
                    clean_t = str(target_id).lstrip("@").strip().lower()
                    raw_t = str(target_id).strip().lower()
                    target_keys = {raw_t, clean_t, f"@{clean_t}"}
                    try:
                        db = SessionLocal()
                        from .routers.chats import find_user_by_name_or_username
                        found_target_user = find_user_by_name_or_username(db, str(target_id), str(target_id))
                        if not found_target_user:
                            try:
                                t_uuid = UUID(str(target_id))
                                found_target_user = db.query(models.UserAccount).filter_by(id=t_uuid).first()
                            except Exception:
                                pass
                        if found_target_user:
                            target_keys.add(str(found_target_user.id).lower())
                            target_keys.add(found_target_user.username.lower())
                            target_keys.add(f"@{found_target_user.username.lower()}")
                            if found_target_user.full_name:
                                target_keys.add(found_target_user.full_name.lower())
                        db.close()
                    except Exception as e:
                        print(f"Error looking up target user for call: {e}")

                    for tk in target_keys:
                        for ck, ws_set in connected_clients.items():
                            if ck.lower() == tk.lower():
                                for ws in ws_set:
                                    if ws != websocket:
                                        target_sockets.add(ws)

                # 2. Conversation member matching if conversation_id is passed
                if conv_id_str:
                    try:
                        db = SessionLocal()
                        from . import models
                        try:
                            c_uuid = UUID(conv_id_str)
                            members = db.query(models.ConversationMember).filter_by(conversation_id=c_uuid).all()
                            conversation_member_count = len(members)
                        except Exception:
                            members = []

                        for m in members:
                            m_user_id = str(m.user_id)
                            m_user = db.query(models.UserAccount).filter_by(id=m.user_id).first()
                            member_keys = {m_user_id.lower()}
                            if m_user:
                                member_keys.add(m_user.username.lower())
                                member_keys.add(f"@{m_user.username.lower()}")
                                if m_user.full_name:
                                    member_keys.add(m_user.full_name.lower())

                            for mk in member_keys:
                                for ck, ws_set in connected_clients.items():
                                    if ck.lower() == mk.lower():
                                        for ws in ws_set:
                                            if ws != websocket:
                                                target_sockets.add(ws)
                        db.close()
                    except Exception as e:
                        print(f"Error finding call targets by conversation_id: {e}")

                # 3. Fallback: Broadcast to any other connected clients in active test session
                if not target_sockets:
                    for ck, ws_set in connected_clients.items():
                        for ws in ws_set:
                            if ws != websocket:
                                target_sockets.add(ws)

                # In group calls, ending or declining is a participant-level
                # action. Keep the shared call alive for everyone else.
                outgoing_data = data
                if msg_type in ["call_end", "call_ended", "call_decline"]:
                    if conversation_member_count >= 3:
                        call_entry = active_calls.get(call_id)
                        remaining: list = []
                        if call_entry is not None:
                            call_participants = call_entry.get("participants") or {}
                            call_participants.pop(s_id, None)
                            remaining = list(call_participants.values())
                            if not remaining:
                                active_calls.pop(call_id, None)
                        outgoing_data = {
                            **data,
                            "type": "call_participant_left",
                            "participants": remaining,
                        }
                    else:
                        active_calls.pop(call_id, None)

                # Send call signaling packet to all target sockets
                for client_ws in target_sockets:
                    try:
                        await client_ws.send_json(outgoing_data)
                        print(f"📞 Forwarded call {msg_type} from {user_id} to socket")
                    except Exception as err:
                        print(f"Error forwarding call {msg_type}: {err}")

            # 3. Direct Message Forwarding fallback
            elif "target_id" in data:
                target_id = data.get("target_id")
                if target_id and target_id in connected_clients:
                    data["sender_id"] = user_id
                    for ws in connected_clients[target_id]:
                        if ws != websocket:
                            await ws.send_json(data)

            # 4. Real-time Status updates (likes, comments, views, stories)
            elif msg_type.startswith("status_"):
                await broadcast_all_async(data, exclude=websocket)

    except WebSocketDisconnect:
        pass
    except Exception as socket_err:
        print(f"WebSocket error for {user_id}: {socket_err}")
    finally:
        socket_devices.pop(websocket, None)
        socket_client_ids.pop(websocket, None)
        removed_keys = []
        for k in reg_keys:
            if k in connected_clients:
                connected_clients[k].discard(websocket)
                if not connected_clients[k]:
                    connected_clients.pop(k, None)
                    removed_keys.append(k)
        if removed_keys:
            await unsubscribe_redis_keys(removed_keys)
        remaining = len(connected_clients.get(identity_key, set()))
        devices_str = _format_connected_devices(identity_key)
        if remaining == 0:
            print(f"🔴 Client disconnected: {user_label} [none] (0/{MAX_ACTIVE_SESSIONS})")
        else:
            print(f"   ↳ devices: [{devices_str}] ({remaining}/{MAX_ACTIVE_SESSIONS})")

        if user_account and not connected_clients.get(identity_key):
            presence_db = SessionLocal()
            try:
                disconnected_user = presence_db.query(models.UserAccount).filter_by(id=user_account.id).first()
                if disconnected_user:
                    disconnected_avail = (disconnected_user.availability_status or "Show Active").strip()
                    disconnected_user.is_online = False
                    disconnected_user.last_seen_at = models.utcnow()
                    presence_db.commit()
                    await broadcast_presence(
                        disconnected_user.id,
                        disconnected_user.username,
                        False,
                        disconnected_avail,
                    )
            except Exception as presence_err:
                presence_db.rollback()
                print(f"Error updating offline status for {user_id}: {presence_err}")
            finally:
                presence_db.close()
