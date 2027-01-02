"""
Database A — App / Users DB (`minichat_users_db`) ORM models.

Owns identity, authentication, sessions, security keys, contacts, blocks,
and all per-user preferences/settings/quotas.
"""

import re
import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    ARRAY,
    Boolean,
    Column,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    event,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from ..crypto import EncryptedText
from ..db.bases import UsersBase


def utcnow():
    return datetime.now(timezone.utc)


class UserAccount(UsersBase):
    __tablename__ = "users"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    full_name = Column(String(120), nullable=False)
    username = Column(String(50), unique=True, nullable=False, index=True)
    __table_args__ = (Index("uq_users_username_lower", func.lower(username), unique=True),)
    email = Column(String(120), unique=True, nullable=False, index=True)
    phone = Column(String(32), nullable=True, index=True)
    phone_digits = Column(String(32), nullable=True, index=True)
    phone_last9 = Column(String(16), nullable=True, index=True)
    password_hash = Column(String(255), nullable=False)
    avatar_url = Column(String(512), nullable=True)
    cover_url = Column(String(512), nullable=True)

    # Social profile details
    bio = Column(EncryptedText, nullable=True)
    birthday = Column(String(16), nullable=True)  # ISO YYYY-MM-DD or MM-DD for birthday wishes
    location = Column(String(120), nullable=True)
    timezone = Column(String(50), nullable=True)
    website = Column(String(255), nullable=True)
    education = Column(JSONB, default=list)
    social_links = Column(JSONB, default=list)
    interests = Column(JSONB, default=list)

    # Stats
    messages_sent_count = Column(Integer, default=0)
    people_connected_count = Column(Integer, default=0)

    # Presence & Availability
    is_online = Column(Boolean, default=False)
    availability_status = Column(String(50), default="Available")
    last_seen_at = Column(DateTime(timezone=True), default=utcnow)

    # Privacy Settings
    phone_privacy = Column(Enum("Everybody", "My Contacts", "Nobody", name="privacy_level_enum"), default="My Contacts")
    last_seen_privacy = Column(Enum("Everybody", "My Contacts", "Nobody", name="privacy_level_enum"), default="My Contacts")
    profile_photo_privacy = Column(Enum("Everybody", "My Contacts", "Nobody", name="privacy_level_enum"), default="Everybody")
    bio_privacy = Column(Enum("Everybody", "My Contacts", "Nobody", name="privacy_level_enum"), default="Everybody")
    calls_privacy = Column(Enum("Everybody", "My Contacts", "Nobody", name="privacy_level_enum"), default="My Contacts")
    groups_channels_privacy = Column(Enum("Everybody", "My Contacts", "Nobody", name="privacy_level_enum"), default="Everybody")

    # Security Settings (Server-side 2FA & Inactivity Deletion)
    delete_account_away_for = Column(String(50), default="6 months")
    two_step_verification = Column(Boolean, default=False)
    two_step_pin_hash = Column(String(255), nullable=True)
    recovery_email = Column(String(120), nullable=True)
    qr_code = Column(String(128), unique=True, nullable=True, index=True)

    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    # Same-tier relationships (minichat_users_db)
    security_keys = relationship(
        "UserSecurityKey", back_populates="user", cascade="all, delete-orphan"
    )
    active_sessions = relationship(
        "ActiveSession", back_populates="user", cascade="all, delete-orphan"
    )
    contacts = relationship(
        "Contact",
        foreign_keys="[Contact.user_id]",
        back_populates="owner",
        cascade="all, delete-orphan",
    )
    preferences = relationship(
        "UserPreference",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    data_settings = relationship(
        "UserDataSetting",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    backup_settings = relationship(
        "UserBackupSetting",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )

    # Cross-tier read-only relationships (minichat_core_db)
    memberships = relationship(
        "ConversationMember",
        primaryjoin="UserAccount.id == foreign(ConversationMember.user_id)",
        viewonly=True,
    )
    sent_messages = relationship(
        "Message",
        primaryjoin="UserAccount.id == foreign(Message.sender_id)",
        viewonly=True,
    )
    status_stories = relationship(
        "StatusStory",
        primaryjoin="UserAccount.id == foreign(StatusStory.user_id)",
        viewonly=True,
    )
    notifications = relationship(
        "Notification",
        primaryjoin="UserAccount.id == foreign(Notification.user_id)",
        viewonly=True,
    )


class Contact(UsersBase):
    __tablename__ = "contacts"
    __table_args__ = (UniqueConstraint("user_id", "contact_user_id", name="uq_user_contact"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    contact_user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    nickname = Column(EncryptedText, nullable=True)
    is_favorite = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    owner = relationship("UserAccount", foreign_keys=[user_id], back_populates="contacts")
    contact_user = relationship("UserAccount", foreign_keys=[contact_user_id])


class UserSecurityKey(UsersBase):
    __tablename__ = "user_security_keys"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    key_name = Column(String(100), nullable=False)
    key_type = Column(String(50), default="passkey")
    public_key = Column(Text, nullable=False)
    key_fingerprint = Column(String(128), nullable=True)
    last_used_at = Column(DateTime(timezone=True), default=utcnow)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    user = relationship("UserAccount", back_populates="security_keys")


class ActiveSession(UsersBase):
    __tablename__ = "active_sessions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    device_name = Column(String(120), nullable=False)
    device_type = Column(String(50), default="Mobile")
    ip_address = Column(String(45), nullable=True)
    location = Column(String(120), nullable=True)
    push_token = Column(String(512), nullable=True)
    is_current = Column(Boolean, default=False)
    last_active_at = Column(DateTime(timezone=True), default=utcnow)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    user = relationship("UserAccount", back_populates="active_sessions")


class BlockedUser(UsersBase):
    __tablename__ = "blocked_users"
    __table_args__ = (UniqueConstraint("user_id", "blocked_user_id", name="uq_blocked_user_pair"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    blocked_user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    reason = Column(EncryptedText, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class UserPreference(UsersBase):
    __tablename__ = "user_preferences"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    theme_mode = Column(String(20), default="system")
    accent_theme = Column(String(32), default="coral")
    font_size_scale = Column(Numeric(3, 2), default=1.0)
    chat_wallpaper = Column(String(512), nullable=True)
    sound_enabled = Column(Boolean, default=True)
    vibration_enabled = Column(Boolean, default=True)
    preview_message = Column(Boolean, default=True)
    language = Column(String(32), default="en")
    notification_settings = Column(JSONB, default=dict)
    connected_accounts = Column(JSONB, default=dict)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user = relationship("UserAccount", back_populates="preferences")


class UserStatusSetting(UsersBase):
    __tablename__ = "user_status_settings"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    default_duration_hours = Column(Integer, default=24)
    privacy_audience = Column(String(50), default="My Contacts")
    read_receipts_enabled = Column(Boolean, default=True)
    allow_comments = Column(Boolean, default=True)
    allow_quick_reactions = Column(Boolean, default=True)
    allow_forwarding = Column(Boolean, default=True)
    media_quality = Column(String(30), default="HD Quality")
    auto_download_media = Column(String(30), default="Wi-Fi & Cellular")
    auto_save_to_gallery = Column(Boolean, default=False)
    auto_clean_expired_cache = Column(Boolean, default=True)
    share_to_facebook = Column(Boolean, default=False)
    share_to_instagram = Column(Boolean, default=False)
    muted_user_ids = Column(ARRAY(String), default=list)
    excluded_contact_ids = Column(ARRAY(String), default=list)
    included_contact_ids = Column(ARRAY(String), default=list)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user = relationship("UserAccount")


class UserDataSetting(UsersBase):
    __tablename__ = "user_data_settings"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)

    auto_download_photos = Column(String(50), default="Wi-Fi & Cellular")
    auto_download_videos = Column(String(50), default="Wi-Fi Only")
    auto_download_documents = Column(String(50), default="Wi-Fi Only")
    auto_download_voice = Column(String(50), default="Wi-Fi & Cellular")

    auto_play_videos = Column(String(50), default="Always")
    auto_play_gifs = Column(Boolean, default=True)
    low_data_mode = Column(Boolean, default=False)
    media_upload_quality = Column(String(50), default="High")
    save_to_photos = Column(Boolean, default=False)

    max_cache_size_mb = Column(Integer, default=2048)
    keep_media_period = Column(String(50), default="Keep Forever")

    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user = relationship("UserAccount", back_populates="data_settings")


class PasswordResetCode(UsersBase):
    __tablename__ = "password_reset_codes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(120), nullable=False, index=True)
    code = Column(String(10), nullable=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    is_used = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class PendingEmailRegistration(UsersBase):
    __tablename__ = "pending_email_registrations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(120), nullable=False, unique=True, index=True)
    username = Column(String(50), nullable=False, unique=True, index=True)
    password_hash = Column(String(255), nullable=False)
    registration_data = Column(JSONB, nullable=False)
    code_hash = Column(String(64), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    attempts = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class QRLoginSession(UsersBase):
    __tablename__ = "qr_login_sessions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    token = Column(String(128), unique=True, nullable=False, index=True)
    status = Column(String(24), default="pending", nullable=False)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True)
    device_name = Column(String(120), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    user = relationship("UserAccount")


class LoginLinkCode(UsersBase):
    __tablename__ = "login_link_codes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(120), nullable=False, index=True)
    code_hash = Column(String(64), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    attempts = Column(Integer, default=0, nullable=False)
    consumed = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class AuthOtpChallenge(UsersBase):
    __tablename__ = "auth_otp_challenges"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    channel = Column(String(16), nullable=False, index=True)  # "phone" | "email"
    identifier = Column(String(160), nullable=False, index=True)
    code_hash = Column(String(64), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    attempts = Column(Integer, default=0, nullable=False)
    consumed = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class UserBackupSetting(UsersBase):
    __tablename__ = "user_backup_settings"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    provider = Column(String(32), default="none", nullable=False)  # icloud, google_drive, onedrive, local, none
    account_label = Column(String(160), nullable=True)
    auto_backup_frequency = Column(String(32), default="weekly", nullable=False)  # off, daily, weekly, monthly
    include_videos = Column(Boolean, default=False, nullable=False)
    include_media = Column(Boolean, default=True, nullable=False)
    e2e_encrypted = Column(Boolean, default=False, nullable=False)
    e2e_secret_type = Column(String(16), default="none", nullable=False)  # none, passcode, password
    e2e_secret_hash = Column(String(255), nullable=True)
    last_backup_at = Column(DateTime(timezone=True), nullable=True)
    last_backup_size_bytes = Column(Integer, default=0, nullable=False)
    last_backup_message_count = Column(Integer, default=0, nullable=False)
    last_backup_conversation_count = Column(Integer, default=0, nullable=False)
    last_backup_filename = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user = relationship("UserAccount", back_populates="backup_settings")


class CloudBackupConnection(UsersBase):
    """Stores AES-256-GCM encrypted OAuth tokens for direct cloud backups (Google Drive, OneDrive, Dropbox)."""
    __tablename__ = "cloud_backup_connections"
    __table_args__ = (UniqueConstraint("user_id", "provider", name="uq_cloud_backup_user_provider"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    provider = Column(String(32), nullable=False, index=True)  # google_drive | onedrive | dropbox | icloud
    account_email = Column(String(160), nullable=True)
    account_name = Column(String(160), nullable=True)
    access_token = Column(EncryptedText, nullable=True)
    refresh_token = Column(EncryptedText, nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    remote_file_id = Column(String(255), nullable=True)
    last_synced_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user = relationship("UserAccount")


class UserOfflineQuota(UsersBase):
    """Tracks each user's 250/month offline & emergency text message allowance."""
    __tablename__ = "user_offline_quotas"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    month_key = Column(String(7), nullable=False, index=True)  # e.g. "2026-12"
    used_count = Column(Integer, default=0, nullable=False)
    monthly_limit = Column(Integer, default=250, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user = relationship("UserAccount")


def _sync_user_phone_digits(_mapper, _connection, target: UserAccount) -> None:
    digits = re.sub(r"\D+", "", target.phone or "")
    target.phone_digits = digits or None
    target.phone_last9 = digits[-9:] if len(digits) >= 9 else (digits or None)


event.listen(UserAccount, "before_insert", _sync_user_phone_digits)
event.listen(UserAccount, "before_update", _sync_user_phone_digits)
