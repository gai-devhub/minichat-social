from datetime import datetime
from typing import List, Literal, Optional
from uuid import UUID
from pydantic import BaseModel, EmailStr, Field


class UserCreate(BaseModel):
    username: str
    email: EmailStr
    password: str
    full_name: str
    phone: Optional[str] = None
    bio: Optional[str] = None
    location: Optional[str] = None
    website: Optional[str] = None


class EducationItem(BaseModel):
    school: str = Field(min_length=1, max_length=160)
    degree: Optional[str] = Field(default=None, max_length=160)
    year: Optional[str] = Field(default=None, max_length=32)


class SocialLinkItem(BaseModel):
    platform: str = Field(min_length=1, max_length=40)
    url: str = Field(min_length=1, max_length=512)
    label: Optional[str] = Field(default=None, max_length=80)


class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    username: Optional[str] = None
    email: Optional[EmailStr] = None
    password: Optional[str] = None
    phone: Optional[str] = None
    avatar_url: Optional[str] = None
    cover_url: Optional[str] = None
    location: Optional[str] = None
    timezone: Optional[str] = None
    bio: Optional[str] = None
    birthday: Optional[str] = None
    website: Optional[str] = None
    education: Optional[List[EducationItem]] = None
    social_links: Optional[List[SocialLinkItem]] = None
    interests: Optional[List[str]] = None
    availability_status: Optional[str] = None
    phone_privacy: Optional[str] = None
    last_seen_privacy: Optional[str] = None
    profile_photo_privacy: Optional[str] = None
    bio_privacy: Optional[str] = None
    calls_privacy: Optional[str] = None
    groups_channels_privacy: Optional[str] = None
    delete_account_away_for: Optional[str] = None
    recovery_email: Optional[str] = None


class UserLogin(BaseModel):
    username: str
    password: str


class Token(BaseModel):
    access_token: str
    token_type: str
    requires_two_step: Optional[bool] = False


class TokenData(BaseModel):
    username: Optional[str] = None


class QRSessionCreateOut(BaseModel):
    session_id: UUID
    qr_payload: str
    expires_at: datetime


class QRSessionPollOut(BaseModel):
    status: str
    access_token: Optional[str] = None
    token_type: Optional[str] = None
    requires_two_step: Optional[bool] = False


class QRSessionApproveIn(BaseModel):
    session_id: Optional[UUID] = None
    qr_payload: Optional[str] = None


class UserOut(BaseModel):
    id: UUID
    username: str
    email: EmailStr
    full_name: str
    phone: Optional[str] = None
    avatar_url: Optional[str] = None
    cover_url: Optional[str] = None
    location: Optional[str] = None
    timezone: Optional[str] = None
    bio: Optional[str] = None
    birthday: Optional[str] = None
    website: Optional[str] = None
    education: Optional[List[dict]] = None
    social_links: Optional[List[dict]] = None
    interests: Optional[List[str]] = None
    is_online: bool = False
    availability_status: Optional[str] = "Available"
    last_seen_at: Optional[datetime] = None
    messages_sent_count: Optional[int] = 0
    people_connected_count: Optional[int] = 0
    phone_privacy: Optional[str] = "My Contacts"
    last_seen_privacy: Optional[str] = "My Contacts"
    profile_photo_privacy: Optional[str] = "Everybody"
    bio_privacy: Optional[str] = "Everybody"
    calls_privacy: Optional[str] = "My Contacts"
    groups_channels_privacy: Optional[str] = "Everybody"
    delete_account_away_for: Optional[str] = "6 months"
    two_step_verification: Optional[bool] = False
    recovery_email: Optional[str] = None
    qr_code: Optional[str] = None
    active_sessions_count: Optional[int] = 1
    created_at: datetime

    class Config:
        from_attributes = True


class UserMeOut(UserOut):
    pass


class PublicProfileOut(BaseModel):
    id: UUID
    username: str
    full_name: str
    avatar_url: Optional[str] = None
    cover_url: Optional[str] = None
    location: Optional[str] = None
    bio: Optional[str] = None
    website: Optional[str] = None
    education: Optional[List[dict]] = None
    social_links: Optional[List[dict]] = None
    interests: Optional[List[str]] = None
    is_online: bool = False
    availability_status: Optional[str] = None
    last_seen_at: Optional[datetime] = None
    people_connected_count: Optional[int] = 0
    qr_code: Optional[str] = None
    is_contact: bool = False
    is_blocked: bool = False

    class Config:
        from_attributes = True


class ContactCreate(BaseModel):
    user_id: Optional[UUID] = None
    username: Optional[str] = None
    phone: Optional[str] = None
    qr_code: Optional[str] = None
    nickname: Optional[str] = None


class ContactUpdate(BaseModel):
    nickname: Optional[str] = None
    is_favorite: Optional[bool] = None


class ContactOut(BaseModel):
    id: UUID
    user_id: UUID
    contact_user_id: UUID
    nickname: Optional[str] = None
    is_favorite: bool = False
    created_at: datetime
    user: PublicProfileOut

    class Config:
        from_attributes = True


class PollOptionIn(BaseModel):
    text: str = Field(min_length=1, max_length=200)


class PollCreate(BaseModel):
    question: str = Field(min_length=1, max_length=300)
    options: List[str] = Field(min_length=2, max_length=10)
    allow_multiple: bool = False


class PollVoteRequest(BaseModel):
    option_id: str


class LocationData(BaseModel):
    latitude: float
    longitude: float
    label: Optional[str] = None


class MessageCreate(BaseModel):
    text: Optional[str] = None
    media_url: Optional[str] = None
    media_type: Optional[str] = None
    audio_waveform: Optional[List[float]] = None
    audio_duration: Optional[int] = None
    reply_to_id: Optional[UUID] = None
    reply_target_snapshot: Optional[dict] = None
    call_duration: Optional[int] = None
    call_status: Optional[str] = None
    poll: Optional[PollCreate] = None
    location: Optional[LocationData] = None


class MessageEditRequest(BaseModel):
    text: str = Field(min_length=1, max_length=10000)


class MessagePinRequest(BaseModel):
    pinned: bool


class MessageReactionRequest(BaseModel):
    reaction: str = Field(min_length=1, max_length=32)


class MessageForwardRequest(BaseModel):
    target_conversation_ids: List[UUID] = Field(min_length=1, max_length=20)


class MessageOut(BaseModel):
    id: UUID
    conversation_id: UUID
    sender_id: UUID
    sender_name: Optional[str] = None
    sender_avatar_url: Optional[str] = None
    text: Optional[str] = None
    media_url: Optional[str] = None
    media_type: Optional[str] = None
    audio_waveform: Optional[List[float]] = None
    audio_duration: Optional[int] = None
    poll_data: Optional[dict] = None
    location_data: Optional[dict] = None
    forwarded_from_id: Optional[UUID] = None
    forwarded_from_name: Optional[str] = None
    call_duration: Optional[int] = None
    call_status: Optional[str] = None
    reply_to_id: Optional[UUID] = None
    reply_target_snapshot: Optional[dict] = None
    status: str
    is_edited: bool = False
    is_pinned: bool = False
    is_deleted: bool = False
    ephemeral_views_used: int = 0
    reactions: List[dict] = []
    is_me: Optional[bool] = False
    sender: Optional[str] = "them"
    created_at: datetime
    expires_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class ConversationMemberOut(BaseModel):
    id: UUID
    conversation_id: UUID
    user_id: UUID
    role: str
    is_muted: bool = False
    is_pinned: bool = False
    is_archived: bool = False
    is_request: bool = False
    folder: Optional[str] = None
    unread_count: int = 0
    joined_at: datetime
    user: Optional[UserOut] = None

    class Config:
        from_attributes = True


class ConversationCreate(BaseModel):
    id: Optional[UUID] = None
    name: str
    username: Optional[str] = None
    handle: Optional[str] = None
    avatar_url: Optional[str] = None
    cover_url: Optional[str] = None
    avatar_tone: Optional[str] = "coral"
    conversation_type: Literal["direct", "group", "channel", "saved"] = "direct"
    is_team: bool = False
    is_public: bool = False
    description: Optional[str] = None
    team_about: Optional[str] = None
    members_can_message: bool = True
    media_sharing: bool = True
    require_admin_approval: bool = False
    allow_comments: bool = True
    participant_ids: Optional[List[UUID]] = []


class GroupCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: Optional[str] = Field(default=None, max_length=500)
    handle: Optional[str] = Field(default=None, max_length=64)
    avatar_url: Optional[str] = None
    cover_url: Optional[str] = None
    avatar_tone: Optional[str] = "coral"
    is_public: bool = False
    members_can_message: bool = True
    media_sharing: bool = True
    require_admin_approval: bool = False
    participant_ids: List[UUID] = []


class ChannelCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: Optional[str] = Field(default=None, max_length=500)
    handle: Optional[str] = Field(default=None, max_length=64)
    avatar_url: Optional[str] = None
    cover_url: Optional[str] = None
    avatar_tone: Optional[str] = "blue"
    is_public: bool = True
    allow_comments: bool = True
    media_sharing: bool = True
    participant_ids: List[UUID] = []


class ConversationMemberStateUpdate(BaseModel):
    is_pinned: Optional[bool] = None
    is_archived: Optional[bool] = None
    is_muted: Optional[bool] = None
    is_request: Optional[bool] = None
    folder: Optional[str] = None


class TeamPoliciesUpdate(BaseModel):
    membersCanMessage: Optional[bool] = None
    mediaSharing: Optional[bool] = None
    requireAdminApproval: Optional[bool] = None
    allowComments: Optional[bool] = None
    isPublic: Optional[bool] = None
    description: Optional[str] = None
    handle: Optional[str] = None


class ConversationOut(BaseModel):
    id: UUID
    name: str
    username: Optional[str] = None
    handle: Optional[str] = None
    avatar_url: Optional[str] = None
    cover_url: Optional[str] = None
    peer_user_id: Optional[UUID] = None
    profile_role: Optional[str] = None
    online: bool = False
    avatar_tone: Optional[str] = "coral"
    conversation_type: str = "direct"
    is_team: bool = False
    is_public: bool = False
    invite_code: Optional[str] = None
    is_blocked: bool = False
    description: Optional[str] = None
    team_about: Optional[str] = None
    members_can_message: bool = True
    media_sharing: bool = True
    require_admin_approval: bool = False
    allow_comments: bool = True
    disappearing_seconds: int = 0
    is_muted: bool = False
    is_pinned: bool = False
    is_archived: bool = False
    is_request: bool = False
    folder: Optional[str] = None
    my_role: Optional[str] = "member"
    member_count: int = 0
    created_by: Optional[UUID] = None
    created_at: datetime
    updated_at: datetime
    members: List[ConversationMemberOut] = []
    messages: List[MessageOut] = []
    unread_count: int = 0

    class Config:
        from_attributes = True


class DiscoverCommunityOut(BaseModel):
    id: UUID
    name: str
    handle: Optional[str] = None
    description: Optional[str] = None
    avatar_url: Optional[str] = None
    cover_url: Optional[str] = None
    avatar_tone: Optional[str] = "coral"
    conversation_type: str
    is_public: bool = True
    invite_code: Optional[str] = None
    member_count: int = 0
    is_member: bool = False
    created_at: datetime


class ConversationSettingsUpdate(BaseModel):
    is_muted: bool
    disappearing_seconds: Optional[Literal[0, 86400, 604800]] = None


class CallCreate(BaseModel):
    conversation_id: Optional[UUID] = None
    receiver_id: Optional[UUID] = None
    call_type: str = "voice"
    status: str = "ringing"
    duration_seconds: int = 0


class CallOut(BaseModel):
    id: UUID
    conversation_id: Optional[UUID] = None
    caller_id: UUID
    receiver_id: Optional[UUID] = None
    call_type: str
    status: str
    duration_seconds: int = 0
    started_at: datetime
    ended_at: Optional[datetime] = None
    caller: Optional[UserOut] = None
    receiver: Optional[UserOut] = None

    class Config:
        from_attributes = True


class NotificationCreate(BaseModel):
    user_id: Optional[UUID] = None
    sender_id: Optional[UUID] = None
    title: str
    body: str
    type: Optional[str] = "message"
    action_route: Optional[str] = None
    icon_name: Optional[str] = "chatbubble-ellipses"
    icon_bg: Optional[str] = "rgba(255, 107, 85, 0.18)"
    icon_color: Optional[str] = "#FF6B55"
    is_read: Optional[bool] = False


class NotificationUpdate(BaseModel):
    is_read: Optional[bool] = None


class NotificationOut(BaseModel):
    id: UUID
    user_id: UUID
    sender_id: Optional[UUID] = None
    title: str
    body: str
    type: str
    action_route: Optional[str] = None
    icon_name: str
    icon_bg: str
    icon_color: str
    is_read: bool
    created_at: datetime
    sender_name: Optional[str] = None
    sender_initials: Optional[str] = None
    sender_avatar_url: Optional[str] = None

    class Config:
        from_attributes = True


class StatusCommentCreate(BaseModel):
    text: str
    reply_to_author: Optional[str] = None
    reply_to_text: Optional[str] = None


class StatusCommentOut(BaseModel):
    id: str
    author: str
    avatar: Optional[str] = None
    text: str
    time: str
    created_at: datetime
    reply_to: Optional[dict] = None


class StatusViewerOut(BaseModel):
    id: str
    name: str
    avatar: Optional[str] = None
    time: str


class StatusLikerOut(BaseModel):
    id: str
    name: str
    avatar: Optional[str] = None
    time: str


class StatusStoryCreate(BaseModel):
    text: Optional[str] = None
    image_url: Optional[str] = None
    video_url: Optional[str] = None
    audio_url: Optional[str] = None
    audio_title: Optional[str] = None
    audio_duration: Optional[str] = None
    media_type: Optional[str] = "text"
    bg_color: Optional[str] = "#1E293B"
    font_family: Optional[str] = "Inter_600SemiBold"
    duration_hours: Optional[int] = None
    tags: Optional[List[str]] = None
    stickers: Optional[List[dict]] = None


class StatusStoryUpdate(BaseModel):
    text: Optional[str] = None
    image_url: Optional[str] = None
    video_url: Optional[str] = None
    audio_url: Optional[str] = None
    audio_title: Optional[str] = None
    audio_duration: Optional[str] = None
    media_type: Optional[str] = None
    bg_color: Optional[str] = None
    font_family: Optional[str] = None
    tags: Optional[List[str]] = None
    stickers: Optional[List[dict]] = None


class StatusStoryOut(BaseModel):
    id: str
    user_id: str
    user_name: str
    user_avatar: Optional[str] = None
    time_ago: str
    timestamp: str
    text: Optional[str] = None
    image_url: Optional[str] = None
    video_url: Optional[str] = None
    audio_url: Optional[str] = None
    audio_title: Optional[str] = None
    audio_duration: Optional[str] = None
    media_type: Optional[str] = "text"
    bg_color: Optional[str] = "#1E293B"
    font_family: Optional[str] = "Inter_600SemiBold"
    tags: List[str] = []
    stickers: List[dict] = []
    reactions: dict = {}
    recommendation_reason: Optional[str] = None
    recommendation_score: Optional[float] = None
    viewed: bool = False
    likes_count: int = 0
    is_liked: bool = False
    views_count: int = 0
    comments: List[StatusCommentOut] = []
    viewers: List[StatusViewerOut] = []
    likers: List[StatusLikerOut] = []
    allow_comments: bool = True
    created_at: datetime
    expires_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class StatusSettingsSchema(BaseModel):
    default_duration_hours: int = 24
    privacy_audience: str = "My Contacts"
    read_receipts_enabled: bool = True
    allow_comments: bool = True
    allow_replies: Optional[str] = None
    allow_quick_reactions: bool = True
    allow_forwarding: bool = True
    media_quality: str = "HD"
    auto_download_media: str = "Wi-Fi & Cellular"
    auto_save_to_gallery: bool = False
    auto_clean_expired_cache: bool = True
    share_to_facebook: bool = False
    share_to_instagram: bool = False
    muted_user_ids: List[str] = []
    excluded_contact_ids: List[str] = []
    included_contact_ids: List[str] = []


class NotificationSettingsSchema(BaseModel):
    messages_enabled: bool = True
    groups_enabled: bool = True
    mentions_enabled: bool = True
    calls_enabled: bool = True
    stories_enabled: bool = True
    marketing_enabled: bool = False
    in_app_sounds: bool = True
    in_app_vibrate: bool = True
    in_app_preview: bool = True
    show_message_preview: bool = True
    sound: str = "Chime"
    vibration: str = "Default"
    preview_mode: str = "Name & Message"


class LanguagePreferenceSchema(BaseModel):
    language: str = "en"


class ConnectedAccountConnectIn(BaseModel):
    account_label: str = Field(min_length=1, max_length=160)


class UserNoteCreate(BaseModel):
    text: str = Field(min_length=1, max_length=120)
    emoji: Optional[str] = Field(default=None, max_length=16)
    bg_color: Optional[str] = Field(default=None, max_length=32)


class UserNoteOut(BaseModel):
    id: str
    user_id: str
    user_name: str
    user_avatar: Optional[str] = None
    is_mine: bool = False
    text: str
    emoji: Optional[str] = None
    bg_color: Optional[str] = None
    time_ago: str
    expires_at: datetime


class StoryHighlightCreate(BaseModel):
    title: str = Field(min_length=1, max_length=60)
    cover_url: Optional[str] = None
    story_ids: List[str] = []


class StoryHighlightOut(BaseModel):
    id: str
    user_id: str
    title: str
    cover_url: Optional[str] = None
    story_ids: List[str] = []
    stories: List[StatusStoryOut] = []
    created_at: datetime


class StoryReactIn(BaseModel):
    emoji: str = Field(min_length=1, max_length=16)


class StoryPollVoteIn(BaseModel):
    sticker_id: str
    option_index: int = Field(ge=0, le=5)


class StoryEngageIn(BaseModel):
    event_type: Literal["view", "watch_complete", "like", "react", "comment", "poll_vote", "skip"]
    watch_ms: int = Field(default=0, ge=0, le=600000)


class UserInterestProfileOut(BaseModel):
    topic_weights: dict = {}
    media_type_weights: dict = {}
    top_topics: List[str] = []


class ActiveSessionOut(BaseModel):
    id: str
    device_name: str
    device_type: str
    location: Optional[str] = None
    ip_address: Optional[str] = None
    is_current: bool = False
    last_active: str
    last_active_at: datetime
    created_at: datetime

    class Config:
        from_attributes = True


class ActiveSessionSync(BaseModel):
    device_name: str
    device_type: str = "ios"
    location: Optional[str] = None
    push_token: Optional[str] = None


class PrivacySettingsOut(BaseModel):
    phone_privacy: str = "My Contacts"
    last_seen_privacy: str = "My Contacts"
    profile_photo_privacy: str = "Everybody"
    bio_privacy: str = "Everybody"
    calls_privacy: str = "My Contacts"
    groups_channels_privacy: str = "Everybody"
    delete_account_away_for: str = "6 months"
    two_step_verification: bool = False
    recovery_email: Optional[str] = None
    active_sessions_count: int = 1


class PrivacySettingsUpdate(BaseModel):
    phone_privacy: Optional[str] = None
    last_seen_privacy: Optional[str] = None
    profile_photo_privacy: Optional[str] = None
    bio_privacy: Optional[str] = None
    calls_privacy: Optional[str] = None
    groups_channels_privacy: Optional[str] = None
    delete_account_away_for: Optional[str] = None
    recovery_email: Optional[str] = None


class TwoStepSetup(BaseModel):
    password: str
    recovery_email: Optional[EmailStr] = None


class TwoStepChange(BaseModel):
    old_password: str
    new_password: str


class TwoStepDisable(BaseModel):
    password: str


class TwoStepVerify(BaseModel):
    password: str


class StorageItemBreakdown(BaseModel):
    category: str
    count: int
    size_bytes: int
    formatted_size: str
    color: str


class ChatStorageUsage(BaseModel):
    conversation_id: UUID
    name: str
    avatar_url: Optional[str] = None
    cover_url: Optional[str] = None
    avatar_tone: Optional[str] = "coral"
    messages_count: int
    media_count: int
    size_bytes: int
    formatted_size: str


class DataSettingsOut(BaseModel):
    auto_download_photos: str = "Wi-Fi & Cellular"
    auto_download_videos: str = "Wi-Fi Only"
    auto_download_documents: str = "Wi-Fi Only"
    auto_download_voice: str = "Wi-Fi & Cellular"
    auto_play_videos: str = "Always"
    auto_play_gifs: bool = True
    low_data_mode: bool = False
    media_upload_quality: str = "High"
    save_to_photos: bool = False
    max_cache_size_mb: int = 2048
    keep_media_period: str = "Keep Forever"

    total_used_bytes: int = 0
    formatted_total_used: str = "0 B"
    cache_bytes: int = 0
    formatted_cache_size: str = "0 B"
    breakdown: List[StorageItemBreakdown] = []
    top_chats: List[ChatStorageUsage] = []


class DataSettingsUpdate(BaseModel):
    auto_download_photos: Optional[str] = None
    auto_download_videos: Optional[str] = None
    auto_download_documents: Optional[str] = None
    auto_download_voice: Optional[str] = None
    auto_play_videos: Optional[str] = None
    auto_play_gifs: Optional[bool] = None
    low_data_mode: Optional[bool] = None
    media_upload_quality: Optional[str] = None
    save_to_photos: Optional[bool] = None
    max_cache_size_mb: Optional[int] = None
    keep_media_period: Optional[str] = None


class DeleteAccountRequest(BaseModel):
    pin_or_password: Optional[str] = None
    reason: Optional[str] = None


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class VerifyRegistrationCodeRequest(BaseModel):
    email: EmailStr
    code: str


class RegistrationCodeResponse(BaseModel):
    success: bool
    message: str
    email: EmailStr
    expires_in_minutes: int


class VerifyResetCodeRequest(BaseModel):
    email: EmailStr
    code: str


class LoginLinkRequest(BaseModel):
    identifier: str
    password: str


class LoginLinkVerifyRequest(BaseModel):
    email: EmailStr
    code: str


class LoginLinkResponse(BaseModel):
    success: bool
    message: str
    email: EmailStr
    expires_in_minutes: int


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    code: str
    new_password: str


class ResetCodeResponse(BaseModel):
    success: bool
    message: str
    email: Optional[str] = None
    expires_in_minutes: Optional[int] = 10


class OtpRequestIn(BaseModel):
    channel: Literal["phone", "email"]
    identifier: str = Field(min_length=3, max_length=160)


class OtpRequestOut(BaseModel):
    success: bool
    channel: Literal["phone", "email"]
    identifier: str
    is_existing_user: bool
    expires_in_seconds: int = 600
    delivery_mode: Literal["smtp", "sms", "dev"]
    dev_code: Optional[str] = None
    message: str


class OtpVerifyIn(BaseModel):
    channel: Literal["phone", "email"]
    identifier: str = Field(min_length=3, max_length=160)
    code: str = Field(min_length=4, max_length=12)
    device_name: Optional[str] = None
    device_type: Optional[str] = None


class BackupMetadataOut(BaseModel):
    provider: str = "none"
    account_label: Optional[str] = None
    auto_backup_frequency: str = "weekly"
    include_videos: bool = False
    include_media: bool = True
    e2e_encrypted: bool = False
    has_e2e_secret: bool = False
    e2e_secret_type: Literal["none", "passcode", "password"] = "none"
    last_backup_at: Optional[datetime] = None
    last_backup_size_bytes: int = 0
    formatted_last_backup_size: str = "0 B"
    last_backup_message_count: int = 0
    last_backup_conversation_count: int = 0
    last_backup_filename: Optional[str] = None
    current_conversations_count: int = 0
    current_messages_count: int = 0
    current_contacts_count: int = 0
    estimated_size_bytes: int = 0
    formatted_estimated_size: str = "0 B"


class BackupE2eSetupIn(BaseModel):
    secret_type: Literal["passcode", "password"]
    secret: str = Field(min_length=4, max_length=128)
    current_secret: Optional[str] = None


class BackupE2eVerifyIn(BaseModel):
    secret: str = Field(min_length=1, max_length=128)


class BackupE2eDisableIn(BaseModel):
    current_secret: str = Field(min_length=1, max_length=128)


class BackupSettingsUpdateIn(BaseModel):
    provider: Optional[Literal["icloud", "google_drive", "onedrive", "local", "none"]] = None
    account_label: Optional[str] = None
    auto_backup_frequency: Optional[Literal["off", "daily", "weekly", "monthly"]] = None
    include_videos: Optional[bool] = None
    include_media: Optional[bool] = None
    e2e_encrypted: Optional[bool] = None


class BackupCreateIn(BaseModel):
    provider: Optional[Literal["icloud", "google_drive", "onedrive", "local", "none"]] = None
    account_label: Optional[str] = None
    include_videos: Optional[bool] = None
    include_media: Optional[bool] = None
    e2e_encrypted: Optional[bool] = None
    e2e_secret: Optional[str] = None
    filename: Optional[str] = None


class BackupRestoreIn(BaseModel):
    backup_data: dict


class OtpVerifyOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    is_new_user: bool
    requires_two_step: bool = False
    requires_profile_setup: bool = False
    has_backup: bool = False
    backup_info: Optional[BackupMetadataOut] = None
    user: UserOut


class ReelCreate(BaseModel):
    caption: Optional[str] = None
    media_type: Literal["video", "image", "text"] = "video"
    media_url: Optional[str] = None
    thumbnail_url: Optional[str] = None
    bg_color: Optional[str] = "#0F172A"
    font_family: Optional[str] = None
    tags: Optional[List[str]] = None
    allow_comments: bool = True


class ReelCommentCreate(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    reply_to_author: Optional[str] = None
    reply_to_text: Optional[str] = None


class ReelCommentOut(BaseModel):
    id: str
    author: str
    avatar: Optional[str] = None
    text: str
    time: str
    reply_to: Optional[dict] = None


class ReelOut(BaseModel):
    id: str
    user_id: str
    user_name: str
    user_avatar: Optional[str] = None
    caption: Optional[str] = None
    media_type: str
    media_url: Optional[str] = None
    thumbnail_url: Optional[str] = None
    bg_color: Optional[str] = None
    font_family: Optional[str] = None
    tags: List[str] = []
    allow_comments: bool = True
    views_count: int = 0
    likes_count: int = 0
    is_liked: bool = False
    reposts_count: int = 0
    is_reposted: bool = False
    saves_count: int = 0
    is_saved: bool = False
    time_ago: str
    timestamp: str
    comments: List[ReelCommentOut] = []


class OfflineQuotaOut(BaseModel):
    month: str
    used: int
    limit: int = 250
    remaining: int


class OfflineMessageSendIn(BaseModel):
    conversation_id: UUID
    text: str = Field(min_length=1, max_length=2000)
    emergency_sms: bool = False
    client_queued_at: Optional[str] = None


class OfflineMessageSendOut(BaseModel):
    status: str = "sent"
    message_id: str
    conversation_id: str
    sms_relayed: bool = False
    quota: OfflineQuotaOut
