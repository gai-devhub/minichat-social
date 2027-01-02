from datetime import datetime, timezone
from typing import Any, List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import auth, db as database, models, schemas

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


def utcnow():
    return datetime.now(timezone.utc)


def get_initials(name: Optional[str]) -> str:
    if not name:
        return "U"
    parts = name.strip().split()
    if len(parts) >= 2:
        return f"{parts[0][0]}{parts[1][0]}".upper()
    return name[:2].upper()


@router.get("", response_model=List[schemas.NotificationOut])
def get_notifications(
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """
    Get all notifications for the current authenticated user from PostgreSQL.
    Enforces that automated welcome notifications only exist once,
    and chat messages from the same sender/chat are collapsed to the latest message.
    """
    automated_defs = [
        {
            "title": "Welcome to MiniChat",
            "body": "Add friends by @username or QR code, create groups, and follow public channels.",
            "type": "system",
            "action_route": "/(tabs)/messages",
            "icon_name": "chatbubble-ellipses",
            "icon_bg": "rgba(45, 212, 191, 0.18)",
            "icon_color": "#2DD4BF",
        },
        {
            "title": "Privacy & Encryption Ready",
            "body": "Your encrypted message storage and session security controls are active.",
            "type": "system",
            "action_route": "/settings",
            "icon_name": "shield-checkmark",
            "icon_bg": "rgba(168, 85, 247, 0.18)",
            "icon_color": "#A855F7",
        },
    ]

    all_notifs = (
        db.query(models.Notification)
        .filter(models.Notification.user_id == current_user.id)
        .order_by(models.Notification.created_at.desc())
        .all()
    )

    # Seed the 3 automated notifications if user has none
    if not all_notifs:
        for a_def in automated_defs:
            existing = db.query(models.Notification).filter(
                models.Notification.user_id == current_user.id,
                models.Notification.title == a_def["title"],
                models.Notification.type == a_def["type"],
            ).first()
            if not existing:
                db.add(models.Notification(user_id=current_user.id, **a_def, is_read=False))
        db.commit()
        all_notifs = (
            db.query(models.Notification)
            .filter(models.Notification.user_id == current_user.id)
            .order_by(models.Notification.created_at.desc())
            .all()
        )

    # Deduplicate:
    # 1. Chat messages from the same conversation/sender keep only the LATEST message
    # 2. Automated notifications (welcome, Sarah Chen, E2EE) keep only 1 of each (the 3 standard seeds)
    seen_messages = set()
    seen_automated = set()
    to_delete = []
    collapsed_notifs = []

    for n in all_notifs:
        if n.type == "message" and n.action_route and n.action_route.startswith("/chat/"):
            key = n.action_route
            if key in seen_messages:
                to_delete.append(n)
            else:
                seen_messages.add(key)
                collapsed_notifs.append(n)
        elif n.title in ["Welcome to MiniChat", "Privacy & Encryption Ready"] or n.title.startswith("Welcome to "):
            auto_key = "welcome" if "Welcome to" in n.title else "e2ee"
            if auto_key in seen_automated:
                to_delete.append(n)
            else:
                seen_automated.add(auto_key)
                collapsed_notifs.append(n)
        else:
            if n.type == "message":
                key = n.action_route or (str(n.sender_id) if n.sender_id else n.title)
                if key in seen_messages:
                    to_delete.append(n)
                else:
                    seen_messages.add(key)
                    collapsed_notifs.append(n)
            else:
                key = (n.title, n.type)
                if key in seen_automated:
                    to_delete.append(n)
                else:
                    seen_automated.add(key)
                    collapsed_notifs.append(n)

    if to_delete:
        for d in to_delete:
            db.delete(d)
        db.commit()

    # Format result with sender info if present
    results = []
    for n in collapsed_notifs:
        sender_name = None
        sender_initials = None
        sender_avatar_url = None
        if n.sender:
            sender_name = n.sender.full_name
            sender_initials = get_initials(n.sender.full_name)
            sender_avatar_url = n.sender.avatar_url

        results.append(
            schemas.NotificationOut(
                id=n.id,
                user_id=n.user_id,
                sender_id=n.sender_id,
                title=n.title,
                body=n.body,
                type=n.type,
                action_route=n.action_route,
                icon_name=n.icon_name or "chatbubble-ellipses",
                icon_bg=n.icon_bg or "rgba(255, 107, 85, 0.18)",
                icon_color=n.icon_color or "#FF6B55",
                is_read=n.is_read,
                created_at=n.created_at,
                sender_name=sender_name,
                sender_initials=sender_initials,
                sender_avatar_url=sender_avatar_url,
            )
        )
    return results


@router.post("", response_model=schemas.NotificationOut, status_code=status.HTTP_201_CREATED)
def create_notification(
    notif_in: schemas.NotificationCreate,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """
    Create a new notification in PostgreSQL for a target user or current user.
    """
    target_user_id = notif_in.user_id or current_user.id
    if (notif_in.type or "message") == "message" and notif_in.action_route:
        existing_notif = (
            db.query(models.Notification)
            .filter(
                models.Notification.user_id == target_user_id,
                models.Notification.type == "message",
                models.Notification.action_route == notif_in.action_route,
            )
            .first()
        )
        if existing_notif:
            existing_notif.title = notif_in.title
            existing_notif.body = notif_in.body
            existing_notif.is_read = notif_in.is_read or False
            existing_notif.created_at = utcnow()
            db.commit()
            db.refresh(existing_notif)
            sender_name = existing_notif.sender.full_name if existing_notif.sender else None
            sender_initials = get_initials(sender_name) if sender_name else None
            return schemas.NotificationOut(
                id=existing_notif.id,
                user_id=existing_notif.user_id,
                sender_id=existing_notif.sender_id,
                title=existing_notif.title,
                body=existing_notif.body,
                type=existing_notif.type,
                action_route=existing_notif.action_route,
                icon_name=existing_notif.icon_name or "chatbubble-ellipses",
                icon_bg=existing_notif.icon_bg or "rgba(255, 107, 85, 0.18)",
                icon_color=existing_notif.icon_color or "#FF6B55",
                is_read=existing_notif.is_read,
                created_at=existing_notif.created_at,
                sender_name=sender_name,
                sender_initials=sender_initials,
            )

    notif = models.Notification(
        user_id=target_user_id,
        sender_id=notif_in.sender_id or current_user.id,
        title=notif_in.title,
        body=notif_in.body,
        type=notif_in.type or "message",
        action_route=notif_in.action_route,
        icon_name=notif_in.icon_name or "chatbubble-ellipses",
        icon_bg=notif_in.icon_bg or "rgba(255, 107, 85, 0.18)",
        icon_color=notif_in.icon_color or "#FF6B55",
        is_read=notif_in.is_read or False,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)

    return schemas.NotificationOut(
        id=notif.id,
        user_id=notif.user_id,
        sender_id=notif.sender_id,
        title=notif.title,
        body=notif.body,
        type=notif.type,
        action_route=notif.action_route,
        icon_name=notif.icon_name,
        icon_bg=notif.icon_bg,
        icon_color=notif.icon_color,
        is_read=notif.is_read,
        created_at=notif.created_at,
        sender_name=current_user.full_name if notif.sender_id == current_user.id else None,
        sender_initials=get_initials(current_user.full_name) if notif.sender_id == current_user.id else None,
    )


@router.patch("/{notification_id}/read", response_model=schemas.NotificationOut)
def mark_notification_read(
    notification_id: UUID,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """
    Mark a specific notification as read.
    """
    notif = (
        db.query(models.Notification)
        .filter(
            models.Notification.id == notification_id,
            models.Notification.user_id == current_user.id,
        )
        .first()
    )
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")

    notif.is_read = True
    db.add(notif)
    db.commit()
    db.refresh(notif)

    return schemas.NotificationOut(
        id=notif.id,
        user_id=notif.user_id,
        sender_id=notif.sender_id,
        title=notif.title,
        body=notif.body,
        type=notif.type,
        action_route=notif.action_route,
        icon_name=notif.icon_name,
        icon_bg=notif.icon_bg,
        icon_color=notif.icon_color,
        is_read=notif.is_read,
        created_at=notif.created_at,
    )


@router.post("/mark-all-read", status_code=status.HTTP_200_OK)
def mark_all_notifications_read(
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """
    Mark all notifications for the current user as read.
    """
    db.query(models.Notification).filter(
        models.Notification.user_id == current_user.id,
        models.Notification.is_read.is_(False),
    ).update({models.Notification.is_read: True})
    db.commit()
    return {"status": "success", "message": "All notifications marked as read"}


@router.delete("/clear-read", status_code=status.HTTP_200_OK)
def clear_all_read_notifications(
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """
    Delete all notifications that have already been read.
    """
    deleted_count = (
        db.query(models.Notification)
        .filter(
            models.Notification.user_id == current_user.id,
            models.Notification.is_read.is_(True),
        )
        .delete()
    )
    db.commit()
    return {"status": "success", "deleted_count": deleted_count}


@router.delete("/{notification_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_notification(
    notification_id: UUID,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> None:
    """
    Delete a specific notification for the current user.
    """
    notif = (
        db.query(models.Notification)
        .filter(
            models.Notification.id == notification_id,
            models.Notification.user_id == current_user.id,
        )
        .first()
    )
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")

    db.delete(notif)
    db.commit()
