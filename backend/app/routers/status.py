import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload

from .. import auth, database, models, schemas, storage
from ..ws_manager import broadcast_all_async

router = APIRouter(prefix="/api/status", tags=["Status Stories"])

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

    stories = base_query.order_by(models.StatusStory.created_at.desc()).all()

    # Batch-load viewer receipt settings & author comment settings in a single query
    all_viewer_ids = {view.viewer_id for story in stories for view in story.views}
    all_author_ids = {story.user_id for story in stories}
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
    for s in stories:
        # Check if current user viewed or liked
        is_my_story = (s.user_id == current_user.id)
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
    await broadcast_all_async({
        "type": "status_created",
        "story": story_payload,
    })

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

    await broadcast_all_async({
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
    })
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

    # Real-time WebSocket broadcast to all connected clients
    await broadcast_all_async({
        "type": "status_like_update",
        "status_id": str(story.id),
        "user_id": str(current_user.id),
        "user_name": current_user.full_name or "User",
        "user_avatar": current_user.avatar_url,
        "is_liked": is_liked,
        "likes_count": story.likes_count,
        "likers": likers_data,
    })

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

    reply_dict = None
    if comment.reply_to_author:
        reply_dict = {
            "author": comment.reply_to_author,
            "text": comment.reply_to_text or "",
        }

    # Real-time WebSocket broadcast for new comment
    await broadcast_all_async({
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
    })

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

    # Real-time WebSocket broadcast for view only if read receipts are enabled
    if viewer_receipts_enabled:
        await broadcast_all_async({
            "type": "status_view_update",
            "status_id": str(story.id),
            "viewer_id": str(current_user.id),
            "viewer_name": current_user.full_name or "User",
            "viewer_avatar": current_user.avatar_url,
            "views_count": len(visible_views),
            "viewers": viewers_data,
        })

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

    # Real-time WebSocket broadcast for story deletion
    await broadcast_all_async({
        "type": "status_deleted",
        "status_id": status_id,
    })
