export interface User {
  id: string;
  username: string;
  email: string;
  full_name: string;
  phone?: string | null;
  avatar_url?: string | null;
  cover_url?: string | null;
  location?: string | null;
  timezone?: string | null;
  bio?: string | null;
  website?: string | null;
  education?: Array<{ school?: string; institution?: string; degree?: string; year?: string }> | null;
  social_links?: Array<{ platform?: string; url?: string; handle?: string }> | null;
  interests?: string[] | null;
  is_online?: boolean;
  availability_status?: string | null;
  last_seen_at?: string | null;
  messages_sent_count?: number;
  people_connected_count?: number;
  phone_privacy?: string;
  last_seen_privacy?: string;
  profile_photo_privacy?: string;
  bio_privacy?: string;
  calls_privacy?: string;
  groups_channels_privacy?: string;
  delete_account_away_for?: string;
  two_step_verification?: boolean;
  recovery_email?: string | null;
  qr_code?: string | null;
  active_sessions_count?: number;
  created_at: string;
}

export interface PublicProfile {
  id: string;
  username: string;
  full_name: string;
  avatar_url?: string | null;
  cover_url?: string | null;
  location?: string | null;
  bio?: string | null;
  website?: string | null;
  education?: Array<{ school?: string; institution?: string; degree?: string; year?: string }> | null;
  social_links?: Array<{ platform?: string; url?: string; handle?: string }> | null;
  interests?: string[] | null;
  is_online: boolean;
  availability_status?: string | null;
  last_seen_at?: string | null;
  people_connected_count?: number;
  qr_code?: string | null;
  is_contact?: boolean;
  is_blocked?: boolean;
}

export interface Contact {
  id: string;
  user_id: string;
  contact_user_id: string;
  nickname?: string | null;
  is_favorite: boolean;
  created_at: string;
  user: PublicProfile;
}

export interface DiscoverCommunity {
  id: string;
  name: string;
  handle?: string | null;
  description?: string | null;
  avatar_url?: string | null;
  avatar_tone?: string | null;
  conversation_type: 'group' | 'channel';
  is_public: boolean;
  invite_code?: string | null;
  member_count: number;
  is_member: boolean;
  created_at: string;
}

export interface MessageReaction {
  reaction: string;
  count: number;
  reacted_by_me: boolean;
}

export interface ReplySnapshot {
  id?: string;
  senderName?: string;
  text?: string;
  mediaUrl?: string;
  mediaType?: string;
  [key: string]: unknown;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_name?: string | null;
  sender_avatar_url?: string | null;
  text?: string | null;
  media_url?: string | null;
  media_type?: string | null;
  audio_waveform?: number[] | null;
  audio_duration?: number | null;
  poll_data?: {
    question: string;
    allow_multiple?: boolean;
    options: { id: string; text: string; voter_ids: string[] }[];
  } | null;
  location_data?: { latitude: number; longitude: number; label?: string } | null;
  forwarded_from_id?: string | null;
  forwarded_from_name?: string | null;
  call_duration?: number | null;
  call_status?: string | null;
  reply_to_id?: string | null;
  reply_target_snapshot?: ReplySnapshot | null;
  status: string;
  is_edited?: boolean;
  is_pinned?: boolean;
  is_deleted?: boolean;
  ephemeral_views_used?: number;
  reactions?: MessageReaction[];
  is_me?: boolean;
  sender?: 'me' | 'them';
  sender_username?: string | null;
  created_at: string;
  expires_at?: string | null;
}

export interface ConversationMember {
  id: string;
  conversation_id: string;
  user_id: string;
  role: 'owner' | 'admin' | 'member' | 'subscriber';
  is_muted: boolean;
  is_pinned?: boolean;
  is_archived?: boolean;
  is_request?: boolean;
  folder?: string | null;
  unread_count: number;
  joined_at: string;
  user?: User | null;
}

export type ConversationType = 'direct' | 'group' | 'channel' | 'saved';

export interface Conversation {
  id: string;
  name: string;
  username?: string | null;
  handle?: string | null;
  avatar_url?: string | null;
  cover_url?: string | null;
  peer_user_id?: string | null;
  profile_role?: string | null;
  online: boolean;
  availability_status?: string | null;
  avatar_tone?: string | null;
  conversation_type?: ConversationType;
  is_team: boolean;
  is_public?: boolean;
  invite_code?: string | null;
  is_blocked: boolean;
  description?: string | null;
  team_about?: string | null;
  members_can_message: boolean;
  media_sharing: boolean;
  require_admin_approval: boolean;
  allow_comments?: boolean;
  disappearing_seconds: number;
  is_muted: boolean;
  is_pinned?: boolean;
  is_archived?: boolean;
  is_request?: boolean;
  folder?: string | null;
  my_role?: 'owner' | 'admin' | 'member' | 'subscriber';
  member_count?: number;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
  members: ConversationMember[];
  messages: Message[];
  unread_count: number;
}

export interface WeeklyActivity {
  days: { date: string; label: string; count: number }[];
  total: number;
  previous_period_total: number;
  change_percent: number | null;
  today_index: number;
}

export interface SharedMediaResponse {
  media: { id: string; type: string; url: string; timestamp: string; title: string }[];
  files: {
    id: string;
    name: string;
    extension: string;
    size: string;
    timestamp: string;
    color: string;
  }[];
  links: { id: string; title: string; url: string; domain: string; timestamp: string; description: string }[];
  total_count: number;
}

export interface StatusComment {
  id: string;
  author: string;
  avatar?: string | null;
  text: string;
  time: string;
  created_at: string;
  reply_to?: { author?: string; text?: string } | null;
}

export interface StatusStory {
  id: string;
  user_id: string;
  user_name: string;
  user_avatar?: string | null;
  time_ago: string;
  timestamp: string;
  text?: string | null;
  image_url?: string | null;
  video_url?: string | null;
  audio_url?: string | null;
  audio_title?: string | null;
  audio_duration?: string | null;
  media_type: string;
  bg_color: string;
  font_family?: string | null;
  viewed: boolean;
  likes_count: number;
  is_liked: boolean;
  views_count: number;
  comments: StatusComment[];
  viewers: { id: string; name: string; avatar?: string | null; time: string }[];
  likers: { id: string; name: string; avatar?: string | null; time: string }[];
  allow_comments: boolean;
  created_at: string;
  expires_at?: string | null;
}

export interface StatusSettings {
  default_duration_hours: number;
  privacy_audience: string;
  read_receipts_enabled: boolean;
  allow_comments: boolean;
  allow_quick_reactions: boolean;
  allow_forwarding: boolean;
  media_quality: string;
  auto_download_media: string;
  auto_save_to_gallery: boolean;
  auto_clean_expired_cache: boolean;
  share_to_facebook: boolean;
  share_to_instagram: boolean;
  muted_user_ids: string[];
}

export interface AgendaItem {
  id: string;
  creator_id?: string | null;
  conversation_id?: string | null;
  title: string;
  event_date?: string | null;
  date_label: string;
  time_label: string;
  duration: string;
  category: string;
  organizer?: string | null;
  participants?: string | null;
  location?: string | null;
  meeting_link?: string | null;
  status: string;
  accent_tone: string;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  sender_id?: string | null;
  title: string;
  body: string;
  type: string;
  action_route?: string | null;
  icon_name: string;
  icon_bg: string;
  icon_color: string;
  is_read: boolean;
  created_at: string;
  sender_name?: string | null;
  sender_initials?: string | null;
  sender_avatar_url?: string | null;
}

export interface CoffeeMatchParticipant {
  user_id: string;
  full_name: string;
  username: string;
  avatar_url?: string | null;
  role?: string | null;
  department?: string | null;
  team?: string | null;
  response: string;
}

export interface CoffeeMatch {
  id: string;
  company: string;
  group_type: string;
  status: string;
  scheduled_for: string;
  ends_at: string;
  conversation_id?: string | null;
  participants: CoffeeMatchParticipant[];
  current_user_response: string;
  current_user_rating?: number | null;
}

export interface AnnouncementFile {
  id: string;
  name: string;
  url: string;
  mime_type?: string | null;
  size_bytes?: number | null;
}

export type AnnouncementCategory = 'update' | 'feature' | 'event';

export interface Announcement {
  id: string;
  heading: string;
  context?: string | null;
  content: string;
  category: AnnouncementCategory;
  author_id: string;
  author: string;
  audience: string;
  created_at: string;
  expires_at?: string | null;
  views: number;
  likes: number;
  liked_by_me: boolean;
  files: AnnouncementFile[];
}

export interface CompanyDepartment {
  id: string;
  name: string;
  description?: string | null;
  lead_name?: string | null;
}

export interface Company {
  id: string;
  name: string;
  parent_company: string;
  code: string;
  description?: string | null;
  icon_name: string;
  theme_color: string;
  departments: CompanyDepartment[];
}

export type DirectoryEmployee = PublicProfile;

export interface ActiveSession {
  id: string;
  device_name: string;
  device_type: string;
  location?: string | null;
  ip_address?: string | null;
  is_current: boolean;
  last_active: string;
  last_active_at: string;
  created_at: string;
}

export interface PrivacySettings {
  phone_privacy: string;
  last_seen_privacy: string;
  profile_photo_privacy: string;
  delete_account_away_for: string;
  two_step_verification: boolean;
  recovery_email?: string | null;
  active_sessions_count: number;
}

export interface StorageBreakdownItem {
  category: string;
  count: number;
  size_bytes: number;
  formatted_size: string;
  color: string;
}

export interface ChatStorageUsage {
  conversation_id: string;
  name: string;
  avatar_url?: string | null;
  avatar_tone?: string | null;
  messages_count: number;
  media_count: number;
  size_bytes: number;
  formatted_size: string;
}

export interface DataSettings {
  auto_download_photos: string;
  auto_download_videos: string;
  auto_download_documents: string;
  auto_download_voice: string;
  auto_play_videos: string;
  auto_play_gifs: boolean;
  low_data_mode: boolean;
  media_upload_quality: string;
  save_to_photos: boolean;
  max_cache_size_mb: number;
  keep_media_period: string;
  total_used_bytes: number;
  formatted_total_used: string;
  cache_bytes: number;
  formatted_cache_size: string;
  breakdown: StorageBreakdownItem[];
  top_chats: ChatStorageUsage[];
}
