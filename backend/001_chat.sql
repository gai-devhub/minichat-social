-- =====================================================================
-- Mini-Chat Production Database Schema
-- Clean Schema with Constraints, Indexes, Foreign Keys & Zero Dummy Data
-- Note: Passkeys are client-side / on-device only and not stored in DB.
-- =====================================================================

-- Enums
CREATE TYPE privacy_level_enum AS ENUM ('Everybody', 'My Contacts', 'Nobody');
CREATE TYPE message_status_enum AS ENUM ('draft','sent', 'delivered', 'read', 'blocked');
CREATE TYPE call_type_enum AS ENUM ('voice', 'video');
CREATE TYPE call_status_enum AS ENUM ('ringing', 'connecting', 'connected', 'ended', 'missed', 'declined');
CREATE TYPE team_role_enum AS ENUM ('admin', 'member');
CREATE TYPE agenda_category_enum AS ENUM ('sync', 'meeting', 'review', 'catchup', 'planning');
CREATE TYPE agenda_status_enum AS ENUM ('upcoming', 'in-progress', 'completed');
CREATE TYPE accent_tone_enum AS ENUM ('coral', 'mint', 'gold', 'blue', 'purple');
CREATE TYPE announcement_category_enum AS ENUM ('update', 'feature', 'event');
CREATE TYPE notification_type_enum AS ENUM ('message', 'agenda', 'announcement', 'break', 'system');
CREATE TYPE break_status_enum AS ENUM ('pending', 'accepted', 'declined', 'completed');

-- ---------------------------------------------------------------------
-- 1. Users Table (Profile, Org, Privacy & Passcode/PIN Security)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    full_name VARCHAR(120) NOT NULL,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(120) UNIQUE NOT NULL,
    phone VARCHAR(32),
    password_hash VARCHAR(255) NOT NULL,
    avatar_url VARCHAR(512),
    
    -- Profile & Organization details
    organization VARCHAR(100),
    role VARCHAR(100),
    department VARCHAR(100),
    team VARCHAR(100),
    joined VARCHAR(50),
    reports_to VARCHAR(100),
    location VARCHAR(120),
    timezone VARCHAR(50),
    bio TEXT,
    skills TEXT[] DEFAULT '{}',
    
    -- Social & Break Preferences
    coffee_preference VARCHAR(100),
    availability_hours VARCHAR(100),
    break_style VARCHAR(100),
    topics VARCHAR(255),
    
    -- Stats
    messages_sent_count INT DEFAULT 0,
    coffee_breaks_count INT DEFAULT 0,
    people_connected_count INT DEFAULT 0,
    rating NUMERIC(3, 1) DEFAULT 5.0,
    
    -- Presence & Availability
    is_online BOOLEAN DEFAULT FALSE,
    availability_status VARCHAR(50) DEFAULT 'Available',
    last_seen_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Privacy Settings
    phone_privacy privacy_level_enum DEFAULT 'My Contacts',
    last_seen_privacy privacy_level_enum DEFAULT 'Nobody',
    profile_photo_privacy privacy_level_enum DEFAULT 'Everybody',
    bio_privacy privacy_level_enum DEFAULT 'Everybody',
    calls_privacy privacy_level_enum DEFAULT 'My Contacts',
    groups_channels_privacy privacy_level_enum DEFAULT 'My Contacts',
    
    -- Security Settings (Server-side 2FA)
    delete_account_away_for VARCHAR(50) DEFAULT '6 months',
    two_step_verification BOOLEAN DEFAULT FALSE,
    two_step_pin_hash VARCHAR(255),
    recovery_email VARCHAR(120),
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- ---------------------------------------------------------------------
-- 2. Active Device Sessions Table
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS active_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_name VARCHAR(120) NOT NULL,
    device_type VARCHAR(50) DEFAULT 'Mobile',
    ip_address VARCHAR(45),
    location VARCHAR(120),
    push_token VARCHAR(512),
    is_current BOOLEAN DEFAULT FALSE,
    last_active_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_active_sessions_user ON active_sessions(user_id);

-- ---------------------------------------------------------------------
-- 3. Conversations Table (Direct Messages & Team Channels)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS conversations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    username VARCHAR(100),
    avatar_url VARCHAR(512),
    avatar_tone VARCHAR(20) DEFAULT 'coral',
    
    -- Channel / Team properties
    is_team BOOLEAN DEFAULT FALSE,
    team_about TEXT,
    
    -- Team Policies
    members_can_message BOOLEAN DEFAULT TRUE,
    media_sharing BOOLEAN DEFAULT TRUE,
    require_admin_approval BOOLEAN DEFAULT FALSE,
    
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_conversations_is_team ON conversations(is_team);

-- ---------------------------------------------------------------------
-- 4. Conversation Members (Participants & Roles)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS conversation_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role team_role_enum DEFAULT 'member',
    is_muted BOOLEAN DEFAULT FALSE,
    unread_count INT DEFAULT 0,
    last_read_message_id UUID,
    joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE (conversation_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_conv_members_user ON conversation_members(user_id);
CREATE INDEX IF NOT EXISTS idx_conv_members_conv ON conversation_members(conversation_id);

-- ---------------------------------------------------------------------
-- 5. Messages Table (Text, Media, Quoted Replies, Call Logs)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    text TEXT,
    media_url VARCHAR(512),
    media_type VARCHAR(50),
    
    -- Call Log info
    call_duration INT,
    call_status call_status_enum,
    
    -- Quoted Reply target
    reply_to_id UUID REFERENCES messages(id) ON DELETE SET NULL,
    reply_target_snapshot JSONB,
    
    status message_status_enum DEFAULT 'sent',
    is_edited BOOLEAN DEFAULT FALSE,
    is_pinned BOOLEAN DEFAULT FALSE,
    is_deleted BOOLEAN DEFAULT FALSE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_status ON messages(status);

-- ---------------------------------------------------------------------
-- 6. Message Reactions (Emoji reactions)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS message_reactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reaction VARCHAR(32) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(message_id, user_id, reaction)
);

-- ---------------------------------------------------------------------
-- 7. Status Stories (24-hour disappearing stories)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS status_stories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    text TEXT,
    image_url VARCHAR(512),
    bg_color VARCHAR(32) DEFAULT '#102A43',
    font_family VARCHAR(64),
    
    likes_count INT DEFAULT 0,
    views_count INT DEFAULT 0,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_status_stories_user ON status_stories(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_status_stories_expires ON status_stories(expires_at);

-- ---------------------------------------------------------------------
-- 8. Status Likes, Comments & Views
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS status_likes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    status_id UUID NOT NULL REFERENCES status_stories(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(status_id, user_id)
);

CREATE TABLE IF NOT EXISTS status_comments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    status_id UUID NOT NULL REFERENCES status_stories(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_status_comments_status ON status_comments(status_id, created_at);

CREATE TABLE IF NOT EXISTS status_views (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    status_id UUID NOT NULL REFERENCES status_stories(id) ON DELETE CASCADE,
    viewer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    viewed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(status_id, viewer_id)
);

-- ---------------------------------------------------------------------
-- 9. Management Announcements & Messaging (Hub Management)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS management_announcements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    heading VARCHAR(255),
    title VARCHAR(255) NOT NULL,
    context TEXT,
    audience VARCHAR(255) NOT NULL DEFAULT 'All team members',
    content TEXT NOT NULL,
    category announcement_category_enum NOT NULL DEFAULT 'update',
    icon_name VARCHAR(64) DEFAULT 'document-text-outline',
    icon_bg VARCHAR(64) DEFAULT 'rgba(99, 102, 241, 0.2)',
    views_count INT DEFAULT 0,
    reactions_count INT DEFAULT 0,
    likes_count INT DEFAULT 0,
    is_draft BOOLEAN DEFAULT FALSE,
    scheduled_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_announcements_category ON management_announcements(category);
CREATE INDEX IF NOT EXISTS idx_announcements_expires_at ON management_announcements(expires_at);

-- Comments have been removed from Management announcements.
DROP TABLE IF EXISTS management_announcement_comments;
ALTER TABLE management_announcements DROP COLUMN IF EXISTS comments_count;

CREATE TABLE IF NOT EXISTS management_announcement_likes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    announcement_id UUID NOT NULL REFERENCES management_announcements(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT uq_management_announcement_like UNIQUE (announcement_id, user_id)
);

CREATE TABLE IF NOT EXISTS management_announcement_views (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    announcement_id UUID NOT NULL REFERENCES management_announcements(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    viewed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT uq_management_announcement_view UNIQUE (announcement_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_announcement_views_parent ON management_announcement_views(announcement_id, viewed_at);

CREATE TABLE IF NOT EXISTS management_announcement_files (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    announcement_id UUID NOT NULL REFERENCES management_announcements(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    url VARCHAR(2048) NOT NULL,
    mime_type VARCHAR(255),
    size_bytes INT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_announcement_files_parent ON management_announcement_files(announcement_id);

-- ---------------------------------------------------------------------
-- 10. Agenda Items & Meetings
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS agenda_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    creator_id UUID REFERENCES users(id) ON DELETE SET NULL,
    conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    date_label VARCHAR(64) DEFAULT 'Today',
    event_date DATE,
    time_label VARCHAR(64) DEFAULT '08:00 AM',
    duration VARCHAR(32) DEFAULT '30 min',
    category agenda_category_enum NOT NULL DEFAULT 'meeting',
    organizer VARCHAR(120),
    participants TEXT,
    location VARCHAR(255),
    meeting_link VARCHAR(512),
    status agenda_status_enum NOT NULL DEFAULT 'upcoming',
    accent_tone accent_tone_enum NOT NULL DEFAULT 'coral',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agenda_status ON agenda_items(status);
CREATE INDEX IF NOT EXISTS idx_agenda_date ON agenda_items(event_date);
CREATE INDEX IF NOT EXISTS ix_agenda_items_conversation_id ON agenda_items(conversation_id);

-- ---------------------------------------------------------------------
-- 11. Coffee Breaks & Social Connections
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS coffee_breaks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    receiver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    proposed_time VARCHAR(64),
    topic VARCHAR(255),
    duration VARCHAR(32) DEFAULT '15 min',
    status break_status_enum NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS coffee_feedback (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    coffee_break_id UUID NOT NULL REFERENCES coffee_breaks(id) ON DELETE CASCADE,
    reviewer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reviewee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
    feedback_text TEXT,
    meet_again BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- 12. Call Sessions (Voice & Video Call History)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS call_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
    caller_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    receiver_id UUID REFERENCES users(id) ON DELETE SET NULL,
    
    call_type call_type_enum NOT NULL DEFAULT 'voice',
    status call_status_enum NOT NULL DEFAULT 'ringing',
    duration_seconds INT DEFAULT 0,
    
    started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    ended_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_call_sessions_caller ON call_sessions(caller_id);
CREATE INDEX IF NOT EXISTS idx_call_sessions_receiver ON call_sessions(receiver_id);

-- ---------------------------------------------------------------------
-- 13. Blocked Users Table
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS blocked_users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blocked_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, blocked_user_id)
);

-- ---------------------------------------------------------------------
-- 14. Notifications Table
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sender_id UUID REFERENCES users(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    body TEXT NOT NULL,
    type notification_type_enum NOT NULL DEFAULT 'message',
    action_route VARCHAR(255),
    icon_name VARCHAR(64) DEFAULT 'chatbubble-ellipses',
    icon_bg VARCHAR(64) DEFAULT 'rgba(255, 107, 85, 0.18)',
    icon_color VARCHAR(32) DEFAULT '#FF6B55',
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at);

-- ---------------------------------------------------------------------
-- 15. User Preferences & Appearance Settings
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_preferences (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    theme_mode VARCHAR(20) DEFAULT 'system',
    accent_theme VARCHAR(32) DEFAULT 'coral',
    font_size_scale NUMERIC(3, 2) DEFAULT 1.0,
    chat_wallpaper VARCHAR(512),
    sound_enabled BOOLEAN DEFAULT TRUE,
    vibration_enabled BOOLEAN DEFAULT TRUE,
    preview_message BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- 16. User Data & Storage Settings
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_data_settings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    auto_download_photos VARCHAR(50) DEFAULT 'Wi-Fi & Cellular',
    auto_download_videos VARCHAR(50) DEFAULT 'Wi-Fi Only',
    auto_download_documents VARCHAR(50) DEFAULT 'Wi-Fi Only',
    auto_download_voice VARCHAR(50) DEFAULT 'Wi-Fi & Cellular',
    auto_play_videos VARCHAR(50) DEFAULT 'Always',
    auto_play_gifs BOOLEAN DEFAULT TRUE,
    low_data_mode BOOLEAN DEFAULT FALSE,
    media_upload_quality VARCHAR(50) DEFAULT 'High',
    save_to_photos BOOLEAN DEFAULT FALSE,
    max_cache_size_mb INT DEFAULT 2048,
    keep_media_period VARCHAR(50) DEFAULT 'Keep Forever',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_data_settings_user ON user_data_settings(user_id);
