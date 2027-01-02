"""
Main / Central Master DB (`minichat_core_db`) ORM models.

Owns real-time messaging, conversations, notifications, AI chats,
status stories, notes, highlights, and reels.
Cross-database references to `users.id` (in `minichat_users_db`) and
`status_views` (in `minichat_analytics_db`) are plain indexed UUIDs with
`viewonly=True` SQLAlchemy relationships resolved via multi-bind sessions.
"""

import uuid

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from ..crypto import EncryptedJSONB, EncryptedText
from ..db.bases import CoreBase
from .user_models import utcnow


class Conversation(CoreBase):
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

    # Cross-tier reference to users.id in minichat_users_db
    created_by = Column(UUID(as_uuid=True), nullable=True, index=True)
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


class ConversationMember(CoreBase):
    __tablename__ = "conversation_members"
    __table_args__ = (UniqueConstraint("conversation_id", "user_id", name="uq_conversation_member"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    conversation_id = Column(UUID(as_uuid=True), ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False, index=True)
    # Cross-tier reference to users.id in minichat_users_db
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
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
    user = relationship(
        "UserAccount",
        primaryjoin="foreign(ConversationMember.user_id) == UserAccount.id",
        viewonly=True,
    )


class Message(CoreBase):
    __tablename__ = "messages"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    conversation_id = Column(UUID(as_uuid=True), ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False, index=True)
    # Cross-tier reference to users.id in minichat_users_db
    sender_id = Column(UUID(as_uuid=True), nullable=False, index=True)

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
    sender = relationship(
        "UserAccount",
        primaryjoin="foreign(Message.sender_id) == UserAccount.id",
        viewonly=True,
    )
    reactions = relationship("MessageReaction", back_populates="message", cascade="all, delete-orphan")
    parent = relationship("Message", remote_side=[id], foreign_keys=[reply_to_id], back_populates="replies")
    replies = relationship("Message", foreign_keys=[reply_to_id], back_populates="parent")


class MessageReaction(CoreBase):
    __tablename__ = "message_reactions"
    __table_args__ = (UniqueConstraint("message_id", "user_id", "reaction", name="uq_message_reaction_user_emoji"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    message_id = Column(UUID(as_uuid=True), ForeignKey("messages.id", ondelete="CASCADE"), nullable=False, index=True)
    # Cross-tier reference to users.id in minichat_users_db
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    reaction = Column(String(32), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    message = relationship("Message", back_populates="reactions")
    user = relationship(
        "UserAccount",
        primaryjoin="foreign(MessageReaction.user_id) == UserAccount.id",
        viewonly=True,
    )


class MessageHiddenForUser(CoreBase):
    __tablename__ = "message_hidden_for_users"
    __table_args__ = (UniqueConstraint("message_id", "user_id", name="uq_hidden_message_user"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    message_id = Column(UUID(as_uuid=True), ForeignKey("messages.id", ondelete="CASCADE"), nullable=False, index=True)
    # Cross-tier reference to users.id in minichat_users_db
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class StatusStory(CoreBase):
    __tablename__ = "status_stories"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # Cross-tier reference to users.id in minichat_users_db
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)

    text = Column(EncryptedText, nullable=True)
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

    user = relationship(
        "UserAccount",
        primaryjoin="foreign(StatusStory.user_id) == UserAccount.id",
        viewonly=True,
    )
    likes = relationship("StatusLike", back_populates="story", cascade="all, delete-orphan")
    comments = relationship("StatusComment", back_populates="story", cascade="all, delete-orphan")
    # Cross-tier read-only relationship to status_views in minichat_analytics_db
    views = relationship(
        "StatusView",
        primaryjoin="StatusStory.id == foreign(StatusView.status_id)",
        viewonly=True,
    )


class StatusLike(CoreBase):
    __tablename__ = "status_likes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    status_id = Column(UUID(as_uuid=True), ForeignKey("status_stories.id", ondelete="CASCADE"), nullable=False, index=True)
    # Cross-tier reference to users.id in minichat_users_db
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    story = relationship("StatusStory", back_populates="likes")
    user = relationship(
        "UserAccount",
        primaryjoin="foreign(StatusLike.user_id) == UserAccount.id",
        viewonly=True,
    )


class StatusComment(CoreBase):
    __tablename__ = "status_comments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    status_id = Column(UUID(as_uuid=True), ForeignKey("status_stories.id", ondelete="CASCADE"), nullable=False, index=True)
    # Cross-tier reference to users.id in minichat_users_db
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    text = Column(EncryptedText, nullable=False)
    reply_to_author = Column(String(255), nullable=True)
    reply_to_text = Column(EncryptedText, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    story = relationship("StatusStory", back_populates="comments")
    user = relationship(
        "UserAccount",
        primaryjoin="foreign(StatusComment.user_id) == UserAccount.id",
        viewonly=True,
    )


class UserNote(CoreBase):
    """24-hour Instagram-style short thought bubble above a user's avatar."""
    __tablename__ = "user_notes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # Cross-tier reference to users.id in minichat_users_db
    user_id = Column(UUID(as_uuid=True), nullable=False, unique=True, index=True)
    text = Column(EncryptedText, nullable=False)
    emoji = Column(String(16), nullable=True)
    bg_color = Column(String(32), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    expires_at = Column(DateTime(timezone=True), nullable=False)

    user = relationship(
        "UserAccount",
        primaryjoin="foreign(UserNote.user_id) == UserAccount.id",
        viewonly=True,
    )


class StoryHighlight(CoreBase):
    """Permanent curated story highlight collection pinned on a user's profile."""
    __tablename__ = "story_highlights"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # Cross-tier reference to users.id in minichat_users_db
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    title = Column(String(60), nullable=False)
    cover_url = Column(Text, nullable=True)
    story_ids = Column(JSONB, default=list)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user = relationship(
        "UserAccount",
        primaryjoin="foreign(StoryHighlight.user_id) == UserAccount.id",
        viewonly=True,
    )


class Notification(CoreBase):
    __tablename__ = "notifications"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # Cross-tier references to users.id in minichat_users_db
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    sender_id = Column(UUID(as_uuid=True), nullable=True, index=True)
    title = Column(EncryptedText, nullable=False)
    body = Column(EncryptedText, nullable=False)
    type = Column(Enum("message", "group", "channel", "contact", "call", "system", name="notification_type_enum"), default="message")
    action_route = Column(String(255), nullable=True)
    icon_name = Column(String(64), default="chatbubble-ellipses")
    icon_bg = Column(String(64), default="rgba(255, 107, 85, 0.18)")
    icon_color = Column(String(32), default="#FF6B55")
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    user = relationship(
        "UserAccount",
        primaryjoin="foreign(Notification.user_id) == UserAccount.id",
        viewonly=True,
    )
    sender = relationship(
        "UserAccount",
        primaryjoin="foreign(Notification.sender_id) == UserAccount.id",
        viewonly=True,
    )


class AiConversation(CoreBase):
    __tablename__ = "ai_conversations"

    # Cross-tier reference to users.id in minichat_users_db
    user_id = Column(UUID(as_uuid=True), primary_key=True)
    messages_json = Column(EncryptedText, nullable=False, default="[]")
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class Reel(CoreBase):
    """Persistent short-form Reel stored in PostgreSQL with media in S3 (`reels/`)."""
    __tablename__ = "reels"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # Cross-tier reference to users.id in minichat_users_db
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    caption = Column(EncryptedText, nullable=True)
    media_type = Column(String(20), nullable=False, default="video")  # "video" | "image" | "text"
    media_url = Column(Text, nullable=True)  # Permanent S3 object URL (reels/{uuid}.ext)
    thumbnail_url = Column(Text, nullable=True)  # Optional S3 thumbnail URL
    bg_color = Column(String(30), nullable=True, default="#0F172A")
    font_family = Column(String(80), nullable=True)
    tags = Column(JSONB, default=list)  # e.g. ["food", "cooking"]
    allow_comments = Column(Boolean, default=True, nullable=False)
    views_count = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, index=True)

    user = relationship(
        "UserAccount",
        primaryjoin="foreign(Reel.user_id) == UserAccount.id",
        viewonly=True,
    )
    likes = relationship("ReelLike", back_populates="reel", cascade="all, delete-orphan")
    comments = relationship("ReelComment", back_populates="reel", cascade="all, delete-orphan")
    reposts = relationship("ReelRepost", back_populates="reel", cascade="all, delete-orphan")
    saves = relationship("ReelSave", back_populates="reel", cascade="all, delete-orphan")


class ReelLike(CoreBase):
    __tablename__ = "reel_likes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    reel_id = Column(UUID(as_uuid=True), ForeignKey("reels.id", ondelete="CASCADE"), nullable=False, index=True)
    # Cross-tier reference to users.id in minichat_users_db
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    reel = relationship("Reel", back_populates="likes")
    user = relationship(
        "UserAccount",
        primaryjoin="foreign(ReelLike.user_id) == UserAccount.id",
        viewonly=True,
    )


class ReelComment(CoreBase):
    __tablename__ = "reel_comments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    reel_id = Column(UUID(as_uuid=True), ForeignKey("reels.id", ondelete="CASCADE"), nullable=False, index=True)
    # Cross-tier reference to users.id in minichat_users_db
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    text = Column(EncryptedText, nullable=False)
    reply_to_author = Column(String(120), nullable=True)
    reply_to_text = Column(EncryptedText, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, index=True)

    reel = relationship("Reel", back_populates="comments")
    user = relationship(
        "UserAccount",
        primaryjoin="foreign(ReelComment.user_id) == UserAccount.id",
        viewonly=True,
    )


class ReelRepost(CoreBase):
    __tablename__ = "reel_reposts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    reel_id = Column(UUID(as_uuid=True), ForeignKey("reels.id", ondelete="CASCADE"), nullable=False, index=True)
    # Cross-tier reference to users.id in minichat_users_db
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    reel = relationship("Reel", back_populates="reposts")
    user = relationship(
        "UserAccount",
        primaryjoin="foreign(ReelRepost.user_id) == UserAccount.id",
        viewonly=True,
    )


class ReelSave(CoreBase):
    __tablename__ = "reel_saves"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    reel_id = Column(UUID(as_uuid=True), ForeignKey("reels.id", ondelete="CASCADE"), nullable=False, index=True)
    # Cross-tier reference to users.id in minichat_users_db
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    reel = relationship("Reel", back_populates="saves")
    user = relationship(
        "UserAccount",
        primaryjoin="foreign(ReelSave.user_id) == UserAccount.id",
        viewonly=True,
    )


class SystemMessageDelivery(CoreBase):
    """Tracks official MiniChat DM deliveries (welcome, occasions, birthdays, updates) to prevent duplicates."""
    __tablename__ = "system_message_deliveries"
    __table_args__ = (UniqueConstraint("user_id", "delivery_key", name="uq_sys_msg_user_key"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    delivery_key = Column(String(120), nullable=False, index=True)
    delivered_at = Column(DateTime(timezone=True), default=utcnow)
