import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload

from .. import auth, db as database, models, recommendation, schemas, storage
from ..ws_manager import schedule_targeted_broadcast

router = APIRouter(prefix="/api/status", tags=["Status Stories"])


def _get_story_audience_keys(
    db: Session,
    owner_user_id: UUID,
    extra_user_id: Optional[UUID] = None,
) -> List[str]:
    """Return user_id keys of the story owner + their conversation peers for targeted WS fan-out."""
    keys = {str(owner_user_id)}
    if extra_user_id:
        keys.add(str(extra_user_id))
    try:
        conv_ids = [
            row.conversation_id
            for row in db.query(models.ConversationMember.conversation_id)
            .filter(models.ConversationMember.user_id == owner_user_id)
            .all()
        ]
        if conv_ids:
            peer_ids = (
                db.query(models.ConversationMember.user_id)
                .filter(models.ConversationMember.conversation_id.in_(conv_ids))
                .distinct()
                .all()
            )
            for row in peer_ids:
                keys.add(str(row.user_id))
    except Exception:
        pass
    return list(keys)

# In-memory user status settings cache (defaults fallback)
USER_STATUS_SETTINGS_CACHE: Dict[str, Dict[str, Any]] = {}
_LAST_EXPIRED_STATUS_CLEANUP: float = 0.0


def utcnow():
    return datetime.now(timezone.utc)


def format_relative_time(dt: Optional[datetime]) -> str:
    if not dt:
        return "Just now"
    now = datetime.now(timezone.utc)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    diff = now - dt
    total_seconds = int(diff.total_seconds())

    if total_seconds < 60:
        return "Just now"
    minutes = total_seconds // 60
    if minutes < 60:
        return f"{minutes}m ago"
    hours = minutes // 60
    if hours < 24:
        return f"{hours}h ago"
    days = hours // 24
    if days == 1:
        return "Yesterday"
    if days < 7:
        return f"{days}d ago"
    return dt.strftime("%b %d")


def format_timestamp(dt: Optional[datetime]) -> str:
    if not dt:
        return "Today, 10:00 AM"
    return dt.strftime("%b %d, %I:%M %p")


@router.get("", response_model=List[schemas.StatusStoryOut])
def get_statuses(
    q: Optional[str] = None,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """
    Get all active status stories from PostgreSQL (cleaning up and excluding expired ones), with optional search query.
    """
    # Clean up expired status stories and their S3 files (throttled to once every 60s)
    global _LAST_EXPIRED_STATUS_CLEANUP
    now_mono = time.monotonic()
    if now_mono - _LAST_EXPIRED_STATUS_CLEANUP >= 60.0:
        _LAST_EXPIRED_STATUS_CLEANUP = now_mono
        try:
            storage.cleanup_expired_statuses(db)
        except Exception as e:
            print(f"Error cleaning up expired status stories: {e}")

    now = datetime.now(timezone.utc)
    base_query = (
        db.query(models.StatusStory)
        .options(
            selectinload(models.StatusStory.user),
            selectinload(models.StatusStory.views).selectinload(models.StatusView.viewer),
            selectinload(models.StatusStory.likes).selectinload(models.StatusLike.user),
            selectinload(models.StatusStory.comments).selectinload(models.StatusComment.user),
        )
        .outerjoin(models.UserAccount)
        .filter((models.StatusStory.expires_at.is_(None)) | (models.StatusStory.expires_at > now))
    )

    if q and q.strip():
        search_term = f"%{q.strip()}%"
        from sqlalchemy import or_
        base_query = base_query.filter(
            or_(
                models.StatusStory.text.ilike(search_term),
                models.StatusStory.audio_title.ilike(search_term),
                models.UserAccount.full_name.ilike(search_term),
                models.UserAccount.username.ilike(search_term),
            )
        )

    stories = base_query.order_by(models.StatusStory.created_at.desc()).limit(120).all()

    # Batch-load viewer receipt settings & author story privacy/comment settings in a single query
    all_viewer_ids = {view.viewer_id for story in stories for view in story.views}
    all_author_ids = {story.user_id for story in stories}
    all_setting_user_ids = all_viewer_ids | all_author_ids | {current_user.id}
    receipt_settings: Dict[str, bool] = {}
    allow_comments_settings: Dict[str, bool] = {}
    author_privacy_map: Dict[str, Dict[str, Any]] = {}
    my_muted_ids: set[str] = set()
    if all_setting_user_ids:
        for row in (
            db.query(models.UserStatusSetting)
            .filter(models.UserStatusSetting.user_id.in_(all_setting_user_ids))
            .all()
        ):
            uid_str = str(row.user_id)
            receipt_settings[uid_str] = bool(row.read_receipts_enabled)
            allow_comments_settings[uid_str] = True if row.allow_comments is None else bool(row.allow_comments)
            author_privacy_map[uid_str] = {
                "privacy_audience": row.privacy_audience or "My Contacts",
                "excluded_contact_ids": set(row.excluded_contact_ids or []),
                "included_contact_ids": set(row.included_contact_ids or []),
            }
            if row.user_id == current_user.id:
                my_muted_ids = set(row.muted_user_ids or [])

    # Build author -> contact user IDs set for contact-based privacy enforcement
    author_contact_ids: Dict[str, set[str]] = {}
    non_self_authors = [uid for uid in all_author_ids if uid != current_user.id]
    if non_self_authors:
        for owner_id, contact_uid in (
            db.query(models.Contact.user_id, models.Contact.contact_user_id)
            .filter(models.Contact.user_id.in_(non_self_authors))
            .all()
        ):
            author_contact_ids.setdefault(str(owner_id), set()).add(str(contact_uid))

    current_uid_str = str(current_user.id)
    results: List[schemas.StatusStoryOut] = []
    for s in stories:
        # Check if current user viewed or liked
        is_my_story = (s.user_id == current_user.id)
        if not is_my_story:
            author_uid_str = str(s.user_id)
            # Respect viewer's muted story contacts
            if author_uid_str in my_muted_ids:
                continue
            # Respect author's story privacy audience
            priv = author_privacy_map.get(author_uid_str)
            if priv:
                audience = priv["privacy_audience"]
                excluded = priv["excluded_contact_ids"]
                included = priv["included_contact_ids"]
                if audience in ("My Contacts Except...", "except"):
                    if current_uid_str in excluded:
                        continue
                elif audience in ("Only Share With...", "selected"):
                    if current_uid_str not in included:
                        continue
                elif audience in ("My Contacts", "contacts"):
                    contacts_of_author = author_contact_ids.get(author_uid_str)
                    if contacts_of_author is not None and len(contacts_of_author) > 0 and current_uid_str not in contacts_of_author:
                        continue
        user_viewed = any(v.viewer_id == current_user.id for v in s.views)
        user_liked = any(like.user_id == current_user.id for like in s.likes)

        # Map comments
        comments_list: List[schemas.StatusCommentOut] = []
        for c in s.comments:
            c_author = c.user.full_name if c.user else "User"
            c_avatar = c.user.avatar_url if c.user else None
            c_reply_dict = None
            if c.reply_to_author:
                c_reply_dict = {
                    "author": c.reply_to_author,
                    "text": c.reply_to_text or "",
                }
            comments_list.append(
                schemas.StatusCommentOut(
                    id=str(c.id),
                    author="You" if (c.user_id == current_user.id) else c_author,
                    avatar=c_avatar,
                    text=c.text,
                    time=format_relative_time(c.created_at),
                    created_at=c.created_at,
                    reply_to=c_reply_dict,
                )
            )

        # Map only viewers who allow their view receipts to be shared.
        viewers_list: List[schemas.StatusViewerOut] = []
        visible_views = [
            view for view in s.views
            if receipt_settings.get(str(view.viewer_id), True)
        ]
        for v in visible_views:
            v_name = v.viewer.full_name if v.viewer else "User"
            v_avatar = v.viewer.avatar_url if v.viewer else None
            viewers_list.append(
                schemas.StatusViewerOut(
                    id=str(v.viewer_id),
                    name="You" if (v.viewer_id == current_user.id) else v_name,
                    avatar=v_avatar,
                    time=format_relative_time(v.viewed_at),
                )
            )

        # Map likers
        likers_list: List[schemas.StatusLikerOut] = []
        for status_like in s.likes:
            like_name = status_like.user.full_name if status_like.user else "User"
            like_avatar = status_like.user.avatar_url if status_like.user else None
            likers_list.append(
                schemas.StatusLikerOut(
                    id=str(status_like.user_id),
                    name="You" if (status_like.user_id == current_user.id) else like_name,
                    avatar=like_avatar,
                    time=format_relative_time(status_like.created_at),
                )
            )

        # Author details and comments preference
        author_name = "You" if is_my_story else (s.user.full_name if s.user else "User")
        author_avatar = current_user.avatar_url if is_my_story else (s.user.avatar_url if s.user else None)
        user_id_label = "you" if is_my_story else str(s.user_id)
        author_allow_comments = allow_comments_settings.get(str(s.user_id), True)

        results.append(
            schemas.StatusStoryOut(
                id=str(s.id),
                user_id=user_id_label,
                user_name=author_name,
                user_avatar=author_avatar,
                time_ago=format_relative_time(s.created_at),
                timestamp=format_timestamp(s.created_at),
                text=s.text,
                image_url=s.image_url,
                video_url=s.video_url,
                audio_url=s.audio_url,
                audio_title=s.audio_title,
                audio_duration=s.audio_duration,
                media_type=s.media_type or "text",
                bg_color=s.bg_color or "#1E293B",
                font_family=s.font_family or "Inter_600SemiBold",
                tags=list(s.tags or []),
                stickers=list(s.stickers or []),
                reactions=dict(s.reactions or {}),
                viewed=user_viewed or is_my_story,
                # The join table is the source of truth; the cached counter can
                # drift after retries or older clients toggle reactions.
                likes_count=len(s.likes),
                is_liked=user_liked,
                views_count=len(visible_views),
                comments=comments_list,
                viewers=viewers_list,
                likers=likers_list,
                allow_comments=author_allow_comments,
                created_at=s.created_at,
            )
        )

    return results


def get_user_status_settings_db(db: Session, user_id: UUID) -> models.UserStatusSetting:
    setting = db.query(models.UserStatusSetting).filter_by(user_id=user_id).first()
    if not setting:
        setting = models.UserStatusSetting(
            user_id=user_id,
            default_duration_hours=24,
            privacy_audience="My Contacts",
            read_receipts_enabled=True,
            allow_comments=True,
            allow_quick_reactions=True,
            allow_forwarding=True,
            media_quality="HD Quality",
            auto_download_media="Wi-Fi & Cellular",
            auto_save_to_gallery=False,
            auto_clean_expired_cache=True,
            share_to_facebook=False,
            share_to_instagram=False,
            muted_user_ids=[],
            excluded_contact_ids=[],
            included_contact_ids=[],
        )
        db.add(setting)
        db.commit()
        db.refresh(setting)
    return setting


@router.get("/settings", response_model=schemas.StatusSettingsSchema)
def get_status_settings(
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """
    Get status settings preferences for the current authenticated user from PostgreSQL database.
    """
    setting = get_user_status_settings_db(db, current_user.id)
    return schemas.StatusSettingsSchema(
        default_duration_hours=setting.default_duration_hours,
        privacy_audience=setting.privacy_audience,
        read_receipts_enabled=setting.read_receipts_enabled,
        allow_comments=setting.allow_comments,
        allow_quick_reactions=setting.allow_quick_reactions,
        allow_forwarding=setting.allow_forwarding,
        media_quality=setting.media_quality,
        auto_download_media=setting.auto_download_media,
        auto_save_to_gallery=setting.auto_save_to_gallery,
        auto_clean_expired_cache=setting.auto_clean_expired_cache,
        share_to_facebook=setting.share_to_facebook,
        share_to_instagram=setting.share_to_instagram,
        muted_user_ids=setting.muted_user_ids or [],
        excluded_contact_ids=setting.excluded_contact_ids or [],
        included_contact_ids=setting.included_contact_ids or [],
    )


@router.put("/settings", response_model=schemas.StatusSettingsSchema)
def update_status_settings(
    settings_in: schemas.StatusSettingsSchema,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """
    Update status settings preferences for the current authenticated user in PostgreSQL database.
    """
    setting = get_user_status_settings_db(db, current_user.id)
    setattr(setting, "default_duration_hours", settings_in.default_duration_hours)
    setattr(setting, "privacy_audience", settings_in.privacy_audience)
    setattr(setting, "read_receipts_enabled", settings_in.read_receipts_enabled)
    setattr(setting, "allow_comments", settings_in.allow_comments)
    setattr(setting, "allow_quick_reactions", settings_in.allow_quick_reactions)
    setattr(setting, "allow_forwarding", settings_in.allow_forwarding)
    setattr(setting, "media_quality", settings_in.media_quality)
    setattr(setting, "auto_download_media", settings_in.auto_download_media)
    setattr(setting, "auto_save_to_gallery", settings_in.auto_save_to_gallery)
    setattr(setting, "auto_clean_expired_cache", settings_in.auto_clean_expired_cache)
    setattr(setting, "share_to_facebook", settings_in.share_to_facebook)
    setattr(setting, "share_to_instagram", settings_in.share_to_instagram)
    setattr(setting, "muted_user_ids", settings_in.muted_user_ids)
    setattr(setting, "excluded_contact_ids", settings_in.excluded_contact_ids)
    setattr(setting, "included_contact_ids", settings_in.included_contact_ids)
    setattr(setting, "updated_at", datetime.now(timezone.utc))

    db.add(setting)
    db.commit()
    db.refresh(setting)

    return schemas.StatusSettingsSchema(
        default_duration_hours=setting.default_duration_hours,
        privacy_audience=setting.privacy_audience,
        read_receipts_enabled=setting.read_receipts_enabled,
        allow_comments=setting.allow_comments,
        allow_quick_reactions=setting.allow_quick_reactions,
        allow_forwarding=setting.allow_forwarding,
        media_quality=setting.media_quality,
        auto_download_media=setting.auto_download_media,
        auto_save_to_gallery=setting.auto_save_to_gallery,
        auto_clean_expired_cache=setting.auto_clean_expired_cache,
        share_to_facebook=setting.share_to_facebook,
        share_to_instagram=setting.share_to_instagram,
        muted_user_ids=setting.muted_user_ids or [],
        excluded_contact_ids=setting.excluded_contact_ids or [],
        included_contact_ids=setting.included_contact_ids or [],
    )


@router.post("", response_model=schemas.StatusStoryOut, status_code=status.HTTP_201_CREATED)
async def create_status(
    story_in: schemas.StatusStoryCreate,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """
    Create a new status story in PostgreSQL for the current authenticated user with custom duration (24h, 12h, 6h, 3h, 1h).
    """
    expires_at = None
    user_setting_db = db.query(models.UserStatusSetting).filter_by(user_id=current_user.id).first()
    default_hours = user_setting_db.default_duration_hours if user_setting_db else 24
    duration_hours = story_in.duration_hours or default_hours or 24
    allow_comments = user_setting_db.allow_comments if user_setting_db is not None else True

    if duration_hours and duration_hours > 0:
        expires_at = datetime.now(timezone.utc) + timedelta(hours=duration_hours)

    normalized_stickers = list(story_in.stickers or [])
    extracted_tags = recommendation.extract_story_tags(
        text=story_in.text,
        explicit_tags=story_in.tags,
        audio_title=story_in.audio_title,
        stickers=normalized_stickers,
    )

    story = models.StatusStory(
        user_id=current_user.id,
        text=story_in.text,
        image_url=story_in.image_url,
        video_url=story_in.video_url,
        audio_url=story_in.audio_url,
        audio_title=story_in.audio_title,
        audio_duration=story_in.audio_duration,
        media_type=story_in.media_type or "text",
        bg_color=story_in.bg_color or "#1E293B",
        font_family=story_in.font_family or "Inter_600SemiBold",
        tags=extracted_tags,
        stickers=normalized_stickers,
        reactions={},
        expires_at=expires_at,
        likes_count=0,
        views_count=0,
    )
    db.add(story)
    db.commit()
    db.refresh(story)

    # Real-time WebSocket broadcast for new story
    story_payload = {
        "id": str(story.id),
        "user_id": str(current_user.id),
        "user_name": current_user.full_name or "User",
        "user_avatar": current_user.avatar_url,
        "time_ago": "Just now",
        "timestamp": format_timestamp(story.created_at),
        "text": story.text,
        "image_url": story.image_url,
        "video_url": story.video_url,
        "audio_url": story.audio_url,
        "audio_title": story.audio_title,
        "audio_duration": story.audio_duration,
        "media_type": story.media_type,
        "bg_color": story.bg_color,
        "font_family": story.font_family,
        "tags": list(story.tags or []),
        "stickers": list(story.stickers or []),
        "reactions": dict(story.reactions or {}),
        "viewed": False,
        "likes_count": 0,
        "is_liked": False,
        "views_count": 0,
        "comments": [],
        "viewers": [],
        "likers": [],
        "allow_comments": allow_comments,
        "created_at": story.created_at.isoformat() if story.created_at else None,
        "expires_at": story.expires_at.isoformat() if story.expires_at else None,
    }
    schedule_targeted_broadcast(
        _get_story_audience_keys(db, current_user.id),
        {
            "type": "status_created",
            "story": story_payload,
        },
    )

    return schemas.StatusStoryOut(
        id=str(story.id),
        user_id="you",
        user_name="You",
        user_avatar=current_user.avatar_url,
        time_ago="Just now",
        timestamp=format_timestamp(story.created_at),
        text=story.text,
        image_url=story.image_url,
        video_url=story.video_url,
        audio_url=story.audio_url,
        audio_title=story.audio_title,
        audio_duration=story.audio_duration,
        media_type=story.media_type,
        bg_color=story.bg_color,
        font_family=story.font_family,
        tags=list(story.tags or []),
        stickers=list(story.stickers or []),
        reactions=dict(story.reactions or {}),
        viewed=true_or_false(False),
        likes_count=0,
        is_liked=False,
        views_count=0,
        comments=[],
        viewers=[],
        likers=[],
        allow_comments=allow_comments,
        created_at=story.created_at,
        expires_at=story.expires_at,
    )


def true_or_false(val: bool) -> bool:
    return val


# =============================================================================
# Personalized "For You" / "Following" Feed + Recommendation Engine
# =============================================================================

@router.get("/feed", response_model=List[schemas.StatusStoryOut])
def get_personalized_feed(
    mode: str = "for_you",
    media_type: Optional[str] = None,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """
    Personalized Stories & Reels feed.
    Learns from watch duration, likes, reactions, comments, poll votes, and skips.
    """
    now = datetime.now(timezone.utc)
    query = (
        db.query(models.StatusStory)
        .options(
            selectinload(models.StatusStory.user),
            selectinload(models.StatusStory.views).selectinload(models.StatusView.viewer),
            selectinload(models.StatusStory.likes).selectinload(models.StatusLike.user),
            selectinload(models.StatusStory.comments).selectinload(models.StatusComment.user),
        )
        .filter((models.StatusStory.expires_at.is_(None)) | (models.StatusStory.expires_at > now))
    )
    if media_type and media_type in ("video", "image", "audio", "text"):
        query = query.filter(models.StatusStory.media_type == media_type)

    blocked_ids = {
        row[0]
        for row in db.query(models.BlockedUser.blocked_user_id)
        .filter(models.BlockedUser.user_id == current_user.id)
        .all()
    } | {
        row[0]
        for row in db.query(models.BlockedUser.user_id)
        .filter(models.BlockedUser.blocked_user_id == current_user.id)
        .all()
    }

    if blocked_ids:
        query = query.filter(~models.StatusStory.user_id.in_(blocked_ids))

    stories = query.order_by(models.StatusStory.created_at.desc()).limit(120).all()

    if mode == "followers":
        follower_rows = (
            db.query(models.Contact.user_id)
            .filter(models.Contact.contact_user_id == current_user.id)
            .all()
        )
        contact_ids = {str(r[0]) for r in follower_rows if r[0] and r[0] not in blocked_ids}
    else:
        contact_rows = (
            db.query(models.Contact.contact_user_id)
            .filter(models.Contact.user_id == current_user.id)
            .all()
        )
        contact_ids = {str(r[0]) for r in contact_rows if r[0] and r[0] not in blocked_ids}

    ranked = recommendation.rank_stories_for_user(
        db=db,
        user=current_user,
        stories=stories,
        contact_user_ids=contact_ids,
        mode=mode,
    )

    all_viewer_ids = {view.viewer_id for s, _, _ in ranked for view in s.views}
    all_author_ids = {s.user_id for s, _, _ in ranked}
    all_setting_user_ids = all_viewer_ids | all_author_ids
    receipt_settings: Dict[str, bool] = {}
    allow_comments_settings: Dict[str, bool] = {}
    if all_setting_user_ids:
        for user_id, read_receipts, allow_comments in (
            db.query(
                models.UserStatusSetting.user_id,
                models.UserStatusSetting.read_receipts_enabled,
                models.UserStatusSetting.allow_comments,
            )
            .filter(models.UserStatusSetting.user_id.in_(all_setting_user_ids))
            .all()
        ):
            receipt_settings[str(user_id)] = bool(read_receipts)
            allow_comments_settings[str(user_id)] = True if allow_comments is None else bool(allow_comments)

    results: List[schemas.StatusStoryOut] = []
    for s, score, reason in ranked:
        is_my_story = s.user_id == current_user.id
        user_viewed = any(v.viewer_id == current_user.id for v in s.views)
        user_liked = any(like.user_id == current_user.id for like in s.likes)
        comments_list = [
            schemas.StatusCommentOut(
                id=str(c.id),
                author="You" if c.user_id == current_user.id else (c.user.full_name if c.user else "User"),
                avatar=c.user.avatar_url if c.user else None,
                text=c.text,
                time=format_relative_time(c.created_at),
                created_at=c.created_at,
                reply_to={"author": c.reply_to_author, "text": c.reply_to_text or ""} if c.reply_to_author else None,
            )
            for c in s.comments
        ]
        visible_views = [v for v in s.views if receipt_settings.get(str(v.viewer_id), True)]
        viewers_list = [
            schemas.StatusViewerOut(
                id=str(v.viewer_id),
                name="You" if v.viewer_id == current_user.id else (v.viewer.full_name if v.viewer else "User"),
                avatar=v.viewer.avatar_url if v.viewer else None,
                time=format_relative_time(v.viewed_at),
            )
            for v in visible_views
        ]
        likers_list = [
            schemas.StatusLikerOut(
                id=str(lk.user_id),
                name="You" if lk.user_id == current_user.id else (lk.user.full_name if lk.user else "User"),
                avatar=lk.user.avatar_url if lk.user else None,
                time=format_relative_time(lk.created_at),
            )
            for lk in s.likes
        ]
        results.append(
            schemas.StatusStoryOut(
                id=str(s.id),
                user_id="you" if is_my_story else str(s.user_id),
                user_name="You" if is_my_story else (s.user.full_name if s.user else "User"),
                user_avatar=current_user.avatar_url if is_my_story else (s.user.avatar_url if s.user else None),
                time_ago=format_relative_time(s.created_at),
                timestamp=format_timestamp(s.created_at),
                text=s.text,
                image_url=s.image_url,
                video_url=s.video_url,
                audio_url=s.audio_url,
                audio_title=s.audio_title,
                audio_duration=s.audio_duration,
                media_type=s.media_type or "text",
                bg_color=s.bg_color or "#1E293B",
                font_family=s.font_family or "Inter_600SemiBold",
                tags=list(s.tags or []),
                stickers=list(s.stickers or []),
                reactions=dict(s.reactions or {}),
                recommendation_reason=reason,
                recommendation_score=score,
                viewed=user_viewed or is_my_story,
                likes_count=len(s.likes),
                is_liked=user_liked,
                views_count=len(visible_views),
                comments=comments_list,
                viewers=viewers_list,
                likers=likers_list,
                allow_comments=allow_comments_settings.get(str(s.user_id), True),
                created_at=s.created_at,
                expires_at=s.expires_at,
            )
        )
    return results


@router.get("/interests/me", response_model=schemas.UserInterestProfileOut)
def get_my_interest_profile(
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """Inspect the user's learned topic and media-type affinities."""
    profile = recommendation.get_or_create_interest_profile(db, current_user)
    topic_weights = dict(profile.topic_weights or {})
    top_topics = [
        k for k, v in sorted(topic_weights.items(), key=lambda item: float(item[1]), reverse=True)
        if float(v) > 0
    ][:10]
    return schemas.UserInterestProfileOut(
        topic_weights=topic_weights,
        media_type_weights=dict(profile.media_type_weights or {}),
        top_topics=top_topics,
    )


# =============================================================================
# Instagram-style 24h Notes (Thought Bubbles)
# =============================================================================

@router.get("/notes", response_model=List[schemas.UserNoteOut])
def list_active_notes(
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    now = datetime.now(timezone.utc)
    notes = (
        db.query(models.UserNote)
        .options(selectinload(models.UserNote.user))
        .filter(models.UserNote.expires_at > now)
        .order_by(models.UserNote.created_at.desc())
        .all()
    )
    out: List[schemas.UserNoteOut] = []
    for n in notes:
        is_mine = n.user_id == current_user.id
        out.append(
            schemas.UserNoteOut(
                id=str(n.id),
                user_id="you" if is_mine else str(n.user_id),
                user_name="Your Note" if is_mine else (n.user.full_name if n.user else "User"),
                user_avatar=current_user.avatar_url if is_mine else (n.user.avatar_url if n.user else None),
                is_mine=is_mine,
                text=n.text,
                emoji=n.emoji,
                bg_color=n.bg_color,
                time_ago=format_relative_time(n.created_at),
                expires_at=n.expires_at,
            )
        )
    # Put current user's note first
    out.sort(key=lambda item: (0 if item.is_mine else 1))
    return out


@router.post("/notes", response_model=schemas.UserNoteOut, status_code=status.HTTP_201_CREATED)
async def upsert_my_note(
    note_in: schemas.UserNoteCreate,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    now = datetime.now(timezone.utc)
    expires = now + timedelta(hours=24)
    note = db.query(models.UserNote).filter(models.UserNote.user_id == current_user.id).first()
    if note:
        note.text = note_in.text.strip()
        note.emoji = note_in.emoji
        note.bg_color = note_in.bg_color
        note.created_at = now
        note.expires_at = expires
    else:
        note = models.UserNote(
            user_id=current_user.id,
            text=note_in.text.strip(),
            emoji=note_in.emoji,
            bg_color=note_in.bg_color,
            created_at=now,
            expires_at=expires,
        )
        db.add(note)
    db.commit()
    db.refresh(note)
    return schemas.UserNoteOut(
        id=str(note.id),
        user_id="you",
        user_name="Your Note",
        user_avatar=current_user.avatar_url,
        is_mine=True,
        text=note.text,
        emoji=note.emoji,
        bg_color=note.bg_color,
        time_ago="Just now",
        expires_at=note.expires_at,
    )


@router.delete("/notes/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_my_note(
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> None:
    note = db.query(models.UserNote).filter(models.UserNote.user_id == current_user.id).first()
    if note:
        db.delete(note)
        db.commit()


# =============================================================================
# Story Highlights (Pinned on Profile)
# =============================================================================

@router.get("/highlights", response_model=List[schemas.StoryHighlightOut])
def list_story_highlights(
    user_id: Optional[str] = None,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    target_uid = current_user.id
    if user_id and user_id != "you":
        try:
            target_uid = UUID(user_id)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid user_id")

    highlights = (
        db.query(models.StoryHighlight)
        .filter(models.StoryHighlight.user_id == target_uid)
        .order_by(models.StoryHighlight.created_at.desc())
        .all()
    )

    all_story_uuids = []
    for h in highlights:
        for sid in (h.story_ids or []):
            try:
                all_story_uuids.append(UUID(str(sid)))
            except ValueError:
                pass

    stories_map: Dict[str, models.StatusStory] = {}
    if all_story_uuids:
        found = (
            db.query(models.StatusStory)
            .options(selectinload(models.StatusStory.user))
            .filter(models.StatusStory.id.in_(all_story_uuids))
            .all()
        )
        stories_map = {str(s.id): s for s in found}

    out: List[schemas.StoryHighlightOut] = []
    for h in highlights:
        mapped_stories: List[schemas.StatusStoryOut] = []
        for sid in (h.story_ids or []):
            s = stories_map.get(str(sid))
            if not s:
                continue
            is_mine = s.user_id == current_user.id
            mapped_stories.append(
                schemas.StatusStoryOut(
                    id=str(s.id),
                    user_id="you" if is_mine else str(s.user_id),
                    user_name="You" if is_mine else (s.user.full_name if s.user else "User"),
                    user_avatar=current_user.avatar_url if is_mine else (s.user.avatar_url if s.user else None),
                    time_ago=format_relative_time(s.created_at),
                    timestamp=format_timestamp(s.created_at),
                    text=s.text,
                    image_url=s.image_url,
                    video_url=s.video_url,
                    audio_url=s.audio_url,
                    audio_title=s.audio_title,
                    audio_duration=s.audio_duration,
                    media_type=s.media_type or "text",
                    bg_color=s.bg_color or "#1E293B",
                    font_family=s.font_family or "Inter_600SemiBold",
                    tags=list(s.tags or []),
                    stickers=list(s.stickers or []),
                    reactions=dict(s.reactions or {}),
                    viewed=True,
                    likes_count=s.likes_count or 0,
                    is_liked=False,
                    views_count=s.views_count or 0,
                    created_at=s.created_at,
                    expires_at=s.expires_at,
                )
            )
        cover = h.cover_url
        if not cover and mapped_stories:
            cover = mapped_stories[0].image_url or mapped_stories[0].user_avatar
        out.append(
            schemas.StoryHighlightOut(
                id=str(h.id),
                user_id=str(h.user_id),
                title=h.title,
                cover_url=cover,
                story_ids=[str(sid) for sid in (h.story_ids or [])],
                stories=mapped_stories,
                created_at=h.created_at,
            )
        )
    return out


@router.post("/highlights", response_model=schemas.StoryHighlightOut, status_code=status.HTTP_201_CREATED)
def create_or_append_highlight(
    body: schemas.StoryHighlightCreate,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    clean_title = body.title.strip()
    existing = (
        db.query(models.StoryHighlight)
        .filter(
            models.StoryHighlight.user_id == current_user.id,
            models.StoryHighlight.title.ilike(clean_title),
        )
        .first()
    )
    if existing:
        merged = list(existing.story_ids or [])
        for sid in body.story_ids:
            if sid not in merged:
                merged.append(sid)
        existing.story_ids = merged
        if body.cover_url and not existing.cover_url:
            existing.cover_url = body.cover_url
        existing.updated_at = datetime.now(timezone.utc)
        db.add(existing)
        db.commit()
        db.refresh(existing)
        highlight = existing
    else:
        highlight = models.StoryHighlight(
            user_id=current_user.id,
            title=clean_title,
            cover_url=body.cover_url,
            story_ids=list(dict.fromkeys(body.story_ids)),
        )
        db.add(highlight)
        db.commit()
        db.refresh(highlight)

    return schemas.StoryHighlightOut(
        id=str(highlight.id),
        user_id=str(highlight.user_id),
        title=highlight.title,
        cover_url=highlight.cover_url,
        story_ids=[str(sid) for sid in (highlight.story_ids or [])],
        stories=[],
        created_at=highlight.created_at,
    )


@router.delete("/highlights/{highlight_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_story_highlight(
    highlight_id: str,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> None:
    try:
        h_uuid = UUID(highlight_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid highlight UUID")
    highlight = db.query(models.StoryHighlight).filter_by(id=h_uuid, user_id=current_user.id).first()
    if not highlight:
        raise HTTPException(status_code=404, detail="Highlight not found")
    db.delete(highlight)
    db.commit()


@router.post("/{status_id}/engage")
def track_story_engagement(
    status_id: str,
    body: schemas.StoryEngageIn,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """Record watch-time, watch-complete, or skip signal for the recommendation algorithm."""
    try:
        s_uuid = UUID(status_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid status UUID")
    story = db.query(models.StatusStory).filter_by(id=s_uuid).first()
    if not story:
        raise HTTPException(status_code=404, detail="Status story not found")
    profile = recommendation.record_engagement(
        db=db,
        user=current_user,
        story=story,
        event_type=body.event_type,
        watch_ms=body.watch_ms,
    )
    return {"status": "ok", "topic_weights": profile.topic_weights}


@router.post("/{status_id}/react")
async def react_to_story(
    status_id: str,
    body: schemas.StoryReactIn,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """Send a quick emoji reaction (🔥, 😂, 😍, 👏, 😮, ❤️) and boost recommendation affinity."""
    try:
        s_uuid = UUID(status_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid status UUID")
    story = db.query(models.StatusStory).filter_by(id=s_uuid).first()
    if not story:
        raise HTTPException(status_code=404, detail="Status story not found")
    reactions = dict(story.reactions or {})
    emoji = body.emoji.strip()
    reactions[emoji] = int(reactions.get(emoji, 0)) + 1
    story.reactions = reactions
    db.add(story)
    db.commit()
    db.refresh(story)

    recommendation.record_engagement(db, current_user, story, "react")

    schedule_targeted_broadcast(
        _get_story_audience_keys(db, story.user_id, current_user.id),
        {
            "type": "status_reaction",
            "status_id": str(story.id),
            "emoji": emoji,
            "reactions": reactions,
            "user_name": current_user.full_name or "User",
        },
    )
    return {"status": "ok", "reactions": reactions}


@router.post("/{status_id}/poll/vote")
async def vote_story_poll(
    status_id: str,
    body: schemas.StoryPollVoteIn,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """Vote on an interactive poll sticker attached to a story."""
    try:
        s_uuid = UUID(status_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid status UUID")
    story = db.query(models.StatusStory).filter_by(id=s_uuid).first()
    if not story:
        raise HTTPException(status_code=404, detail="Status story not found")

    stickers = [dict(st) if isinstance(st, dict) else st for st in (story.stickers or [])]
    uid = str(current_user.id)
    updated_sticker = None
    for st in stickers:
        if isinstance(st, dict) and st.get("id") == body.sticker_id and st.get("type") == "poll":
            options = [dict(opt) if isinstance(opt, dict) else {"text": str(opt), "votes": []} for opt in (st.get("options") or [])]
            if body.option_index >= len(options):
                raise HTTPException(status_code=400, detail="Invalid poll option")
            # Remove prior vote by this user from any option, then add to chosen option
            for opt in options:
                voters = [str(v) for v in (opt.get("votes") or []) if str(v) != uid]
                opt["votes"] = voters
            options[body.option_index]["votes"].append(uid)
            st["options"] = options
            updated_sticker = st
            break

    if not updated_sticker:
        raise HTTPException(status_code=404, detail="Poll sticker not found")

    story.stickers = stickers
    db.add(story)
    db.commit()
    db.refresh(story)

    recommendation.record_engagement(db, current_user, story, "poll_vote")

    return {"status": "ok", "stickers": stickers}


@router.patch("/{status_id}")
async def update_status(
    status_id: str,
    story_in: schemas.StatusStoryUpdate,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    try:
        s_uuid = UUID(status_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid status UUID")

    story = db.query(models.StatusStory).filter_by(id=s_uuid, user_id=current_user.id).first()
    if not story:
        raise HTTPException(status_code=404, detail="Status story not found")

    updates = story_in.dict(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=400, detail="No status changes provided")

    allowed_media_types = {"text", "image", "video", "audio"}
    if "media_type" in updates and updates["media_type"] not in allowed_media_types:
        raise HTTPException(status_code=400, detail="Unsupported status media type")

    replaced_media = []
    for field in ("image_url", "video_url", "audio_url"):
        if field in updates:
            previous_url = getattr(story, field)
            if previous_url and previous_url != updates[field]:
                replaced_media.append(previous_url)
            setattr(story, field, updates[field])

    for field in ("text", "audio_title", "audio_duration", "media_type", "bg_color", "font_family"):
        if field in updates:
            setattr(story, field, updates[field])

    db.commit()
    db.refresh(story)

    for old_url in replaced_media:
        storage.delete_file(old_url)

    schedule_targeted_broadcast(
        _get_story_audience_keys(db, story.user_id, current_user.id),
        {
            "type": "status_updated",
            "status_id": str(story.id),
            "text": story.text,
            "image_url": story.image_url,
            "video_url": story.video_url,
            "audio_url": story.audio_url,
            "audio_title": story.audio_title,
            "audio_duration": story.audio_duration,
            "media_type": story.media_type,
            "bg_color": story.bg_color,
            "font_family": story.font_family,
        },
    )
    return {"status": "success", "status_id": str(story.id)}


@router.post("/{status_id}/like")
async def toggle_status_like(
    status_id: str,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """
    Toggle like on a status story in PostgreSQL.
    """
    try:
        s_uuid = UUID(status_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid status UUID")

    story = db.query(models.StatusStory).filter_by(id=s_uuid).first()
    if not story:
        raise HTTPException(status_code=404, detail="Status story not found")

    existing_like = (
        db.query(models.StatusLike)
        .filter_by(status_id=s_uuid, user_id=current_user.id)
        .first()
    )

    if existing_like:
        db.delete(existing_like)
        is_liked = False
    else:
        new_like = models.StatusLike(status_id=s_uuid, user_id=current_user.id)
        db.add(new_like)
        is_liked = True

    # Recompute instead of incrementing a cached value so duplicate requests
    # or older clients cannot make the displayed total disagree with rows.
    db.flush()
    story.likes_count = db.query(models.StatusLike).filter_by(status_id=s_uuid).count()
    db.add(story)
    db.commit()
    db.refresh(story)

    if is_liked:
        try:
            recommendation.record_engagement(db, current_user, story, "like")
        except Exception:
            pass

    # Prepare complete likers list for real-time update
    likers_data = []
    for status_like in story.likes:
        like_name = "You" if status_like.user_id == current_user.id else (status_like.user.full_name if status_like.user else "User")
        like_avatar = current_user.avatar_url if status_like.user_id == current_user.id else (status_like.user.avatar_url if status_like.user else None)
        likers_data.append({
            "id": str(status_like.user_id),
            "name": like_name,
            "avatar": like_avatar,
            "time": format_relative_time(status_like.created_at),
            "reaction": "❤️",
        })

    # Targeted non-blocking WebSocket broadcast to story audience
    schedule_targeted_broadcast(
        _get_story_audience_keys(db, story.user_id, current_user.id),
        {
            "type": "status_like_update",
            "status_id": str(story.id),
            "user_id": str(current_user.id),
            "user_name": current_user.full_name or "User",
            "user_avatar": current_user.avatar_url,
            "is_liked": is_liked,
            "likes_count": story.likes_count,
            "likers": likers_data,
        },
    )

    return {
        "status": "success",
        "is_liked": is_liked,
        "likes_count": story.likes_count,
        "likers": likers_data,
    }


@router.post("/{status_id}/comment", response_model=schemas.StatusCommentOut)
async def add_status_comment(
    status_id: str,
    comment_in: schemas.StatusCommentCreate,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """
    Add a comment/reply to a status story in PostgreSQL.
    """
    try:
        s_uuid = UUID(status_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid status UUID")

    story = db.query(models.StatusStory).filter_by(id=s_uuid).first()
    if not story:
        raise HTTPException(status_code=404, detail="Status story not found")

    # Enforce story owner's allow_comments setting from PostgreSQL
    story_owner_setting = db.query(models.UserStatusSetting).filter_by(user_id=story.user_id).first()
    owner_allow_comments = story_owner_setting.allow_comments if story_owner_setting is not None else True
    if not owner_allow_comments and story.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Comments are disabled by the story author")

    comment = models.StatusComment(
        status_id=s_uuid,
        user_id=current_user.id,
        text=comment_in.text,
        reply_to_author=comment_in.reply_to_author,
        reply_to_text=comment_in.reply_to_text,
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)

    try:
        recommendation.record_engagement(db, current_user, story, "comment")
    except Exception:
        pass

    reply_dict = None
    if comment.reply_to_author:
        reply_dict = {
            "author": comment.reply_to_author,
            "text": comment.reply_to_text or "",
        }

    # Targeted non-blocking WebSocket broadcast for new comment
    schedule_targeted_broadcast(
        _get_story_audience_keys(db, story.user_id, current_user.id),
        {
            "type": "status_comment_added",
            "status_id": str(story.id),
            "comment": {
                "id": str(comment.id),
                "user_id": str(current_user.id),
                "author": current_user.full_name or "User",
                "avatar": current_user.avatar_url,
                "text": comment.text,
                "time": "Just now",
                "created_at": comment.created_at.isoformat() if comment.created_at else None,
                "reply_to": reply_dict,
            },
        },
    )

    return schemas.StatusCommentOut(
        id=str(comment.id),
        author="You",
        avatar=current_user.avatar_url,
        text=comment.text,
        time="Just now",
        created_at=comment.created_at,
        reply_to=reply_dict,
    )


@router.post("/{status_id}/view")
async def record_status_view(
    status_id: str,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """
    Record that current user viewed a status story in PostgreSQL.
    """
    try:
        s_uuid = UUID(status_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid status UUID")

    story = db.query(models.StatusStory).filter_by(id=s_uuid).first()
    if not story:
        raise HTTPException(status_code=404, detail="Status story not found")

    # Keep the viewer's own seen state across devices even when they opt out
    # of sharing read receipts with the story author.
    viewer_settings = get_user_status_settings_db(db, current_user.id)
    viewer_receipts_enabled = bool(viewer_settings.read_receipts_enabled)

    if story.user_id != current_user.id:
        existing_view = (
            db.query(models.StatusView)
            .filter_by(status_id=s_uuid, viewer_id=current_user.id)
            .first()
        )
        if not existing_view:
            new_view = models.StatusView(status_id=s_uuid, viewer_id=current_user.id)
            db.add(new_view)
            cur_views = int(getattr(story, "views_count", 0) or 0)
            setattr(story, "views_count", cur_views + 1)
            db.add(story)
            db.commit()
            db.refresh(story)

    view_receipt_settings = {
        user_id: bool(enabled)
        for user_id, enabled in db.query(
            models.UserStatusSetting.user_id,
            models.UserStatusSetting.read_receipts_enabled,
        )
        .filter(models.UserStatusSetting.user_id.in_({v.viewer_id for v in story.views}))
        .all()
    } if story.views else {}
    visible_views = [v for v in story.views if view_receipt_settings.get(v.viewer_id, True)]
    viewers_data = []
    for v in visible_views:
        v_name = "You" if v.viewer_id == current_user.id else (v.viewer.full_name if v.viewer else "User")
        v_avatar = current_user.avatar_url if v.viewer_id == current_user.id else (v.viewer.avatar_url if v.viewer else None)
        viewers_data.append({
            "id": str(v.viewer_id),
            "name": v_name,
            "avatar": v_avatar,
            "time": format_relative_time(v.viewed_at),
        })

    # Targeted non-blocking WebSocket broadcast for view (only to story owner + viewer)
    if viewer_receipts_enabled:
        schedule_targeted_broadcast(
            [str(story.user_id), str(current_user.id)],
            {
                "type": "status_view_update",
                "status_id": str(story.id),
                "viewer_id": str(current_user.id),
                "viewer_name": current_user.full_name or "User",
                "viewer_avatar": current_user.avatar_url,
                "views_count": len(visible_views),
                "viewers": viewers_data,
            },
        )

    return {"status": "success", "views_count": len(visible_views), "viewers": viewers_data}


@router.delete("/{status_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_status(
    status_id: str,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> None:
    """
    Delete a user's own status story from PostgreSQL.
    """
    try:
        s_uuid = UUID(status_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid status UUID")

    story = db.query(models.StatusStory).filter_by(id=s_uuid, user_id=current_user.id).first()
    if not story:
        raise HTTPException(status_code=404, detail="Status story not found")

    db.delete(story)
    db.commit()

    # Targeted non-blocking WebSocket broadcast for story deletion
    schedule_targeted_broadcast(
        _get_story_audience_keys(db, current_user.id),
        {
            "type": "status_deleted",
            "status_id": status_id,
        },
    )
