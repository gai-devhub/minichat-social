import re
from typing import Any, Dict, List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import and_, func, or_
from sqlalchemy.orm import Session, selectinload

from .. import auth, db as database, models, schemas

router = APIRouter(prefix="/api/contacts", tags=["Contacts & Social Graph"])


def _normalize_phone_digits(value: Optional[str]) -> str:
    return re.sub(r"\D+", "", value or "")


def _phones_match(a: Optional[str], b: Optional[str]) -> bool:
    da = _normalize_phone_digits(a)
    db_digits = _normalize_phone_digits(b)
    if len(da) < 7 or len(db_digits) < 7:
        return False
    if da == db_digits:
        return True
    if len(da) >= 9 and len(db_digits) >= 9 and da[-9:] == db_digits[-9:]:
        return True
    return False


class PhoneMatchRequest(BaseModel):
    phones: List[str] = []


def _serialize_public_profile(
    target: models.UserAccount,
    current_user_id: UUID,
    contact_ids: set[UUID],
    blocked_ids: set[UUID],
) -> schemas.PublicProfileOut:
    is_contact = target.id in contact_ids
    is_blocked = target.id in blocked_ids

    # Respect privacy settings
    show_avatar = (
        target.profile_photo_privacy == "Everybody"
        or (target.profile_photo_privacy == "My Contacts" and is_contact)
        or target.id == current_user_id
    )
    show_last_seen = (
        target.last_seen_privacy == "Everybody"
        or (target.last_seen_privacy == "My Contacts" and is_contact)
        or target.id == current_user_id
    )
    show_bio = (
        target.bio_privacy == "Everybody"
        or (target.bio_privacy == "My Contacts" and is_contact)
        or target.id == current_user_id
    )

    return schemas.PublicProfileOut(
        id=target.id,
        username=target.username,
        full_name=target.full_name,
        avatar_url=target.avatar_url if show_avatar else None,
        cover_url=target.cover_url if show_avatar else None,
        location=target.location,
        bio=target.bio if show_bio else None,
        website=target.website if show_bio else None,
        education=target.education if show_bio else [],
        social_links=target.social_links if show_bio else [],
        interests=target.interests if show_bio else [],
        is_online=bool(target.is_online) if show_last_seen else False,
        availability_status=target.availability_status if show_last_seen else None,
        last_seen_at=target.last_seen_at if show_last_seen else None,
        people_connected_count=target.people_connected_count or 0,
        qr_code=target.qr_code,
        is_contact=is_contact,
        is_blocked=is_blocked,
    )


@router.get("", response_model=List[schemas.ContactOut])
def list_contacts(
    favorites_only: bool = Query(default=False),
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """List the current user's saved contacts."""
    q = (
        db.query(models.Contact)
        .options(selectinload(models.Contact.contact_user))
        .filter(models.Contact.user_id == current_user.id)
    )
    if favorites_only:
        q = q.filter(models.Contact.is_favorite.is_(True))
    rows = q.order_by(models.Contact.is_favorite.desc(), models.Contact.created_at.desc()).all()

    blocked_ids = {
        row.blocked_user_id
        for row in db.query(models.BlockedUser.blocked_user_id).filter_by(user_id=current_user.id).all()
    }
    contact_ids = {row.contact_user_id for row in rows}

    results: List[schemas.ContactOut] = []
    for row in rows:
        if not row.contact_user:
            continue
        results.append(
            schemas.ContactOut(
                id=row.id,
                user_id=row.user_id,
                contact_user_id=row.contact_user_id,
                nickname=row.nickname,
                is_favorite=bool(row.is_favorite),
                created_at=row.created_at,
                user=_serialize_public_profile(row.contact_user, current_user.id, contact_ids, blocked_ids),
            )
        )
    return results


@router.post("", response_model=schemas.ContactOut, status_code=status.HTTP_201_CREATED)
def add_contact(
    payload: schemas.ContactCreate,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """Add a person to contacts by user_id, @username, phone number, or QR code."""
    target: Optional[models.UserAccount] = None
    if payload.user_id:
        target = db.query(models.UserAccount).filter_by(id=payload.user_id).first()
    elif payload.username:
        clean = payload.username.strip().lstrip("@").lower()
        target = db.query(models.UserAccount).filter(func.lower(models.UserAccount.username) == clean).first()
    elif payload.phone:
        clean_phone = payload.phone.strip()
        target = db.query(models.UserAccount).filter(models.UserAccount.phone == clean_phone).first()
        if not target and len(_normalize_phone_digits(clean_phone)) >= 7:
            candidates = (
                db.query(models.UserAccount)
                .filter(models.UserAccount.phone.isnot(None))
                .all()
            )
            for candidate in candidates:
                if _phones_match(candidate.phone, clean_phone):
                    target = candidate
                    break
    elif payload.qr_code:
        target = db.query(models.UserAccount).filter(models.UserAccount.qr_code == payload.qr_code.strip()).first()
    else:
        raise HTTPException(status_code=400, detail="Provide user_id, username, phone, or qr_code.")

    if not target:
        raise HTTPException(status_code=404, detail="User not found.")
    if target.id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot add yourself as a contact.")

    existing = (
        db.query(models.Contact)
        .filter_by(user_id=current_user.id, contact_user_id=target.id)
        .first()
    )
    if existing:
        if payload.nickname is not None:
            existing.nickname = payload.nickname.strip() or None
            db.commit()
            db.refresh(existing)
        contact_row = existing
    else:
        contact_row = models.Contact(
            user_id=current_user.id,
            contact_user_id=target.id,
            nickname=payload.nickname.strip() if payload.nickname else None,
        )
        db.add(contact_row)
        current_user.people_connected_count = (current_user.people_connected_count or 0) + 1
        db.commit()
        db.refresh(contact_row)

    blocked_ids = {
        row.blocked_user_id
        for row in db.query(models.BlockedUser.blocked_user_id).filter_by(user_id=current_user.id).all()
    }
    return schemas.ContactOut(
        id=contact_row.id,
        user_id=contact_row.user_id,
        contact_user_id=contact_row.contact_user_id,
        nickname=contact_row.nickname,
        is_favorite=bool(contact_row.is_favorite),
        created_at=contact_row.created_at,
        user=_serialize_public_profile(target, current_user.id, {target.id}, blocked_ids),
    )


@router.patch("/{contact_user_id}", response_model=schemas.ContactOut)
def update_contact(
    contact_user_id: UUID,
    payload: schemas.ContactUpdate,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    contact_row = (
        db.query(models.Contact)
        .options(selectinload(models.Contact.contact_user))
        .filter_by(user_id=current_user.id, contact_user_id=contact_user_id)
        .first()
    )
    if not contact_row or not contact_row.contact_user:
        raise HTTPException(status_code=404, detail="Contact not found.")

    if payload.nickname is not None:
        contact_row.nickname = payload.nickname.strip() or None
    if payload.is_favorite is not None:
        contact_row.is_favorite = payload.is_favorite

    db.commit()
    db.refresh(contact_row)
    blocked_ids = {
        row.blocked_user_id
        for row in db.query(models.BlockedUser.blocked_user_id).filter_by(user_id=current_user.id).all()
    }
    return schemas.ContactOut(
        id=contact_row.id,
        user_id=contact_row.user_id,
        contact_user_id=contact_row.contact_user_id,
        nickname=contact_row.nickname,
        is_favorite=bool(contact_row.is_favorite),
        created_at=contact_row.created_at,
        user=_serialize_public_profile(contact_row.contact_user, current_user.id, {contact_user_id}, blocked_ids),
    )


@router.delete("/{contact_user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_contact(
    contact_user_id: UUID,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> None:
    contact_row = (
        db.query(models.Contact)
        .filter_by(user_id=current_user.id, contact_user_id=contact_user_id)
        .first()
    )
    if contact_row:
        db.delete(contact_row)
        current_user.people_connected_count = max(0, (current_user.people_connected_count or 1) - 1)
        db.commit()


@router.get("/discover", response_model=List[schemas.PublicProfileOut])
def discover_people(
    q: str = Query(default="", max_length=100),
    limit: int = Query(default=25, ge=1, le=50),
    db: Session = Depends(database.get_read_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """Search MiniChat users by @username, display name, or indexed phone digits (respecting privacy)."""
    term = q.strip().lstrip("@")
    blocked_by_me = {
        row.blocked_user_id
        for row in db.query(models.BlockedUser.blocked_user_id).filter_by(user_id=current_user.id).all()
    }
    blocked_me = {
        row.user_id
        for row in db.query(models.BlockedUser.user_id).filter_by(blocked_user_id=current_user.id).all()
    }
    contact_ids = {
        row.contact_user_id
        for row in db.query(models.Contact.contact_user_id).filter_by(user_id=current_user.id).all()
    }

    query = db.query(models.UserAccount).filter(models.UserAccount.id != current_user.id)
    if blocked_me:
        query = query.filter(~models.UserAccount.id.in_(blocked_me))

    if term:
        like = f"%{term}%"
        conditions = [
            models.UserAccount.username.ilike(like),
            models.UserAccount.full_name.ilike(like),
            and_(
                models.UserAccount.phone.isnot(None),
                models.UserAccount.phone_privacy != "Nobody",
                models.UserAccount.phone.ilike(like),
            ),
        ]
        term_digits = _normalize_phone_digits(term)
        if len(term_digits) >= 5:
            digits_core = term_digits.lstrip("0")
            digits_pattern = digits_core if len(digits_core) >= 5 else term_digits
            conditions.append(
                and_(
                    models.UserAccount.phone_digits.isnot(None),
                    models.UserAccount.phone_privacy != "Nobody",
                    models.UserAccount.phone_digits.ilike(f"%{digits_pattern}%"),
                )
            )
            if len(term_digits) >= 9:
                conditions.append(
                    and_(
                        models.UserAccount.phone_last9 == term_digits[-9:],
                        models.UserAccount.phone_privacy != "Nobody",
                    )
                )
        query = query.filter(or_(*conditions))

    users = query.order_by(models.UserAccount.is_online.desc(), models.UserAccount.full_name.asc()).limit(limit).all()
    return [
        _serialize_public_profile(u, current_user.id, contact_ids, blocked_by_me)
        for u in users
    ]


@router.post("/match-phones")
def match_phone_contacts(
    payload: PhoneMatchRequest,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Dict[str, Any]:
    """Match device phone numbers against MiniChat accounts via indexed phone_digits/phone_last9 (O(1) SQL)."""
    unique_digits = list(
        {
            digits
            for raw in (payload.phones or [])[:500]
            if len(digits := _normalize_phone_digits(raw)) >= 7
        }
    )
    if not unique_digits:
        return {"matches": {}}

    last9_set = list({d[-9:] for d in unique_digits if len(d) >= 9})

    blocked_me = {
        row.user_id
        for row in db.query(models.BlockedUser.user_id).filter_by(blocked_user_id=current_user.id).all()
    }
    blocked_by_me = {
        row.blocked_user_id
        for row in db.query(models.BlockedUser.blocked_user_id).filter_by(user_id=current_user.id).all()
    }
    contact_ids = {
        row.contact_user_id
        for row in db.query(models.Contact.contact_user_id).filter_by(user_id=current_user.id).all()
    }

    match_filters = [models.UserAccount.phone_digits.in_(unique_digits)]
    if last9_set:
        match_filters.append(models.UserAccount.phone_last9.in_(last9_set))

    candidate_query = db.query(models.UserAccount).filter(
        models.UserAccount.id != current_user.id,
        or_(*match_filters),
    )
    if blocked_me:
        candidate_query = candidate_query.filter(~models.UserAccount.id.in_(blocked_me))
    candidates = candidate_query.all()

    by_full: Dict[str, models.UserAccount] = {}
    by_last9: Dict[str, models.UserAccount] = {}
    for cand in candidates:
        if cand.phone_digits:
            by_full[cand.phone_digits] = cand
        if cand.phone_last9:
            by_last9[cand.phone_last9] = cand

    matches: Dict[str, Any] = {}
    added_any = False
    for digits in unique_digits:
        candidate = by_full.get(digits) or (by_last9.get(digits[-9:]) if len(digits) >= 9 else None)
        if not candidate:
            continue
        if candidate.id not in contact_ids:
            db.add(
                models.Contact(
                    user_id=current_user.id,
                    contact_user_id=candidate.id,
                )
            )
            contact_ids.add(candidate.id)
            added_any = True
        matches[digits] = _serialize_public_profile(
            candidate, current_user.id, contact_ids, blocked_by_me
        ).model_dump()

    if added_any:
        current_user.people_connected_count = len(contact_ids)
        db.commit()

    return {"matches": matches, "contacts_count": len(contact_ids)}


@router.get("/blocked", response_model=List[schemas.PublicProfileOut])
def list_blocked_users(
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    blocked_rows = db.query(models.BlockedUser).filter_by(user_id=current_user.id).all()
    blocked_ids = {r.blocked_user_id for r in blocked_rows}
    if not blocked_ids:
        return []
    users = db.query(models.UserAccount).filter(models.UserAccount.id.in_(blocked_ids)).all()
    return [_serialize_public_profile(u, current_user.id, set(), blocked_ids) for u in users]


@router.post("/block/{target_user_id}")
def block_user(
    target_user_id: UUID,
    reason: Optional[str] = None,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> dict:
    if target_user_id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot block yourself.")
    existing = db.query(models.BlockedUser).filter_by(
        user_id=current_user.id, blocked_user_id=target_user_id
    ).first()
    if not existing:
        db.add(models.BlockedUser(user_id=current_user.id, blocked_user_id=target_user_id, reason=reason))
        db.commit()
    return {"blocked": True, "user_id": str(target_user_id)}


@router.delete("/block/{target_user_id}")
def unblock_user(
    target_user_id: UUID,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> dict:
    existing = db.query(models.BlockedUser).filter_by(
        user_id=current_user.id, blocked_user_id=target_user_id
    ).first()
    if existing:
        db.delete(existing)
        db.commit()
    return {"blocked": False, "user_id": str(target_user_id)}
