from datetime import datetime, timezone
from typing import Any, List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload

from .. import auth, db as database, models, recommendation, schemas, storage

router = APIRouter(prefix="/api/reels", tags=["Reels"])


def _format_relative_time(dt: Optional[datetime]) -> str:
    if not dt:
        return "Just now"
    now = datetime.now(timezone.utc)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    diff = int((now - dt).total_seconds())
    if diff < 60:
        return "Just now"
    if diff < 3600:
        return f"{diff // 60}m ago"
    if diff < 86400:
        return f"{diff // 3600}h ago"
    days = diff // 86400
    if days == 1:
        return "Yesterday"
    if days < 7:
        return f"{days}d ago"
    return dt.strftime("%b %d")


def _format_timestamp(dt: Optional[datetime]) -> str:
    if not dt:
        return "Just now"
    return dt.strftime("%b %d, %I:%M %p")


def _serialize_reel(reel: models.Reel, current_user_id: UUID) -> schemas.ReelOut:
    author = reel.user
    author_name = (
        (author.full_name or author.username) if author else "User"
    )
    is_liked = any(lk.user_id == current_user_id for lk in reel.likes)
    is_reposted = any(rp.user_id == current_user_id for rp in reel.reposts)
    is_saved = any(sv.user_id == current_user_id for sv in reel.saves)

    sorted_comments = sorted(
        reel.comments,
        key=lambda c: c.created_at or datetime.min.replace(tzinfo=timezone.utc),
    )
    comments_out = [
        schemas.ReelCommentOut(
            id=str(c.id),
            author=(c.user.full_name or c.user.username) if c.user else "User",
            avatar=c.user.avatar_url if c.user else None,
            text=c.text,
            time=_format_relative_time(c.created_at),
            reply_to=(
                {"author": c.reply_to_author, "text": c.reply_to_text}
                if c.reply_to_author
                else None
            ),
        )
        for c in sorted_comments
    ]

    return schemas.ReelOut(
        id=str(reel.id),
        user_id=str(reel.user_id),
        user_name=author_name,
        user_avatar=author.avatar_url if author else None,
        caption=reel.caption,
        media_type=reel.media_type or "video",
        media_url=reel.media_url,
        thumbnail_url=reel.thumbnail_url,
        bg_color=reel.bg_color or "#0F172A",
        font_family=reel.font_family,
        tags=list(reel.tags or []),
        allow_comments=bool(reel.allow_comments),
        views_count=int(reel.views_count or 0),
        likes_count=len(reel.likes),
        is_liked=is_liked,
        reposts_count=len(reel.reposts),
        is_reposted=is_reposted,
        saves_count=len(reel.saves),
        is_saved=is_saved,
        time_ago=_format_relative_time(reel.created_at),
        timestamp=_format_timestamp(reel.created_at),
        comments=comments_out,
    )


def _record_reel_interest(
    db: Session,
    user_id: UUID,
    reel: models.Reel,
    event_type: str,
) -> None:
    """Update the user's interest profile silently from Reel interactions."""
    delta_map = {
        "view": 0.4,
        "watch_complete": 1.6,
        "like": 2.2,
        "repost": 2.6,
        "save": 2.4,
        "comment": 2.5,
        "skip": -0.7,
    }
    delta = delta_map.get(event_type, 0.3)
    profile = (
        db.query(models.UserInterestProfile)
        .filter(models.UserInterestProfile.user_id == user_id)
        .first()
    )
    if not profile:
        profile = models.UserInterestProfile(
            user_id=user_id,
            topic_weights={},
            creator_weights={},
            media_type_weights={},
        )
        db.add(profile)

    topic_weights = dict(profile.topic_weights or {})
    for tag in (reel.tags or []):
        key = str(tag).lower().strip("#")
        if key:
            topic_weights[key] = max(-5.0, min(50.0, float(topic_weights.get(key, 0.0)) + delta))

    creator_weights = dict(profile.creator_weights or {})
    cid = str(reel.user_id)
    creator_weights[cid] = max(-5.0, min(50.0, float(creator_weights.get(cid, 0.0)) + delta * 0.6))

    media_weights = dict(profile.media_type_weights or {})
    mtype = reel.media_type or "video"
    media_weights[mtype] = max(-5.0, min(50.0, float(media_weights.get(mtype, 0.0)) + delta * 0.3))

    profile.topic_weights = topic_weights
    profile.creator_weights = creator_weights
    profile.media_type_weights = media_weights


@router.get("", response_model=List[schemas.ReelOut])
def list_reels(
    q: Optional[str] = None,
    tag: Optional[str] = None,
    limit: int = 40,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """List Reels stored in PostgreSQL (with S3 media URLs), ranked by user interests."""
    query = (
        db.query(models.Reel)
        .options(
            selectinload(models.Reel.user),
            selectinload(models.Reel.likes),
            selectinload(models.Reel.reposts),
            selectinload(models.Reel.saves),
            selectinload(models.Reel.comments).selectinload(models.ReelComment.user),
        )
    )

    fetch_limit = 200 if (q and q.strip()) else max(1, min(limit, 100))
    reels = query.order_by(models.Reel.created_at.desc()).limit(fetch_limit).all()

    if q and q.strip():
        needle = q.strip().lower()
        reels = [
            r for r in reels
            if needle in (r.caption or "").lower()
            or needle in ((r.user.full_name if r.user else "") or "").lower()
            or needle in ((r.user.username if r.user else "") or "").lower()
        ][:max(1, min(limit, 100))]

    if tag and tag.strip():
        clean_tag = tag.strip().lower().lstrip("#")
        reels = [r for r in reels if clean_tag in [str(t).lower() for t in (r.tags or [])]]

    # Rank using the user's learned interest profile (silently)
    profile = (
        db.query(models.UserInterestProfile)
        .filter(models.UserInterestProfile.user_id == current_user.id)
        .first()
    )
    topic_weights = dict(profile.topic_weights or {}) if profile else {}
    creator_weights = dict(profile.creator_weights or {}) if profile else {}
    now = datetime.now(timezone.utc)

    def _score(r: models.Reel) -> float:
        created = r.created_at or now
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        age_hours = max(0.0, (now - created).total_seconds() / 3600.0)
        recency = 12.0 / (1.0 + age_hours / 18.0)
        topic_affinity = sum(float(topic_weights.get(str(t).lower(), 0.0)) for t in (r.tags or []))
        creator_affinity = float(creator_weights.get(str(r.user_id), 0.0)) * 0.5
        popularity = len(r.likes) * 0.6 + len(r.comments) * 1.0 + len(r.reposts) * 1.2
        return recency + topic_affinity + creator_affinity + popularity

    reels.sort(key=_score, reverse=True)
    return [_serialize_reel(r, current_user.id) for r in reels]


@router.post("", response_model=schemas.ReelOut, status_code=status.HTTP_201_CREATED)
def create_reel(
    payload: schemas.ReelCreate,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """Create a persistent Reel in PostgreSQL backed by an S3 media object."""
    if payload.media_type in ("video", "image") and not payload.media_url:
        raise HTTPException(status_code=400, detail="media_url is required for video or image reels")
    if payload.media_type == "text" and not (payload.caption and payload.caption.strip()):
        raise HTTPException(status_code=400, detail="caption is required for text reels")

    inferred_tags = recommendation.extract_story_tags(
        text=payload.caption,
        explicit_tags=payload.tags,
    )

    reel = models.Reel(
        user_id=current_user.id,
        caption=(payload.caption or "").strip() or None,
        media_type=payload.media_type,
        media_url=payload.media_url,
        thumbnail_url=payload.thumbnail_url,
        bg_color=payload.bg_color or "#0F172A",
        font_family=payload.font_family,
        tags=inferred_tags,
        allow_comments=payload.allow_comments,
    )
    db.add(reel)
    db.commit()
    db.refresh(reel)

    # Reload relationships for clean serialization
    reel = (
        db.query(models.Reel)
        .options(
            selectinload(models.Reel.user),
            selectinload(models.Reel.likes),
            selectinload(models.Reel.reposts),
            selectinload(models.Reel.saves),
            selectinload(models.Reel.comments).selectinload(models.ReelComment.user),
        )
        .filter(models.Reel.id == reel.id)
        .first()
    )
    return _serialize_reel(reel, current_user.id)


@router.delete("/{reel_id}", status_code=status.HTTP_200_OK)
def delete_reel(
    reel_id: UUID,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """Delete a Reel from PostgreSQL and clean up its media object from the S3 bucket."""
    reel = db.query(models.Reel).filter(models.Reel.id == reel_id).first()
    if not reel:
        raise HTTPException(status_code=404, detail="Reel not found")
    if reel.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to delete this reel")

    media_url = reel.media_url
    thumb_url = reel.thumbnail_url

    db.delete(reel)
    db.commit()

    if media_url:
        storage.delete_file(media_url)
    if thumb_url:
        storage.delete_file(thumb_url)

    return {"status": "deleted", "id": str(reel_id)}


@router.post("/{reel_id}/like")
def toggle_reel_like(
    reel_id: UUID,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    reel = db.query(models.Reel).filter(models.Reel.id == reel_id).first()
    if not reel:
        raise HTTPException(status_code=404, detail="Reel not found")

    existing = (
        db.query(models.ReelLike)
        .filter(models.ReelLike.reel_id == reel_id, models.ReelLike.user_id == current_user.id)
        .first()
    )
    if existing:
        db.delete(existing)
        is_liked = False
    else:
        db.add(models.ReelLike(reel_id=reel_id, user_id=current_user.id))
        is_liked = True
        _record_reel_interest(db, current_user.id, reel, "like")

    db.commit()
    likes_count = db.query(models.ReelLike).filter(models.ReelLike.reel_id == reel_id).count()
    return {"reel_id": str(reel_id), "is_liked": is_liked, "likes_count": likes_count}


@router.post("/{reel_id}/repost")
def toggle_reel_repost(
    reel_id: UUID,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    reel = db.query(models.Reel).filter(models.Reel.id == reel_id).first()
    if not reel:
        raise HTTPException(status_code=404, detail="Reel not found")

    existing = (
        db.query(models.ReelRepost)
        .filter(models.ReelRepost.reel_id == reel_id, models.ReelRepost.user_id == current_user.id)
        .first()
    )
    if existing:
        db.delete(existing)
        is_reposted = False
    else:
        db.add(models.ReelRepost(reel_id=reel_id, user_id=current_user.id))
        is_reposted = True
        _record_reel_interest(db, current_user.id, reel, "repost")

    db.commit()
    reposts_count = db.query(models.ReelRepost).filter(models.ReelRepost.reel_id == reel_id).count()
    return {"reel_id": str(reel_id), "is_reposted": is_reposted, "reposts_count": reposts_count}


@router.post("/{reel_id}/save")
def toggle_reel_save(
    reel_id: UUID,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    reel = db.query(models.Reel).filter(models.Reel.id == reel_id).first()
    if not reel:
        raise HTTPException(status_code=404, detail="Reel not found")

    existing = (
        db.query(models.ReelSave)
        .filter(models.ReelSave.reel_id == reel_id, models.ReelSave.user_id == current_user.id)
        .first()
    )
    if existing:
        db.delete(existing)
        is_saved = False
    else:
        db.add(models.ReelSave(reel_id=reel_id, user_id=current_user.id))
        is_saved = True
        _record_reel_interest(db, current_user.id, reel, "save")

    db.commit()
    saves_count = db.query(models.ReelSave).filter(models.ReelSave.reel_id == reel_id).count()
    return {"reel_id": str(reel_id), "is_saved": is_saved, "saves_count": saves_count}


@router.post("/{reel_id}/comment", response_model=schemas.ReelCommentOut, status_code=status.HTTP_201_CREATED)
def add_reel_comment(
    reel_id: UUID,
    payload: schemas.ReelCommentCreate,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    reel = db.query(models.Reel).filter(models.Reel.id == reel_id).first()
    if not reel:
        raise HTTPException(status_code=404, detail="Reel not found")
    if not reel.allow_comments:
        raise HTTPException(status_code=403, detail="Comments are disabled for this reel")

    comment = models.ReelComment(
        reel_id=reel_id,
        user_id=current_user.id,
        text=payload.text.strip(),
        reply_to_author=payload.reply_to_author,
        reply_to_text=payload.reply_to_text,
    )
    db.add(comment)
    _record_reel_interest(db, current_user.id, reel, "comment")
    db.commit()
    db.refresh(comment)

    return schemas.ReelCommentOut(
        id=str(comment.id),
        author=current_user.full_name or current_user.username,
        avatar=current_user.avatar_url,
        text=comment.text,
        time="Just now",
        reply_to=(
            {"author": comment.reply_to_author, "text": comment.reply_to_text}
            if comment.reply_to_author
            else None
        ),
    )


@router.post("/{reel_id}/engage")
def track_reel_engagement(
    reel_id: UUID,
    payload: schemas.StoryEngageIn,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    reel = db.query(models.Reel).filter(models.Reel.id == reel_id).first()
    if not reel:
        raise HTTPException(status_code=404, detail="Reel not found")

    if payload.event_type in ("view", "watch_complete"):
        reel.views_count = int(reel.views_count or 0) + 1

    _record_reel_interest(db, current_user.id, reel, payload.event_type)
    db.commit()
    return {"status": "ok", "views_count": reel.views_count}
