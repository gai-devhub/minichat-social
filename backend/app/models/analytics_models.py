"""
Database B — Analytics / Logs DB (`minichat_analytics_db`) ORM models.

Owns high-write telemetry, watch-time engagement events, recommendation
interest profiles, story view logs, and call session logs so analytical
queries and event bursts never contend with live messaging or auth.
"""

import uuid

from sqlalchemy import Column, DateTime, Enum, Integer, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from ..db.bases import AnalyticsBase
from .user_models import utcnow


class UserInterestProfile(AnalyticsBase):
    """Learned topic, creator, and media-type affinities powering the For You feed."""
    __tablename__ = "user_interest_profiles"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # Cross-tier reference to users.id in minichat_users_db
    user_id = Column(UUID(as_uuid=True), nullable=False, unique=True, index=True)
    topic_weights = Column(JSONB, default=dict)
    creator_weights = Column(JSONB, default=dict)
    media_type_weights = Column(JSONB, default=dict)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user = relationship(
        "UserAccount",
        primaryjoin="foreign(UserInterestProfile.user_id) == UserAccount.id",
        viewonly=True,
    )


class UserEngagementEvent(AnalyticsBase):
    """Granular watch-time and interaction events for recommendation training."""
    __tablename__ = "user_engagement_events"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # Cross-tier references to users.id (users DB) and status_stories.id (core DB)
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    story_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    event_type = Column(String(32), nullable=False)
    watch_ms = Column(Integer, default=0)
    tags = Column(JSONB, default=list)
    created_at = Column(DateTime(timezone=True), default=utcnow, index=True)


class StatusView(AnalyticsBase):
    """Story view tracking log isolated from core story writes."""
    __tablename__ = "status_views"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # Cross-tier references to status_stories.id (core DB) and users.id (users DB)
    status_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    viewer_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    viewed_at = Column(DateTime(timezone=True), default=utcnow, index=True)

    story = relationship(
        "StatusStory",
        primaryjoin="foreign(StatusView.status_id) == StatusStory.id",
        viewonly=True,
    )
    viewer = relationship(
        "UserAccount",
        primaryjoin="foreign(StatusView.viewer_id) == UserAccount.id",
        viewonly=True,
    )


class CallSession(AnalyticsBase):
    """Voice & video call session telemetry and history logs."""
    __tablename__ = "call_sessions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # Cross-tier references to conversations.id (core DB) and users.id (users DB)
    conversation_id = Column(UUID(as_uuid=True), nullable=True, index=True)
    caller_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    receiver_id = Column(UUID(as_uuid=True), nullable=True, index=True)

    call_type = Column(Enum("voice", "video", name="call_type_enum"), default="voice")
    status = Column(
        Enum("ringing", "connecting", "connected", "ended", "missed", "declined", name="call_status_enum"),
        default="ringing",
    )
    duration_seconds = Column(Integer, default=0)

    started_at = Column(DateTime(timezone=True), default=utcnow, index=True)
    ended_at = Column(DateTime(timezone=True), nullable=True)

    caller = relationship(
        "UserAccount",
        primaryjoin="foreign(CallSession.caller_id) == UserAccount.id",
        viewonly=True,
    )
    receiver = relationship(
        "UserAccount",
        primaryjoin="foreign(CallSession.receiver_id) == UserAccount.id",
        viewonly=True,
    )
