import base64
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, List, Optional
from uuid import UUID
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from fastapi.responses import HTMLResponse
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import auth, db as database, models, schemas, storage, system_messenger
from mails.mailer import (
    render_account_created_email,
    send_account_created_email,
    render_reset_email,
    send_verification_email,
    send_otp_verification_email,
    send_login_link_email,
    render_password_reset_success_email,
    send_password_reset_success_email,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def format_time_ago(dt: Optional[datetime]) -> str:
    if not dt:
        return "Active now"
    now = datetime.now(timezone.utc)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    diff = now - dt
    seconds = int(diff.total_seconds())
    if seconds < 120:
        return "Active now"
    minutes = seconds // 60
    if minutes < 60:
        return f"{minutes} min{'s' if minutes > 1 else ''} ago"
    hours = minutes // 60
    if hours < 24:
        return f"{hours} hour{'s' if hours > 1 else ''} ago"
    days = hours // 24
    if days == 1:
        return "Yesterday"
    return f"{days} days ago"


def generate_user_qr_code() -> str:
    return f"minichat:user:{secrets.token_urlsafe(24)}"


def generate_registration_code() -> str:
    characters = [
        secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ"),
        secrets.choice("23456789"),
    ]
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    characters.extend(secrets.choice(alphabet) for _ in range(4))
    secrets.SystemRandom().shuffle(characters)
    return "".join(characters)


def hash_registration_code(email: str, code: str) -> str:
    return hashlib.sha256(f"{email}:{code.upper()}".encode("utf-8")).hexdigest()


@router.post(
    "/register",
    response_model=schemas.UserOut,
    status_code=status.HTTP_201_CREATED,
)
def register(
    user_in: schemas.UserCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Register a new user.
    """
    # Check if user exists
    clean_username = user_in.username.strip().lstrip("@").lower()
    if not clean_username:
        raise HTTPException(status_code=400, detail="A username is required.")

    user = db.query(models.UserAccount).filter(
        or_(
            func.lower(models.UserAccount.username) == clean_username,
            models.UserAccount.email == user_in.email,
        )
    ).first()

    if user:
        raise HTTPException(
            status_code=400,
            detail="The user with this username or email already exists.",
        )

    user = models.UserAccount(
        full_name=user_in.full_name,
        username=clean_username,
        email=user_in.email,
        phone=user_in.phone,
        password_hash=auth.get_password_hash(user_in.password),
        bio=user_in.bio,
        location=user_in.location,
        website=user_in.website,
        qr_code=generate_user_qr_code(),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="The username or email is already in use.",
        ) from error
    db.refresh(user)

    try:
        system_messenger.send_welcome_dm(db, user)
    except Exception as dm_err:
        print(f"[Auth] Notice: Could not send welcome DM: {dm_err}")

    # Send the welcome email after the response so SMTP latency does not hold
    # the registration screen open after the account has already been created.
    background_tasks.add_task(
        _send_account_created_email_safely,
        user.email,
        user.full_name,
        user.username,
    )

    return user


def _send_account_created_email_safely(email: str, name: str, username: str) -> None:
    try:
        send_account_created_email(email=email, name=name, username=username)
    except Exception as email_err:
        print(f"[Auth] Notice: Could not send account created email to {email}: {email_err}")


@router.post("/register/request-code", response_model=schemas.RegistrationCodeResponse)
def request_registration_code(
    user_in: schemas.UserCreate,
    db: Session = Depends(database.get_db),
) -> Any:
    email_clean = str(user_in.email).strip().lower()
    username_clean = user_in.username.strip().lstrip("@").lower()
    if not username_clean:
        raise HTTPException(status_code=400, detail="A username is required.")

    existing_user = db.query(models.UserAccount).filter(
        or_(
            func.lower(models.UserAccount.username) == username_clean,
            func.lower(models.UserAccount.email) == email_clean,
        )
    ).first()
    if existing_user:
        raise HTTPException(
            status_code=409,
            detail="The user with this username or email already exists.",
        )

    pending = db.query(models.PendingEmailRegistration).filter(
        func.lower(models.PendingEmailRegistration.email) == email_clean,
    ).first()
    pending_username = db.query(models.PendingEmailRegistration).filter(
        func.lower(models.PendingEmailRegistration.username) == username_clean,
    ).first()
    if pending_username and pending_username.email != email_clean:
        raise HTTPException(status_code=409, detail="This username is already being registered.")

    now = datetime.now(timezone.utc)
    if pending and pending.created_at and now - pending.created_at < timedelta(seconds=45):
        raise HTTPException(
            status_code=429,
            detail="A verification code was sent recently. Please wait before requesting another.",
        )

    if pending:
        db.delete(pending)

    code = generate_registration_code()
    registration_data = user_in.dict(exclude={"password"})
    registration_data["email"] = email_clean
    registration_data["username"] = username_clean
    pending = models.PendingEmailRegistration(
        email=email_clean,
        username=username_clean,
        password_hash=auth.get_password_hash(user_in.password),
        registration_data=registration_data,
        code_hash=hash_registration_code(email_clean, code),
        expires_at=now + timedelta(minutes=10),
        attempts=0,
    )
    db.add(pending)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="The username or email is already being registered.",
        ) from error

    delivery = send_verification_email(
        email=email_clean,
        code=code,
        name=user_in.full_name,
        username=username_clean,
        expire_minutes=10,
        purpose="registration",
    )
    if not delivery.get("sent"):
        db.delete(pending)
        db.commit()
        raise HTTPException(
            status_code=503,
            detail="We could not deliver the verification email. Please try again later.",
        )

    return {
        "success": True,
        "message": "A verification code was sent to your email.",
        "email": email_clean,
        "expires_in_minutes": 10,
    }


@router.post("/register/verify-code", response_model=schemas.Token)
def verify_registration_code(
    payload: schemas.VerifyRegistrationCodeRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(database.get_db),
) -> Any:
    email_clean = str(payload.email).strip().lower()
    pending = (
        db.query(models.PendingEmailRegistration)
        .filter(func.lower(models.PendingEmailRegistration.email) == email_clean)
        .with_for_update()
        .first()
    )
    if not pending:
        raise HTTPException(status_code=400, detail="Invalid or expired verification code.")

    now = datetime.now(timezone.utc)
    if pending.expires_at <= now:
        db.delete(pending)
        db.commit()
        raise HTTPException(status_code=400, detail="This verification code has expired. Request a new one.")
    if pending.attempts >= 5:
        raise HTTPException(status_code=429, detail="Too many incorrect codes. Request a new one.")

    submitted_hash = hash_registration_code(email_clean, payload.code.strip())
    if not hmac.compare_digest(str(pending.code_hash), submitted_hash):
        pending.attempts += 1
        db.commit()
        raise HTTPException(status_code=400, detail="Invalid or expired verification code.")

    existing_user = db.query(models.UserAccount).filter(
        or_(
            func.lower(models.UserAccount.username) == pending.username,
            func.lower(models.UserAccount.email) == email_clean,
        )
    ).first()
    if existing_user:
        db.delete(pending)
        db.commit()
        raise HTTPException(
            status_code=409,
            detail="The username or email is already in use. Please register with different details.",
        )

    user_data = dict(pending.registration_data)
    user = models.UserAccount(
        **user_data,
        password_hash=pending.password_hash,
        qr_code=generate_user_qr_code(),
    )
    db.add(user)
    db.delete(pending)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="The username or email is already in use.",
        ) from error
    db.refresh(user)

    try:
        system_messenger.send_welcome_dm(db, user)
    except Exception as dm_err:
        print(f"[Auth] Notice: Could not send welcome DM: {dm_err}")

    background_tasks.add_task(
        _send_account_created_email_safely,
        user.email,
        user.full_name,
        user.username,
    )
    access_token = auth.create_access_token(
        data={"sub": user.username, "uid": str(user.id)},
        expires_delta=timedelta(minutes=auth.ACCESS_TOKEN_EXPIRE_MINUTES),
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "requires_two_step": False,
    }


@router.post("/login", response_model=schemas.Token)
def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    OAuth2 compatible token login, get an access token for future requests.
    """
    login_identifier = form_data.username.strip()
    user = db.query(models.UserAccount).filter(
        or_(
            func.lower(models.UserAccount.username) == login_identifier.lstrip("@").lower(),
            func.lower(models.UserAccount.email) == login_identifier.lower(),
        )
    ).first()
    if not user or not auth.verify_password(
        form_data.password, str(user.password_hash)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    access_token_expires = timedelta(
        minutes=auth.ACCESS_TOKEN_EXPIRE_MINUTES
    )
    access_token = auth.create_access_token(
        data={"sub": user.username}, expires_delta=access_token_expires
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "requires_two_step": bool(user.two_step_verification),
    }


@router.post("/login/link/request", response_model=schemas.LoginLinkResponse)
def request_login_link_code(
    payload: schemas.LoginLinkRequest,
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Verify the user's password and email a 6-character alphanumeric linking code
    to the account's own inbox so a web/desktop device can be linked.
    """
    identifier = payload.identifier.strip()
    user = db.query(models.UserAccount).filter(
        or_(
            func.lower(models.UserAccount.username) == identifier.lstrip("@").lower(),
            func.lower(models.UserAccount.email) == identifier.lower(),
        )
    ).first()
    if not user or not auth.verify_password(payload.password, str(user.password_hash)):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    email_clean = user.email.strip().lower()

    # Invalidate any previous unused linking codes for this account.
    db.query(models.LoginLinkCode).filter(
        func.lower(models.LoginLinkCode.email) == email_clean,
        models.LoginLinkCode.consumed.is_(False),
    ).update({"consumed": True})

    code = generate_registration_code()
    now = datetime.now(timezone.utc)
    record = models.LoginLinkCode(
        email=email_clean,
        code_hash=hash_registration_code(email_clean, code),
        expires_at=now + timedelta(minutes=10),
        attempts=0,
        consumed=False,
    )
    db.add(record)
    db.commit()

    delivery = send_login_link_email(
        email=email_clean,
        code=code,
        name=user.full_name,
        username=user.username,
        expire_minutes=10,
    )

    return {
        "success": True,
        "message": (
            f"A sign-in code was sent to {email_clean}."
            if delivery.get("sent")
            else f"Sign-in code generated for {email_clean} (email delivery not configured)."
        ),
        "email": email_clean,
        "expires_in_minutes": 10,
    }


@router.post("/login/link/verify", response_model=schemas.Token)
def verify_login_link_code(
    payload: schemas.LoginLinkVerifyRequest,
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Verify the 6-character alphanumeric linking code and issue an access token.
    """
    email_clean = payload.email.strip().lower()
    record = (
        db.query(models.LoginLinkCode)
        .filter(
            func.lower(models.LoginLinkCode.email) == email_clean,
            models.LoginLinkCode.consumed.is_(False),
        )
        .order_by(models.LoginLinkCode.created_at.desc())
        .first()
    )
    if not record:
        raise HTTPException(status_code=400, detail="Invalid or expired sign-in code.")

    now = datetime.now(timezone.utc)
    if record.expires_at <= now:
        setattr(record, "consumed", True)
        db.add(record)
        db.commit()
        raise HTTPException(status_code=400, detail="This sign-in code has expired. Request a new one.")
    if record.attempts >= 5:
        raise HTTPException(status_code=429, detail="Too many incorrect codes. Request a new one.")

    submitted_hash = hash_registration_code(email_clean, payload.code.strip())
    if not hmac.compare_digest(str(record.code_hash), submitted_hash):
        record.attempts += 1
        db.add(record)
        db.commit()
        raise HTTPException(status_code=400, detail="Invalid or expired sign-in code.")

    user = (
        db.query(models.UserAccount)
        .filter(func.lower(models.UserAccount.email) == email_clean)
        .first()
    )
    if not user:
        raise HTTPException(status_code=400, detail="Account not found.")

    setattr(record, "consumed", True)
    db.add(record)
    db.commit()

    access_token = auth.create_access_token(
        data={"sub": user.username, "uid": str(user.id)},
        expires_delta=timedelta(minutes=auth.ACCESS_TOKEN_EXPIRE_MINUTES),
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "requires_two_step": bool(user.two_step_verification),
    }


@router.get("/me", response_model=schemas.UserMeOut)
def read_users_me(
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Get current user.
    """
    if not current_user.qr_code:
        current_user.qr_code = generate_user_qr_code()
        db.add(current_user)
        db.commit()
        db.refresh(current_user)
    return _profile_with_activity(current_user, db, include_private_me=True)


@router.put("/me", response_model=schemas.UserMeOut)
def update_user_me(
    user_in: schemas.UserUpdate,
    background_tasks: BackgroundTasks,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Update current user profile information and persist to database.
    """
    was_onboarding_placeholder = (current_user.full_name or "").strip() == "MiniChat User"
    update_data = user_in.model_dump(exclude_unset=True)

    # Validate and normalize username if provided
    if "username" in update_data and update_data["username"] is not None:
        clean_username = update_data["username"].strip().lstrip("@").lower()
        if not clean_username:
            raise HTTPException(status_code=400, detail="A username is required.")
        if clean_username != current_user.username.lower():
            existing_user = (
                db.query(models.UserAccount)
                .filter(
                    func.lower(models.UserAccount.username) == clean_username,
                    models.UserAccount.id != current_user.id,
                )
                .first()
            )
            if existing_user:
                raise HTTPException(status_code=400, detail="Username is already taken.")
        update_data["username"] = clean_username

    # Validate email if provided
    if "email" in update_data and update_data["email"]:
        clean_email = str(update_data["email"]).strip().lower()
        if clean_email != current_user.email:
            existing_email = (
                db.query(models.UserAccount)
                .filter(models.UserAccount.email == clean_email, models.UserAccount.id != current_user.id)
                .first()
            )
            if existing_email:
                raise HTTPException(status_code=400, detail="Email is already in use.")
            update_data["email"] = clean_email

    # Allow setting or updating account password (e.g. during mobile onboarding for web/desktop login)
    raw_password = update_data.pop("password", None)
    if raw_password is not None and str(raw_password).strip():
        clean_password = str(raw_password).strip()
        if len(clean_password) < 6:
            raise HTTPException(
                status_code=400,
                detail="Password must be at least 6 characters long.",
            )
        current_user.password_hash = auth.get_password_hash(clean_password)

    for field, value in update_data.items():
        if hasattr(current_user, field):
            setattr(current_user, field, value)

    if "availability_status" in update_data and update_data["availability_status"] is not None:
        avail_lower = str(update_data["availability_status"]).strip().lower()
        current_user.is_online = avail_lower != "appear offline"

    setattr(current_user, "updated_at", models.utcnow())
    db.add(current_user)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="The username or email is already in use.",
        ) from error
    db.refresh(current_user)

    try:
        system_messenger.send_welcome_dm(db, current_user)
        if system_messenger.is_user_birthday(current_user):
            today = datetime.now(timezone.utc).date()
            system_messenger.send_official_dm(
                db,
                current_user,
                system_messenger.build_birthday_message(current_user),
                f"birthday:{today.year}",
            )
    except Exception as dm_err:
        print(f"[Auth] Notice: Could not deliver official MiniChat DM: {dm_err}")

    # Send the welcome email once onboarding/profile setup finishes (when the
    # placeholder "MiniChat User" name is replaced with the user's real name
    # and chosen @username).
    now_has_real_name = (
        bool((current_user.full_name or "").strip())
        and (current_user.full_name or "").strip() != "MiniChat User"
    )
    has_real_email = (
        bool(current_user.email)
        and not str(current_user.email).endswith("@phone.minichat.local")
    )
    if was_onboarding_placeholder and now_has_real_name and has_real_email:
        background_tasks.add_task(
            _send_account_created_email_safely,
            current_user.email,
            current_user.full_name,
            current_user.username,
        )

    if "availability_status" in update_data:
        try:
            from ..ws_manager import schedule_targeted_broadcast

            peer_conv_ids = [
                row.conversation_id
                for row in db.query(models.ConversationMember.conversation_id)
                .filter_by(user_id=current_user.id)
                .all()
            ]
            if peer_conv_ids:
                peer_ids = [
                    str(row.user_id)
                    for row in db.query(models.ConversationMember.user_id)
                    .filter(
                        models.ConversationMember.conversation_id.in_(peer_conv_ids),
                        models.ConversationMember.user_id != current_user.id,
                    )
                    .distinct()
                    .all()
                ]
                if peer_ids:
                    avail = (current_user.availability_status or "Show Active").strip()
                    schedule_targeted_broadcast(
                        peer_ids,
                        {
                            "type": "presence_update",
                            "user_id": str(current_user.id),
                            "username": current_user.username,
                            "online": avail.lower() != "appear offline",
                            "availability_status": avail,
                        },
                    )
        except Exception:
            pass

    return _profile_with_activity(current_user, db, include_private_me=True)

# -----------------------------------------------------------------------------
# Privacy & Inactivity Deletion (Backed by Database)
# -----------------------------------------------------------------------------

@router.get("/privacy", response_model=schemas.PrivacySettingsOut)
def get_user_privacy(
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Get user privacy, auto-delete, and two-step verification settings from database.
    """
    sessions_count = db.query(models.ActiveSession).filter_by(user_id=current_user.id).count()

    return schemas.PrivacySettingsOut(
        phone_privacy=getattr(current_user, "phone_privacy", "My Contacts") or "My Contacts",
        last_seen_privacy=getattr(current_user, "last_seen_privacy", "Nobody") or "Nobody",
        profile_photo_privacy=getattr(current_user, "profile_photo_privacy", "Everybody") or "Everybody",
        delete_account_away_for=getattr(current_user, "delete_account_away_for", "6 months") or "6 months",
        two_step_verification=bool(getattr(current_user, "two_step_verification", False)),
        recovery_email=getattr(current_user, "recovery_email", None) or current_user.email,
        active_sessions_count=sessions_count,
    )


@router.put("/privacy", response_model=schemas.PrivacySettingsOut)
def update_user_privacy(
    privacy_in: schemas.PrivacySettingsUpdate,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Update privacy, auto-delete, and recovery email settings in database.
    """
    update_data = privacy_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        if value is not None and hasattr(current_user, field):
            setattr(current_user, field, value)

    setattr(current_user, "updated_at", models.utcnow())
    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    return get_user_privacy(current_user=current_user, db=db)


# -----------------------------------------------------------------------------
# Two-Step Verification Management (Backed by Database)
# -----------------------------------------------------------------------------

@router.get("/two-step")
def get_two_step_status(
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """
    Fetch current two-step verification status from database.
    """
    return {
        "two_step_verification": bool(getattr(current_user, "two_step_verification", False)),
        "recovery_email": getattr(current_user, "recovery_email", None) or current_user.email,
    }


@router.post("/two-step/setup")
def setup_two_step_verification(
    payload: schemas.TwoStepSetup,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Enable Two-Step Verification and store hashed password in PostgreSQL.
    """
    if len(payload.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")

    setattr(current_user, "two_step_verification", True)
    setattr(current_user, "two_step_pin_hash", auth.get_password_hash(payload.password))
    if payload.recovery_email:
        setattr(current_user, "recovery_email", payload.recovery_email)
    elif not current_user.recovery_email:
        setattr(current_user, "recovery_email", current_user.email)

    setattr(current_user, "updated_at", models.utcnow())
    db.add(current_user)
    db.commit()
    db.refresh(current_user)

    return {
        "success": True,
        "message": "Two-step verification enabled successfully",
        "two_step_verification": True,
        "recovery_email": current_user.recovery_email,
    }


@router.post("/two-step/change")
def change_two_step_password(
    payload: schemas.TwoStepChange,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Change existing Two-Step Verification password in PostgreSQL.
    """
    if not current_user.two_step_verification or not current_user.two_step_pin_hash:
        raise HTTPException(status_code=400, detail="Two-step verification is not enabled.")

    if not auth.verify_password(payload.old_password, str(current_user.two_step_pin_hash)):
        raise HTTPException(status_code=400, detail="Incorrect current password.")

    if len(payload.new_password) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters.")

    setattr(current_user, "two_step_pin_hash", auth.get_password_hash(payload.new_password))
    setattr(current_user, "updated_at", models.utcnow())
    db.add(current_user)
    db.commit()
    db.refresh(current_user)

    return {"success": True, "message": "Two-step verification password changed successfully"}


@router.post("/two-step/disable")
def disable_two_step_verification(
    payload: schemas.TwoStepDisable,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Disable Two-Step Verification after verifying password.
    """
    if current_user.two_step_pin_hash:
        if not auth.verify_password(payload.password, str(current_user.two_step_pin_hash)):
            raise HTTPException(status_code=400, detail="Incorrect password.")

    setattr(current_user, "two_step_verification", False)
    setattr(current_user, "two_step_pin_hash", None)
    setattr(current_user, "updated_at", models.utcnow())
    db.add(current_user)
    db.commit()
    db.refresh(current_user)

    return {"success": True, "message": "Two-step verification disabled successfully", "two_step_verification": False}


@router.post("/two-step/verify")
def verify_two_step_password(
    payload: schemas.TwoStepVerify,
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """
    Verify current Two-Step Verification password.
    """
    if not current_user.two_step_pin_hash:
        return {"valid": False}
    valid = auth.verify_password(payload.password, str(current_user.two_step_pin_hash))
    return {"valid": valid}


# -----------------------------------------------------------------------------
# Active Device Sessions Management (Backed by Database)
# -----------------------------------------------------------------------------

@router.get("/sessions", response_model=List[schemas.ActiveSessionOut])
def get_user_sessions(
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Fetch all active sessions for current user from database.
    """
    sessions = (
        db.query(models.ActiveSession)
        .filter_by(user_id=current_user.id)
        .order_by(models.ActiveSession.is_current.desc(), models.ActiveSession.last_active_at.desc())
        .all()
    )

    return [
        schemas.ActiveSessionOut(
            id=str(s.id),
            device_name=str(getattr(s, "device_name", "")),
            device_type=str(getattr(s, "device_type", "Mobile")),
            location=str(getattr(s, "location", "") or "Accra, Ghana"),
            ip_address=getattr(s, "ip_address", None),
            is_current=bool(getattr(s, "is_current", False)),
            last_active="Active now" if getattr(s, "is_current", False) else format_time_ago(getattr(s, "last_active_at", None)),
            last_active_at=getattr(s, "last_active_at", None) or models.utcnow(),
            created_at=getattr(s, "created_at", None) or models.utcnow(),
        )
        for s in sessions
    ]


@router.post("/sessions/sync", response_model=List[schemas.ActiveSessionOut])
def sync_current_session(
    session_in: schemas.ActiveSessionSync,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Register or heartbeat current device session in database.
    """
    existing_sessions = (
        db.query(models.ActiveSession)
        .filter_by(user_id=current_user.id)
        .all()
    )

    # Earlier versions seeded this placeholder when no real session existed.
    # Remove that known demo row when a real device checks in.
    for s in existing_sessions:
        if (
            getattr(s, "device_name", None) == "iPhone 14 Pro"
            and getattr(s, "device_type", None) == "ios"
            and (session_in.device_name, session_in.device_type) != ("iPhone 14 Pro", "ios")
        ):
            db.delete(s)

    matched = False
    for s in existing_sessions:
        if s in db.deleted:
            continue
        if getattr(s, "device_name", None) == session_in.device_name and getattr(s, "device_type", None) == session_in.device_type:
            setattr(s, "is_current", True)
            setattr(s, "last_active_at", models.utcnow())
            if session_in.location:
                setattr(s, "location", session_in.location)
            if session_in.push_token:
                setattr(s, "push_token", session_in.push_token)
            db.add(s)
            matched = True
        else:
            setattr(s, "is_current", False)
            db.add(s)

    if not matched:
        new_sess = models.ActiveSession(
            user_id=current_user.id,
            device_name=session_in.device_name,
            device_type=session_in.device_type,
            location=session_in.location or getattr(current_user, "location", None) or "Accra, Ghana",
            push_token=session_in.push_token,
            is_current=True,
            last_active_at=models.utcnow(),
        )
        db.add(new_sess)

    db.commit()
    return get_user_sessions(current_user=current_user, db=db)


@router.delete("/sessions/{session_id}")
def terminate_session(
    session_id: str,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Terminate a single active session from database.
    """
    try:
        s_uuid = UUID(session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID format")

    session_obj = (
        db.query(models.ActiveSession)
        .filter_by(id=s_uuid, user_id=current_user.id)
        .first()
    )
    if not session_obj:
        raise HTTPException(status_code=404, detail="Session not found")

    db.delete(session_obj)
    db.commit()
    return {"success": True, "message": "Session terminated successfully"}


@router.delete("/sessions")
def terminate_other_sessions(
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Terminate all other sessions except current device from database.
    """
    other_sessions = (
        db.query(models.ActiveSession)
        .filter(models.ActiveSession.user_id == current_user.id, models.ActiveSession.is_current.is_(False))
        .all()
    )
    for s in other_sessions:
        db.delete(s)
    db.commit()
    return {"success": True, "message": "All other sessions terminated successfully"}


@router.get("/users/{identifier}", response_model=schemas.UserOut)
def get_user_profile(
    identifier: str,
    db: Session = Depends(database.get_db),
    current_user: models.UserAccount = Depends(auth.get_current_user),
) -> Any:
    """
    Fetch a user's authentic full profile details directly from the PostgreSQL database
    by UUID, username, or email.
    """
    clean_id = identifier.strip().replace("@", "")
    user = None
    try:
        u_uuid = UUID(clean_id)
        user = db.query(models.UserAccount).filter_by(id=u_uuid).first()
    except Exception:
        pass

    if not user:
        user = (
            db.query(models.UserAccount)
            .filter(
                or_(
                    models.UserAccount.username.ilike(clean_id),
                    models.UserAccount.email.ilike(clean_id),
                    models.UserAccount.full_name.ilike(clean_id),
                )
            )
            .first()
        )

    if not user:
        raise HTTPException(status_code=404, detail="User profile not found in database")

    return _profile_with_activity(user, db)


def format_byte_size(num_bytes: int) -> str:
    if num_bytes < 1024:
        return f"{num_bytes} B"
    elif num_bytes < 1024 * 1024:
        return f"{num_bytes / 1024:.1f} KB"
    elif num_bytes < 1024 * 1024 * 1024:
        return f"{num_bytes / (1024 * 1024):.1f} MB"
    else:
        return f"{num_bytes / (1024 * 1024 * 1024):.2f} GB"


def get_or_create_data_settings(user_id: UUID, db: Session) -> models.UserDataSetting:
    setting = db.query(models.UserDataSetting).filter_by(user_id=user_id).first()
    if not setting:
        setting = models.UserDataSetting(user_id=user_id)
        db.add(setting)
        db.commit()
        db.refresh(setting)
    return setting


def calculate_storage_breakdown(user: models.UserAccount, db: Session) -> dict:
    user_memberships = db.query(models.ConversationMember.conversation_id).filter_by(user_id=user.id).all()
    conv_ids = [m[0] for m in user_memberships]

    messages = (
        db.query(models.Message)
        .filter(models.Message.conversation_id.in_(conv_ids))
        .all()
    ) if conv_ids else []

    photos_count = 0
    photos_bytes = 0
    videos_count = 0
    videos_bytes = 0
    audio_count = 0
    audio_bytes = 0
    docs_count = 0
    docs_bytes = 0
    media_size_cache: dict[str, int] = {}

    stories = db.query(models.StatusStory).filter_by(user_id=user.id).all()
    unique_media_urls: list[str] = list({
        str(u)
        for u in (
            [s.video_url or s.image_url or s.audio_url for s in stories]
            + [m.media_url for m in messages if m.media_url]
        )
        if u
    })
    if len(unique_media_urls) > 1:
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(max_workers=min(8, len(unique_media_urls))) as pool:
            for url, size in zip(unique_media_urls, pool.map(storage.get_file_size_bytes, unique_media_urls)):
                media_size_cache[url] = size

    def media_size(url: Optional[str]) -> int:
        if not url:
            return 0
        if url not in media_size_cache:
            media_size_cache[url] = storage.get_file_size_bytes(url)
        return media_size_cache[url]

    for s in stories:
        if s.video_url:
            videos_count += 1
            videos_bytes += media_size(s.video_url)
        elif s.image_url:
            photos_count += 1
            photos_bytes += media_size(s.image_url)
        elif s.audio_url:
            audio_count += 1
            audio_bytes += media_size(s.audio_url)

    chat_usage_map: dict = {}
    for m in messages:
        c_id = m.conversation_id
        if c_id not in chat_usage_map:
            chat_usage_map[c_id] = {"count": 0, "media": 0, "bytes": 0}
        chat_usage_map[c_id]["count"] += 1

        if m.media_url or m.media_type:
            chat_usage_map[c_id]["media"] += 1
            stored_size = media_size(m.media_url)
            m_type = (m.media_type or "").lower()
            if "image" in m_type or "photo" in m_type or (m.media_url and any(ext in m.media_url for ext in [".jpg", ".png", ".webp", ".jpeg"])):
                photos_count += 1
                photos_bytes += stored_size
                chat_usage_map[c_id]["bytes"] += stored_size
            elif "video" in m_type or (m.media_url and any(ext in m.media_url for ext in [".mp4", ".mov", ".webm"])):
                videos_count += 1
                videos_bytes += stored_size
                chat_usage_map[c_id]["bytes"] += stored_size
            elif "audio" in m_type or "voice" in m_type or (m.media_url and any(ext in m.media_url for ext in [".mp3", ".m4a", ".aac", ".ogg"])):
                audio_count += 1
                audio_bytes += stored_size
                chat_usage_map[c_id]["bytes"] += stored_size
            else:
                docs_count += 1
                docs_bytes += stored_size
                chat_usage_map[c_id]["bytes"] += stored_size
        else:
            msg_size = len((m.text or "").encode("utf-8")) + 64
            chat_usage_map[c_id]["bytes"] += msg_size

    # Device cache is measured on the client; the server does not invent cache usage.
    cache_bytes = 0
    total_bytes = photos_bytes + videos_bytes + audio_bytes + docs_bytes + cache_bytes

    breakdown = [
        schemas.StorageItemBreakdown(
            category="Photos & Images",
            count=photos_count,
            size_bytes=photos_bytes,
            formatted_size=format_byte_size(photos_bytes),
            color="#FF6B55",
        ),
        schemas.StorageItemBreakdown(
            category="Videos",
            count=videos_count,
            size_bytes=videos_bytes,
            formatted_size=format_byte_size(videos_bytes),
            color="#3B82F6",
        ),
        schemas.StorageItemBreakdown(
            category="Audio & Voice Notes",
            count=audio_count,
            size_bytes=audio_bytes,
            formatted_size=format_byte_size(audio_bytes),
            color="#10B981",
        ),
        schemas.StorageItemBreakdown(
            category="Files & Documents",
            count=docs_count,
            size_bytes=docs_bytes,
            formatted_size=format_byte_size(docs_bytes),
            color="#F59E0B",
        ),
        schemas.StorageItemBreakdown(
            category="Local App File Cache",
            count=1,
            size_bytes=cache_bytes,
            formatted_size=format_byte_size(cache_bytes),
            color="#8B5CF6",
        ),
    ]

    top_chats = []
    if conv_ids:
        conversations = db.query(models.Conversation).filter(models.Conversation.id.in_(conv_ids)).all()
        for c in conversations:
            stats = chat_usage_map.get(c.id, {"count": 0, "media": 0, "bytes": 0})
            top_chats.append(
                schemas.ChatStorageUsage(
                    conversation_id=c.id,
                    name=c.name or "Direct Message",
                    avatar_url=c.avatar_url,
                    avatar_tone=getattr(c, "avatar_tone", "coral") or "coral",
                    messages_count=stats["count"],
                    media_count=stats["media"],
                    size_bytes=stats["bytes"],
                    formatted_size=format_byte_size(stats["bytes"]),
                )
            )
        top_chats.sort(key=lambda x: x.size_bytes, reverse=True)

    return {
        "total_used_bytes": total_bytes,
        "formatted_total_used": format_byte_size(total_bytes),
        "cache_bytes": cache_bytes,
        "formatted_cache_size": format_byte_size(cache_bytes),
        "breakdown": breakdown,
        "top_chats": top_chats[:8],
    }


def delete_user_account_and_data(user_id: UUID, db: Session) -> bool:
    """
    Permanently delete a user account and purge all associated records across PostgreSQL.
    """
    user = db.query(models.UserAccount).filter_by(id=user_id).first()
    if not user:
        return False

    # 1. Terminate & delete active sessions
    db.query(models.ActiveSession).filter_by(user_id=user_id).delete(synchronize_session=False)

    # 2. Delete user security keys
    db.query(models.UserSecurityKey).filter_by(user_id=user_id).delete(synchronize_session=False)

    # 3. Delete user data settings & preferences
    db.query(models.UserDataSetting).filter_by(user_id=user_id).delete(synchronize_session=False)
    db.query(models.UserPreference).filter_by(user_id=user_id).delete(synchronize_session=False)
    db.query(models.UserStatusSetting).filter_by(user_id=user_id).delete(synchronize_session=False)

    # 4. Delete notifications
    db.query(models.Notification).filter(
        or_(models.Notification.user_id == user_id, models.Notification.sender_id == user_id)
    ).delete(synchronize_session=False)

    # 5. Delete story viewers, likes, comments, stories
    db.query(models.StatusView).filter_by(viewer_id=user_id).delete(synchronize_session=False)
    db.query(models.StatusLike).filter_by(user_id=user_id).delete(synchronize_session=False)
    db.query(models.StatusComment).filter_by(user_id=user_id).delete(synchronize_session=False)
    db.query(models.StatusStory).filter_by(user_id=user_id).delete(synchronize_session=False)

    # 6. Delete message reactions & contacts
    db.query(models.MessageReaction).filter_by(user_id=user_id).delete(synchronize_session=False)
    db.query(models.Contact).filter(
        or_(models.Contact.user_id == user_id, models.Contact.contact_user_id == user_id)
    ).delete(synchronize_session=False)

    # 9. Delete call sessions
    db.query(models.CallSession).filter(
        or_(models.CallSession.caller_id == user_id, models.CallSession.receiver_id == user_id)
    ).delete(synchronize_session=False)

    # 10. Delete blocked user records
    db.query(models.BlockedUser).filter(
        or_(models.BlockedUser.user_id == user_id, models.BlockedUser.blocked_user_id == user_id)
    ).delete(synchronize_session=False)

    # 11. Remove memberships
    db.query(models.ConversationMember).filter_by(user_id=user_id).delete(synchronize_session=False)

    # 12. Delete messages sent by user
    db.query(models.Message).filter_by(sender_id=user_id).delete(synchronize_session=False)

    # 13. Finally delete the user account
    db.delete(user)
    db.commit()
    return True


@router.get("/data-settings", response_model=schemas.DataSettingsOut)
def get_user_data_settings(
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Fetch comprehensive data & storage settings plus dynamic storage breakdown metrics.
    """
    setting = get_or_create_data_settings(current_user.id, db)
    storage_info = calculate_storage_breakdown(current_user, db)

    return schemas.DataSettingsOut(
        auto_download_photos=setting.auto_download_photos or "Wi-Fi & Cellular",
        auto_download_videos=setting.auto_download_videos or "Wi-Fi Only",
        auto_download_documents=setting.auto_download_documents or "Wi-Fi Only",
        auto_download_voice=setting.auto_download_voice or "Wi-Fi & Cellular",
        auto_play_videos=setting.auto_play_videos or "Always",
        auto_play_gifs=bool(setting.auto_play_gifs),
        low_data_mode=bool(setting.low_data_mode),
        media_upload_quality=setting.media_upload_quality or "High",
        save_to_photos=bool(setting.save_to_photos),
        max_cache_size_mb=setting.max_cache_size_mb or 2048,
        keep_media_period=setting.keep_media_period or "Keep Forever",
        total_used_bytes=storage_info["total_used_bytes"],
        formatted_total_used=storage_info["formatted_total_used"],
        cache_bytes=storage_info["cache_bytes"],
        formatted_cache_size=storage_info["formatted_cache_size"],
        breakdown=storage_info["breakdown"],
        top_chats=storage_info["top_chats"],
    )


@router.put("/data-settings", response_model=schemas.DataSettingsOut)
def update_user_data_settings(
    data_in: schemas.DataSettingsUpdate,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Update data, media auto-download, and storage retention settings.
    """
    setting = get_or_create_data_settings(current_user.id, db)
    update_dict = data_in.model_dump(exclude_unset=True)

    for field, value in update_dict.items():
        if value is not None and hasattr(setting, field):
            setattr(setting, field, value)

    setattr(setting, "updated_at", models.utcnow())
    db.add(setting)
    db.commit()
    db.refresh(setting)

    return get_user_data_settings(current_user=current_user, db=db)


@router.post("/data/export")
def export_user_data(
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Generate and export a complete JSON personal data archive for the authenticated user.
    """
    memberships = db.query(models.ConversationMember).filter_by(user_id=current_user.id).all()
    conv_ids = [m.conversation_id for m in memberships]

    conversations = (
        db.query(models.Conversation)
        .filter(models.Conversation.id.in_(conv_ids))
        .all()
    ) if conv_ids else []

    recent_messages = (
        db.query(models.Message)
        .filter_by(sender_id=current_user.id)
        .order_by(models.Message.created_at.desc())
        .limit(200)
        .all()
    )

    stories = (
        db.query(models.StatusStory)
        .filter_by(user_id=current_user.id)
        .all()
    )

    sessions = (
        db.query(models.ActiveSession)
        .filter_by(user_id=current_user.id)
        .all()
    )

    contacts = (
        db.query(models.Contact)
        .filter_by(user_id=current_user.id)
        .all()
    )

    export_payload = {
        "export_timestamp": datetime.now(timezone.utc).isoformat(),
        "application": "MiniChat",
        "user_profile": {
            "id": str(current_user.id),
            "full_name": current_user.full_name,
            "username": current_user.username,
            "email": current_user.email,
            "phone": current_user.phone,
            "location": current_user.location,
            "website": current_user.website,
            "bio": current_user.bio,
            "created_at": current_user.created_at.isoformat() if current_user.created_at else None,
        },
        "privacy_settings": {
            "phone_privacy": current_user.phone_privacy,
            "last_seen_privacy": current_user.last_seen_privacy,
            "profile_photo_privacy": current_user.profile_photo_privacy,
            "bio_privacy": current_user.bio_privacy,
            "calls_privacy": current_user.calls_privacy,
            "groups_channels_privacy": current_user.groups_channels_privacy,
            "delete_account_away_for": current_user.delete_account_away_for,
            "two_step_verification": current_user.two_step_verification,
        },
        "contacts": [
            {
                "contact_user_id": str(c.contact_user_id),
                "nickname": c.nickname,
                "is_favorite": bool(c.is_favorite),
                "created_at": c.created_at.isoformat() if c.created_at else None,
            }
            for c in contacts
        ],
        "conversations": [
            {
                "id": str(c.id),
                "name": c.name,
                "conversation_type": c.conversation_type,
                "handle": c.handle,
                "is_public": bool(c.is_public),
                "created_at": c.created_at.isoformat() if c.created_at else None,
            }
            for c in conversations
        ],
        "sent_messages_sample": [
            {
                "id": str(m.id),
                "conversation_id": str(m.conversation_id),
                "text": m.text,
                "media_type": m.media_type,
                "audio_waveform": m.audio_waveform,
                "audio_duration": m.audio_duration,
                "created_at": m.created_at.isoformat() if m.created_at else None,
            }
            for m in recent_messages
        ],
        "status_stories": [
            {
                "id": str(s.id),
                "text": s.text,
                "media_type": s.media_type,
                "created_at": s.created_at.isoformat() if s.created_at else None,
            }
            for s in stories
        ],
        "active_devices": [
            {
                "device_name": s.device_name,
                "device_type": s.device_type,
                "last_active_at": s.last_active_at.isoformat() if s.last_active_at else None,
            }
            for s in sessions
        ],
    }

    return {
        "success": True,
        "message": "Personal data archive generated successfully",
        "data": export_payload,
    }


@router.post("/data/clear-cache")
def clear_user_cache(
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Report that cache clearing is a device-local operation handled by the app.
    """
    return {
        "success": True,
        "message": "There is no server-side app cache to clear.",
        "freed_bytes": 0,
        "formatted_freed_size": "0 B",
    }


@router.post("/data/clear-chat-media/{conversation_id}")
def clear_chat_media(
    conversation_id: str,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Remove media payloads from user's messages in a specific conversation.
    """
    try:
        conv_uuid = UUID(conversation_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid conversation ID")

    # Update messages sent by current_user in this conversation to nullify media
    messages = (
        db.query(models.Message)
        .filter_by(conversation_id=conv_uuid, sender_id=current_user.id)
        .all()
    )

    cleared_count = 0
    for m in messages:
        if m.media_url:
            setattr(m, "media_url", None)
            cleared_count += 1

    db.commit()
    return {
        "success": True,
        "message": f"Cleared {cleared_count} media attachments from conversation",
        "cleared_count": cleared_count,
    }


@router.delete("/account")
def delete_account(
    req: Optional[schemas.DeleteAccountRequest] = None,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Immediately and permanently delete the authenticated user's account and all associated data.
    """
    if current_user.two_step_verification and current_user.two_step_pin_hash:
        if not req or not req.pin_or_password:
            raise HTTPException(status_code=400, detail="Two-Step Verification PIN is required to delete your account.")
        if not auth.verify_password(req.pin_or_password, current_user.two_step_pin_hash):
            raise HTTPException(status_code=400, detail="Incorrect Two-Step Verification PIN.")

    success = delete_user_account_and_data(current_user.id, db)
    if not success:
        raise HTTPException(status_code=500, detail="Failed to delete account.")

    return {
        "success": True,
        "message": "Your account and all associated messages, files, and settings have been permanently deleted.",
    }


# -----------------------------------------------------------------------------
# Password Reset & Email Verification Code Endpoints
# -----------------------------------------------------------------------------

@router.post("/forgot-password", response_model=schemas.ResetCodeResponse)
def request_password_reset_code(
    payload: schemas.ForgotPasswordRequest,
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Generate a cryptographically secure 6-digit verification code, save it with expiration,
    and send it to the user's Gmail / Google email using our rich HTML email template.
    """
    email_clean = payload.email.strip().lower()

    # Look up user (if registered) to include their full name in the email
    user = (
        db.query(models.UserAccount)
        .filter(models.UserAccount.email == email_clean)
        .first()
    )
    user_name = user.full_name if user else None

    # Invalidate previous unused verification codes for this email
    db.query(models.PasswordResetCode).filter(
        models.PasswordResetCode.email == email_clean,
        models.PasswordResetCode.is_used.is_(False),
    ).update({"is_used": True})

    # Generate fresh 6-digit verification code (e.g. 583920)
    code = f"{secrets.randbelow(1000000):06d}"
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)

    reset_record = models.PasswordResetCode(
        email=email_clean,
        code=code,
        expires_at=expires_at,
        is_used=False,
    )
    db.add(reset_record)
    db.commit()

    # Send verification email via Gmail SMTP (or fallback logger)
    send_verification_email(
        email=email_clean,
        code=code,
        name=user_name,
        expire_minutes=10,
    )

    return {
        "success": True,
        "message": f"Verification code sent to {email_clean}",
        "email": email_clean,
        "expires_in_minutes": 10,
    }


@router.post("/verify-reset-code")
def verify_password_reset_code(
    payload: schemas.VerifyResetCodeRequest,
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Verify that the submitted 6-digit code matches an active, unexpired record for this email.
    """
    email_clean = payload.email.strip().lower()
    code_clean = payload.code.strip()

    now = datetime.now(timezone.utc)
    valid_record = (
        db.query(models.PasswordResetCode)
        .filter(
            models.PasswordResetCode.email == email_clean,
            models.PasswordResetCode.code == code_clean,
            models.PasswordResetCode.is_used.is_(False),
            models.PasswordResetCode.expires_at > now,
        )
        .order_by(models.PasswordResetCode.created_at.desc())
        .first()
    )

    if not valid_record:
        raise HTTPException(
            status_code=400,
            detail="Invalid or expired verification code. Please request a new code.",
        )

    return {
        "success": True,
        "message": "Verification code verified successfully.",
        "email": email_clean,
    }


@router.post("/reset-password")
def reset_user_password(
    payload: schemas.ResetPasswordRequest,
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Verify the 6-digit code and update the user's password with a secure bcrypt hash.
    """
    email_clean = payload.email.strip().lower()
    code_clean = payload.code.strip()
    new_password = payload.new_password.strip()

    if len(new_password) < 6:
        raise HTTPException(
            status_code=400,
            detail="Password must be at least 6 characters long.",
        )

    now = datetime.now(timezone.utc)
    valid_record = (
        db.query(models.PasswordResetCode)
        .filter(
            models.PasswordResetCode.email == email_clean,
            models.PasswordResetCode.code == code_clean,
            models.PasswordResetCode.is_used.is_(False),
            models.PasswordResetCode.expires_at > now,
        )
        .order_by(models.PasswordResetCode.created_at.desc())
        .first()
    )

    if not valid_record:
        raise HTTPException(
            status_code=400,
            detail="Invalid or expired verification code.",
        )

    # Invalidate code so it cannot be reused
    setattr(valid_record, "is_used", True)
    db.add(valid_record)

    # Find existing user or provision
    user = (
        db.query(models.UserAccount)
        .filter(models.UserAccount.email == email_clean)
        .first()
    )

    if user:
        setattr(user, "password_hash", auth.get_password_hash(new_password))
        setattr(user, "updated_at", models.utcnow())
        db.add(user)
    else:
        # If user did not exist, register them so development & testing is seamless
        username_part = email_clean.split("@")[0].replace(".", "_")
        existing_username = (
            db.query(models.UserAccount)
            .filter(models.UserAccount.username == username_part)
            .first()
        )
        final_username = username_part if not existing_username else f"{username_part}_{secrets.randbelow(999)}"

        new_user = models.UserAccount(
            full_name=username_part.replace("_", " ").title(),
            username=final_username,
            email=email_clean,
            password_hash=auth.get_password_hash(new_password),
        )
        db.add(new_user)

    db.commit()

    # Trigger Password Reset Successfully email
    user_name = user.full_name if user else email_clean.split("@")[0].title()
    try:
        send_password_reset_success_email(
            email=email_clean,
            name=user_name,
            new_password=new_password,
        )
    except Exception as email_err:
        print(f"[Auth] Notice: Could not send password reset success email: {email_err}")

    return {
        "success": True,
        "message": "Your password has been reset successfully. You can now sign in with your new password.",
    }


@router.get("/email-templates")
def list_email_templates() -> Any:
    """
    Returns metadata for all three system emails (headers, subjects, descriptions, preview endpoints).
    """
    return [
        {
            "id": "account_created",
            "name": "Account Created",
            "header": "Account Created",
            "subject": "Welcome to MiniChat, Gasare",
            "description": "Delivered immediately upon successful user registration and workspace provisioning.",
            "preview_url": "/api/auth/email-preview?template=account_created",
        },
        {
            "id": "reset_code",
            "name": "Password Reset Code",
            "header": "Password Reset Code",
            "subject": "849201 is your MiniChat verification code",
            "description": "Contains the 6-digit cryptographic verification code and expiration timer.",
            "preview_url": "/api/auth/email-preview?template=reset_code",
        },
        {
            "id": "password_reset_success",
            "name": "Password Reset Successfully",
            "header": "Password Reset Successfully",
            "subject": "Your MiniChat password has been changed",
            "description": "Security confirmation alert sent when the user's password is changed.",
            "preview_url": "/api/auth/email-preview?template=password_reset_success",
        },
    ]


@router.get("/email-preview", response_class=HTMLResponse)
def get_email_template_preview(
    template: str = "reset_code",
    code: str = "849201",
    email: str = "gai.dev.official@ji-corp.com",
    name: str = "Gilbert Asare",
    username: str = "gilbert_asare",
) -> Any:
    """
    Renders and returns any of the three HTML email templates directly in the browser for UI inspection.
    Supported template values: 'account_created', 'reset_code', 'password_reset_success'.
    """
    selected = template.lower().strip()
    if selected in ("account_created", "account-created", "welcome"):
        html_content, _ = render_account_created_email(email=email, name=name, username=username)
    elif selected in ("password_reset_success", "reset_success", "success"):
        html_content, _ = render_password_reset_success_email(email=email, name=name)
    else:
        # Default: reset_code
        html_content, _ = render_reset_email(email=email, code=code, name=name, expire_minutes=10)

    # For browser preview, embed base64 icon so the image displays directly without MIME cid resolver
    app_icon_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "mails", "static", "app_icon.png")
    if os.path.exists(app_icon_path):
        with open(app_icon_path, "rb") as f:
            b64_icon = base64.b64encode(f.read()).decode("utf-8")
        html_content = html_content.replace("cid:app_icon.png", f"data:image/png;base64,{b64_icon}")
        html_content = html_content.replace("cid:app_icon", f"data:image/png;base64,{b64_icon}")

    return HTMLResponse(content=html_content, status_code=200)


def _profile_with_activity(
    user: models.UserAccount,
    db: Session,
    *,
    include_private_me: bool = False,
):
    sent_messages = (
        db.query(func.count(models.Message.id))
        .filter(
            models.Message.sender_id == user.id,
            models.Message.is_deleted.is_(False),
        )
        .scalar() or 0
    )

    people_connected = (
        db.query(func.count(models.Contact.id))
        .filter(models.Contact.user_id == user.id)
        .scalar() or 0
    )

    schema_cls = schemas.UserMeOut if include_private_me else schemas.UserOut
    profile_schema = schema_cls.model_validate(user)
    profile_schema = profile_schema.model_copy(
        update={
            "messages_sent_count": sent_messages,
            "people_connected_count": people_connected,
        }
    )
    return profile_schema


class QRSessionCreateBody(schemas.BaseModel):
    device_name: Optional[str] = None


@router.post("/qr/session", response_model=schemas.QRSessionCreateOut)
def create_qr_login_session(
    payload: Optional[QRSessionCreateBody] = None,
    db: Session = Depends(database.get_db),
) -> Any:
    """Create a short-lived QR login challenge session for desktop sign-in."""
    token = secrets.token_urlsafe(24)
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=3)
    session = models.QRLoginSession(
        token=token,
        status="pending",
        device_name=(payload.device_name.strip()[:120] if payload and payload.device_name else None),
        expires_at=expires_at,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return {
        "session_id": session.id,
        "qr_payload": f"minichat:login:{session.id}:{token}",
        "expires_at": expires_at,
    }


@router.get("/qr/session/{session_id}", response_model=schemas.QRSessionPollOut)
def poll_qr_login_session(
    session_id: UUID,
    db: Session = Depends(database.get_db),
) -> Any:
    """Poll a QR login session and issue an access token once approved."""
    session = db.query(models.QRLoginSession).filter(models.QRLoginSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="QR session not found")

    now = datetime.now(timezone.utc)
    expires_at = session.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if session.status == "pending" and expires_at <= now:
        session.status = "expired"
        db.commit()
        return {"status": "expired"}

    if session.status == "approved" and session.user_id:
        user = db.query(models.UserAccount).filter(models.UserAccount.id == session.user_id).first()
        if not user:
            return {"status": "expired"}
        access_token = auth.create_access_token(
            data={"sub": user.username},
            expires_delta=timedelta(minutes=auth.ACCESS_TOKEN_EXPIRE_MINUTES),
        )
        return {
            "status": "approved",
            "access_token": access_token,
            "token_type": "bearer",
            "requires_two_step": bool(user.two_step_verification),
        }

    return {"status": session.status}


@router.post("/qr/approve")
def approve_qr_login_session(
    payload: schemas.QRSessionApproveIn,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """Approve a pending desktop QR login session from an authenticated device."""
    target_id = payload.session_id
    target_token: Optional[str] = None
    if not target_id and payload.qr_payload:
        parts = payload.qr_payload.strip().split(":")
        if len(parts) >= 4 and parts[0] == "minichat" and parts[1] == "login":
            try:
                target_id = UUID(parts[2])
                target_token = parts[3]
            except ValueError as err:
                raise HTTPException(status_code=400, detail="Invalid QR payload") from err

    if not target_id:
        raise HTTPException(status_code=400, detail="session_id or valid qr_payload is required")

    session = db.query(models.QRLoginSession).filter(models.QRLoginSession.id == target_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="QR session not found")
    if target_token and session.token != target_token:
        raise HTTPException(status_code=400, detail="Invalid QR token")

    now = datetime.now(timezone.utc)
    expires_at = session.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= now:
        session.status = "expired"
        db.commit()
        raise HTTPException(status_code=400, detail="QR session has expired")

    session.user_id = current_user.id
    session.status = "approved"
    db.commit()
    return {"status": "approved"}


@router.post("/qr/regenerate", response_model=schemas.UserMeOut)
def regenerate_user_qr_code(
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """Regenerate the authenticated user's persistent QR code."""
    current_user.qr_code = generate_user_qr_code()
    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    return _profile_with_activity(current_user, db, include_private_me=True)


@router.get("/qr/profile", response_model=schemas.UserOut)
def lookup_profile_by_qr_code(
    code: str,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """Resolve a user's personal QR code (minichat:user:...) to their profile."""
    normalized = code.strip()
    if not normalized:
        raise HTTPException(status_code=400, detail="QR code is required")

    target_user = (
        db.query(models.UserAccount)
        .filter(models.UserAccount.qr_code == normalized)
        .first()
    )
    if not target_user and normalized.startswith("minichat:user:"):
        handle = normalized[len("minichat:user:"):].strip()
        if handle:
            target_user = (
                db.query(models.UserAccount)
                .filter(models.UserAccount.username == handle)
                .first()
            )
    if not target_user:
        raise HTTPException(status_code=404, detail="Profile not found for this QR code")

    return _profile_with_activity(target_user, db)


@router.get("/public/profile/{username}", response_model=schemas.PublicProfileOut)
def get_public_profile(
    username: str,
    db: Session = Depends(database.get_read_db),
) -> Any:
    """Return a public profile card by username (case-insensitive) respecting privacy settings."""
    handle = username.strip().lstrip("@")
    if not handle:
        raise HTTPException(status_code=400, detail="Username is required")

    target_user = (
        db.query(models.UserAccount)
        .filter(func.lower(models.UserAccount.username) == handle.lower())
        .first()
    )
    if not target_user:
        raise HTTPException(status_code=404, detail="Profile not found")

    if not target_user.qr_code:
        write_db = database.SessionLocal()
        try:
            u_write = write_db.query(models.UserAccount).filter_by(id=target_user.id).first()
            if u_write and not u_write.qr_code:
                u_write.qr_code = generate_user_qr_code()
                write_db.commit()
                target_user.qr_code = u_write.qr_code
        finally:
            write_db.close()

    people_connected = (
        db.query(func.count(models.Contact.id))
        .filter(models.Contact.user_id == target_user.id)
        .scalar()
        or 0
    )

    show_photo = (target_user.profile_photo_privacy or "Everybody") == "Everybody"
    show_bio = (target_user.bio_privacy or "Everybody") == "Everybody"
    show_last_seen = (target_user.last_seen_privacy or "Everybody") == "Everybody"

    return schemas.PublicProfileOut(
        id=target_user.id,
        username=target_user.username,
        full_name=target_user.full_name,
        avatar_url=target_user.avatar_url if show_photo else None,
        cover_url=target_user.cover_url if show_photo else None,
        location=target_user.location,
        bio=target_user.bio if show_bio else None,
        website=target_user.website if show_bio else None,
        education=target_user.education if show_bio else [],
        social_links=target_user.social_links if show_bio else [],
        interests=target_user.interests if show_bio else [],
        is_online=bool(target_user.is_online) if show_last_seen else False,
        availability_status=target_user.availability_status if show_last_seen else None,
        last_seen_at=target_user.last_seen_at if show_last_seen else None,
        people_connected_count=max(people_connected, target_user.people_connected_count or 0),
        qr_code=target_user.qr_code,
        is_contact=False,
        is_blocked=False,
    )


@router.get("/qr/devices")
def list_linked_devices(
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """List devices linked via QR login as well as signed-in Web/Desktop sessions."""
    qr_rows = (
        db.query(models.QRLoginSession)
        .filter(
            models.QRLoginSession.user_id == current_user.id,
            models.QRLoginSession.status == "approved",
        )
        .order_by(models.QRLoginSession.created_at.desc())
        .all()
    )
    web_sessions = (
        db.query(models.ActiveSession)
        .filter(
            models.ActiveSession.user_id == current_user.id,
            models.ActiveSession.device_type.in_(["web", "desktop"]),
        )
        .order_by(models.ActiveSession.last_active_at.desc())
        .all()
    )

    results = []
    seen_names: set[str] = set()

    for row in qr_rows:
        name = row.device_name or "Linked Device"
        seen_names.add(name)
        results.append(
            {
                "id": str(row.id),
                "device_name": name,
                "linked_at": row.created_at.isoformat() if row.created_at else None,
            }
        )

    for sess in web_sessions:
        name = sess.device_name or "MiniChat Web"
        if name in seen_names:
            continue
        seen_names.add(name)
        results.append(
            {
                "id": str(sess.id),
                "device_name": name,
                "linked_at": sess.created_at.isoformat() if sess.created_at else None,
            }
        )

    return results


@router.delete("/qr/devices/{device_id}")
def unlink_qr_device(
    device_id: UUID,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """Unlink a QR-linked or Web/Desktop device for the current user."""
    qr_row = (
        db.query(models.QRLoginSession)
        .filter(
            models.QRLoginSession.id == device_id,
            models.QRLoginSession.user_id == current_user.id,
        )
        .first()
    )
    if qr_row:
        if qr_row.device_name:
            db.query(models.ActiveSession).filter(
                models.ActiveSession.user_id == current_user.id,
                models.ActiveSession.device_name == qr_row.device_name,
            ).delete()
        db.delete(qr_row)
        db.commit()
        return {"status": "unlinked"}

    session_row = (
        db.query(models.ActiveSession)
        .filter(
            models.ActiveSession.id == device_id,
            models.ActiveSession.user_id == current_user.id,
        )
        .first()
    )
    if not session_row:
        raise HTTPException(status_code=404, detail="Linked device not found")
    db.delete(session_row)
    db.commit()
    return {"status": "unlinked"}


# ---------------------------------------------------------------------------
# Unified Phone / Email OTP Auth + Chat Backup Endpoints
# ---------------------------------------------------------------------------


def _normalize_phone(raw: str) -> str:
    cleaned = "".join(ch for ch in raw.strip() if ch.isdigit() or ch == "+")
    if not cleaned:
        return ""
    if not cleaned.startswith("+"):
        cleaned = f"+{cleaned}"
    digits = "".join(ch for ch in cleaned if ch.isdigit())
    if len(digits) < 7 or len(digits) > 15:
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid phone number with country code (e.g. +15551234567).",
        )
    return f"+{digits}"


def _normalize_email(raw: str) -> str:
    cleaned = raw.strip().lower()
    if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    return cleaned


def _find_user_by_channel(
    db: Session, channel: str, normalized_identifier: str
) -> Optional[models.UserAccount]:
    if channel == "email":
        return (
            db.query(models.UserAccount)
            .filter(
                or_(
                    func.lower(models.UserAccount.email) == normalized_identifier,
                    func.lower(models.UserAccount.recovery_email) == normalized_identifier,
                )
            )
            .first()
        )
    # Phone lookup: compare stripped digits so formatted legacy phones still match
    target_digits = "".join(ch for ch in normalized_identifier if ch.isdigit())
    exact = (
        db.query(models.UserAccount)
        .filter(models.UserAccount.phone == normalized_identifier)
        .first()
    )
    if exact:
        return exact
    candidates = (
        db.query(models.UserAccount)
        .filter(models.UserAccount.phone.isnot(None))
        .all()
    )
    for candidate in candidates:
        cand_digits = "".join(ch for ch in (candidate.phone or "") if ch.isdigit())
        if cand_digits and cand_digits == target_digits:
            return candidate
    return None


def _generate_numeric_otp(length: int = 6) -> str:
    return "".join(str(secrets.randbelow(10)) for _ in range(length))


def _hash_otp(channel: str, identifier: str, code: str) -> str:
    return hashlib.sha256(f"{channel}:{identifier}:{code.strip()}".encode("utf-8")).hexdigest()


def _send_sms_via_twilio(to_phone: str, body: str) -> bool:
    sid = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
    token = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
    from_number = os.getenv("TWILIO_FROM_NUMBER", "").strip()
    if not (sid and token and from_number):
        return False
    try:
        import urllib.parse
        import urllib.request

        url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"
        data = urllib.parse.urlencode(
            {"To": to_phone, "From": from_number, "Body": body}
        ).encode("utf-8")
        req = urllib.request.Request(url, data=data, method="POST")
        auth_bytes = base64.b64encode(f"{sid}:{token}".encode("utf-8")).decode("ascii")
        req.add_header("Authorization", f"Basic {auth_bytes}")
        with urllib.request.urlopen(req, timeout=10) as resp:
            return 200 <= resp.status < 300
    except Exception as sms_err:
        print(f"[Auth OTP] Twilio SMS delivery failed for {to_phone}: {sms_err}")
        return False


def _format_bytes_human(num_bytes: int) -> str:
    if not num_bytes or num_bytes <= 0:
        return "0 B"
    units = ["B", "KB", "MB", "GB"]
    size = float(num_bytes)
    idx = 0
    while size >= 1024 and idx < len(units) - 1:
        size /= 1024.0
        idx += 1
    return f"{size:.1f} {units[idx]}" if idx > 0 else f"{int(size)} {units[idx]}"


def _build_backup_metadata(
    db: Session, user: models.UserAccount
) -> schemas.BackupMetadataOut:
    setting = (
        db.query(models.UserBackupSetting)
        .filter_by(user_id=user.id)
        .first()
    )
    if not setting:
        setting = models.UserBackupSetting(
            user_id=user.id,
            provider="none",
            auto_backup_frequency="weekly",
            include_videos=False,
            include_media=True,
            e2e_encrypted=False,
            e2e_secret_type="none",
        )
        db.add(setting)
        db.commit()
        db.refresh(setting)

    conv_ids = [
        m.conversation_id
        for m in db.query(models.ConversationMember).filter_by(user_id=user.id).all()
    ]
    msg_count = (
        db.query(models.Message)
        .filter(models.Message.conversation_id.in_(conv_ids))
        .count()
        if conv_ids
        else 0
    )
    contacts_count = db.query(models.Contact).filter_by(user_id=user.id).count()
    # Rough estimate: ~480 bytes per serialized message + 2KB per conversation/contact metadata
    est_bytes = max(1024, msg_count * 480 + len(conv_ids) * 1024 + contacts_count * 256)
    has_secret = bool(setting.e2e_secret_hash)
    secret_type = setting.e2e_secret_type if has_secret and setting.e2e_secret_type in ("passcode", "password") else "none"

    return schemas.BackupMetadataOut(
        provider=setting.provider or "none",
        account_label=setting.account_label,
        auto_backup_frequency=setting.auto_backup_frequency or "weekly",
        include_videos=bool(setting.include_videos),
        include_media=bool(setting.include_media),
        e2e_encrypted=bool(setting.e2e_encrypted) and has_secret,
        has_e2e_secret=has_secret,
        e2e_secret_type=secret_type,  # type: ignore[arg-type]
        last_backup_at=setting.last_backup_at,
        last_backup_size_bytes=int(setting.last_backup_size_bytes or 0),
        formatted_last_backup_size=_format_bytes_human(int(setting.last_backup_size_bytes or 0)),
        last_backup_message_count=int(setting.last_backup_message_count or 0),
        last_backup_conversation_count=int(setting.last_backup_conversation_count or 0),
        last_backup_filename=setting.last_backup_filename,
        current_conversations_count=len(conv_ids),
        current_messages_count=msg_count,
        current_contacts_count=contacts_count,
        estimated_size_bytes=est_bytes,
        formatted_estimated_size=_format_bytes_human(est_bytes),
    )


def _generate_unique_username(db: Session, base_seed: str) -> str:
    import re

    clean = re.sub(r"[^a-z0-9._]", "", base_seed.lower())[:20] or "user"
    candidate = clean
    for _ in range(25):
        exists = (
            db.query(models.UserAccount)
            .filter(func.lower(models.UserAccount.username) == candidate)
            .first()
        )
        if not exists:
            return candidate
        candidate = f"{clean[:14]}{secrets.randbelow(9000) + 1000}"
    return f"user_{secrets.token_hex(4)}"


@router.post("/otp/request", response_model=schemas.OtpRequestOut)
def request_auth_otp(
    payload: schemas.OtpRequestIn,
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Unified registration & login OTP request.
    Supports both 'phone' and 'email' channels.
    """
    channel = payload.channel
    normalized = (
        _normalize_phone(payload.identifier)
        if channel == "phone"
        else _normalize_email(payload.identifier)
    )

    now = datetime.now(timezone.utc)
    recent = (
        db.query(models.AuthOtpChallenge)
        .filter(
            models.AuthOtpChallenge.channel == channel,
            models.AuthOtpChallenge.identifier == normalized,
            models.AuthOtpChallenge.consumed.is_(False),
        )
        .order_by(models.AuthOtpChallenge.created_at.desc())
        .first()
    )
    if recent and recent.created_at:
        created = recent.created_at
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        if (now - created) < timedelta(seconds=25):
            wait_sec = max(1, 25 - int((now - created).total_seconds()))
            raise HTTPException(
                status_code=429,
                detail=f"Please wait {wait_sec}s before requesting a new code.",
            )

    # Mark previous active OTPs as consumed
    db.query(models.AuthOtpChallenge).filter(
        models.AuthOtpChallenge.channel == channel,
        models.AuthOtpChallenge.identifier == normalized,
        models.AuthOtpChallenge.consumed.is_(False),
    ).update({"consumed": True})

    code = _generate_numeric_otp(6)
    challenge = models.AuthOtpChallenge(
        channel=channel,
        identifier=normalized,
        code_hash=_hash_otp(channel, normalized, code),
        expires_at=now + timedelta(minutes=10),
        attempts=0,
        consumed=False,
    )
    db.add(challenge)
    db.commit()

    existing_user = _find_user_by_channel(db, channel, normalized)
    is_prod = os.getenv("APP_ENV", "development").lower() == "production"
    allow_dev_code = (not is_prod) or os.getenv("OTP_DEV_MODE", "true").lower() in ("true", "1", "yes")

    delivery_mode = "dev"
    dev_code: Optional[str] = None
    message = f"We sent a 6-digit verification code to {normalized}."

    if channel == "email":
        delivery = send_otp_verification_email(
            email=normalized,
            code=code,
            channel="email",
            identifier=normalized,
            name=(
                existing_user.username
                if (
                    existing_user
                    and (existing_user.full_name or "").strip() != "MiniChat User"
                    and existing_user.username
                )
                else None
            ),
            expire_minutes=10,
            purpose="registration" if not existing_user else "login",
        )
        if delivery.get("sent") and delivery.get("method") == "smtp":
            delivery_mode = "smtp"
            dev_code = None
            message = f"We sent a 6-digit verification code to {normalized}."
        elif delivery.get("method") == "smtp_failed":
            raise HTTPException(
                status_code=502,
                detail="Could not send verification email right now. Please try again.",
            )
        else:
            delivery_mode = "dev"
            if allow_dev_code:
                dev_code = code
                message = f"Verification code ready for {normalized} (SMTP not configured yet)."
    else:
        sent_sms = _send_sms_via_twilio(
            normalized,
            f"Your MiniChat verification code is {code[:3]}-{code[3:]}. Do not share this code with anyone.",
        )
        if sent_sms:
            delivery_mode = "sms"
            dev_code = None
            message = f"We sent a 6-digit SMS verification code to {normalized}."
        elif existing_user and existing_user.email:
            delivery = send_otp_verification_email(
                email=existing_user.email,
                code=code,
                channel="phone",
                identifier=normalized,
                name=(
                    existing_user.username
                    if (
                        (existing_user.full_name or "").strip() != "MiniChat User"
                        and existing_user.username
                    )
                    else None
                ),
                expire_minutes=10,
                purpose="login",
            )
            if delivery.get("sent") and delivery.get("method") == "smtp":
                delivery_mode = "smtp"
                dev_code = None
                message = f"We sent your verification code for {normalized} to {existing_user.email}."
            else:
                delivery_mode = "dev"
                if allow_dev_code:
                    dev_code = code
                    message = f"Verification code ready for {normalized} (SMS/SMTP not configured yet)."
        else:
            delivery_mode = "dev"
            if allow_dev_code:
                dev_code = code
                message = f"SMS provider not configured — use dev code for {normalized}."
            print(f"[Auth OTP] Phone OTP for {normalized}: {code}")

    return schemas.OtpRequestOut(
        success=True,
        channel=channel,
        identifier=normalized,
        is_existing_user=bool(existing_user),
        expires_in_seconds=600,
        delivery_mode=delivery_mode,  # type: ignore[arg-type]
        dev_code=dev_code,
        message=message,
    )


@router.post("/otp/verify", response_model=schemas.OtpVerifyOut)
def verify_auth_otp(
    payload: schemas.OtpVerifyIn,
    background_tasks: BackgroundTasks,
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Verify a 6-digit phone or email OTP.
    Automatically signs in an existing user or creates a new account.
    """
    channel = payload.channel
    normalized = (
        _normalize_phone(payload.identifier)
        if channel == "phone"
        else _normalize_email(payload.identifier)
    )
    submitted_code = "".join(ch for ch in payload.code.strip() if ch.isdigit())
    if len(submitted_code) != 6:
        raise HTTPException(status_code=400, detail="Please enter the 6-digit verification code.")

    challenge = (
        db.query(models.AuthOtpChallenge)
        .filter(
            models.AuthOtpChallenge.channel == channel,
            models.AuthOtpChallenge.identifier == normalized,
            models.AuthOtpChallenge.consumed.is_(False),
        )
        .order_by(models.AuthOtpChallenge.created_at.desc())
        .first()
    )
    if not challenge:
        raise HTTPException(status_code=400, detail="Verification code expired or invalid. Please request a new one.")

    now = datetime.now(timezone.utc)
    expires_at = challenge.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= now:
        challenge.consumed = True
        db.commit()
        raise HTTPException(status_code=400, detail="This verification code has expired. Please request a new one.")

    if challenge.attempts >= 5:
        challenge.consumed = True
        db.commit()
        raise HTTPException(status_code=429, detail="Too many incorrect attempts. Please request a new code.")

    expected_hash = _hash_otp(channel, normalized, submitted_code)
    if not hmac.compare_digest(str(challenge.code_hash), expected_hash):
        challenge.attempts += 1
        db.commit()
        remaining = max(0, 5 - challenge.attempts)
        raise HTTPException(
            status_code=400,
            detail=f"Incorrect verification code. {remaining} attempt{'s' if remaining != 1 else ''} remaining.",
        )

    challenge.consumed = True
    db.commit()

    user = _find_user_by_channel(db, channel, normalized)
    is_new_user = False

    if not user:
        is_new_user = True
        if channel == "email":
            seed = normalized.split("@")[0]
            user_email = normalized
            user_phone = None
        else:
            digits = "".join(ch for ch in normalized if ch.isdigit())
            seed = f"user{digits[-4:]}" if len(digits) >= 4 else f"user{digits}"
            user_email = f"phone_{digits}@phone.minichat.local"
            user_phone = normalized

        unique_username = _generate_unique_username(db, seed)
        user = models.UserAccount(
            full_name="MiniChat User",
            username=unique_username,
            email=user_email,
            phone=user_phone,
            password_hash=auth.get_password_hash(secrets.token_urlsafe(24)),
            qr_code=generate_user_qr_code(),
        )
        db.add(user)
        try:
            db.commit()
        except IntegrityError as err:
            db.rollback()
            raise HTTPException(status_code=409, detail="Could not create account. Please try again.") from err
        db.refresh(user)
        # Welcome email is sent once the user completes Profile Setup via PUT /api/auth/me
        # so it greets them with their chosen full name and @username.

    # Record active session if device info provided
    if payload.device_name:
        existing_session = (
            db.query(models.ActiveSession)
            .filter_by(user_id=user.id, device_name=payload.device_name)
            .first()
        )
        if existing_session:
            existing_session.last_active_at = now
            existing_session.is_current = True
        else:
            db.add(
                models.ActiveSession(
                    user_id=user.id,
                    device_name=payload.device_name,
                    device_type=payload.device_type or "mobile",
                    is_current=True,
                    last_active_at=now,
                )
            )
        db.commit()

    access_token = auth.create_access_token(
        data={"sub": user.username, "uid": str(user.id)},
        expires_delta=timedelta(minutes=auth.ACCESS_TOKEN_EXPIRE_MINUTES),
    )

    backup_info = _build_backup_metadata(db, user)
    has_backup = bool(backup_info.last_backup_at is not None)
    requires_profile_setup = is_new_user or (user.full_name == "MiniChat User")

    return schemas.OtpVerifyOut(
        access_token=access_token,
        token_type="bearer",
        is_new_user=is_new_user,
        requires_two_step=bool(user.two_step_verification) and not is_new_user,
        requires_profile_setup=requires_profile_setup,
        has_backup=has_backup,
        backup_info=backup_info,
        user=schemas.UserOut.model_validate(user),
    )


@router.get("/backup/settings", response_model=schemas.BackupMetadataOut)
def get_backup_settings(
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    return _build_backup_metadata(db, current_user)


@router.put("/backup/settings", response_model=schemas.BackupMetadataOut)
def update_backup_settings(
    payload: schemas.BackupSettingsUpdateIn,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    setting = (
        db.query(models.UserBackupSetting)
        .filter_by(user_id=current_user.id)
        .first()
    )
    if not setting:
        setting = models.UserBackupSetting(user_id=current_user.id)
        db.add(setting)

    # Enforce E2E backup password/passcode if configured on this account
    if setting.e2e_secret_hash:
        if not payload.e2e_secret or not auth.verify_password(
            payload.e2e_secret.strip(), str(setting.e2e_secret_hash)
        ):
            raise HTTPException(
                status_code=403,
                detail="Please enter your correct end-to-end backup password or passcode before backing up.",
            )

    if payload.provider is not None:
        setting.provider = payload.provider
    if payload.account_label is not None:
        setting.account_label = payload.account_label.strip() or None
    if payload.auto_backup_frequency is not None:
        setting.auto_backup_frequency = payload.auto_backup_frequency
    if payload.include_videos is not None:
        setting.include_videos = payload.include_videos
    if payload.include_media is not None:
        setting.include_media = payload.include_media
    if payload.e2e_encrypted is not None:
        setting.e2e_encrypted = payload.e2e_encrypted

    db.commit()
    db.refresh(setting)
    return _build_backup_metadata(db, current_user)


@router.post("/backup/e2e/setup", response_model=schemas.BackupMetadataOut)
def setup_backup_e2e_secret(
    payload: schemas.BackupE2eSetupIn,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Set up or change the user's End-to-End Encrypted Backup password or 6-digit passcode.
    Stored only as a bcrypt hash so the server never retains the plaintext secret.
    """
    secret_clean = payload.secret.strip()
    if payload.secret_type == "passcode":
        if not secret_clean.isdigit() or len(secret_clean) != 6:
            raise HTTPException(
                status_code=400,
                detail="Backup passcode must be exactly 6 digits.",
            )
    elif len(secret_clean) < 6:
        raise HTTPException(
            status_code=400,
            detail="Backup password must be at least 6 characters long.",
        )

    setting = (
        db.query(models.UserBackupSetting)
        .filter_by(user_id=current_user.id)
        .first()
    )
    if not setting:
        setting = models.UserBackupSetting(user_id=current_user.id)
        db.add(setting)

    # If an E2E secret is already set, require current_secret to change it
    if setting.e2e_secret_hash:
        if not payload.current_secret or not auth.verify_password(
            payload.current_secret.strip(), str(setting.e2e_secret_hash)
        ):
            raise HTTPException(
                status_code=403,
                detail="Your current backup password or passcode is incorrect.",
            )

    setting.e2e_secret_type = payload.secret_type
    setting.e2e_secret_hash = auth.get_password_hash(secret_clean)
    setting.e2e_encrypted = True
    db.commit()
    db.refresh(setting)
    return _build_backup_metadata(db, current_user)


@router.post("/backup/e2e/verify")
def verify_backup_e2e_secret(
    payload: schemas.BackupE2eVerifyIn,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """Verify the user's End-to-End Backup password or 6-digit passcode."""
    setting = (
        db.query(models.UserBackupSetting)
        .filter_by(user_id=current_user.id)
        .first()
    )
    if not setting or not setting.e2e_secret_hash:
        return {"valid": True, "message": "No end-to-end backup secret configured."}

    if not auth.verify_password(payload.secret.strip(), str(setting.e2e_secret_hash)):
        raise HTTPException(
            status_code=403,
            detail="Incorrect backup password or passcode.",
        )
    return {"valid": True, "message": "Backup secret verified."}


@router.post("/backup/e2e/disable", response_model=schemas.BackupMetadataOut)
def disable_backup_e2e_secret(
    payload: schemas.BackupE2eDisableIn,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """Turn off End-to-End Encrypted Backup after verifying the current secret."""
    setting = (
        db.query(models.UserBackupSetting)
        .filter_by(user_id=current_user.id)
        .first()
    )
    if not setting or not setting.e2e_secret_hash:
        return _build_backup_metadata(db, current_user)

    if not auth.verify_password(payload.current_secret.strip(), str(setting.e2e_secret_hash)):
        raise HTTPException(
            status_code=403,
            detail="Incorrect backup password or passcode.",
        )

    setting.e2e_secret_hash = None
    setting.e2e_secret_type = "none"
    setting.e2e_encrypted = False
    db.commit()
    db.refresh(setting)
    return _build_backup_metadata(db, current_user)


@router.post("/backup/create")
def create_chat_backup(
    payload: schemas.BackupCreateIn,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Build a complete chat backup archive for the user so the mobile client can
    optionally encrypt it and save it to iCloud Drive, Google Drive (Gmail),
    OneDrive, Dropbox, or local Files via the OS share/save sheet.
    """
    setting = (
        db.query(models.UserBackupSetting)
        .filter_by(user_id=current_user.id)
        .first()
    )
    if not setting:
        setting = models.UserBackupSetting(user_id=current_user.id)
        db.add(setting)

    # Enforce E2E backup password/passcode if configured on this account
    if setting.e2e_secret_hash:
        if not payload.e2e_secret or not auth.verify_password(
            payload.e2e_secret.strip(), str(setting.e2e_secret_hash)
        ):
            raise HTTPException(
                status_code=403,
                detail="Please enter your correct end-to-end backup password or passcode before backing up.",
            )

    if payload.provider is not None:
        setting.provider = payload.provider
    if payload.account_label is not None:
        setting.account_label = payload.account_label.strip() or None
    if payload.include_videos is not None:
        setting.include_videos = payload.include_videos
    if payload.include_media is not None:
        setting.include_media = payload.include_media
    if payload.e2e_encrypted is not None:
        setting.e2e_encrypted = payload.e2e_encrypted

    memberships = (
        db.query(models.ConversationMember)
        .filter_by(user_id=current_user.id)
        .all()
    )
    conv_ids = [m.conversation_id for m in memberships]
    conversations = (
        db.query(models.Conversation)
        .filter(models.Conversation.id.in_(conv_ids))
        .all()
        if conv_ids
        else []
    )

    include_media = bool(setting.include_media)
    include_videos = bool(setting.include_videos)

    serialized_conversations = []
    total_messages = 0
    for conv in conversations:
        msgs = (
            db.query(models.Message)
            .filter(
                models.Message.conversation_id == conv.id,
                models.Message.is_deleted.is_(False),
            )
            .order_by(models.Message.created_at.asc())
            .all()
        )
        serialized_msgs = []
        for m in msgs:
            media_type = m.media_type
            media_url = m.media_url
            if not include_media:
                media_url = None
            elif not include_videos and media_type and "video" in media_type.lower():
                media_url = None

            serialized_msgs.append(
                {
                    "id": str(m.id),
                    "sender_id": str(m.sender_id),
                    "is_me": str(m.sender_id) == str(current_user.id),
                    "text": m.text,
                    "media_url": media_url,
                    "media_type": media_type if media_url else None,
                    "audio_waveform": m.audio_waveform,
                    "audio_duration": m.audio_duration,
                    "poll_data": m.poll_data,
                    "location_data": m.location_data,
                    "reply_to_id": str(m.reply_to_id) if m.reply_to_id else None,
                    "reply_target_snapshot": m.reply_target_snapshot,
                    "is_edited": bool(m.is_edited),
                    "is_pinned": bool(m.is_pinned),
                    "created_at": m.created_at.isoformat() if m.created_at else None,
                }
            )
        total_messages += len(serialized_msgs)
        member_ids = [
            str(cm.user_id)
            for cm in db.query(models.ConversationMember)
            .filter_by(conversation_id=conv.id)
            .all()
        ]
        serialized_conversations.append(
            {
                "id": str(conv.id),
                "name": conv.name,
                "username": conv.username,
                "handle": conv.handle,
                "conversation_type": conv.conversation_type,
                "description": conv.description,
                "avatar_url": conv.avatar_url,
                "avatar_tone": conv.avatar_tone,
                "member_ids": member_ids,
                "created_at": conv.created_at.isoformat() if conv.created_at else None,
                "messages": serialized_msgs,
            }
        )

    contacts = db.query(models.Contact).filter_by(user_id=current_user.id).all()
    serialized_contacts = [
        {
            "contact_user_id": str(c.contact_user_id),
            "nickname": c.nickname,
            "is_favorite": bool(c.is_favorite),
        }
        for c in contacts
    ]

    now = datetime.now(timezone.utc)
    backup_payload = {
        "schema_version": 1,
        "app": "MiniChat",
        "created_at": now.isoformat(),
        "provider": setting.provider or "local",
        "account_label": setting.account_label,
        "owner": {
            "id": str(current_user.id),
            "username": current_user.username,
            "full_name": current_user.full_name,
            "phone": current_user.phone,
            "email": current_user.email,
            "bio": current_user.bio,
            "avatar_url": current_user.avatar_url,
        },
        "contacts": serialized_contacts,
        "conversations": serialized_conversations,
        "stats": {
            "conversations_count": len(serialized_conversations),
            "messages_count": total_messages,
            "contacts_count": len(serialized_contacts),
        },
    }

    import json

    encoded_bytes = len(json.dumps(backup_payload).encode("utf-8"))
    date_tag = now.strftime("%Y%m%d-%H%M")
    filename = payload.filename or f"minichat-backup-{current_user.username}-{date_tag}.mcbackup"

    setting.last_backup_at = now
    setting.last_backup_size_bytes = encoded_bytes
    setting.last_backup_message_count = total_messages
    setting.last_backup_conversation_count = len(serialized_conversations)
    setting.last_backup_filename = filename
    db.commit()
    db.refresh(setting)

    return {
        "success": True,
        "filename": filename,
        "metadata": _build_backup_metadata(db, current_user),
        "backup_payload": backup_payload,
    }


@router.post("/backup/restore")
def restore_chat_backup(
    payload: schemas.BackupRestoreIn,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    """
    Restore chats, messages, contacts, and profile bio from a decrypted
    MiniChat backup archive (from iCloud Drive, Google Drive, OneDrive, or Files).
    """
    data = payload.backup_data
    if not isinstance(data, dict) or data.get("app") != "MiniChat":
        raise HTTPException(
            status_code=400,
            detail="This file is not a valid MiniChat backup archive.",
        )

    restored_contacts = 0
    restored_conversations = 0
    restored_messages = 0

    # 1. Restore profile bio/name if current account still has defaults
    owner = data.get("owner") or {}
    if isinstance(owner, dict):
        if owner.get("bio") and not current_user.bio:
            current_user.bio = str(owner["bio"])
        if owner.get("full_name") and current_user.full_name == "MiniChat User":
            current_user.full_name = str(owner["full_name"])

    # 2. Restore contacts (only for users that exist in DB)
    for item in data.get("contacts") or []:
        try:
            contact_uid = UUID(str(item.get("contact_user_id")))
        except Exception:
            continue
        if contact_uid == current_user.id:
            continue
        target_user = db.query(models.UserAccount).filter_by(id=contact_uid).first()
        if not target_user:
            continue
        exists = (
            db.query(models.Contact)
            .filter_by(user_id=current_user.id, contact_user_id=contact_uid)
            .first()
        )
        if not exists:
            db.add(
                models.Contact(
                    user_id=current_user.id,
                    contact_user_id=contact_uid,
                    nickname=item.get("nickname"),
                    is_favorite=bool(item.get("is_favorite", False)),
                )
            )
            restored_contacts += 1

    # 3. Restore conversations & missing messages
    for conv_item in data.get("conversations") or []:
        if not isinstance(conv_item, dict):
            continue
        conv_uuid: Optional[UUID] = None
        try:
            conv_uuid = UUID(str(conv_item.get("id")))
        except Exception:
            conv_uuid = None

        conv = (
            db.query(models.Conversation).filter_by(id=conv_uuid).first()
            if conv_uuid
            else None
        )
        if not conv:
            conv_type = conv_item.get("conversation_type")
            if conv_type not in ("direct", "group", "channel", "saved"):
                conv_type = "direct"
            conv = models.Conversation(
                name=str(conv_item.get("name") or "Restored Chat")[:255],
                username=conv_item.get("username"),
                conversation_type=conv_type,
                is_team=conv_type in ("group", "channel"),
                description=conv_item.get("description"),
                avatar_url=conv_item.get("avatar_url"),
                avatar_tone=conv_item.get("avatar_tone") or "coral",
                created_by=current_user.id,
            )
            db.add(conv)
            db.flush()
            restored_conversations += 1

        # Ensure current user is a member
        my_membership = (
            db.query(models.ConversationMember)
            .filter_by(conversation_id=conv.id, user_id=current_user.id)
            .first()
        )
        if not my_membership:
            db.add(
                models.ConversationMember(
                    conversation_id=conv.id,
                    user_id=current_user.id,
                    role="owner",
                )
            )

        for msg_item in conv_item.get("messages") or []:
            if not isinstance(msg_item, dict):
                continue
            msg_uuid: Optional[UUID] = None
            try:
                msg_uuid = UUID(str(msg_item.get("id")))
            except Exception:
                msg_uuid = None

            if msg_uuid and db.query(models.Message).filter_by(id=msg_uuid).first():
                continue

            sender_uid = current_user.id
            if not msg_item.get("is_me") and msg_item.get("sender_id"):
                try:
                    cand_uid = UUID(str(msg_item["sender_id"]))
                    if db.query(models.UserAccount).filter_by(id=cand_uid).first():
                        sender_uid = cand_uid
                except Exception:
                    pass

            created_dt = datetime.now(timezone.utc)
            if msg_item.get("created_at"):
                try:
                    created_dt = datetime.fromisoformat(str(msg_item["created_at"]))
                except Exception:
                    pass

            msg = models.Message(
                conversation_id=conv.id,
                sender_id=sender_uid,
                text=msg_item.get("text"),
                media_url=msg_item.get("media_url"),
                media_type=msg_item.get("media_type"),
                audio_waveform=msg_item.get("audio_waveform"),
                audio_duration=msg_item.get("audio_duration"),
                poll_data=msg_item.get("poll_data"),
                location_data=msg_item.get("location_data"),
                is_edited=bool(msg_item.get("is_edited", False)),
                is_pinned=bool(msg_item.get("is_pinned", False)),
                status="read",
                created_at=created_dt,
            )
            db.add(msg)
            restored_messages += 1

    db.commit()
    return {
        "success": True,
        "restored_conversations": restored_conversations,
        "restored_messages": restored_messages,
        "restored_contacts": restored_contacts,
        "message": (
            f"Restored {restored_messages} messages across "
            f"{restored_conversations} conversations and {restored_contacts} contacts."
        ),
    }


def _get_or_create_user_preferences(
    db: Session, user_id: UUID
) -> models.UserPreference:
    pref = db.query(models.UserPreference).filter_by(user_id=user_id).first()
    if not pref:
        pref = models.UserPreference(
            user_id=user_id,
            language="en",
            notification_settings={},
            connected_accounts={},
        )
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return pref


DEFAULT_NOTIFICATION_SETTINGS = {
    "messages_enabled": True,
    "groups_enabled": True,
    "mentions_enabled": True,
    "calls_enabled": True,
    "stories_enabled": True,
    "marketing_enabled": False,
    "in_app_sounds": True,
    "in_app_vibrate": True,
    "in_app_preview": True,
    "show_message_preview": True,
    "sound": "Chime",
    "vibration": "Default",
    "preview_mode": "Name & Message",
}


@router.get("/notification-settings", response_model=schemas.NotificationSettingsSchema)
def get_notification_settings(
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    pref = _get_or_create_user_preferences(db, current_user.id)
    merged = dict(DEFAULT_NOTIFICATION_SETTINGS)
    if isinstance(pref.notification_settings, dict):
        merged.update(pref.notification_settings)
    if pref.sound_enabled is not None and "in_app_sounds" not in (pref.notification_settings or {}):
        merged["in_app_sounds"] = bool(pref.sound_enabled)
    if pref.vibration_enabled is not None and "in_app_vibrate" not in (pref.notification_settings or {}):
        merged["in_app_vibrate"] = bool(pref.vibration_enabled)
    if pref.preview_message is not None and "show_message_preview" not in (pref.notification_settings or {}):
        merged["show_message_preview"] = bool(pref.preview_message)
    return schemas.NotificationSettingsSchema(**merged)


@router.put("/notification-settings", response_model=schemas.NotificationSettingsSchema)
def update_notification_settings(
    payload: schemas.NotificationSettingsSchema,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    pref = _get_or_create_user_preferences(db, current_user.id)
    data = payload.model_dump()
    pref.notification_settings = data
    pref.sound_enabled = bool(data.get("in_app_sounds", True))
    pref.vibration_enabled = bool(data.get("in_app_vibrate", True))
    pref.preview_message = bool(data.get("show_message_preview", True))
    pref.updated_at = datetime.now(timezone.utc)
    db.add(pref)
    db.commit()
    db.refresh(pref)
    return schemas.NotificationSettingsSchema(**data)


@router.get("/language", response_model=schemas.LanguagePreferenceSchema)
def get_language_preference(
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    pref = _get_or_create_user_preferences(db, current_user.id)
    return schemas.LanguagePreferenceSchema(language=pref.language or "en")


@router.put("/language", response_model=schemas.LanguagePreferenceSchema)
def update_language_preference(
    payload: schemas.LanguagePreferenceSchema,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    pref = _get_or_create_user_preferences(db, current_user.id)
    pref.language = (payload.language or "en").strip()[:32]
    pref.updated_at = datetime.now(timezone.utc)
    db.add(pref)
    db.commit()
    db.refresh(pref)
    return schemas.LanguagePreferenceSchema(language=pref.language or "en")


ALLOWED_CONNECTED_PROVIDERS = {"google", "apple", "linkedin", "github"}


@router.get("/connected-accounts")
def get_connected_accounts(
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    pref = _get_or_create_user_preferences(db, current_user.id)
    raw = dict(pref.connected_accounts or {}) if isinstance(pref.connected_accounts, dict) else {}
    # If the user signed up with a Gmail address and hasn't explicitly unlinked Google, reflect their real email
    if "google" not in raw and current_user.email and current_user.email.lower().endswith("@gmail.com"):
        raw["google"] = {
            "connected": True,
            "account_label": current_user.email,
            "connected_at": current_user.created_at.isoformat() if current_user.created_at else None,
        }
    accounts = []
    for provider in ("google", "apple", "linkedin", "github"):
        entry = raw.get(provider)
        is_connected = bool(isinstance(entry, dict) and entry.get("connected"))
        accounts.append(
            {
                "provider": provider,
                "connected": is_connected,
                "account_label": entry.get("account_label") if is_connected else None,
                "connected_at": entry.get("connected_at") if is_connected else None,
            }
        )
    return {"accounts": accounts}


@router.post("/connected-accounts/{provider}")
def connect_external_account(
    provider: str,
    payload: schemas.ConnectedAccountConnectIn,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    key = provider.strip().lower()
    if key not in ALLOWED_CONNECTED_PROVIDERS:
        raise HTTPException(status_code=400, detail="Unsupported provider")
    pref = _get_or_create_user_preferences(db, current_user.id)
    raw = dict(pref.connected_accounts or {}) if isinstance(pref.connected_accounts, dict) else {}
    raw[key] = {
        "connected": True,
        "account_label": payload.account_label.strip(),
        "connected_at": datetime.now(timezone.utc).isoformat(),
    }
    pref.connected_accounts = raw
    pref.updated_at = datetime.now(timezone.utc)
    db.add(pref)
    db.commit()
    return {"success": True, "provider": key, "connected": True, "account_label": raw[key]["account_label"]}


@router.delete("/connected-accounts/{provider}")
def disconnect_external_account(
    provider: str,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
) -> Any:
    key = provider.strip().lower()
    if key not in ALLOWED_CONNECTED_PROVIDERS:
        raise HTTPException(status_code=400, detail="Unsupported provider")
    pref = _get_or_create_user_preferences(db, current_user.id)
    raw = dict(pref.connected_accounts or {}) if isinstance(pref.connected_accounts, dict) else {}
    raw[key] = {"connected": False, "account_label": None, "connected_at": None}
    pref.connected_accounts = raw
    pref.updated_at = datetime.now(timezone.utc)
    db.add(pref)
    db.commit()
    return {"success": True, "provider": key, "connected": False}
