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
    event,
    func,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from .database import Base
from .crypto import EncryptedText, EncryptedJSONB


def utcnow():
    return datetime.now(timezone.utc)


class UserAccount(Base):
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
    bio = Column(Text, nullable=True)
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

    # Relationships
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
    memberships = relationship(
        "ConversationMember",
        back_populates="user",
        cascade="all, delete-orphan",
    )
    sent_messages = relationship(
        "Message", back_populates="sender", cascade="all, delete-orphan"
    )
    status_stories = relationship(
        "StatusStory", back_populates="user", cascade="all, delete-orphan"
    )
    notifications = relationship(
        "Notification",
        foreign_keys="[Notification.user_id]",
        back_populates="user",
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


class Contact(Base):
    __tablename__ = "contacts"
    __table_args__ = (UniqueConstraint("user_id", "contact_user_id", name="uq_user_contact"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    contact_user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    nickname = Column(String(120), nullable=True)
    is_favorite = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    owner = relationship("UserAccount", foreign_keys=[user_id], back_populates="contacts")
    contact_user = relationship("UserAccount", foreign_keys=[contact_user_id])


class UserSecurityKey(Base):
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


class ActiveSession(Base):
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


class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String(255), nullable=False)
    username = Column(String(100), nullable=True)
    handle = Column(String(64), unique=True, nullable=True, index=True)
    avatar_url = Column(String(512), nullable=True)
    cover_url = Column(String(512), nullable=True)
    avatar_tone = Column(String(20), default="coral")

    # Social conversation type: direct (1:1), group, channel (broadcast), saved (self-notes)
    conversation_type = Column(
        Enum("direct", "group", "channel", "saved", name="conversation_type_enum"),
        default="direct",
        nullable=False,
        index=True,
    )
    is_team = Column(Boolean, default=False, index=True)  # True for group/channel (compat)
    is_public = Column(Boolean, default=False, nullable=False, index=True)
    invite_code = Column(String(64), unique=True, nullable=True, index=True)
    description = Column(Text, nullable=True)

    # Group & Channel policies
    members_can_message = Column(Boolean, default=True, nullable=False)
    media_sharing = Column(Boolean, default=True, nullable=False)
    require_admin_approval = Column(Boolean, default=False, nullable=False)
    allow_comments = Column(Boolean, default=True, nullable=False)
    disappearing_seconds = Column(Integer, nullable=False, default=0)

    created_by = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    members = relationship("ConversationMember", back_populates="conversation", cascade="all, delete-orphan")
    messages = relationship("Message", back_populates="conversation", cascade="all, delete-orphan")

    @property
    def team_about(self):
        return self.description

    @team_about.setter
    def team_about(self, value):
        self.description = value


class ConversationMember(Base):
    __tablename__ = "conversation_members"
    __table_args__ = (UniqueConstraint("conversation_id", "user_id", name="uq_conversation_member"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    conversation_id = Column(UUID(as_uuid=True), ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(Enum("owner", "admin", "member", "subscriber", name="conversation_role_enum"), default="member", nullable=False)
    is_muted = Column(Boolean, default=False, nullable=False)
    is_pinned = Column(Boolean, default=False, nullable=False)
    is_archived = Column(Boolean, default=False, nullable=False)
    is_request = Column(Boolean, default=False, nullable=False)
    folder = Column(String(50), nullable=True)
    unread_count = Column(Integer, default=0, nullable=False)
    last_read_message_id = Column(UUID(as_uuid=True), nullable=True)
    joined_at = Column(DateTime(timezone=True), default=utcnow)

    conversation = relationship("Conversation", back_populates="members")
    user = relationship("UserAccount", back_populates="memberships")


class Message(Base):
    __tablename__ = "messages"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    conversation_id = Column(UUID(as_uuid=True), ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False, index=True)
    sender_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)

    text = Column(EncryptedText, nullable=True)
    media_url = Column(Text, nullable=True)
    media_type = Column(String(50), nullable=True)
    audio_waveform = Column(JSONB, nullable=True)
    audio_duration = Column(Integer, nullable=True)

    # Rich social attachments
    poll_data = Column(JSONB, nullable=True)
    location_data = Column(JSONB, nullable=True)

    # Forwarding metadata
    forwarded_from_id = Column(UUID(as_uuid=True), ForeignKey("messages.id", ondelete="SET NULL"), nullable=True)
    forwarded_from_name = Column(String(120), nullable=True)

    # Call log info
    call_duration = Column(Integer, nullable=True)
    call_status = Column(Enum("ringing", "connecting", "connected", "ended", "missed", "declined", name="call_status_enum"), nullable=True)

    # Quoted reply target
    reply_to_id = Column(UUID(as_uuid=True), ForeignKey("messages.id", ondelete="SET NULL"), nullable=True)
    reply_target_snapshot = Column(EncryptedJSONB, nullable=True)

    status = Column(Enum("draft", "sent", "delivered", "read", "blocked", name="message_status_enum"), default="sent", index=True)
    is_edited = Column(Boolean, default=False)
    is_pinned = Column(Boolean, default=False)
    is_deleted = Column(Boolean, default=False)
    ephemeral_views_used = Column(Integer, default=0, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    conversation = relationship("Conversation", back_populates="messages")
    sender = relationship("UserAccount", back_populates="sent_messages")
    reactions = relationship("MessageReaction", back_populates="message", cascade="all, delete-orphan")
    parent = relationship("Message", remote_side=[id], foreign_keys=[reply_to_id], back_populates="replies")
    replies = relationship("Message", foreign_keys=[reply_to_id], back_populates="parent")


class MessageReaction(Base):
    __tablename__ = "message_reactions"
    __table_args__ = (UniqueConstraint("message_id", "user_id", "reaction", name="uq_message_reaction_user_emoji"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    message_id = Column(UUID(as_uuid=True), ForeignKey("messages.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    reaction = Column(String(32), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    message = relationship("Message", back_populates="reactions")
    user = relationship("UserAccount")


class MessageHiddenForUser(Base):
    __tablename__ = "message_hidden_for_users"
    __table_args__ = (UniqueConstraint("message_id", "user_id", name="uq_hidden_message_user"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    message_id = Column(UUID(as_uuid=True), ForeignKey("messages.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class StatusStory(Base):
    __tablename__ = "status_stories"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)

    text = Column(Text, nullable=True)
    image_url = Column(Text, nullable=True)
    video_url = Column(Text, nullable=True)
    audio_url = Column(Text, nullable=True)
    audio_title = Column(String(255), nullable=True)
    audio_duration = Column(String(32), nullable=True)
    media_type = Column(String(32), default="text")
    bg_color = Column(String(32), default="#102A43")
    font_family = Column(String(64), nullable=True)
    tags = Column(JSONB, default=list)
    stickers = Column(JSONB, default=list)
    reactions = Column(JSONB, default=dict)

    likes_count = Column(Integer, default=0)
    views_count = Column(Integer, default=0)

    created_at = Column(DateTime(timezone=True), default=utcnow)
    expires_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("UserAccount", back_populates="status_stories")
    likes = relationship("StatusLike", back_populates="story", cascade="all, delete-orphan")
    comments = relationship("StatusComment", back_populates="story", cascade="all, delete-orphan")
    views = relationship("StatusView", back_populates="story", cascade="all, delete-orphan")


class StatusLike(Base):
    __tablename__ = "status_likes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    status_id = Column(UUID(as_uuid=True), ForeignKey("status_stories.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    story = relationship("StatusStory", back_populates="likes")
    user = relationship("UserAccount")


class StatusComment(Base):
    __tablename__ = "status_comments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    status_id = Column(UUID(as_uuid=True), ForeignKey("status_stories.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    text = Column(Text, nullable=False)
    reply_to_author = Column(String(255), nullable=True)
    reply_to_text = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    story = relationship("StatusStory", back_populates="comments")
    user = relationship("UserAccount")


class StatusView(Base):
    __tablename__ = "status_views"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    status_id = Column(UUID(as_uuid=True), ForeignKey("status_stories.id", ondelete="CASCADE"), nullable=False)
    viewer_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    viewed_at = Column(DateTime(timezone=True), default=utcnow)

    story = relationship("StatusStory", back_populates="views")
    viewer = relationship("UserAccount")


class UserNote(Base):
    """24-hour Instagram-style short thought bubble above a user's avatar."""
    __tablename__ = "user_notes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    text = Column(String(120), nullable=False)
    emoji = Column(String(16), nullable=True)
    bg_color = Column(String(32), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    expires_at = Column(DateTime(timezone=True), nullable=False)

    user = relationship("UserAccount")


class StoryHighlight(Base):
    """Permanent curated story highlight collection pinned on a user's profile."""
    __tablename__ = "story_highlights"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(60), nullable=False)
    cover_url = Column(Text, nullable=True)
    story_ids = Column(JSONB, default=list)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user = relationship("UserAccount")


class UserInterestProfile(Base):
    """Learned topic, creator, and media-type affinities powering the For You feed."""
    __tablename__ = "user_interest_profiles"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    topic_weights = Column(JSONB, default=dict)
    creator_weights = Column(JSONB, default=dict)
    media_type_weights = Column(JSONB, default=dict)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user = relationship("UserAccount")


class UserEngagementEvent(Base):
    """Granular watch-time and interaction events for recommendation training."""
    __tablename__ = "user_engagement_events"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    story_id = Column(UUID(as_uuid=True), ForeignKey("status_stories.id", ondelete="CASCADE"), nullable=False, index=True)
    event_type = Column(String(32), nullable=False)
    watch_ms = Column(Integer, default=0)
    tags = Column(JSONB, default=list)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class CallSession(Base):
    __tablename__ = "call_sessions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    conversation_id = Column(UUID(as_uuid=True), ForeignKey("conversations.id", ondelete="SET NULL"), nullable=True)
    caller_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    receiver_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)

    call_type = Column(Enum("voice", "video", name="call_type_enum"), default="voice")
    status = Column(Enum("ringing", "connecting", "connected", "ended", "missed", "declined", name="call_status_enum"), default="ringing")
    duration_seconds = Column(Integer, default=0)

    started_at = Column(DateTime(timezone=True), default=utcnow)
    ended_at = Column(DateTime(timezone=True), nullable=True)

    caller = relationship("UserAccount", foreign_keys=[caller_id])
    receiver = relationship("UserAccount", foreign_keys=[receiver_id])


class BlockedUser(Base):
    __tablename__ = "blocked_users"
    __table_args__ = (UniqueConstraint("user_id", "blocked_user_id", name="uq_blocked_user_pair"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    blocked_user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    reason = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    sender_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    title = Column(String(255), nullable=False)
    body = Column(EncryptedText, nullable=False)
    type = Column(Enum("message", "group", "channel", "contact", "call", "system", name="notification_type_enum"), default="message")
    action_route = Column(String(255), nullable=True)
    icon_name = Column(String(64), default="chatbubble-ellipses")
    icon_bg = Column(String(64), default="rgba(255, 107, 85, 0.18)")
    icon_color = Column(String(32), default="#FF6B55")
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    user = relationship("UserAccount", foreign_keys=[user_id], back_populates="notifications")
    sender = relationship("UserAccount", foreign_keys=[sender_id])


class UserPreference(Base):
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


class UserStatusSetting(Base):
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


class UserDataSetting(Base):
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


class PasswordResetCode(Base):
    __tablename__ = "password_reset_codes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(120), nullable=False, index=True)
    code = Column(String(10), nullable=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    is_used = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class PendingEmailRegistration(Base):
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


class QRLoginSession(Base):
    __tablename__ = "qr_login_sessions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    token = Column(String(128), unique=True, nullable=False, index=True)
    status = Column(String(24), default="pending", nullable=False)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True)
    device_name = Column(String(120), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    user = relationship("UserAccount")


class LoginLinkCode(Base):
    __tablename__ = "login_link_codes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(120), nullable=False, index=True)
    code_hash = Column(String(64), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    attempts = Column(Integer, default=0, nullable=False)
    consumed = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class AiConversation(Base):
    __tablename__ = "ai_conversations"

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    messages_json = Column(Text, nullable=False, default="[]")
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class AuthOtpChallenge(Base):
    __tablename__ = "auth_otp_challenges"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    channel = Column(String(16), nullable=False, index=True)  # "phone" | "email"
    identifier = Column(String(160), nullable=False, index=True)
    code_hash = Column(String(64), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    attempts = Column(Integer, default=0, nullable=False)
    consumed = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class UserBackupSetting(Base):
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


class Reel(Base):
    """Persistent short-form Reel stored in PostgreSQL with media in S3 (`reels/`)."""
    __tablename__ = "reels"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    caption = Column(Text, nullable=True)
    media_type = Column(String(20), nullable=False, default="video")  # "video" | "image" | "text"
    media_url = Column(Text, nullable=True)  # Permanent S3 object URL (reels/{uuid}.ext)
    thumbnail_url = Column(Text, nullable=True)  # Optional S3 thumbnail URL
    bg_color = Column(String(30), nullable=True, default="#0F172A")
    font_family = Column(String(80), nullable=True)
    tags = Column(JSONB, default=list)  # e.g. ["food", "cooking"]
    allow_comments = Column(Boolean, default=True, nullable=False)
    views_count = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, index=True)

    user = relationship("UserAccount")
    likes = relationship("ReelLike", back_populates="reel", cascade="all, delete-orphan")
    comments = relationship("ReelComment", back_populates="reel", cascade="all, delete-orphan")
    reposts = relationship("ReelRepost", back_populates="reel", cascade="all, delete-orphan")
    saves = relationship("ReelSave", back_populates="reel", cascade="all, delete-orphan")


class ReelLike(Base):
    __tablename__ = "reel_likes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    reel_id = Column(UUID(as_uuid=True), ForeignKey("reels.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    reel = relationship("Reel", back_populates="likes")
    user = relationship("UserAccount")


class ReelComment(Base):
    __tablename__ = "reel_comments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    reel_id = Column(UUID(as_uuid=True), ForeignKey("reels.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    text = Column(Text, nullable=False)
    reply_to_author = Column(String(120), nullable=True)
    reply_to_text = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, index=True)

    reel = relationship("Reel", back_populates="comments")
    user = relationship("UserAccount")


class ReelRepost(Base):
    __tablename__ = "reel_reposts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    reel_id = Column(UUID(as_uuid=True), ForeignKey("reels.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    reel = relationship("Reel", back_populates="reposts")
    user = relationship("UserAccount")


class ReelSave(Base):
    __tablename__ = "reel_saves"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    reel_id = Column(UUID(as_uuid=True), ForeignKey("reels.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    reel = relationship("Reel", back_populates="saves")
    user = relationship("UserAccount")


class UserOfflineQuota(Base):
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
