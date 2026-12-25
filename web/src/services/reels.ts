import { apiFetch } from '../lib/api';
import { uploadFile } from './upload';

export interface ReelCommentItem {
  id: string;
  author: string;
  avatar?: string | null;
  text: string;
  time: string;
  reply_to?: { author: string; text: string } | null;
}

export interface ReelItem {
  id: string;
  user_id: string;
  user_name: string;
  user_avatar?: string | null;
  caption?: string | null;
  media_type: 'video' | 'image' | 'text' | string;
  media_url?: string | null;
  thumbnail_url?: string | null;
  bg_color?: string | null;
  tags: string[];
  allow_comments: boolean;
  views_count: number;
  likes_count: number;
  is_liked: boolean;
  reposts_count: number;
  is_reposted: boolean;
  saves_count: number;
  is_saved: boolean;
  time_ago: string;
  timestamp: string;
  comments: ReelCommentItem[];
}

export async function fetchReels(q?: string): Promise<ReelItem[]> {
  const qs = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  return apiFetch<ReelItem[]>(`/reels${qs}`);
}

export async function createReel(params: {
  file?: File | null;
  caption?: string;
  tags?: string[];
  allowComments?: boolean;
}): Promise<ReelItem> {
  let mediaUrl: string | undefined;
  let mediaType: 'video' | 'image' | 'text' = 'text';

  if (params.file) {
    const uploaded = await uploadFile(params.file, 'reels');
    mediaUrl = uploaded.url;
    mediaType = uploaded.media_type === 'video' ? 'video' : 'image';
  }

  return apiFetch<ReelItem>('/reels', {
    method: 'POST',
    body: JSON.stringify({
      caption: params.caption?.trim() || undefined,
      media_type: mediaType,
      media_url: mediaUrl,
      tags: params.tags && params.tags.length > 0 ? params.tags : undefined,
      allow_comments: params.allowComments ?? true,
    }),
  });
}

export async function toggleReelLike(reelId: string): Promise<{ is_liked: boolean; likes_count: number }> {
  return apiFetch(`/reels/${encodeURIComponent(reelId)}/like`, { method: 'POST' });
}

export async function toggleReelRepost(reelId: string): Promise<{ is_reposted: boolean; reposts_count: number }> {
  return apiFetch(`/reels/${encodeURIComponent(reelId)}/repost`, { method: 'POST' });
}

export async function toggleReelSave(reelId: string): Promise<{ is_saved: boolean; saves_count: number }> {
  return apiFetch(`/reels/${encodeURIComponent(reelId)}/save`, { method: 'POST' });
}

export async function addReelComment(reelId: string, text: string): Promise<ReelCommentItem> {
  return apiFetch<ReelCommentItem>(`/reels/${encodeURIComponent(reelId)}/comment`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}
