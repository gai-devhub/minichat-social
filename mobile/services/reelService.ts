import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import { uploadMediaFile } from '@/services/uploadService';
import type { StatusStory } from '@/components/stories/StoryViewerModal';

async function authHeaders(): Promise<Record<string, string>> {
  const token = await AsyncStorage.getItem('@minichat_access_token');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export function mapApiReel(
  item: any,
  currentUserAvatar: string,
  currentUserId?: string,
): StatusStory {
  const rawUid = item.user_id ? String(item.user_id) : 'you';
  const isMe =
    rawUid === 'you' ||
    Boolean(currentUserId && rawUid.toLowerCase() === String(currentUserId).toLowerCase());

  const mediaType: 'video' | 'image' | 'text' =
    item.media_type === 'video' || item.media_type === 'image' ? item.media_type : 'text';

  return {
    id: String(item.id),
    userId: isMe ? 'you' : rawUid,
    userName: isMe ? 'You' : item.user_name || 'User',
    userAvatar: item.user_avatar || currentUserAvatar,
    timeAgo: item.time_ago || 'Just now',
    timestamp: item.timestamp || 'Just now',
    text: item.caption || '',
    imageUrl: mediaType === 'image' ? item.media_url : item.thumbnail_url || undefined,
    videoUrl: mediaType === 'video' ? item.media_url : undefined,
    mediaType,
    bgColor: item.bg_color || '#0F172A',
    fontFamily: item.font_family || 'Inter_600SemiBold',
    tags: Array.isArray(item.tags) ? item.tags : [],
    viewed: false,
    likesCount: item.likes_count || 0,
    isLiked: Boolean(item.is_liked),
    viewsCount: item.views_count || 0,
    allowComments: item.allow_comments !== false,
    comments: (item.comments || []).map((c: any) => ({
      id: String(c.id),
      author: c.author,
      avatar: c.avatar || currentUserAvatar,
      text: c.text,
      time: c.time,
      replyTo: c.reply_to,
    })),
  };
}

export async function fetchReels(
  currentUserAvatar: string,
  currentUserId?: string,
  query?: string,
): Promise<StatusStory[]> {
  try {
    const headers = await authHeaders();
    const params = new URLSearchParams();
    if (query && query.trim()) params.set('q', query.trim());
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${getApiBaseUrl()}/reels${qs}`, { headers });
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data.map((item) => mapApiReel(item, currentUserAvatar, currentUserId));
  } catch {
    return [];
  }
}

export async function createReelOnBackend(
  params: {
    localUri?: string;
    mimeType?: string;
    filename?: string;
    mediaType: 'video' | 'image' | 'text';
    caption?: string;
    tags?: string[];
    bgColor?: string;
    allowComments?: boolean;
  },
  currentUserAvatar: string,
  currentUserId?: string,
): Promise<StatusStory> {
  let mediaUrl: string | undefined;

  // 1. Upload media file to S3 bucket under `reels/`
  if (params.localUri && (params.mediaType === 'video' || params.mediaType === 'image')) {
    mediaUrl = await uploadMediaFile(params.localUri, {
      folder: 'reels',
      filename: params.filename,
      mimeType: params.mimeType,
    });
  }

  // 2. Persist Reel record in PostgreSQL via POST /api/reels
  const headers = await authHeaders();
  const res = await fetch(`${getApiBaseUrl()}/reels`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      caption: params.caption?.trim() || undefined,
      media_type: params.mediaType,
      media_url: mediaUrl,
      bg_color: params.bgColor || '#0F172A',
      tags: params.tags && params.tags.length > 0 ? params.tags : undefined,
      allow_comments: params.allowComments ?? true,
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(detail || 'Failed to publish reel');
  }

  const saved = await res.json();
  return mapApiReel(saved, currentUserAvatar, currentUserId);
}

export async function deleteReelOnBackend(reelId: string): Promise<boolean> {
  try {
    const headers = await authHeaders();
    const res = await fetch(`${getApiBaseUrl()}/reels/${encodeURIComponent(reelId)}`, {
      method: 'DELETE',
      headers,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function toggleReelLikeOnBackend(
  reelId: string,
): Promise<{ is_liked: boolean; likes_count: number } | null> {
  try {
    const headers = await authHeaders();
    const res = await fetch(`${getApiBaseUrl()}/reels/${encodeURIComponent(reelId)}/like`, {
      method: 'POST',
      headers,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function toggleReelRepostOnBackend(
  reelId: string,
): Promise<{ is_reposted: boolean; reposts_count: number } | null> {
  try {
    const headers = await authHeaders();
    const res = await fetch(`${getApiBaseUrl()}/reels/${encodeURIComponent(reelId)}/repost`, {
      method: 'POST',
      headers,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function toggleReelSaveOnBackend(
  reelId: string,
): Promise<{ is_saved: boolean; saves_count: number } | null> {
  try {
    const headers = await authHeaders();
    const res = await fetch(`${getApiBaseUrl()}/reels/${encodeURIComponent(reelId)}/save`, {
      method: 'POST',
      headers,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function addReelCommentOnBackend(
  reelId: string,
  text: string,
  replyTo?: { author: string; text: string },
): Promise<any | null> {
  try {
    const headers = await authHeaders();
    const res = await fetch(`${getApiBaseUrl()}/reels/${encodeURIComponent(reelId)}/comment`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        text,
        reply_to_author: replyTo?.author,
        reply_to_text: replyTo?.text,
      }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function trackReelEngagementOnBackend(
  reelId: string,
  eventType: 'view' | 'watch_complete' | 'like' | 'react' | 'comment' | 'skip',
  watchMs = 0,
): Promise<void> {
  try {
    const headers = await authHeaders();
    await fetch(`${getApiBaseUrl()}/reels/${encodeURIComponent(reelId)}/engage`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ event_type: eventType, watch_ms: Math.max(0, Math.round(watchMs)) }),
    });
  } catch {}
}
