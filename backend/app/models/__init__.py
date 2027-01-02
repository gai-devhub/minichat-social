"""
MiniChat Social ORM models split across three PostgreSQL tiers:
  - `user_models.py`      -> `minichat_users_db` (`UsersBase`)
  - `core_models.py`      -> `minichat_core_db` (`CoreBase`)
  - `analytics_models.py` -> `minichat_analytics_db` (`AnalyticsBase`)

All model classes are re-exported here so `from app import models` continues
to expose every ORM class cleanly.
"""

from ..db.bases import AnalyticsBase, Base, CoreBase, UsersBase
from .analytics_models import (
    CallSession,
    StatusView,
    UserEngagementEvent,
    UserInterestProfile,
)
from .core_models import (
    AiConversation,
    Conversation,
    ConversationMember,
    Message,
    MessageHiddenForUser,
    MessageReaction,
    Notification,
    Reel,
    ReelComment,
    ReelLike,
    ReelRepost,
    ReelSave,
    StatusComment,
    StatusLike,
    StatusStory,
    StoryHighlight,
    SystemMessageDelivery,
    UserNote,
)
from .user_models import (
    ActiveSession,
    AuthOtpChallenge,
    BlockedUser,
    CloudBackupConnection,
    Contact,
    LoginLinkCode,
    PasswordResetCode,
    PendingEmailRegistration,
    QRLoginSession,
    UserAccount,
    UserBackupSetting,
    UserDataSetting,
    UserOfflineQuota,
    UserPreference,
    UserSecurityKey,
    UserStatusSetting,
    utcnow,
)

__all__ = [
    "ActiveSession",
    "AiConversation",
    "AnalyticsBase",
    "AuthOtpChallenge",
    "Base",
    "BlockedUser",
    "CallSession",
    "CloudBackupConnection",
    "Contact",
    "Conversation",
    "ConversationMember",
    "CoreBase",
    "LoginLinkCode",
    "Message",
    "MessageHiddenForUser",
    "MessageReaction",
    "Notification",
    "PasswordResetCode",
    "PendingEmailRegistration",
    "QRLoginSession",
    "Reel",
    "ReelComment",
    "ReelLike",
    "ReelRepost",
    "ReelSave",
    "StatusComment",
    "StatusLike",
    "StatusStory",
    "StatusView",
    "StoryHighlight",
    "SystemMessageDelivery",
    "UserAccount",
    "UserBackupSetting",
    "UserDataSetting",
    "UserEngagementEvent",
    "UserInterestProfile",
    "UserNote",
    "UserOfflineQuota",
    "UserPreference",
    "UserSecurityKey",
    "UserStatusSetting",
    "UsersBase",
    "utcnow",
]
