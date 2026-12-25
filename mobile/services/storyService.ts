import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import type { StatusStory } from '@/components/stories/StoryViewerModal';

export interface StoryPollOption {
  text: string;
  votes: string[];
}

export interface StorySticker {
  id: string;
  type: 'poll' | 'location' | 'mention' | 'question';
  question?: string;
  options?: StoryPollOption[];
  location?: string;
  handle?: string;
  text?: string;
}

export interface UserNoteItem {
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  isMine: boolean;
  text: string;
  emoji?: string;
  bgColor?: string;
  timeAgo: string;
  expiresAt: string;
}

export interface StoryHighlightItem {
  id: string;
  userId: string;
  title: string;
  coverUrl?: string;
  storyIds: string[];
  stories: StatusStory[];
  createdAt: string;
}

export interface UserInterestProfile {
  topicWeights: Record<string, number>;
  mediaTypeWeights: Record<string, number>;
  topTopics: string[];
}

export const STORY_TOPICS = [
  { id: 'food', label: 'Food', emoji: '🍔' },
  { id: 'music', label: 'Music', emoji: '🎧' },
  { id: 'travel', label: 'Travel', emoji: '✈️' },
  { id: 'comedy', label: 'Comedy', emoji: '😂' },
  { id: 'sports', label: 'Sports', emoji: '⚽' },
  { id: 'fitness', label: 'Fitness', emoji: '💪' },
  { id: 'tech', label: 'Tech', emoji: '💻' },
  { id: 'fashion', label: 'Fashion', emoji: '👗' },
  { id: 'gaming', label: 'Gaming', emoji: '🎮' },
  { id: 'art', label: 'Art', emoji: '🎨' },
  { id: 'movies', label: 'Movies', emoji: '🎬' },
  { id: 'lifestyle', label: 'Vibes', emoji: '✨' },
] as const;

export const QUICK_STORY_REACTIONS = ['🔥', '😂', '😍', '👏', '😮', '❤️'] as const;

async function authHeaders(): Promise<Record<string, string>> {
  const token = await AsyncStorage.getItem('@minichat_access_token');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export function mapApiStory(item: any, currentUserAvatar: string, currentUserId?: string): StatusStory {
  const rawUid = item.user_id ? String(item.user_id) : 'you';
  const isMe =
    rawUid === 'you' ||
    Boolean(currentUserId && rawUid.toLowerCase() === String(currentUserId).toLowerCase());

  return {
    id: String(item.id),
    userId: isMe ? 'you' : rawUid,
    userName: isMe ? 'You' : item.user_name || 'User',
    userAvatar: item.user_avatar || currentUserAvatar,
    timeAgo: item.time_ago || 'Just now',
    timestamp: item.timestamp || 'Today, Just now',
    text: item.text,
    imageUrl: item.image_url,
    videoUrl: item.video_url,
    audioUrl: item.audio_url,
    audioTitle: item.audio_title,
    audioDuration: item.audio_duration,
    mediaType: item.media_type || 'text',
    bgColor: item.bg_color || '#1E293B',
    fontFamily: item.font_family || 'Inter_600SemiBold',
    tags: Array.isArray(item.tags) ? item.tags : [],
    stickers: Array.isArray(item.stickers) ? item.stickers : [],
    reactions: item.reactions && typeof item.reactions === 'object' ? item.reactions : {},
    recommendationReason: item.recommendation_reason || undefined,
    recommendationScore: typeof item.recommendation_score === 'number' ? item.recommendation_score : undefined,
    viewed: Boolean(item.viewed),
    likesCount: item.likes_count || 0,
    isLiked: Boolean(item.is_liked),
    viewsCount: item.views_count || 0,
    comments: (item.comments || []).map((c: any) => ({
      id: String(c.id),
      author: c.author,
      avatar: c.avatar || currentUserAvatar,
      text: c.text,
      time: c.time,
      replyTo: c.reply_to,
    })),
    viewers: item.viewers || [],
    likers: item.likers || [],
    allowComments: item.allow_comments !== false,
  };
}

export async function fetchPersonalizedFeed(
  mode: 'for_you' | 'following' | 'followers',
  currentUserAvatar: string,
  currentUserId?: string,
  mediaType?: 'video' | 'image' | 'text' | 'audio',
): Promise<StatusStory[]> {
  const headers = await authHeaders();
  const params = new URLSearchParams({ mode });
  if (mediaType) params.set('media_type', mediaType);
  const res = await fetch(`${getApiBaseUrl()}/status/feed?${params.toString()}`, { headers });
  if (!res.ok) return [];
  const data = await res.json();
  if (!Array.isArray(data)) return [];
  return data.map((item) => mapApiStory(item, currentUserAvatar, currentUserId));
}

export async function trackStoryEngagement(
  storyId: string,
  eventType: 'view' | 'watch_complete' | 'like' | 'react' | 'comment' | 'poll_vote' | 'skip',
  watchMs = 0,
): Promise<void> {
  try {
    const headers = await authHeaders();
    await fetch(`${getApiBaseUrl()}/status/${encodeURIComponent(storyId)}/engage`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ event_type: eventType, watch_ms: Math.max(0, Math.round(watchMs)) }),
    });
  } catch {
    // Fire-and-forget telemetry
  }
}

export async function reactToStory(
  storyId: string,
  emoji: string,
): Promise<Record<string, number> | null> {
  try {
    const headers = await authHeaders();
    const res = await fetch(`${getApiBaseUrl()}/status/${encodeURIComponent(storyId)}/react`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ emoji }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.reactions || null;
  } catch {
    return null;
  }
}

export async function voteOnStoryPoll(
  storyId: string,
  stickerId: string,
  optionIndex: number,
): Promise<StorySticker[] | null> {
  try {
    const headers = await authHeaders();
    const res = await fetch(`${getApiBaseUrl()}/status/${encodeURIComponent(storyId)}/poll/vote`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ sticker_id: stickerId, option_index: optionIndex }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data.stickers) ? data.stickers : null;
  } catch {
    return null;
  }
}

export async function fetchActiveNotes(): Promise<UserNoteItem[]> {
  try {
    const headers = await authHeaders();
    const res = await fetch(`${getApiBaseUrl()}/status/notes`, { headers });
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data.map((n: any) => ({
      id: String(n.id),
      userId: String(n.user_id),
      userName: n.user_name || 'User',
      userAvatar: n.user_avatar || undefined,
      isMine: Boolean(n.is_mine),
      text: n.text || '',
      emoji: n.emoji || undefined,
      bgColor: n.bg_color || undefined,
      timeAgo: n.time_ago || 'Just now',
      expiresAt: n.expires_at,
    }));
  } catch {
    return [];
  }
}

export async function postMyNote(text: string, emoji?: string): Promise<UserNoteItem | null> {
  const headers = await authHeaders();
  const res = await fetch(`${getApiBaseUrl()}/status/notes`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ text: text.trim(), emoji: emoji || null }),
  });
  if (!res.ok) return null;
  const n = await res.json();
  return {
    id: String(n.id),
    userId: String(n.user_id),
    userName: n.user_name || 'Your Note',
    userAvatar: n.user_avatar || undefined,
    isMine: true,
    text: n.text || '',
    emoji: n.emoji || undefined,
    bgColor: n.bg_color || undefined,
    timeAgo: n.time_ago || 'Just now',
    expiresAt: n.expires_at,
  };
}

export async function deleteMyNote(): Promise<void> {
  try {
    const headers = await authHeaders();
    await fetch(`${getApiBaseUrl()}/status/notes/me`, { method: 'DELETE', headers });
  } catch {}
}

export async function fetchStoryHighlights(
  currentUserAvatar: string,
  userId?: string,
): Promise<StoryHighlightItem[]> {
  try {
    const headers = await authHeaders();
    const qs = userId ? `?user_id=${encodeURIComponent(userId)}` : '';
    const res = await fetch(`${getApiBaseUrl()}/status/highlights${qs}`, { headers });
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data.map((h: any) => ({
      id: String(h.id),
      userId: String(h.user_id),
      title: h.title || 'Highlight',
      coverUrl: h.cover_url || undefined,
      storyIds: Array.isArray(h.story_ids) ? h.story_ids : [],
      stories: Array.isArray(h.stories) ? h.stories.map((s: any) => mapApiStory(s, currentUserAvatar)) : [],
      createdAt: h.created_at,
    }));
  } catch {
    return [];
  }
}

export async function createOrAppendHighlight(
  title: string,
  storyIds: string[],
  coverUrl?: string,
): Promise<boolean> {
  try {
    const headers = await authHeaders();
    const res = await fetch(`${getApiBaseUrl()}/status/highlights`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ title: title.trim(), story_ids: storyIds, cover_url: coverUrl || null }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteStoryHighlight(highlightId: string): Promise<boolean> {
  try {
    const headers = await authHeaders();
    const res = await fetch(`${getApiBaseUrl()}/status/highlights/${encodeURIComponent(highlightId)}`, {
      method: 'DELETE',
      headers,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchMyInterestProfile(): Promise<UserInterestProfile | null> {
  try {
    const headers = await authHeaders();
    const res = await fetch(`${getApiBaseUrl()}/status/interests/me`, { headers });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      topicWeights: data.topic_weights || {},
      mediaTypeWeights: data.media_type_weights || {},
      topTopics: Array.isArray(data.top_topics) ? data.top_topics : [],
    };
  } catch {
    return null;
  }
}
