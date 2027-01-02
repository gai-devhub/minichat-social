"""
Official MiniChat Direct Message & Occasion Service.

Maintains a dedicated, read-only 1-on-1 direct message conversation between
the official `MiniChat` system account (`@minichat`) and every user:
  - `members_can_message = False` (only MiniChat can send; users cannot reply)
  - Personalized Welcome DMs using the user's `full_name`
  - Personalized Birthday DMs (`Happy Birthday, {full_name}!`)
  - Personalized Occasion DMs (New Year, Valentine's, Easter, Eid al-Fitr,
    Eid al-Adha, Halloween, Diwali, Christmas)
  - Personalized Product Update & New Feature announcements
  - Deduplicated via `system_message_deliveries` so no user receives duplicates
"""

from __future__ import annotations

import logging
import secrets
from datetime import date, datetime, timedelta, timezone
from typing import Dict, Optional, Tuple

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import auth, models

logger = logging.getLogger(__name__)

OFFICIAL_USERNAME = "minichat"
OFFICIAL_FULL_NAME = "MiniChat"
OFFICIAL_EMAIL = "official@minichat.social"
OFFICIAL_AVATAR_URL = "/uploads/official/icon.png"

OFFICIAL_MEDIA_URLS: Dict[str, str] = {
    "welcome": "/uploads/official/welcome.jpg?v=2",
    "birthday": "/uploads/official/birthday.jpg?v=2",
    "new_year": "/uploads/official/new_year.jpg?v=2",
    "valentine": "/uploads/official/valentine.jpg?v=2",
    "easter": "/uploads/official/easter.jpg?v=2",
    "eid_al_fitr": "/uploads/official/eid_al_fitr.jpg?v=2",
    "eid_al_adha": "/uploads/official/eid_al_adha.jpg?v=2",
    "halloween": "/uploads/official/halloween.jpg?v=2",
    "diwali": "/uploads/official/diwali.jpg?v=2",
    "christmas": "/uploads/official/christmas.jpg?v=2",
}

_EID_AL_FITR_DATES: Dict[int, Tuple[int, int]] = {
    2025: (3, 30),
    2026: (3, 20),
    2027: (3, 9),
    2028: (2, 26),
    2029: (2, 14),
    2030: (2, 4),
    2031: (1, 24),
    2032: (1, 14),
    2033: (1, 2),
    2034: (12, 12),
    2035: (12, 1),
}

_EID_AL_ADHA_DATES: Dict[int, Tuple[int, int]] = {
    2025: (6, 6),
    2026: (5, 27),
    2027: (5, 16),
    2028: (5, 5),
    2029: (4, 24),
    2030: (4, 13),
    2031: (4, 2),
    2032: (3, 22),
    2033: (3, 11),
    2034: (3, 1),
    2035: (2, 18),
}

_DIWALI_DATES: Dict[int, Tuple[int, int]] = {
    2025: (10, 20),
    2026: (11, 8),
    2027: (10, 29),
    2028: (10, 17),
    2029: (11, 5),
    2030: (10, 26),
    2031: (11, 14),
    2032: (11, 2),
    2033: (10, 22),
    2034: (11, 10),
    2035: (10, 30),
}


def _easter_sunday(year: int) -> date:
    a = year % 19
    b = year // 100
    c = year % 100
    d = b // 4
    e = b % 4
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i = c // 4
    k = c % 4
    l_val = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l_val) // 451
    month = (h + l_val - 7 * m + 114) // 31
    day = ((h + l_val - 7 * m + 114) % 31) + 1
    return date(year, month, day)


def detect_occasion_for_date(target: Optional[date] = None) -> Optional[str]:
    """Return the active occasion ID for `target` date, or None."""
    d = target or datetime.now(timezone.utc).date()
    y, m, day = d.year, d.month, d.day

    if m == 1 and day in (1, 2):
        return "new_year"
    if m == 2 and day == 14:
        return "valentine"
    if d == _easter_sunday(y):
        return "easter"
    if _EID_AL_FITR_DATES.get(y) == (m, day):
        return "eid_al_fitr"
    if _EID_AL_ADHA_DATES.get(y) == (m, day):
        return "eid_al_adha"
    if m == 10 and day == 31:
        return "halloween"
    if _DIWALI_DATES.get(y) == (m, day):
        return "diwali"
    if m == 12 and day == 25:
        return "christmas"
    return None


def _display_name(user: models.UserAccount) -> str:
    name = (user.full_name or "").strip()
    return name if name else (user.username or "there")


def build_welcome_message(user: models.UserAccount) -> str:
    name = _display_name(user)
    return (
        f"Welcome to MiniChat, {name}! 🎉✨\n\n"
        "We're so happy you're here — chat safely, share Stories & Reels, and call the people you love.\n\n"
        "Drop a ❤️ below to celebrate day one with us!"
    )


def build_birthday_message(user: models.UserAccount) -> str:
    name = _display_name(user)
    return (
        f"Happy Birthday, {name}! 🎂🎈\n\n"
        "Wishing you a joyful day filled with laughter, love, and unforgettable moments all year long.\n\n"
        "Share a Birthday Story & tap 🎂 to celebrate!"
    )


def build_occasion_message(occasion_id: str, user: models.UserAccount, year: int) -> Optional[str]:
    name = _display_name(user)
    templates = {
        "new_year": (
            f"Happy New Year, {name}! 🎆🥂\n\n"
            f"Cheers to {year}! May this fresh chapter bring big wins, cozy laughs, and endless memories with your favorite people.\n\n"
            "Tap 🎆 to toast with us!"
        ),
        "valentine": (
            f"Happy Valentine's Day, {name}! 💝🌹\n\n"
            "Celebrating love, friendship, and the people who make every day brighter — including you!\n\n"
            "Send someone a sweet voice note & tap 💝!"
        ),
        "easter": (
            f"Happy Easter, {name}! 🌸🐣\n\n"
            "Wishing you a bright, peaceful spring day full of warmth, sweet treats, and happy moments with loved ones.\n\n"
            "Tap 🌸 to celebrate with us!"
        ),
        "eid_al_fitr": (
            f"Eid Mubarak, {name}! 🌙✨\n\n"
            "Wishing you and your loved ones peace, joy, sweet treats, and abundant blessings on this joyful Eid al-Fitr.\n\n"
            "Tap 🌙 to share the blessings!"
        ),
        "eid_al_adha": (
            f"Eid Mubarak, {name}! 🌙💛\n\n"
            "Sending warmest wishes of peace, kindness, and endless blessings to you and your family on Eid al-Adha.\n\n"
            "Call someone you love & tap 🌙!"
        ),
        "halloween": (
            f"Happy Halloween, {name}! 🎃👻\n\n"
            "Spooky season is here! Hope your night is packed with thrills, sweet treats, and big laughs.\n\n"
            "Post your costume on Stories & tap 🎃!"
        ),
        "diwali": (
            f"Happy Diwali, {name}! 🪔✨\n\n"
            "May the Festival of Lights fill your home with radiant joy, warmth, and prosperity all year round.\n\n"
            "Share your Diwali glow & tap 🪔!"
        ),
        "christmas": (
            f"Merry Christmas, {name}! 🎄❤️\n\n"
            "Wishing you a cozy, magical holiday wrapped in laughter, warm hugs, and precious memories with loved ones.\n\n"
            "Tap 🎄 to spread the cheer!"
        ),
    }
    return templates.get(occasion_id)


def is_user_birthday(user: models.UserAccount, target: Optional[date] = None) -> bool:
    raw = (getattr(user, "birthday", None) or "").strip()
    if not raw:
        return False
    d = target or datetime.now(timezone.utc).date()
    try:
        parts = raw.split("-")
        if len(parts) == 3:
            b_month, b_day = int(parts[1]), int(parts[2])
        elif len(parts) == 2:
            b_month, b_day = int(parts[0]), int(parts[1])
        else:
            return False
        # Celebrate Feb 29 birthdays on Feb 28 in non-leap years
        if b_month == 2 and b_day == 29 and d.month == 2 and d.day == 28:
            is_leap = (d.year % 4 == 0 and d.year % 100 != 0) or (d.year % 400 == 0)
            if not is_leap:
                return True
        return d.month == b_month and d.day == b_day
    except Exception:
        return False


def ensure_minichat_system_account(db: Session) -> models.UserAccount:
    """Return the official @minichat system user, creating it if needed."""
    sys_user = (
        db.query(models.UserAccount)
        .filter(func.lower(models.UserAccount.username) == OFFICIAL_USERNAME)
        .first()
    )
    if sys_user:
        if sys_user.avatar_url != OFFICIAL_AVATAR_URL:
            sys_user.avatar_url = OFFICIAL_AVATAR_URL
            db.commit()
            db.refresh(sys_user)
        return sys_user

    sys_user = models.UserAccount(
        full_name=OFFICIAL_FULL_NAME,
        username=OFFICIAL_USERNAME,
        email=OFFICIAL_EMAIL,
        password_hash=auth.get_password_hash(secrets.token_urlsafe(32)),
        avatar_url=OFFICIAL_AVATAR_URL,
        bio="Official MiniChat account",
        availability_status="Official",
        is_online=True,
    )
    db.add(sys_user)
    try:
        db.commit()
        db.refresh(sys_user)
        return sys_user
    except IntegrityError:
        db.rollback()
        existing = (
            db.query(models.UserAccount)
            .filter(func.lower(models.UserAccount.username) == OFFICIAL_USERNAME)
            .first()
        )
        if existing:
            return existing
        raise


def get_or_create_official_dm(
    db: Session,
    user: models.UserAccount,
    system_user: Optional[models.UserAccount] = None,
) -> models.Conversation:
    """
    Find or create the read-only 1-on-1 direct message thread between
    the official MiniChat account (`owner`) and `user` (`member`).
    """
    sys_user = system_user or ensure_minichat_system_account(db)

    sys_conv_ids = [
        row[0]
        for row in db.query(models.ConversationMember.conversation_id)
        .filter(models.ConversationMember.user_id == sys_user.id)
        .all()
    ]
    if sys_conv_ids:
        existing = (
            db.query(models.Conversation)
            .join(models.ConversationMember, models.Conversation.id == models.ConversationMember.conversation_id)
            .filter(
                models.Conversation.id.in_(sys_conv_ids),
                models.Conversation.conversation_type == "direct",
                models.ConversationMember.user_id == user.id,
            )
            .first()
        )
        if existing:
            changed = False
            if existing.members_can_message:
                existing.members_can_message = False
                changed = True
            if existing.avatar_url != OFFICIAL_AVATAR_URL:
                existing.avatar_url = OFFICIAL_AVATAR_URL
                changed = True
            if changed:
                db.commit()
            return existing

    conv = models.Conversation(
        name=OFFICIAL_FULL_NAME,
        username=OFFICIAL_USERNAME,
        avatar_url=OFFICIAL_AVATAR_URL,
        conversation_type="direct",
        is_team=False,
        is_public=False,
        members_can_message=False,
        media_sharing=False,
        allow_comments=False,
        avatar_tone="coral",
        created_by=sys_user.id,
        description="Official messages from MiniChat. Only MiniChat can send messages here.",
    )
    db.add(conv)
    db.flush()

    db.add(
        models.ConversationMember(
            conversation_id=conv.id,
            user_id=sys_user.id,
            role="owner",
            is_muted=False,
            is_pinned=False,
        )
    )
    db.add(
        models.ConversationMember(
            conversation_id=conv.id,
            user_id=user.id,
            role="member",
            is_muted=False,
            is_pinned=False,
            unread_count=0,
        )
    )
    db.commit()
    db.refresh(conv)
    return conv


def send_official_dm(
    db: Session,
    user: models.UserAccount,
    text: str,
    delivery_key: str,
    system_user: Optional[models.UserAccount] = None,
    broadcast_ws: bool = True,
    media_url: Optional[str] = None,
    media_type: Optional[str] = None,
    created_at_override: Optional[datetime] = None,
) -> Optional[models.Message]:
    """
    Send a one-way official DM from MiniChat to `user`, deduplicated by `delivery_key`.
    Returns the created Message, or None if already delivered.
    """
    if not user or (user.username or "").lower() == OFFICIAL_USERNAME:
        return None

    already_sent = (
        db.query(models.SystemMessageDelivery)
        .filter_by(user_id=user.id, delivery_key=delivery_key)
        .first()
    )
    if already_sent:
        return None

    sys_user = system_user or ensure_minichat_system_account(db)
    conv = get_or_create_official_dm(db, user, system_user=sys_user)

    now = created_at_override or datetime.now(timezone.utc)
    msg = models.Message(
        conversation_id=conv.id,
        sender_id=sys_user.id,
        text=text,
        media_url=media_url,
        media_type=media_type or ("image" if media_url else None),
        status="sent",
        created_at=now,
    )
    db.add(msg)
    conv.updated_at = now

    member = (
        db.query(models.ConversationMember)
        .filter_by(conversation_id=conv.id, user_id=user.id)
        .first()
    )
    if member:
        member.unread_count = (member.unread_count or 0) + 1

    db.add(
        models.SystemMessageDelivery(
            user_id=user.id,
            delivery_key=delivery_key,
            delivered_at=now,
        )
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return None
    db.refresh(msg)

    if broadcast_ws:
        try:
            from .ws_manager import schedule_targeted_broadcast

            schedule_targeted_broadcast(
                [str(user.id), (user.username or "").lower()],
                {
                    "type": "new_message",
                    "conversation_id": str(conv.id),
                    "message": {
                        "id": str(msg.id),
                        "conversation_id": str(conv.id),
                        "sender_id": str(sys_user.id),
                        "sender_name": sys_user.full_name,
                        "sender_username": sys_user.username,
                        "text": msg.text,
                        "media_url": msg.media_url,
                        "media_type": msg.media_type,
                        "status": msg.status,
                        "created_at": msg.created_at.isoformat() if msg.created_at else now.isoformat(),
                    },
                },
            )
        except Exception as ws_err:
            logger.debug(f"Official DM WS broadcast skipped: {ws_err}")

    return msg


def send_welcome_dm(db: Session, user: models.UserAccount) -> Optional[models.Message]:
    """Send the personalized Welcome DM with festive banner image (deduplicated)."""
    return send_official_dm(
        db=db,
        user=user,
        text=build_welcome_message(user),
        delivery_key="welcome:v1",
        media_url=OFFICIAL_MEDIA_URLS["welcome"],
        media_type="image",
    )


def run_scheduled_official_messages(db: Session, target_date: Optional[date] = None) -> Dict[str, int]:
    """
    Deliver any due Welcome, Occasion, or Birthday official DMs to all non-system users.
    Safe to run repeatedly — each message is deduplicated per (user_id, delivery_key).
    """
    today = target_date or datetime.now(timezone.utc).date()
    sys_user = ensure_minichat_system_account(db)
    occasion_id = detect_occasion_for_date(today)

    users = (
        db.query(models.UserAccount)
        .filter(func.lower(models.UserAccount.username) != OFFICIAL_USERNAME)
        .all()
    )

    base_now = datetime.now(timezone.utc)
    stats = {"welcome": 0, "occasion": 0, "birthday": 0}
    for user in users:
        if send_official_dm(
            db,
            user,
            build_welcome_message(user),
            "welcome:v1",
            system_user=sys_user,
            media_url=OFFICIAL_MEDIA_URLS["welcome"],
            media_type="image",
            created_at_override=base_now - timedelta(minutes=10),
        ):
            stats["welcome"] += 1

        if occasion_id:
            occ_text = build_occasion_message(occasion_id, user, today.year)
            if occ_text and send_official_dm(
                db,
                user,
                occ_text,
                f"occasion:{today.year}:{occasion_id}",
                system_user=sys_user,
                media_url=OFFICIAL_MEDIA_URLS.get(occasion_id),
                media_type="image" if OFFICIAL_MEDIA_URLS.get(occasion_id) else None,
                created_at_override=base_now - timedelta(minutes=3),
            ):
                stats["occasion"] += 1

        if is_user_birthday(user, today):
            if send_official_dm(
                db,
                user,
                build_birthday_message(user),
                f"birthday:{today.year}",
                system_user=sys_user,
                media_url=OFFICIAL_MEDIA_URLS["birthday"],
                media_type="image",
                created_at_override=base_now,
            ):
                stats["birthday"] += 1

    return stats


def broadcast_official_update(
    db: Session,
    update_key: str,
    title: str,
    body: str,
) -> int:
    """
    Broadcast a personalized feature or product update DM from MiniChat to all users.
    Supports `{full_name}` placeholder inside `title` or `body`.
    """
    sys_user = ensure_minichat_system_account(db)
    users = (
        db.query(models.UserAccount)
        .filter(func.lower(models.UserAccount.username) != OFFICIAL_USERNAME)
        .all()
    )

    sent = 0
    clean_key = f"update:{update_key.strip()}"
    for user in users:
        name = _display_name(user)
        rendered_title = title.replace("{full_name}", name).strip()
        rendered_body = body.replace("{full_name}", name).strip()
        full_text = f"{rendered_title}\n\n{rendered_body}" if rendered_title else rendered_body
        if send_official_dm(db, user, full_text, clean_key, system_user=sys_user):
            sent += 1
    return sent
