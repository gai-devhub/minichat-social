import asyncio
import re
import secrets
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, List, Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, func, or_
from sqlalchemy.orm import Session, selectinload

from .. import auth, db as database, models, schemas
from ..storage import delete_file
from ..ws_manager import (
    broadcast_all,
    connected_clients,
    schedule_targeted_broadcast,
    send_many_concurrent,
)

router = APIRouter(prefix="/api/chats", tags=["Chats & Messaging"])

_ORPHAN_REPAIR_LAST_RUN: dict[str, float] = {}
_EPHEMERAL_VIEW_RE = re.compile(r"^\s*\[\[view:([12])\]\]")
EPHEMERAL_PURGE_DELAY_MINUTES = 30


def _get_ephemeral_max_views(text: Optional[str]) -> Optional[int]:
    if not text:
        return None
    match = _EPHEMERAL_VIEW_RE.match(str(text))
    return int(match.group(1)) if match else None


def utcnow():
    return datetime.now(timezone.utc)


def serialize_message_reactions(message: models.Message, current_user_id: UUID) -> list[dict]:
    grouped: dict[str, dict] = {}
    for item in message.reactions:
        entry = grouped.setdefault(item.reaction, {"reaction": item.reaction, "count": 0, "reacted_by_me": False})
        entry["count"] += 1
        entry["reacted_by_me"] = entry["reacted_by_me"] or item.user_id == current_user_id
    return list(grouped.values())


def serialize_message_state(message: models.Message, current_user_id: UUID) -> dict:
    deleted = bool(message.is_deleted)
    return {
        "id": str(message.id),
        "conversation_id": str(message.conversation_id),
        "sender_id": str(message.sender_id),
        "sender_name": message.sender.full_name if message.sender else None,
        "sender_avatar_url": message.sender.avatar_url if message.sender else None,
        "text": "This message was deleted" if deleted else (message.text or ""),
        "media_url": None if deleted else message.media_url,
        "media_type": None if deleted else message.media_type,
        "audio_waveform": None if deleted else message.audio_waveform,
        "audio_duration": None if deleted else message.audio_duration,
        "poll_data": None if deleted else message.poll_data,
        "location_data": None if deleted else message.location_data,
        "forwarded_from_id": str(message.forwarded_from_id) if message.forwarded_from_id else None,
        "forwarded_from_name": message.forwarded_from_name,
        "call_duration": message.call_duration,
        "call_status": message.call_status,
        "reply_to_id": str(message.reply_to_id) if message.reply_to_id else None,
        "reply_target_snapshot": message.reply_target_snapshot,
        "status": message.status,
        "is_edited": bool(message.is_edited),
        "is_pinned": bool(message.is_pinned),
        "is_deleted": deleted,
        "ephemeral_views_used": int(getattr(message, "ephemeral_views_used", 0) or 0),
        "reactions": serialize_message_reactions(message, current_user_id),
        "created_at": message.created_at.isoformat() if message.created_at else None,
        "expires_at": message.expires_at.isoformat() if message.expires_at else None,
        "sender": "me" if message.sender_id == current_user_id else "them",
        "sender_username": message.sender.username if message.sender else None,
        "is_me": message.sender_id == current_user_id,
    }


async def broadcast_message_state(
    db: Session,
    conversation_id: UUID,
    message: models.Message,
    current_user_id: Any,
    event_type: str,
    exclude_other_members: bool = False,
    member_ids: Optional[list[Any]] = None,
    prebuilt_message: Optional[dict] = None,
) -> None:
    if member_ids is None:
        member_ids = [row.user_id for row in db.query(models.ConversationMember.user_id).filter_by(conversation_id=conversation_id).all()]
    deliveries: list[tuple[list[Any], dict]] = []
    for member_id in member_ids:
        if exclude_other_members and member_id != current_user_id:
            continue
        sockets = list(connected_clients.get(str(member_id), set()))
        if not sockets:
            continue
        if prebuilt_message is not None:
            is_me = (message.sender_id == member_id)
            msg_payload = {**prebuilt_message, "is_me": is_me, "sender": "me" if is_me else "them"}
        else:
            msg_payload = serialize_message_state(message, member_id)
        payload = {"type": event_type, "conversation_id": str(conversation_id), "message": msg_payload}
        deliveries.append((sockets, payload))

    if not deliveries:
        return

    async def _fanout() -> None:
        flat_deliveries = [
            (socket, payload)
            for sockets, payload in deliveries
            for socket in sockets
        ]
        await send_many_concurrent(flat_deliveries)

    asyncio.create_task(_fanout())


def require_team_admin(db: Session, conversation_id: UUID, current_user: models.UserAccount) -> models.Conversation:
    conv = db.query(models.Conversation).filter_by(id=conversation_id, is_team=True).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Group or channel not found")
    membership = db.query(models.ConversationMember).filter_by(
        conversation_id=conversation_id, user_id=current_user.id
    ).first()
    if not membership or membership.role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only admins can manage members and settings")
    return conv


def exclude_hidden_messages(query, db: Session, user_id: UUID):
    hidden_ids = db.query(models.MessageHiddenForUser.message_id).filter_by(user_id=user_id)
    return query.filter(
        models.Message.is_deleted.is_(False),
        ~models.Message.id.in_(hidden_ids),
    )


def has_blocked_relationship(db: Session, first_user_id: UUID, second_user_id: UUID) -> bool:
    return bool(db.query(models.BlockedUser.id).filter(or_(
        (models.BlockedUser.user_id == first_user_id) & (models.BlockedUser.blocked_user_id == second_user_id),
        (models.BlockedUser.user_id == second_user_id) & (models.BlockedUser.blocked_user_id == first_user_id),
    )).first())


def recipient_has_blocked_sender(db: Session, sender_id: UUID, recipient_ids: list[UUID]) -> bool:
    """Whether any recipient has blocked this sender."""
    return bool(recipient_ids and db.query(models.BlockedUser.id).filter(
        models.BlockedUser.user_id.in_(recipient_ids),
        models.BlockedUser.blocked_user_id == sender_id,
    ).first())


def reconcile_blocked_messages(db: Session, conversation: models.Conversation) -> None:
    """Mark messages sent after a direct-chat block as undeliverable."""
    if conversation.is_team:
        return
    member_ids = [member.user_id for member in conversation.members]
    if len(member_ids) < 2:
        return
    block_records = db.query(models.BlockedUser).filter(
        models.BlockedUser.user_id.in_(member_ids),
        models.BlockedUser.blocked_user_id.in_(member_ids),
    ).all()
    changed = False
    for block in block_records:
        affected = db.query(models.Message).filter(
            models.Message.conversation_id == conversation.id,
            models.Message.sender_id == block.blocked_user_id,
            models.Message.created_at >= block.created_at,
            models.Message.status != "blocked",
        ).update({models.Message.status: "blocked"}, synchronize_session=False)
        changed = changed or bool(affected)
    if changed:
        db.commit()


def require_team_member(db: Session, conversation_id: UUID, current_user: models.UserAccount) -> models.Conversation:
    conv = db.query(models.Conversation).filter_by(id=conversation_id, is_team=True).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Team conversation not found")
    membership = db.query(models.ConversationMember).filter_by(
        conversation_id=conversation_id, user_id=current_user.id
    ).first()
    if not membership:
        raise HTTPException(status_code=403, detail="Only team members can add members")
    return conv


def find_user_by_name_or_username(db: Session, name: Optional[str], username: Optional[str]) -> Optional[models.UserAccount]:
    clean_u = username.lstrip("@").strip() if username else ""
    clean_name = name.strip() if name else ""

    # 0. Check if username or name is a UUID
    for candidate in [clean_u, clean_name]:
        if candidate:
            try:
                candidate_uuid = UUID(candidate)
                u = db.query(models.UserAccount).filter(models.UserAccount.id == candidate_uuid).first()
                if u:
                    return u
            except Exception:
                pass

    if clean_u:
        # 1. Exact username
        u = db.query(models.UserAccount).filter(models.UserAccount.username.ilike(clean_u)).first()
        if u:
            return u
        # 2. Strip dots/underscores
        no_punc = clean_u.replace(".", "").replace("_", "")
        u = db.query(models.UserAccount).filter(
            or_(
                models.UserAccount.username.ilike(no_punc),
                models.UserAccount.username.ilike(f"%{clean_u}%")
            )
        ).first()
        if u:
            return u

    if clean_name:
        # 3. Exact full name
        u = db.query(models.UserAccount).filter(models.UserAccount.full_name.ilike(clean_name)).first()
        if u:
            return u
        # 4. Partial full name
        parts = clean_name.split()
        if len(parts) >= 1:
            first = parts[0]
            u = db.query(models.UserAccount).filter(models.UserAccount.full_name.ilike(f"%{first}%")).first()
            if u:
                return u
    return None


@router.get("/weekly-activity")
def get_weekly_activity(
    tz: str = "UTC",
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict[str, Any]:
    """Return this user's message counts by local calendar day for the current week."""
    try:
        user_timezone = ZoneInfo(tz)
    except (ZoneInfoNotFoundError, ValueError):
        user_timezone = ZoneInfo("UTC")
        tz = "UTC"

    now_local = datetime.now(user_timezone)
    week_start = datetime(
        now_local.year, now_local.month, now_local.day, tzinfo=user_timezone
    ) - timedelta(days=(now_local.weekday() + 1) % 7)
    previous_week_start = week_start - timedelta(days=7)
    now_utc = now_local.astimezone(timezone.utc)
    previous_cutoff_utc = (now_local - timedelta(days=7)).astimezone(timezone.utc)

    member_conversations = db.query(models.ConversationMember.conversation_id).filter_by(
        user_id=current_user.id
    )
    hidden_message_ids = db.query(models.MessageHiddenForUser.message_id).filter_by(
        user_id=current_user.id
    )
    local_message_date = func.date(func.timezone(tz, models.Message.created_at))
    grouped_counts = (
        db.query(local_message_date.label("local_date"), func.count(models.Message.id))
        .filter(
            models.Message.conversation_id.in_(member_conversations),
            models.Message.created_at >= week_start.astimezone(timezone.utc),
            models.Message.created_at < now_utc,
            models.Message.is_deleted.is_(False),
            models.Message.status != "draft",
            models.Message.call_status.is_(None),
            ~models.Message.id.in_(hidden_message_ids),
        )
        .group_by(local_message_date)
        .all()
    )
    counts_by_date = {day.isoformat(): int(count) for day, count in grouped_counts}

    previous_total = int(
        db.query(func.count(models.Message.id))
        .filter(
            models.Message.conversation_id.in_(member_conversations),
            models.Message.created_at >= previous_week_start.astimezone(timezone.utc),
            models.Message.created_at < previous_cutoff_utc,
            models.Message.is_deleted.is_(False),
            models.Message.status != "draft",
            models.Message.call_status.is_(None),
            ~models.Message.id.in_(hidden_message_ids),
        )
        .scalar() or 0
    )

    days = []
    current_total = 0
    today_iso = now_local.date().isoformat()
    for offset in range(7):
        day = (week_start + timedelta(days=offset)).date()
        day_iso = day.isoformat()
        count = int(counts_by_date.get(day_iso, 0))
        if day_iso <= today_iso:
            current_total += count
        days.append({
            "date": day_iso,
            "label": day.strftime("%a")[0],
            "count": count,
        })
    if previous_total:
        change_percent = round((current_total - previous_total) / previous_total * 100)
    else:
        change_percent = 0 if current_total == 0 else None

    return {
        "days": days,
        "total": current_total,
        "previous_period_total": previous_total,
        "change_percent": change_percent,
        "today_index": (now_local.weekday() + 1) % 7,
    }


@router.get("", response_model=List[schemas.ConversationOut])
def get_user_conversations(
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Get all direct & team conversations for current user from PostgreSQL.
    """
    # Auto-repair orphaned direct conversations at most once every 5 minutes per user
    now_mono = time.monotonic()
    user_repair_key = str(current_user.id)
    if now_mono - _ORPHAN_REPAIR_LAST_RUN.get(user_repair_key, 0.0) >= 300.0:
        _ORPHAN_REPAIR_LAST_RUN[user_repair_key] = now_mono
        try:
            orphaned_direct = (
                db.query(models.Conversation)
                .filter(
                    models.Conversation.is_team.is_(False),
                    models.Conversation.created_by != current_user.id
                )
                .all()
            )
            for odc in orphaned_direct:
                m_count = db.query(models.ConversationMember).filter_by(conversation_id=odc.id).count()
                if m_count < 2:
                    clean_conv_u = (odc.username.lstrip("@").strip() if odc.username else "").lower()
                    clean_my_u = current_user.username.lstrip("@").strip().lower()
                    username_match = bool(clean_conv_u) and (clean_conv_u in clean_my_u or clean_my_u in clean_conv_u)
                    name_match = bool(odc.name) and odc.name.strip().lower() == current_user.full_name.strip().lower()
                    if username_match or name_match:
                        already = db.query(models.ConversationMember).filter_by(conversation_id=odc.id, user_id=current_user.id).first()
                        if not already:
                            db.add(models.ConversationMember(conversation_id=odc.id, user_id=current_user.id, role="member"))
                            db.commit()
        except Exception as e:
            print(f"Auto-repair error: {e}")

    memberships = (
        db.query(models.ConversationMember)
        .filter_by(user_id=current_user.id)
        .all()
    )

    if not memberships:
        return []

    conv_ids = [m.conversation_id for m in memberships]
    conversations = (
        db.query(models.Conversation)
        .options(
            selectinload(models.Conversation.members).selectinload(models.ConversationMember.user)
        )
        .filter(models.Conversation.id.in_(conv_ids))
        .order_by(desc(models.Conversation.updated_at))
        .all()
    )

    now_utc = utcnow()
    blocked_user_ids = {
        row[0]
        for row in db.query(models.BlockedUser.blocked_user_id)
        .filter_by(user_id=current_user.id)
        .all()
    }
    all_msgs = (
        exclude_hidden_messages(
            db.query(models.Message).options(
                selectinload(models.Message.reactions),
                selectinload(models.Message.sender),
            ),
            db,
            current_user.id,
        )
        .filter(
            models.Message.conversation_id.in_(conv_ids),
            or_(models.Message.status != "blocked", models.Message.sender_id == current_user.id),
            or_(models.Message.expires_at.is_(None), models.Message.expires_at > now_utc),
        )
        .order_by(models.Message.created_at.asc())
        .all()
    )
    msgs_by_conv: dict[str, list[models.Message]] = {}
    for m in all_msgs:
        msgs_by_conv.setdefault(str(m.conversation_id), []).append(m)

    result = []
    for c in conversations:
        msgs = msgs_by_conv.get(str(c.id), [])
        formatted_msgs = []
        unread = 0
        for m in msgs:
            is_me = (m.sender_id == current_user.id)
            if not is_me and m.status != "blocked" and m.status != "read":
                unread += 1
            formatted_msgs.append({
                "id": m.id,
                "conversation_id": m.conversation_id,
                "sender_id": m.sender_id,
                "text": m.text,
                "media_url": m.media_url,
                "media_type": m.media_type,
                "audio_waveform": m.audio_waveform,
                "audio_duration": m.audio_duration,
                "call_duration": m.call_duration,
                "call_status": m.call_status,
                "reply_to_id": m.reply_to_id,
                "reply_target_snapshot": m.reply_target_snapshot,
                "status": m.status,
                "is_edited": getattr(m, 'is_edited', False),
                "is_pinned": getattr(m, 'is_pinned', False),
                "is_deleted": bool(m.is_deleted),
                "ephemeral_views_used": int(getattr(m, "ephemeral_views_used", 0) or 0),
                "reactions": serialize_message_reactions(m, current_user.id),
                "is_me": is_me,
                "sender": "me" if is_me else "them",
                "sender_username": m.sender.username if m.sender else None,
                "created_at": m.created_at,
                "expires_at": m.expires_at,
            })

        conv_type = c.conversation_type or ("group" if c.is_team else "direct")
        display_name = c.name
        display_username = c.username
        display_avatar = c.avatar_url
        peer_member = None
        peer_user_id = None
        profile_role = None
        peer_online = False
        if not c.is_team and conv_type != "saved":
            peer_member = next((m for m in c.members if m.user_id != current_user.id), None)
            if not peer_member:
                # Auto-link the peer if missing
                peer_u = find_user_by_name_or_username(db, c.name, c.username)
                if peer_u and peer_u.id != current_user.id:
                    new_m = models.ConversationMember(conversation_id=c.id, user_id=peer_u.id, role="member")
                    db.add(new_m)
                    db.commit()
                    db.refresh(c)
                    peer_member = new_m

            if peer_member and peer_member.user:
                display_name = peer_member.user.full_name or c.name
                uname = peer_member.user.username
                display_username = f"@{uname.lstrip('@')}" if uname else None
                display_avatar = peer_member.user.avatar_url or c.avatar_url
                peer_user_id = peer_member.user_id
                profile_role = peer_member.user.bio
                peer_avail = (peer_member.user.availability_status or "Show Active").strip()
                peer_online = (
                    False
                    if peer_avail.lower() == "appear offline"
                    else bool(connected_clients.get(str(peer_member.user_id)) or connected_clients.get(peer_member.user.username.lower()))
                )

        is_blocked = bool(peer_user_id and peer_user_id in blocked_user_ids)
        my_membership = next((m for m in c.members if m.user_id == current_user.id), None)

        if conv_type == "saved":
            display_name = "Me"
            display_avatar = current_user.avatar_url or c.avatar_url
            display_username = f"@{current_user.username.lstrip('@')}" if current_user.username else None
            peer_online = True

        c_dict = {
            "id": c.id,
            "name": display_name,
            "username": display_username or (f"@{c.handle}" if c.handle else None),
            "handle": c.handle,
            "avatar_url": display_avatar,
            "cover_url": c.cover_url,
            "peer_user_id": peer_user_id,
            "profile_role": profile_role,
            "online": peer_online,
            "availability_status": (
                peer_member.user.availability_status
                if not c.is_team and peer_member and peer_member.user
                else None
            ),
            "avatar_tone": c.avatar_tone or "coral",
            "conversation_type": conv_type,
            "is_team": c.is_team,
            "is_public": bool(c.is_public),
            "invite_code": c.invite_code,
            "is_blocked": is_blocked,
            "description": c.description,
            "team_about": c.description,
            "members_can_message": c.members_can_message,
            "media_sharing": c.media_sharing,
            "require_admin_approval": c.require_admin_approval,
            "allow_comments": bool(c.allow_comments),
            "disappearing_seconds": c.disappearing_seconds or 0,
            "is_muted": bool(my_membership.is_muted) if my_membership else False,
            "is_pinned": bool(my_membership.is_pinned) if my_membership else False,
            "is_archived": bool(my_membership.is_archived) if my_membership else False,
            "is_request": bool(my_membership.is_request) if my_membership else False,
            "folder": my_membership.folder if my_membership else None,
            "my_role": my_membership.role if my_membership else "member",
            "member_count": len(c.members),
            "created_by": c.created_by,
            "created_at": c.created_at,
            "updated_at": c.updated_at,
            "members": c.members,
            "messages": formatted_msgs,
            "unread_count": unread,
        }
        result.append(c_dict)

    return result


@router.post("", response_model=schemas.ConversationOut, status_code=status.HTTP_201_CREATED)
def create_conversation(
    conv_in: schemas.ConversationCreate,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Create a new direct or team conversation in PostgreSQL.
    """
    participant_ids = list(conv_in.participant_ids or [])
    if not conv_in.is_team and not participant_ids:
        peer = find_user_by_name_or_username(db, conv_in.name, conv_in.username)
        if peer and peer.id != current_user.id:
            participant_ids.append(peer.id)

    # If it is a direct 1-on-1 chat, check if a conversation already exists
    if not conv_in.is_team and participant_ids:
        peer_id = participant_ids[0]
        my_conv_ids = [m.conversation_id for m in db.query(models.ConversationMember).filter_by(user_id=current_user.id).all()]
        if my_conv_ids:
            existing_member = (
                db.query(models.ConversationMember)
                .join(models.Conversation)
                .filter(
                    models.Conversation.is_team.is_(False),
                    models.ConversationMember.conversation_id.in_(my_conv_ids),
                    models.ConversationMember.user_id == peer_id
                )
                .first()
            )
            if existing_member:
                existing_conv = db.query(models.Conversation).filter_by(id=existing_member.conversation_id).first()
                if existing_conv:
                    msgs = (
                        exclude_hidden_messages(db.query(models.Message), db, current_user.id)
                        .filter(
                            models.Message.conversation_id == existing_conv.id,
                            or_(
                                models.Message.expires_at.is_(None),
                                models.Message.expires_at > utcnow(),
                            ),
                        )
                        .order_by(models.Message.created_at.asc())
                        .all()
                    )
                    formatted_msgs = []
                    for m in msgs:
                        is_me = (m.sender_id == current_user.id)
                        formatted_msgs.append({
                            "id": m.id,
                            "conversation_id": m.conversation_id,
                            "sender_id": m.sender_id,
                            "text": m.text,
                            "media_url": m.media_url,
                            "media_type": m.media_type,
                            "audio_waveform": m.audio_waveform,
                            "audio_duration": m.audio_duration,
                            "call_duration": m.call_duration,
                            "call_status": m.call_status,
                            "reply_to_id": m.reply_to_id,
                            "reply_target_snapshot": m.reply_target_snapshot,
                            "status": m.status,
                            "is_edited": getattr(m, 'is_edited', False),
                            "is_pinned": getattr(m, 'is_pinned', False),
                            "is_deleted": bool(m.is_deleted),
                            "ephemeral_views_used": int(getattr(m, "ephemeral_views_used", 0) or 0),
                            "reactions": serialize_message_reactions(m, current_user.id),
                            "is_me": is_me,
                            "sender": "me" if is_me else "them",
                            "sender_username": m.sender.username if m.sender else None,
                            "created_at": m.created_at,
                            "expires_at": m.expires_at,
                        })
                    current_member = db.query(models.ConversationMember).filter_by(
                        conversation_id=existing_conv.id,
                        user_id=current_user.id,
                    ).first()
                    return {
                        "id": existing_conv.id,
                        "name": existing_conv.name,
                        "username": existing_conv.username,
                        "avatar_url": existing_conv.avatar_url,
                        "avatar_tone": existing_conv.avatar_tone or "coral",
                        "is_team": existing_conv.is_team,
                        "team_about": existing_conv.team_about,
                        "members_can_message": existing_conv.members_can_message,
                        "media_sharing": existing_conv.media_sharing,
                        "require_admin_approval": existing_conv.require_admin_approval,
                        "disappearing_seconds": existing_conv.disappearing_seconds or 0,
                        "is_muted": bool(current_member and current_member.is_muted),
                        "created_by": existing_conv.created_by,
                        "created_at": existing_conv.created_at,
                        "updated_at": existing_conv.updated_at,
                        "members": existing_conv.members,
                        "messages": formatted_msgs,
                        "unread_count": 0,
                    }

    conv_type = conv_in.conversation_type or ("group" if conv_in.is_team else "direct")
    is_community = conv_type in {"group", "channel"} or bool(conv_in.is_team)
    clean_handle = (
        re.sub(r"[^a-z0-9_]", "", conv_in.handle.strip().lstrip("@").lower())
        if conv_in.handle
        else None
    )
    if clean_handle:
        if db.query(models.Conversation).filter(func.lower(models.Conversation.handle) == clean_handle).first():
            raise HTTPException(status_code=409, detail="That @handle is already taken.")

    conv = models.Conversation(
        id=conv_in.id or uuid.uuid4(),
        name=conv_in.name,
        username=conv_in.username or (f"@{clean_handle}" if clean_handle else None),
        handle=clean_handle,
        avatar_url=conv_in.avatar_url,
        avatar_tone=conv_in.avatar_tone or "coral",
        conversation_type=conv_type,
        is_team=is_community,
        is_public=bool(conv_in.is_public),
        invite_code=secrets.token_urlsafe(8) if is_community else None,
        description=conv_in.description or conv_in.team_about,
        members_can_message=False if conv_type == "channel" else conv_in.members_can_message,
        media_sharing=conv_in.media_sharing,
        require_admin_approval=conv_in.require_admin_approval,
        allow_comments=conv_in.allow_comments,
        created_by=current_user.id,
    )
    db.add(conv)
    db.flush()

    # Add creator
    m_creator = models.ConversationMember(
        conversation_id=conv.id,
        user_id=current_user.id,
        role="owner" if is_community else "member",
    )
    db.add(m_creator)

    # Add participants
    for p_id in participant_ids:
        if p_id != current_user.id:
            m_peer = models.ConversationMember(
                conversation_id=conv.id,
                user_id=p_id,
                role="subscriber" if conv_type == "channel" else "member",
            )
            db.add(m_peer)

    db.commit()
    db.refresh(conv)

    return {
        "id": conv.id,
        "name": conv.name,
        "username": conv.username,
        "handle": conv.handle,
        "avatar_url": conv.avatar_url,
        "cover_url": conv.cover_url,
        "avatar_tone": conv.avatar_tone or "coral",
        "conversation_type": conv.conversation_type,
        "is_team": conv.is_team,
        "is_public": bool(conv.is_public),
        "invite_code": conv.invite_code,
        "description": conv.description,
        "team_about": conv.description,
        "members_can_message": conv.members_can_message,
        "media_sharing": conv.media_sharing,
        "require_admin_approval": conv.require_admin_approval,
        "allow_comments": bool(conv.allow_comments),
        "disappearing_seconds": conv.disappearing_seconds or 0,
        "is_muted": False,
        "is_pinned": False,
        "is_archived": False,
        "is_request": False,
        "my_role": m_creator.role,
        "member_count": len(conv.members),
        "created_by": conv.created_by,
        "created_at": conv.created_at,
        "updated_at": conv.updated_at,
        "members": conv.members,
        "messages": [],
        "unread_count": 0,
    }


@router.get("/{conversation_id}/messages", response_model=List[schemas.MessageOut])
def get_messages(
    conversation_id: UUID,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Get messages for a conversation from PostgreSQL.
    """
    # Single query to verify membership and check if this is a team conversation
    membership_row = (
        db.query(models.Conversation.is_team)
        .join(models.Conversation.members)
        .filter(
            models.Conversation.id == conversation_id,
            models.ConversationMember.user_id == current_user.id,
        )
        .first()
    )
    if not membership_row:
        raise HTTPException(status_code=403, detail="Not a participant in this conversation.")

    is_team = bool(membership_row[0])
    load_options = [selectinload(models.Message.sender)]
    if is_team:
        load_options.append(selectinload(models.Message.reactions))

    messages = (
        exclude_hidden_messages(
            db.query(models.Message).options(*load_options),
            db,
            current_user.id,
        )
        .filter(
            models.Message.conversation_id == conversation_id,
            or_(models.Message.status != "blocked", models.Message.sender_id == current_user.id),
            or_(models.Message.expires_at.is_(None), models.Message.expires_at > utcnow()),
        )
        .order_by(models.Message.created_at.asc())
        .all()
    )
    result = []
    for m in messages:
        is_me = (m.sender_id == current_user.id)
        result.append({
            "id": m.id,
            "conversation_id": m.conversation_id,
            "sender_id": m.sender_id,
            "text": m.text,
            "media_url": m.media_url,
            "media_type": m.media_type,
            "audio_waveform": m.audio_waveform,
            "audio_duration": m.audio_duration,
            "call_duration": m.call_duration,
            "call_status": m.call_status,
            "reply_to_id": m.reply_to_id,
            "reply_target_snapshot": m.reply_target_snapshot,
            "status": m.status,
            "is_edited": getattr(m, 'is_edited', False),
            "is_pinned": getattr(m, 'is_pinned', False),
            "is_deleted": bool(m.is_deleted),
            "ephemeral_views_used": int(getattr(m, "ephemeral_views_used", 0) or 0),
            "reactions": serialize_message_reactions(m, current_user.id) if is_team else [],
            "is_me": is_me,
            "sender": "me" if is_me else "them",
            "sender_username": m.sender.username if m.sender else None,
            "created_at": m.created_at,
            "expires_at": m.expires_at,
        })
    return result


@router.patch("/{conversation_id}/settings")
def update_conversation_settings(
    conversation_id: UUID,
    settings_in: schemas.ConversationSettingsUpdate,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    member = db.query(models.ConversationMember).filter_by(
        conversation_id=conversation_id,
        user_id=current_user.id,
    ).first()
    if not member:
        raise HTTPException(status_code=403, detail="Not a participant in this conversation.")

    conversation = db.query(models.Conversation).filter_by(id=conversation_id).first()
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found.")

    member.is_muted = settings_in.is_muted
    if settings_in.disappearing_seconds is not None:
        conversation.disappearing_seconds = settings_in.disappearing_seconds
    db.commit()
    return {
        "is_muted": member.is_muted,
        "disappearing_seconds": conversation.disappearing_seconds,
    }


@router.post("/{conversation_id}/messages", response_model=schemas.MessageOut, status_code=status.HTTP_201_CREATED)
async def send_message(
    conversation_id: UUID,
    msg_in: schemas.MessageCreate,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Store an encrypted message or media message in PostgreSQL.
    """
    conv = (
        db.query(models.Conversation)
        .options(selectinload(models.Conversation.members))
        .filter_by(id=conversation_id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")

    member = next((m for m in conv.members if m.user_id == current_user.id), None)
    if not member:
        if not conv.is_team:
            member = models.ConversationMember(conversation_id=conversation_id, user_id=current_user.id, role="member")
            db.add(member)
            db.flush()
        else:
            raise HTTPException(status_code=403, detail="Not a participant in this conversation.")

    other_members = [m for m in conv.members if m.user_id != current_user.id]
    all_member_ids = [current_user.id] + [m.user_id for m in other_members]

    blocked_by_recipient = False
    if not conv.is_team and other_members:
        peer_ids = [m.user_id for m in other_members]
        blocks = (
            db.query(models.BlockedUser.user_id, models.BlockedUser.blocked_user_id)
            .filter(
                or_(
                    (models.BlockedUser.user_id == current_user.id) & models.BlockedUser.blocked_user_id.in_(peer_ids),
                    models.BlockedUser.user_id.in_(peer_ids) & (models.BlockedUser.blocked_user_id == current_user.id),
                )
            )
            .all()
        )
        if any(b.user_id == current_user.id for b in blocks):
            raise HTTPException(status_code=403, detail="Messaging is unavailable while one of you has blocked the other")
        blocked_by_recipient = any(b.blocked_user_id == current_user.id for b in blocks)

    if not conv.members_can_message and member.role not in {"owner", "admin"}:
        if conv.conversation_type == "channel":
            detail_msg = "Only channel admins can broadcast posts"
        elif conv.is_team:
            detail_msg = "Only group admins can send messages"
        else:
            detail_msg = "Only MiniChat can send messages in this conversation."
        raise HTTPException(status_code=403, detail=detail_msg)
    has_restricted_media = msg_in.media_type in {"image", "video", "audio", "document"} or (
        bool(msg_in.media_url) and msg_in.media_type != "contact"
    )
    if conv.is_team and not conv.media_sharing and has_restricted_media:
        raise HTTPException(status_code=403, detail="Media sharing is disabled here")

    if member.is_request:
        member.is_request = False

    poll_payload = None
    if msg_in.poll:
        poll_payload = {
            "question": msg_in.poll.question,
            "allow_multiple": bool(msg_in.poll.allow_multiple),
            "options": [
                {"id": str(idx + 1), "text": opt, "voter_ids": []}
                for idx, opt in enumerate(msg_in.poll.options)
            ],
        }

    location_payload = msg_in.location.model_dump() if msg_in.location else None

    reply_to_id = msg_in.reply_to_id
    if reply_to_id and not db.query(models.Message).filter_by(
        id=reply_to_id,
        conversation_id=conversation_id,
    ).first():
        reply_to_id = None

    now_ts = utcnow()
    msg_id = uuid.uuid4()
    expires_at = (
        now_ts + timedelta(seconds=conv.disappearing_seconds)
        if conv.disappearing_seconds
        else None
    )
    msg = models.Message(
        id=msg_id,
        conversation_id=conversation_id,
        sender_id=current_user.id,
        text=msg_in.text or (msg_in.poll.question if msg_in.poll else None),
        media_url=msg_in.media_url,
        media_type=msg_in.media_type or ("poll" if poll_payload else ("location" if location_payload else None)),
        audio_waveform=msg_in.audio_waveform,
        audio_duration=msg_in.audio_duration,
        poll_data=poll_payload,
        location_data=location_payload,
        reply_to_id=reply_to_id,
        reply_target_snapshot=msg_in.reply_target_snapshot,
        call_duration=msg_in.call_duration,
        call_status=msg_in.call_status,
        status="blocked" if blocked_by_recipient else "sent",
        created_at=now_ts,
        expires_at=expires_at,
    )
    db.add(msg)

    # Update conversation updated_at (reuse already-loaded conv)
    setattr(conv, "updated_at", now_ts)
    db.add(conv)

    # Create notifications for all other participants in the conversation (batch existing lookup)
    # Respect both per-chat mute AND user-level Do Not Disturb availability status.
    notify_members = [
        om
        for om in other_members
        if not blocked_by_recipient
        and not om.is_muted
        and not (om.user and (om.user.availability_status or "").strip().lower() == "do not disturb")
    ]
    if notify_members:
        notify_user_ids = [om.user_id for om in notify_members]
        recipient_prefs: dict[str, dict] = {
            str(p.user_id): (p.notification_settings if isinstance(p.notification_settings, dict) else {})
            for p in db.query(models.UserPreference)
            .filter(models.UserPreference.user_id.in_(notify_user_ids))
            .all()
        }
        existing_notifs: dict[str, models.Notification] = {
            str(n.user_id): n
            for n in db.query(models.Notification)
            .filter(
                models.Notification.user_id.in_(notify_user_ids),
                models.Notification.type == "message",
                models.Notification.action_route == f"/chat/{conversation_id}",
            )
            .all()
        }
        notif_title = conv.name if conv.is_team else current_user.full_name
        raw_notif_body = msg_in.text or (f"Sent an attachment ({msg_in.media_type})" if msg_in.media_type else "Sent a message")
        for om in notify_members:
            prefs = recipient_prefs.get(str(om.user_id), {})
            if conv.is_team and prefs.get("groups_enabled") is False:
                continue
            if not conv.is_team and prefs.get("messages_enabled") is False:
                continue
            preview_mode = prefs.get("preview_mode", "Name & Message")
            show_preview = prefs.get("show_message_preview", True)
            if not show_preview or preview_mode == "No Preview":
                notif_body = "New message"
                effective_title = "MiniChat" if preview_mode == "No Preview" else notif_title
            elif preview_mode == "Name Only":
                notif_body = "Sent a message"
                effective_title = notif_title
            else:
                notif_body = raw_notif_body
                effective_title = notif_title

            existing_notif = existing_notifs.get(str(om.user_id))
            if existing_notif:
                existing_notif.title = effective_title
                existing_notif.body = notif_body
                existing_notif.is_read = False
                existing_notif.created_at = now_ts
            else:
                db.add(
                    models.Notification(
                        user_id=om.user_id,
                        sender_id=current_user.id,
                        title=effective_title,
                        body=notif_body,
                        type="message",
                        action_route=f"/chat/{conversation_id}",
                        icon_name="chatbubble-ellipses",
                        icon_bg="rgba(255, 107, 85, 0.18)",
                        icon_color="#FF6B55",
                        is_read=False,
                    )
                )

    db.commit()

    response_payload = {
        "id": msg_id,
        "conversation_id": conversation_id,
        "sender_id": current_user.id,
        "text": msg_in.text,
        "media_url": msg_in.media_url,
        "media_type": msg_in.media_type,
        "audio_waveform": msg_in.audio_waveform,
        "audio_duration": msg_in.audio_duration,
        "call_duration": msg_in.call_duration,
        "call_status": msg_in.call_status,
        "reply_to_id": reply_to_id,
        "reply_target_snapshot": msg_in.reply_target_snapshot,
        "status": "blocked" if blocked_by_recipient else "sent",
        "is_edited": False,
        "is_pinned": False,
        "is_deleted": False,
        "ephemeral_views_used": 0,
        "reactions": [],
        "is_me": True,
        "sender": "me",
        "created_at": now_ts,
        "expires_at": expires_at,
    }
    ws_prebuilt = {
        "id": str(msg_id),
        "conversation_id": str(conversation_id),
        "sender_id": str(current_user.id),
        "text": msg_in.text,
        "media_url": msg_in.media_url,
        "media_type": msg_in.media_type,
        "audio_waveform": msg_in.audio_waveform,
        "audio_duration": msg_in.audio_duration,
        "call_duration": msg_in.call_duration,
        "call_status": msg_in.call_status,
        "reply_to_id": str(reply_to_id) if reply_to_id else None,
        "reply_target_snapshot": msg_in.reply_target_snapshot,
        "status": "blocked" if blocked_by_recipient else "sent",
        "is_edited": False,
        "is_pinned": False,
        "is_deleted": False,
        "ephemeral_views_used": 0,
        "reactions": [],
        "created_at": now_ts.isoformat(),
        "expires_at": expires_at.isoformat() if expires_at else None,
    }
    await broadcast_message_state(
        db,
        conversation_id,
        msg,
        current_user.id,
        "new_message",
        exclude_other_members=blocked_by_recipient,
        member_ids=all_member_ids,
        prebuilt_message=ws_prebuilt,
    )
    return response_payload


@router.get("/calls")
def get_call_history(
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """List voice and video call history across all conversations the user belongs to."""
    member_conv_ids = [
        row[0]
        for row in db.query(models.ConversationMember.conversation_id)
        .filter_by(user_id=current_user.id)
        .all()
    ]
    if not member_conv_ids:
        return []

    call_messages = (
        db.query(models.Message)
        .filter(
            models.Message.conversation_id.in_(member_conv_ids),
            models.Message.media_type.in_(["voice_call", "video_call"]),
            models.Message.is_deleted.is_(False),
        )
        .order_by(models.Message.created_at.desc())
        .limit(100)
        .all()
    )
    if not call_messages:
        return []

    conv_ids = list({m.conversation_id for m in call_messages})
    conversations = {
        c.id: c
        for c in db.query(models.Conversation).filter(models.Conversation.id.in_(conv_ids)).all()
    }
    members = (
        db.query(models.ConversationMember)
        .filter(models.ConversationMember.conversation_id.in_(conv_ids))
        .all()
    )
    peer_ids_by_conv: dict[Any, list[Any]] = {}
    all_peer_ids: set[Any] = set()
    for mem in members:
        if mem.user_id != current_user.id:
            peer_ids_by_conv.setdefault(mem.conversation_id, []).append(mem.user_id)
            all_peer_ids.add(mem.user_id)

    users_by_id = {
        u.id: u
        for u in db.query(models.UserAccount).filter(models.UserAccount.id.in_(all_peer_ids)).all()
    } if all_peer_ids else {}

    result = []
    for msg in call_messages:
        conv = conversations.get(msg.conversation_id)
        is_team = bool(conv and conv.is_team)
        peer_user = None
        if not is_team:
            pids = peer_ids_by_conv.get(msg.conversation_id) or []
            if pids:
                peer_user = users_by_id.get(pids[0])
        peer_name = (
            (conv.name if conv else None)
            if is_team
            else (peer_user.full_name if peer_user else (conv.name if conv else "Conversation"))
        ) or "Conversation"
        peer_avatar = (
            (conv.avatar_url if conv else None)
            if is_team
            else (peer_user.avatar_url if peer_user else None)
        )
        peer_username = None if is_team else (peer_user.username if peer_user else None)
        duration = int(msg.call_duration or 0)
        if duration <= 0 and msg.text is not None:
            import re
            m_dur = re.search(r"(\d+):(\d{2})", str(msg.text))
            if m_dur:
                duration = int(m_dur.group(1)) * 60 + int(m_dur.group(2))
        raw_status = (msg.call_status or "").strip().lower()
        if duration > 0 and raw_status in {"", "missed", "declined"}:
            status_val = "connected"
        else:
            status_val = raw_status or ("connected" if duration > 0 else "missed")
        result.append({
            "id": str(msg.id),
            "conversation_id": str(msg.conversation_id),
            "call_type": "video" if msg.media_type == "video_call" else "voice",
            "direction": "outgoing" if msg.sender_id == current_user.id else "incoming",
            "status": status_val,
            "duration_seconds": duration,
            "is_team": is_team,
            "peer_name": peer_name,
            "peer_avatar_url": peer_avatar,
            "peer_username": peer_username,
            "created_at": msg.created_at.isoformat() if msg.created_at else None,
        })
    return result


@router.post("/calls", response_model=schemas.CallOut, status_code=status.HTTP_201_CREATED)
def create_call(
    call_in: schemas.CallCreate,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Create a call log record in PostgreSQL.
    """
    call = models.CallSession(
        conversation_id=call_in.conversation_id,
        caller_id=current_user.id,
        receiver_id=call_in.receiver_id,
        call_type=call_in.call_type,
        status=call_in.status,
        duration_seconds=call_in.duration_seconds,
    )
    conv = db.query(models.Conversation).filter_by(id=call_in.conversation_id).first()
    if conv and not conv.is_team:
        peer_ids = [member.user_id for member in db.query(models.ConversationMember).filter_by(conversation_id=conv.id).all() if member.user_id != current_user.id]
        if any(has_blocked_relationship(db, current_user.id, peer_id) for peer_id in peer_ids):
            raise HTTPException(status_code=403, detail="Calls are unavailable while one of you has blocked the other")
    db.add(call)

    # Persist call log as Message in chat stream for both participants
    media_t = "video_call" if "video" in call_in.call_type.lower() else "voice_call"
    call_msg = models.Message(
        conversation_id=call_in.conversation_id,
        sender_id=current_user.id,
        media_type=media_t,
        call_duration=call_in.duration_seconds,
        call_status=call_in.status,
        status="read" if (call_in.duration_seconds and call_in.duration_seconds > 0) else "sent",
        expires_at=(
            utcnow() + timedelta(seconds=conv.disappearing_seconds)
            if conv and conv.disappearing_seconds
            else None
        ),
    )
    db.add(call_msg)

    # Update conversation timestamp
    if conv:
        setattr(conv, "updated_at", models.utcnow())
        db.add(conv)

    db.commit()
    db.refresh(call)
    return call


@router.put("/calls/{call_id}", response_model=schemas.CallOut)
def update_call(
    call_id: UUID,
    call_update: schemas.CallCreate,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Update call status and duration in PostgreSQL.
    """
    call = db.query(models.CallSession).filter_by(id=call_id).first()
    if not call:
        raise HTTPException(status_code=404, detail="Call record not found")

    setattr(call, "status", call_update.status)
    setattr(call, "duration_seconds", call_update.duration_seconds)
    if call_update.status in ["ended", "missed", "declined"]:
        setattr(call, "ended_at", utcnow())

    db.add(call)
    db.commit()
    db.refresh(call)
    return call


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(
    conversation_id: UUID,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> None:
    """
    Delete a conversation, all its messages, and purge associated media from S3/storage.
    """
    conv = db.query(models.Conversation).filter_by(id=conversation_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    # For broadcast channels, deleting removes/clears the channel on the current user's end only
    if conv.conversation_type == "channel":
        messages = db.query(models.Message.id).filter_by(conversation_id=conversation_id).all()
        existing_hidden_ids = {
            row.message_id
            for row in db.query(models.MessageHiddenForUser.message_id).filter_by(user_id=current_user.id).all()
        }
        for (message_id,) in messages:
            if message_id not in existing_hidden_ids:
                db.add(models.MessageHiddenForUser(message_id=message_id, user_id=current_user.id))
        db.query(models.ConversationMember).filter_by(
            conversation_id=conversation_id,
            user_id=current_user.id,
        ).delete()
        db.commit()
        return

    # Delete associated messages one by one to trigger S3 purge listeners
    messages = db.query(models.Message).filter_by(conversation_id=conversation_id).all()
    for m in messages:
        db.delete(m)

    db.query(models.ConversationMember).filter_by(conversation_id=conversation_id).delete()
    db.query(models.CallSession).filter_by(conversation_id=conversation_id).delete()
    db.delete(conv)
    db.commit()


@router.delete("/{conversation_id}/messages", status_code=status.HTTP_204_NO_CONTENT)
async def clear_conversation_messages(
    conversation_id: UUID,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> None:
    """
    Hide all messages in this conversation for the current user only.
    """
    member = db.query(models.ConversationMember).filter_by(conversation_id=conversation_id, user_id=current_user.id).first()
    if not member:
        raise HTTPException(status_code=403, detail="Not a participant in this conversation")
    
    messages = db.query(models.Message.id).filter_by(conversation_id=conversation_id).all()
    existing_hidden_ids = {
        row.message_id
        for row in db.query(models.MessageHiddenForUser.message_id).filter_by(user_id=current_user.id).all()
    }
    for (message_id,) in messages:
        if message_id not in existing_hidden_ids:
            db.add(models.MessageHiddenForUser(message_id=message_id, user_id=current_user.id))
    db.commit()
    payload = {"type": "conversation_history_cleared", "conversation_id": str(conversation_id), "user_id": str(current_user.id)}
    for socket in connected_clients.get(str(current_user.id), set()):
        try:
            await socket.send_json(payload)
        except Exception:
            pass


@router.post("/{conversation_id}/block", status_code=status.HTTP_200_OK)
def block_direct_conversation(
    conversation_id: UUID,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    conversation = db.query(models.Conversation).filter_by(id=conversation_id, is_team=False).first()
    if not conversation:
        raise HTTPException(status_code=404, detail="Direct conversation not found")
    members = db.query(models.ConversationMember).filter_by(conversation_id=conversation_id).all()
    if not any(member.user_id == current_user.id for member in members):
        raise HTTPException(status_code=403, detail="Not a participant in this conversation")
    peer = next((member for member in members if member.user_id != current_user.id), None)
    if not peer:
        raise HTTPException(status_code=404, detail="Conversation contact not found")
    existing = db.query(models.BlockedUser).filter_by(
        user_id=current_user.id,
        blocked_user_id=peer.user_id,
    ).first()
    if not existing:
        db.add(models.BlockedUser(user_id=current_user.id, blocked_user_id=peer.user_id, reason="Blocked from chat"))
        db.commit()
    return {"status": "ok", "blocked": True}


@router.delete("/{conversation_id}/block", status_code=status.HTTP_200_OK)
def unblock_direct_conversation(
    conversation_id: UUID,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    conversation = db.query(models.Conversation).filter_by(id=conversation_id, is_team=False).first()
    if not conversation:
        raise HTTPException(status_code=404, detail="Direct conversation not found")
    members = db.query(models.ConversationMember).filter_by(conversation_id=conversation_id).all()
    if not any(member.user_id == current_user.id for member in members):
        raise HTTPException(status_code=403, detail="Not a participant in this conversation")
    peer = next((member for member in members if member.user_id != current_user.id), None)
    if not peer:
        raise HTTPException(status_code=404, detail="Conversation contact not found")
    reconcile_blocked_messages(db, conversation)
    db.query(models.BlockedUser).filter_by(
        user_id=current_user.id,
        blocked_user_id=peer.user_id,
    ).delete()
    db.commit()
    return {"status": "ok", "blocked": False}


@router.patch("/{conversation_id}/messages/{message_id}")
async def edit_message(
    conversation_id: UUID,
    message_id: UUID,
    payload: schemas.MessageEditRequest,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    msg = db.query(models.Message).filter_by(id=message_id, conversation_id=conversation_id).first()
    member = db.query(models.ConversationMember).filter_by(conversation_id=conversation_id, user_id=current_user.id).first()
    if not msg or msg.is_deleted:
        raise HTTPException(status_code=404, detail="Message not found")
    if not member:
        raise HTTPException(status_code=403, detail="Not a participant in this conversation")
    if msg.sender_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only edit your own messages")
    clean_text = payload.text.strip()
    if not clean_text:
        raise HTTPException(status_code=400, detail="Message text cannot be empty")
    msg.text = clean_text
    msg.is_edited = True
    msg.updated_at = utcnow()
    db.commit()
    await broadcast_message_state(db, conversation_id, msg, current_user.id, "message_updated")
    return serialize_message_state(msg, current_user.id)


@router.patch("/{conversation_id}/messages/{message_id}/pin")
async def pin_message(
    conversation_id: UUID,
    message_id: UUID,
    payload: schemas.MessagePinRequest,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    msg = db.query(models.Message).filter_by(id=message_id, conversation_id=conversation_id, is_deleted=False).first()
    member = db.query(models.ConversationMember).filter_by(conversation_id=conversation_id, user_id=current_user.id).first()
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found")
    if not member:
        raise HTTPException(status_code=403, detail="Not a participant in this conversation")
    msg.is_pinned = payload.pinned
    msg.updated_at = utcnow()
    db.commit()
    await broadcast_message_state(db, conversation_id, msg, current_user.id, "message_updated")
    return serialize_message_state(msg, current_user.id)


@router.put("/{conversation_id}/messages/{message_id}/reaction")
async def toggle_message_reaction(
    conversation_id: UUID,
    message_id: UUID,
    payload: schemas.MessageReactionRequest,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    conversation = db.query(models.Conversation).filter_by(id=conversation_id).first()
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if not conversation.is_team:
        raise HTTPException(status_code=403, detail="Reactions are only available in group chats")
    member = db.query(models.ConversationMember).filter_by(conversation_id=conversation_id, user_id=current_user.id).first()
    msg = db.query(models.Message).filter_by(id=message_id, conversation_id=conversation_id, is_deleted=False).first()
    if not member:
        raise HTTPException(status_code=403, detail="Not a participant in this group")
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found")

    existing = db.query(models.MessageReaction).filter_by(
        message_id=message_id,
        user_id=current_user.id,
        reaction=payload.reaction,
    ).first()
    if existing:
        db.delete(existing)
    else:
        db.add(models.MessageReaction(message_id=message_id, user_id=current_user.id, reaction=payload.reaction))
    db.commit()
    db.refresh(msg)
    await broadcast_message_state(db, conversation_id, msg, current_user.id, "message_reactions_updated")
    return serialize_message_state(msg, current_user.id)


@router.delete("/{conversation_id}/messages/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_message(
    conversation_id: UUID,
    message_id: UUID,
    scope: str = "everyone",
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> None:
    msg = db.query(models.Message).filter_by(id=message_id, conversation_id=conversation_id, is_deleted=False).first()
    member = db.query(models.ConversationMember).filter_by(conversation_id=conversation_id, user_id=current_user.id).first()
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found")
    if not member:
        raise HTTPException(status_code=403, detail="Not a participant in this conversation")
    if scope not in {"me", "everyone"}:
        raise HTTPException(status_code=422, detail="Delete scope must be 'me' or 'everyone'")
    if scope == "me":
        hidden = db.query(models.MessageHiddenForUser).filter_by(message_id=message_id, user_id=current_user.id).first()
        if not hidden:
            db.add(models.MessageHiddenForUser(message_id=message_id, user_id=current_user.id))
            db.commit()
            payload = {
                "type": "message_hidden_for_user",
                "conversation_id": str(conversation_id),
                "message_id": str(message_id),
                "user_id": str(current_user.id),
            }
            for socket in connected_clients.get(str(current_user.id), set()):
                try:
                    await socket.send_json(payload)
                except Exception:
                    pass
        return
    conversation = db.query(models.Conversation).filter_by(id=conversation_id).first()
    if msg.sender_id != current_user.id and not (conversation and conversation.is_team and member.role == "admin"):
        raise HTTPException(status_code=403, detail="You can only delete your own messages")

    if msg.media_url:
        delete_file(msg.media_url)
    msg.text = "This message was deleted"
    msg.media_url = None
    msg.media_type = None
    msg.audio_waveform = None
    msg.audio_duration = None
    msg.reply_to_id = None
    msg.reply_target_snapshot = None
    msg.is_pinned = False
    msg.reactions.clear()
    msg.is_deleted = True
    msg.updated_at = utcnow()
    # Replies store a snapshot so they can render after scrolling away from the
    # original. Scrub that snapshot too, otherwise deleted text/media remains
    # visible inside quoted replies.
    replies = db.query(models.Message).filter_by(
        conversation_id=conversation_id,
        reply_to_id=msg.id,
    ).all()
    for reply in replies:
        snapshot = dict(reply.reply_target_snapshot or {})
        snapshot["id"] = str(msg.id)
        snapshot["text"] = "This message was deleted"
        snapshot.pop("mediaUrl", None)
        snapshot.pop("mediaType", None)
        snapshot.pop("media_url", None)
        snapshot.pop("media_type", None)
        reply.reply_target_snapshot = snapshot
    db.commit()
    await broadcast_message_state(db, conversation_id, msg, current_user.id, "message_updated")


@router.post("/{conversation_id}/read", status_code=status.HTTP_200_OK)
async def mark_conversation_read(
    conversation_id: UUID,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    """
    Mark all unread messages as read in conversation and notify participants in real time
    so senders immediately see read receipts and other sessions clear unread badges.
    """
    updated = (
        db.query(models.Message)
        .filter(
            models.Message.conversation_id == conversation_id,
            models.Message.sender_id != current_user.id,
            models.Message.status.notin_(["read", "blocked"]),
        )
        .update({"status": "read"}, synchronize_session=False)
    )
    # Also clear unread message notifications for this chat so the notification badge
    # never reappears after reading messages in an open conversation.
    db.query(models.Notification).filter(
        models.Notification.user_id == current_user.id,
        models.Notification.action_route == f"/chat/{conversation_id}",
        models.Notification.is_read.is_(False),
    ).update({"is_read": True}, synchronize_session=False)
    db.commit()

    if updated > 0:
        member_ids = [
            row.user_id
            for row in db.query(models.ConversationMember.user_id)
            .filter_by(conversation_id=conversation_id)
            .all()
        ]
        payload = {
            "type": "messages_read",
            "conversation_id": str(conversation_id),
            "reader_id": str(current_user.id),
        }
        flat_deliveries = [
            (socket, payload)
            for member_id in member_ids
            for socket in list(connected_clients.get(str(member_id), set()))
        ]
        if flat_deliveries:
            asyncio.create_task(send_many_concurrent(flat_deliveries))

    return {"status": "ok", "updated": updated}


@router.post("/{conversation_id}/messages/{message_id}/open-ephemeral", status_code=status.HTTP_200_OK)
async def open_ephemeral_message(
    conversation_id: UUID,
    message_id: UUID,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    """
    Record that a recipient actually opened a View Once / View Twice message.
    Broadcasts `message_updated` so the sender's pill switches to 'Opened' only
    when views are actually consumed, NOT merely when the chat is marked read.
    """
    member = (
        db.query(models.ConversationMember)
        .filter_by(conversation_id=conversation_id, user_id=current_user.id)
        .first()
    )
    if not member:
        raise HTTPException(status_code=403, detail="Not a member of this conversation")

    message = (
        db.query(models.Message)
        .filter_by(id=message_id, conversation_id=conversation_id)
        .first()
    )
    if not message or message.is_deleted:
        raise HTTPException(status_code=404, detail="Message not found")

    if message.sender_id != current_user.id:
        current_count = int(getattr(message, "ephemeral_views_used", 0) or 0)
        message.ephemeral_views_used = current_count + 1
        max_views = _get_ephemeral_max_views(message.text) or 1
        if message.ephemeral_views_used >= max_views:
            purge_at = datetime.now(timezone.utc) + timedelta(minutes=EPHEMERAL_PURGE_DELAY_MINUTES)
            if message.expires_at is None or message.expires_at > purge_at:
                message.expires_at = purge_at
        db.commit()
        db.refresh(message)
        await broadcast_message_state(
            db,
            conversation_id,
            message,
            current_user.id,
            event_type="message_updated",
        )

    return {
        "status": "ok",
        "message_id": str(message.id),
        "ephemeral_views_used": int(getattr(message, "ephemeral_views_used", 0) or 0),
        "expires_at": message.expires_at.isoformat() if message.expires_at else None,
    }


@router.put("/{conversation_id}/policies", status_code=status.HTTP_200_OK)
def update_team_policies(
    conversation_id: UUID,
    policies: schemas.TeamPoliciesUpdate,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    """
    Update team conversation policies in PostgreSQL.
    """
    conv = require_team_admin(db, conversation_id, current_user)
    
    if policies.membersCanMessage is not None:
        conv.members_can_message = policies.membersCanMessage
    if policies.mediaSharing is not None:
        conv.media_sharing = policies.mediaSharing
    if policies.requireAdminApproval is not None:
        conv.require_admin_approval = policies.requireAdminApproval
    
    setattr(conv, "updated_at", utcnow())
    db.add(conv)
    db.commit()
    return {"status": "ok"}


@router.post("/{conversation_id}/members", status_code=status.HTTP_201_CREATED)
def add_team_member_api(
    conversation_id: UUID,
    payload: dict,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    """
    Add a team member to conversation.
    """
    user_id_val = payload.get("user_id") or payload.get("id")
    role_val = payload.get("role", "member")
    if role_val not in {"admin", "member"}:
        raise HTTPException(status_code=400, detail="Invalid team member role")
    conv = db.query(models.Conversation).filter_by(id=conversation_id, is_team=True).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Team conversation not found")
    if role_val == "admin" or conv.require_admin_approval:
        require_team_admin(db, conversation_id, current_user)
    else:
        require_team_member(db, conversation_id, current_user)
    if not user_id_val:
        raise HTTPException(status_code=400, detail="Missing user_id")
    
    try:
        u_uuid = UUID(str(user_id_val))
    except Exception:
        u = find_user_by_name_or_username(db, None, str(user_id_val))
        if not u:
            raise HTTPException(status_code=404, detail="User not found")
        u_uuid = u.id

    if db.query(models.BlockedUser).filter_by(
        user_id=current_user.id, blocked_user_id=u_uuid
    ).first():
        raise HTTPException(status_code=403, detail="This user is blocked by the team admin")

    existing = db.query(models.ConversationMember).filter_by(conversation_id=conversation_id, user_id=u_uuid).first()
    if existing:
        existing.role = role_val
    else:
        new_m = models.ConversationMember(conversation_id=conversation_id, user_id=u_uuid, role=role_val)
        db.add(new_m)
    db.commit()
    
    return {"status": "ok"}


@router.delete("/{conversation_id}/members/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_team_member_api(
    conversation_id: UUID,
    member_id: str,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> None:
    """
    Remove member from conversation.
    """
    require_team_admin(db, conversation_id, current_user)
    try:
        m_uuid = UUID(member_id)
    except Exception:
        u = find_user_by_name_or_username(db, None, member_id)
        if not u:
            raise HTTPException(status_code=404, detail="User not found")
        m_uuid = u.id

    target = db.query(models.ConversationMember).filter_by(conversation_id=conversation_id, user_id=m_uuid).first()
    if not target:
        raise HTTPException(status_code=404, detail="Team member not found")
    if m_uuid == current_user.id or target.role == "admin":
        raise HTTPException(status_code=400, detail="Admins cannot remove themselves or another admin")
    db.delete(target)
    db.commit()


@router.post("/{conversation_id}/members/{member_id}/block", status_code=status.HTTP_200_OK)
def block_team_member_api(
    conversation_id: UUID,
    member_id: str,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    """Block a non-admin team member and remove them from this team."""
    require_team_admin(db, conversation_id, current_user)
    try:
        member_uuid = UUID(member_id)
    except ValueError:
        target_user = find_user_by_name_or_username(db, None, member_id)
        if not target_user:
            raise HTTPException(status_code=404, detail="User not found")
        member_uuid = target_user.id

    membership = db.query(models.ConversationMember).filter_by(
        conversation_id=conversation_id, user_id=member_uuid
    ).first()
    if not membership:
        raise HTTPException(status_code=404, detail="Team member not found")
    if member_uuid == current_user.id or membership.role == "admin":
        raise HTTPException(status_code=400, detail="Admins cannot block themselves or another admin")

    blocked = db.query(models.BlockedUser).filter_by(
        user_id=current_user.id, blocked_user_id=member_uuid
    ).first()
    if not blocked:
        db.add(models.BlockedUser(user_id=current_user.id, blocked_user_id=member_uuid, reason="Blocked from team"))
    db.delete(membership)
    db.commit()
    return {"status": "ok"}


@router.get("/{conversation_id}/shared-media")
def get_shared_media(
    conversation_id: UUID,
    q: Optional[str] = None,
    category: Optional[str] = "all",
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    """
    Search and retrieve authentic shared media, files, and links from PostgreSQL for a conversation.
    """
    query = (
        exclude_hidden_messages(db.query(models.Message), db, current_user.id)
        .filter(models.Message.conversation_id == conversation_id)
        .order_by(models.Message.created_at.desc())
    )

    messages = query.all()
    media_items = []
    file_items = []
    link_items = []

    search_term = q.strip().lower() if q else ""

    import re
    url_pattern = re.compile(r"https?://[^\s]+")

    for msg in messages:
        # Never expose View Once / View Twice ephemeral media, files, or links in Shared Media
        if _get_ephemeral_max_views(msg.text):
            continue
        time_str = msg.created_at.strftime("%b %d, %I:%M %p") if msg.created_at else "Recently"
        msg_text = str(msg.text) if msg.text else ""
        media_url = str(msg.media_url) if msg.media_url else ""
        media_type = str(msg.media_type) if msg.media_type else ""

        # 1. Media Items (Images and Videos)
        if media_url:
            is_vid = media_type == "video" or any(media_url.lower().endswith(ext) for ext in [".mp4", ".mov", ".webm", ".m4v"])
            is_doc = media_type == "document" or any(media_url.lower().endswith(ext) for ext in [".pdf", ".fig", ".zip", ".docx", ".xlsx", ".txt", ".csv"])

            if is_vid or media_type == "image" or (not is_doc and media_type != "audio"):
                title = msg_text if msg_text else ("Video Attachment" if is_vid else "Photo Attachment")
                if not search_term or search_term in title.lower():
                    media_items.append({
                        "id": str(msg.id),
                        "type": "video" if is_vid else "image",
                        "url": media_url,
                        "timestamp": time_str,
                        "title": title,
                    })
            elif is_doc:
                # File item
                ext_match = re.search(r"\.([a-zA-Z0-9]+)(?:\?|$)", media_url)
                raw_ext = ext_match.group(1).lower() if ext_match else "pdf"
                valid_exts = ["pdf", "fig", "zip", "docx", "xlsx", "code"]
                ext = raw_ext if raw_ext in valid_exts else "pdf"
                name = msg_text if msg_text else f"Document_{str(msg.id)[:6]}.{ext}"

                color_map = {
                    "pdf": "#FF5A5F",
                    "fig": "#A259FF",
                    "zip": "#F59E0B",
                    "xlsx": "#10B981",
                    "docx": "#3B82F6",
                    "code": "#6366F1",
                }

                if not search_term or search_term in name.lower() or search_term in ext:
                    file_items.append({
                        "id": str(msg.id),
                        "name": name,
                        "extension": ext,
                        "size": "Attached File",
                        "timestamp": time_str,
                        "color": color_map.get(ext, "#3B82F6"),
                    })

        # 2. Link Items from text
        if msg_text:
            found_urls = url_pattern.findall(msg_text)
            for idx, u in enumerate(found_urls):
                try:
                    from urllib.parse import urlparse
                    domain = urlparse(u).netloc.replace("www.", "")
                except Exception:
                    domain = "web link"

                link_title = msg_text.replace(u, "").strip() or u
                if not search_term or search_term in link_title.lower() or search_term in domain.lower() or search_term in u.lower():
                    link_items.append({
                        "id": f"{str(msg.id)}-link-{idx}",
                        "title": link_title,
                        "url": u,
                        "domain": domain,
                        "timestamp": time_str,
                        "description": u,
                    })

    return {
        "media": media_items,
        "files": file_items,
        "links": link_items,
        "total_count": len(media_items) + len(file_items) + len(link_items),
    }


# ---------------------------------------------------------------------------
# Social Messaging: Saved Messages, Groups, Broadcast Channels, Invite Links,
# Pin/Archive/Requests, Forwarding, Polls, and Global Search
# ---------------------------------------------------------------------------

def _normalize_handle(raw: Optional[str]) -> Optional[str]:
    if not raw:
        return None
    cleaned = re.sub(r"[^a-z0-9_]", "", raw.strip().lstrip("@").lower())
    return cleaned or None


def _serialize_conversation_summary(
    conv: models.Conversation,
    current_user_id: UUID,
    my_membership: Optional[models.ConversationMember] = None,
) -> dict:
    member = my_membership or next((m for m in conv.members if m.user_id == current_user_id), None)
    return {
        "id": conv.id,
        "name": conv.name,
        "username": conv.username or (f"@{conv.handle}" if conv.handle else None),
        "handle": conv.handle,
        "avatar_url": conv.avatar_url,
        "cover_url": conv.cover_url,
        "avatar_tone": conv.avatar_tone or "coral",
        "conversation_type": conv.conversation_type or ("group" if conv.is_team else "direct"),
        "is_team": bool(conv.is_team),
        "is_public": bool(conv.is_public),
        "invite_code": conv.invite_code,
        "is_blocked": False,
        "description": conv.description,
        "team_about": conv.description,
        "members_can_message": bool(conv.members_can_message),
        "media_sharing": bool(conv.media_sharing),
        "require_admin_approval": bool(conv.require_admin_approval),
        "allow_comments": bool(conv.allow_comments),
        "disappearing_seconds": conv.disappearing_seconds or 0,
        "is_muted": bool(member.is_muted) if member else False,
        "is_pinned": bool(member.is_pinned) if member else False,
        "is_archived": bool(member.is_archived) if member else False,
        "is_request": bool(member.is_request) if member else False,
        "folder": member.folder if member else None,
        "my_role": member.role if member else "member",
        "member_count": len(conv.members),
        "created_by": conv.created_by,
        "created_at": conv.created_at,
        "updated_at": conv.updated_at,
        "members": conv.members,
        "messages": [],
        "unread_count": member.unread_count if member else 0,
    }


@router.post("/saved", response_model=schemas.ConversationOut)
def get_or_create_saved_messages(
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """Get or create the current user's personal Saved Messages self-chat."""
    existing = (
        db.query(models.Conversation)
        .options(selectinload(models.Conversation.members).selectinload(models.ConversationMember.user))
        .join(models.ConversationMember)
        .filter(
            models.Conversation.conversation_type == "saved",
            models.ConversationMember.user_id == current_user.id,
        )
        .first()
    )
    if existing:
        if existing.name != "Me" or existing.avatar_url != current_user.avatar_url:
            existing.name = "Me"
            existing.avatar_url = current_user.avatar_url
            db.commit()
            db.refresh(existing)
        return _serialize_conversation_summary(existing, current_user.id)

    conv = models.Conversation(
        name="Me",
        avatar_url=current_user.avatar_url,
        description="Your private cloud notes, links, and forwarded messages.",
        conversation_type="saved",
        is_team=False,
        is_public=False,
        avatar_tone="blue",
        created_by=current_user.id,
    )
    db.add(conv)
    db.flush()
    member = models.ConversationMember(
        conversation_id=conv.id,
        user_id=current_user.id,
        role="owner",
        is_pinned=True,
    )
    db.add(member)
    db.commit()
    db.refresh(conv)
    return _serialize_conversation_summary(conv, current_user.id, member)


@router.post("/groups", response_model=schemas.ConversationOut, status_code=status.HTTP_201_CREATED)
def create_group(
    payload: schemas.GroupCreate,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """Create a group chat with an invite link."""
    clean_handle = _normalize_handle(payload.handle)
    if clean_handle:
        if db.query(models.Conversation).filter(func.lower(models.Conversation.handle) == clean_handle).first():
            raise HTTPException(status_code=409, detail="That group @handle is already taken.")

    conv = models.Conversation(
        name=payload.name.strip(),
        username=f"@{clean_handle}" if clean_handle else None,
        handle=clean_handle,
        description=payload.description,
        avatar_url=payload.avatar_url,
        cover_url=payload.cover_url,
        avatar_tone=payload.avatar_tone or "coral",
        conversation_type="group",
        is_team=True,
        is_public=bool(payload.is_public),
        invite_code=secrets.token_urlsafe(8),
        members_can_message=bool(payload.members_can_message),
        media_sharing=bool(payload.media_sharing),
        require_admin_approval=bool(payload.require_admin_approval),
        created_by=current_user.id,
    )
    db.add(conv)
    db.flush()

    owner = models.ConversationMember(
        conversation_id=conv.id,
        user_id=current_user.id,
        role="owner",
    )
    db.add(owner)

    for pid in set(payload.participant_ids or []):
        if pid != current_user.id:
            db.add(models.ConversationMember(conversation_id=conv.id, user_id=pid, role="member"))

    db.commit()
    db.refresh(conv)
    return _serialize_conversation_summary(conv, current_user.id, owner)


@router.post("/channels", response_model=schemas.ConversationOut, status_code=status.HTTP_201_CREATED)
def create_channel(
    payload: schemas.ChannelCreate,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """Create a broadcast channel."""
    clean_handle = _normalize_handle(payload.handle)
    if clean_handle:
        if db.query(models.Conversation).filter(func.lower(models.Conversation.handle) == clean_handle).first():
            raise HTTPException(status_code=409, detail="That channel @handle is already taken.")

    conv = models.Conversation(
        name=payload.name.strip(),
        username=f"@{clean_handle}" if clean_handle else None,
        handle=clean_handle,
        description=payload.description,
        avatar_url=payload.avatar_url,
        cover_url=payload.cover_url,
        avatar_tone=payload.avatar_tone or "blue",
        conversation_type="channel",
        is_team=True,
        is_public=bool(payload.is_public),
        invite_code=secrets.token_urlsafe(8),
        members_can_message=False,
        media_sharing=bool(payload.media_sharing),
        allow_comments=bool(payload.allow_comments),
        created_by=current_user.id,
    )
    db.add(conv)
    db.flush()

    owner = models.ConversationMember(
        conversation_id=conv.id,
        user_id=current_user.id,
        role="owner",
    )
    db.add(owner)

    for pid in set(payload.participant_ids or []):
        if pid != current_user.id:
            db.add(models.ConversationMember(conversation_id=conv.id, user_id=pid, role="subscriber"))

    db.commit()
    db.refresh(conv)
    return _serialize_conversation_summary(conv, current_user.id, owner)


@router.get("/discover", response_model=List[schemas.DiscoverCommunityOut])
def discover_communities(
    q: str = Query(default="", max_length=100),
    community_type: Optional[str] = Query(default=None, alias="type"),
    limit: int = Query(default=30, ge=1, le=60),
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """Discover public broadcast channels/groups plus private ones the user already belongs to."""
    my_community_ids = [
        row.conversation_id
        for row in db.query(models.ConversationMember.conversation_id)
        .filter(models.ConversationMember.user_id == current_user.id)
        .all()
    ]
    visibility_filter = (
        or_(
            models.Conversation.is_public.is_(True),
            models.Conversation.id.in_(my_community_ids),
        )
        if my_community_ids
        else models.Conversation.is_public.is_(True)
    )
    query = (
        db.query(models.Conversation)
        .options(selectinload(models.Conversation.members))
        .filter(
            visibility_filter,
            models.Conversation.conversation_type.in_(["group", "channel"]),
        )
    )
    if community_type in {"group", "channel"}:
        query = query.filter(models.Conversation.conversation_type == community_type)

    term = q.strip().lstrip("@")
    if term:
        like = f"%{term}%"
        query = query.filter(
            or_(
                models.Conversation.name.ilike(like),
                models.Conversation.handle.ilike(like),
                models.Conversation.description.ilike(like),
            )
        )

    items = query.order_by(models.Conversation.updated_at.desc()).limit(limit).all()
    results = []
    for c in items:
        member_ids = {m.user_id for m in c.members}
        results.append(
            schemas.DiscoverCommunityOut(
                id=c.id,
                name=c.name,
                handle=c.handle,
                description=c.description,
                avatar_url=c.avatar_url,
                avatar_tone=c.avatar_tone or "coral",
                conversation_type=c.conversation_type,
                is_public=bool(c.is_public),
                invite_code=c.invite_code,
                member_count=len(member_ids),
                is_member=current_user.id in member_ids,
                created_at=c.created_at,
            )
        )
    return results


@router.post("/{conversation_id}/invite-link", status_code=status.HTTP_200_OK)
def generate_community_invite_link(
    conversation_id: UUID,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    """
    Generate or regenerate a working invite link for a group or channel (admin only).
    The resulting link is visible to all members of the group or channel.
    """
    conv = require_team_admin(db, conversation_id, current_user)
    conv.invite_code = secrets.token_urlsafe(8)
    db.commit()
    db.refresh(conv)
    return {
        "invite_code": conv.invite_code,
        "invite_url": f"https://minichat.social/join/{conv.invite_code}",
    }


def _broadcast_community_membership(db: Session, conv: models.Conversation) -> None:
    """Broadcast updated subscriber/member count in real time to connected clients."""
    try:
        count = (
            db.query(func.count(models.ConversationMember.id))
            .filter(models.ConversationMember.conversation_id == conv.id)
            .scalar()
            or 0
        )
        payload = {
            "type": "channel_membership_updated",
            "conversation_id": str(conv.id),
            "member_count": int(count),
        }
        if conv.is_public:
            broadcast_all(payload)
        else:
            member_keys = [
                str(row.user_id)
                for row in db.query(models.ConversationMember.user_id)
                .filter(models.ConversationMember.conversation_id == conv.id)
                .all()
            ]
            if member_keys:
                schedule_targeted_broadcast(member_keys, payload)
    except Exception:
        pass


@router.post("/join/{invite_code}", response_model=schemas.ConversationOut)
def join_by_invite_code(
    invite_code: str,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """Join a group or subscribe to a channel using an invite code, invite URL, or public @handle."""
    raw = invite_code.strip()
    if "/join/" in raw:
        raw = raw.rsplit("/join/", 1)[-1].split("?", 1)[0].strip("/")
    clean = raw.lstrip("@")
    conv = (
        db.query(models.Conversation)
        .options(selectinload(models.Conversation.members).selectinload(models.ConversationMember.user))
        .filter(
            or_(
                models.Conversation.invite_code == clean,
                (models.Conversation.is_public.is_(True)) & (func.lower(models.Conversation.handle) == clean.lower()),
            )
        )
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Invite link or handle not found.")

    existing = next((m for m in conv.members if m.user_id == current_user.id), None)
    if not existing:
        role = "subscriber" if conv.conversation_type == "channel" else "member"
        existing = models.ConversationMember(
            conversation_id=conv.id,
            user_id=current_user.id,
            role=role,
        )
        db.add(existing)
        db.commit()
        db.refresh(conv)
        _broadcast_community_membership(db, conv)
    return _serialize_conversation_summary(conv, current_user.id, existing)


@router.post("/{conversation_id}/subscribe", response_model=schemas.ConversationOut)
def subscribe_or_join_community(
    conversation_id: UUID,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """Subscribe to a public channel or join a public group."""
    conv = (
        db.query(models.Conversation)
        .options(selectinload(models.Conversation.members).selectinload(models.ConversationMember.user))
        .filter(models.Conversation.id == conversation_id)
        .first()
    )
    if not conv or conv.conversation_type not in {"group", "channel"}:
        raise HTTPException(status_code=404, detail="Group or channel not found.")
    if not conv.is_public:
        raise HTTPException(status_code=403, detail="This community is private. Use an invite link to join.")

    existing = next((m for m in conv.members if m.user_id == current_user.id), None)
    if not existing:
        existing = models.ConversationMember(
            conversation_id=conv.id,
            user_id=current_user.id,
            role="subscriber" if conv.conversation_type == "channel" else "member",
        )
        db.add(existing)
        db.commit()
        db.refresh(conv)
        _broadcast_community_membership(db, conv)
    return _serialize_conversation_summary(conv, current_user.id, existing)


@router.post("/{conversation_id}/leave")
def leave_community(
    conversation_id: UUID,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    """Leave a group or unsubscribe from a channel."""
    membership = (
        db.query(models.ConversationMember)
        .filter_by(conversation_id=conversation_id, user_id=current_user.id)
        .first()
    )
    if not membership:
        raise HTTPException(status_code=404, detail="You are not a member of this conversation.")
    db.delete(membership)
    db.commit()
    conv = db.query(models.Conversation).filter_by(id=conversation_id).first()
    if conv:
        _broadcast_community_membership(db, conv)
    return {"left": True, "conversation_id": str(conversation_id)}


@router.post("/{conversation_id}/invite-link/reset")
def reset_invite_link(
    conversation_id: UUID,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    """Generate a new invite code for a group or channel (owner/admin only)."""
    conv = require_team_admin(db, conversation_id, current_user)
    conv.invite_code = secrets.token_urlsafe(8)
    db.commit()
    return {"conversation_id": str(conv.id), "invite_code": conv.invite_code}


@router.patch("/{conversation_id}/member-state")
def update_member_state(
    conversation_id: UUID,
    payload: schemas.ConversationMemberStateUpdate,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    """Pin, archive, mute, move to folder, or accept a message request."""
    member = (
        db.query(models.ConversationMember)
        .filter_by(conversation_id=conversation_id, user_id=current_user.id)
        .first()
    )
    if not member:
        raise HTTPException(status_code=404, detail="Conversation membership not found.")

    if payload.is_pinned is not None:
        member.is_pinned = payload.is_pinned
    if payload.is_archived is not None:
        member.is_archived = payload.is_archived
    if payload.is_muted is not None:
        member.is_muted = payload.is_muted
    if payload.is_request is not None:
        member.is_request = payload.is_request
    if payload.folder is not None:
        member.folder = payload.folder.strip() or None

    db.commit()
    return {
        "conversation_id": str(conversation_id),
        "is_pinned": bool(member.is_pinned),
        "is_archived": bool(member.is_archived),
        "is_muted": bool(member.is_muted),
        "is_request": bool(member.is_request),
        "folder": member.folder,
    }


@router.post("/{conversation_id}/messages/{message_id}/forward")
async def forward_message(
    conversation_id: UUID,
    message_id: UUID,
    payload: schemas.MessageForwardRequest,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    """Forward a message to one or more target conversations."""
    source_member = (
        db.query(models.ConversationMember)
        .filter_by(conversation_id=conversation_id, user_id=current_user.id)
        .first()
    )
    if not source_member:
        raise HTTPException(status_code=403, detail="Not a member of the source conversation.")

    source_msg = (
        db.query(models.Message)
        .options(selectinload(models.Message.sender))
        .filter_by(id=message_id, conversation_id=conversation_id)
        .first()
    )
    if not source_msg or source_msg.is_deleted:
        raise HTTPException(status_code=404, detail="Source message not found.")

    forwarded_name = source_msg.forwarded_from_name or (source_msg.sender.full_name if source_msg.sender else "MiniChat User")
    created_ids: list[str] = []

    for target_conv_id in payload.target_conversation_ids:
        target_member = (
            db.query(models.ConversationMember)
            .filter_by(conversation_id=target_conv_id, user_id=current_user.id)
            .first()
        )
        if not target_member:
            continue
        target_conv = db.query(models.Conversation).filter_by(id=target_conv_id).first()
        if not target_conv:
            continue
        if not target_conv.members_can_message and target_member.role not in {"owner", "admin"}:
            continue

        now_ts = utcnow()
        new_msg = models.Message(
            id=uuid.uuid4(),
            conversation_id=target_conv_id,
            sender_id=current_user.id,
            text=source_msg.text,
            media_url=source_msg.media_url,
            media_type=source_msg.media_type,
            audio_waveform=source_msg.audio_waveform,
            audio_duration=source_msg.audio_duration,
            location_data=source_msg.location_data,
            forwarded_from_id=source_msg.id,
            forwarded_from_name=forwarded_name,
            status="sent",
            created_at=now_ts,
            expires_at=(now_ts + timedelta(seconds=target_conv.disappearing_seconds)) if target_conv.disappearing_seconds else None,
        )
        db.add(new_msg)
        target_conv.updated_at = now_ts
        db.flush()
        created_ids.append(str(new_msg.id))
        await broadcast_message_state(db, target_conv_id, new_msg, current_user.id, "new_message")

    db.commit()
    return {"forwarded_count": len(created_ids), "message_ids": created_ids}


@router.post("/{conversation_id}/messages/{message_id}/poll-vote")
async def vote_in_poll(
    conversation_id: UUID,
    message_id: UUID,
    payload: schemas.PollVoteRequest,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    """Cast or toggle a vote in an in-chat poll."""
    member = (
        db.query(models.ConversationMember)
        .filter_by(conversation_id=conversation_id, user_id=current_user.id)
        .first()
    )
    if not member:
        raise HTTPException(status_code=403, detail="Not a member of this conversation.")

    msg = db.query(models.Message).filter_by(id=message_id, conversation_id=conversation_id).first()
    if not msg or not msg.poll_data:
        raise HTTPException(status_code=404, detail="Poll message not found.")

    poll = dict(msg.poll_data)
    options = [dict(opt) for opt in poll.get("options", [])]
    uid = str(current_user.id)
    allow_multiple = bool(poll.get("allow_multiple", False))
    found = False

    for opt in options:
        voters = list(opt.get("voter_ids", []))
        if str(opt.get("id")) == str(payload.option_id):
            found = True
            if uid in voters:
                voters.remove(uid)
            else:
                voters.append(uid)
            opt["voter_ids"] = voters
        elif not allow_multiple and uid in voters:
            voters.remove(uid)
            opt["voter_ids"] = voters

    if not found:
        raise HTTPException(status_code=404, detail="Poll option not found.")

    poll["options"] = options
    msg.poll_data = poll
    db.commit()
    db.refresh(msg)
    await broadcast_message_state(db, conversation_id, msg, current_user.id, "message_updated")
    return {"message_id": str(msg.id), "poll_data": msg.poll_data}


@router.get("/search")
def global_search(
    q: str = Query(min_length=1, max_length=100),
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> dict:
    """Global search across user's chats, public channels/groups, and people."""
    term = q.strip().lstrip("@")
    like = f"%{term}%"

    my_conv_ids = [
        row.conversation_id
        for row in db.query(models.ConversationMember.conversation_id).filter_by(user_id=current_user.id).all()
    ]
    my_chats = (
        db.query(models.Conversation)
        .filter(
            models.Conversation.id.in_(my_conv_ids),
            or_(
                models.Conversation.name.ilike(like),
                models.Conversation.handle.ilike(like),
                models.Conversation.username.ilike(like),
            ),
        )
        .limit(15)
        .all()
    ) if my_conv_ids else []

    public_communities = (
        db.query(models.Conversation)
        .options(selectinload(models.Conversation.members))
        .filter(
            models.Conversation.is_public.is_(True),
            models.Conversation.conversation_type.in_(["group", "channel"]),
            or_(
                models.Conversation.name.ilike(like),
                models.Conversation.handle.ilike(like),
                models.Conversation.description.ilike(like),
            ),
        )
        .limit(15)
        .all()
    )

    people = (
        db.query(models.UserAccount)
        .filter(
            models.UserAccount.id != current_user.id,
            or_(
                models.UserAccount.username.ilike(like),
                models.UserAccount.full_name.ilike(like),
            ),
        )
        .limit(15)
        .all()
    )

    return {
        "chats": [
            {
                "id": str(c.id),
                "name": c.name,
                "handle": c.handle,
                "conversation_type": c.conversation_type,
                "avatar_url": c.avatar_url,
            }
            for c in my_chats
        ],
        "communities": [
            {
                "id": str(c.id),
                "name": c.name,
                "handle": c.handle,
                "description": c.description,
                "conversation_type": c.conversation_type,
                "avatar_url": c.avatar_url,
                "invite_code": c.invite_code,
                "member_count": len(c.members),
            }
            for c in public_communities
        ],
        "people": [
            {
                "id": str(u.id),
                "full_name": u.full_name,
                "username": u.username,
                "avatar_url": u.avatar_url,
                "bio": u.bio,
                "is_online": bool(u.is_online),
            }
            for u in people
        ],
    }


OFFLINE_MONTHLY_TEXT_LIMIT = 250


def _current_month_key() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m")


def _get_or_create_offline_quota(db: Session, user_id: UUID) -> models.UserOfflineQuota:
    month_key = _current_month_key()
    quota = (
        db.query(models.UserOfflineQuota)
        .filter(
            models.UserOfflineQuota.user_id == user_id,
            models.UserOfflineQuota.month_key == month_key,
        )
        .first()
    )
    if not quota:
        quota = models.UserOfflineQuota(
            user_id=user_id,
            month_key=month_key,
            used_count=0,
            monthly_limit=OFFLINE_MONTHLY_TEXT_LIMIT,
        )
        db.add(quota)
        db.commit()
        db.refresh(quota)
    return quota


@router.get("/offline-quota", response_model=schemas.OfflineQuotaOut)
def get_offline_quota(
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """Return the user's remaining 250/month offline & emergency text message allowance."""
    quota = _get_or_create_offline_quota(db, current_user.id)
    limit = int(quota.monthly_limit or OFFLINE_MONTHLY_TEXT_LIMIT)
    used = int(quota.used_count or 0)
    return schemas.OfflineQuotaOut(
        month=quota.month_key,
        used=used,
        limit=limit,
        remaining=max(0, limit - used),
    )


@router.post("/offline-send", response_model=schemas.OfflineMessageSendOut)
async def send_offline_emergency_message(
    payload: schemas.OfflineMessageSendIn,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """
    Send a text-only message without coming online (deducts 1 from the 250/month
    offline & emergency text allowance). Does NOT update `is_online` or `last_seen_at`.
    Optionally relays via Twilio SMS when `emergency_sms=True` and recipient is offline.
    """
    clean_text = (payload.text or "").strip()
    if not clean_text:
        raise HTTPException(status_code=400, detail="Offline messages must contain text.")

    quota = _get_or_create_offline_quota(db, current_user.id)
    limit = int(quota.monthly_limit or OFFLINE_MONTHLY_TEXT_LIMIT)
    used = int(quota.used_count or 0)
    if used >= limit:
        raise HTTPException(
            status_code=429,
            detail=f"You have used all {limit} offline/emergency text messages for {quota.month_key}. Resets next month.",
        )

    conv = (
        db.query(models.Conversation)
        .options(selectinload(models.Conversation.members).selectinload(models.ConversationMember.user))
        .filter_by(id=payload.conversation_id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    member_ids = [m.user_id for m in conv.members]
    if current_user.id not in member_ids:
        raise HTTPException(status_code=403, detail="Not a member of this conversation")

    now_ts = datetime.now(timezone.utc)
    msg_id = uuid.uuid4()
    expires_at = (
        now_ts + timedelta(seconds=conv.disappearing_seconds)
        if conv.disappearing_seconds
        else None
    )
    msg = models.Message(
        id=msg_id,
        conversation_id=payload.conversation_id,
        sender_id=current_user.id,
        text=clean_text,
        status="sent",
        created_at=now_ts,
        expires_at=expires_at,
    )
    db.add(msg)
    setattr(conv, "updated_at", now_ts)
    quota.used_count = used + 1
    db.add(conv)
    db.add(quota)
    db.commit()
    db.refresh(msg)

    # Deliver in real time to recipient sockets without bringing sender online
    await broadcast_message_state(
        db=db,
        conversation_id=payload.conversation_id,
        message=msg,
        current_user_id=current_user.id,
        event_type="new_message",
        member_ids=member_ids,
    )

    sms_relayed = False
    if payload.emergency_sms:
        try:
            from .auth import _send_sms_via_twilio
            sender_label = current_user.full_name or current_user.username or "MiniChat"
            for m in conv.members:
                if m.user_id != current_user.id and m.user and m.user.phone:
                    if _send_sms_via_twilio(m.user.phone, f"[MiniChat Emergency] {sender_label}: {clean_text}"):
                        sms_relayed = True
        except Exception:
            pass

    next_used = int(quota.used_count or 0)
    return schemas.OfflineMessageSendOut(
        status="sent",
        message_id=str(msg.id),
        conversation_id=str(payload.conversation_id),
        sms_relayed=sms_relayed,
        quota=schemas.OfflineQuotaOut(
            month=quota.month_key,
            used=next_used,
            limit=limit,
            remaining=max(0, limit - next_used),
        ),
    )
