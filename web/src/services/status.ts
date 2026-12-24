import { apiFetch } from '../lib/api';
import type { StatusComment, StatusSettings, StatusStory } from '../lib/types';
import { createConversation, sendMessage } from './chats';

export function fetchStories(): Promise<StatusStory[]> {
  return apiFetch<StatusStory[]>('/status');
}

export interface CreateStoryInput {
  text?: string;
  image_url?: string;
  video_url?: string;
  audio_url?: string;
  audio_title?: string;
  audio_duration?: string;
  media_type?: string;
  bg_color?: string;
  font_family?: string;
  allow_comments?: boolean;
  duration_hours?: number;
}

export function createStory(input: CreateStoryInput): Promise<StatusStory> {
  return apiFetch<StatusStory>('/status', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateStory(
  statusId: string,
  patch: Partial<CreateStoryInput>,
): Promise<{ status: string; status_id: string }> {
  return apiFetch(`/status/${statusId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export interface ToggleStoryLikeResponse {
  status: string;
  is_liked: boolean;
  likes_count: number;
  likers: StatusStory['likers'];
}

export function toggleStoryLike(statusId: string): Promise<ToggleStoryLikeResponse> {
  return apiFetch<ToggleStoryLikeResponse>(`/status/${statusId}/like`, { method: 'POST' });
}

export async function replyToStory(story: StatusStory, text: string): Promise<void> {
  const conv = await createConversation({
    name: story.user_name || 'Direct Message',
    is_team: false,
    participant_ids: [story.user_id],
  });
  await sendMessage(conv.id, {
    text,
    reply_target_snapshot: {
      id: story.id,
      text:
        story.text ||
        (story.image_url
          ? 'Photo status'
          : story.video_url
            ? 'Video status'
            : story.audio_url
              ? 'Voice status'
              : 'Status update'),
      sender: 'them',
      senderName: story.user_name,
      mediaUrl: story.image_url || story.video_url || story.audio_url,
      mediaType: story.image_url
        ? 'image'
        : story.video_url
          ? 'video'
          : story.audio_url
            ? 'audio'
            : undefined,
    },
  });
}

export function commentOnStory(
  statusId: string,
  text: string,
  replyTo?: { author?: string; text?: string },
): Promise<StatusComment> {
  return apiFetch<StatusComment>(`/status/${statusId}/comment`, {
    method: 'POST',
    body: JSON.stringify({
      text,
      reply_to_author: replyTo?.author,
      reply_to_text: replyTo?.text,
    }),
  });
}

export function markStoryViewed(statusId: string): Promise<unknown> {
  return apiFetch(`/status/${statusId}/view`, { method: 'POST' });
}

export function deleteStory(statusId: string): Promise<void> {
  return apiFetch<void>(`/status/${statusId}`, { method: 'DELETE' });
}

export function fetchStatusSettings(): Promise<StatusSettings> {
  return apiFetch<StatusSettings>('/status/settings');
}

export function updateStatusSettings(patch: Partial<StatusSettings>): Promise<StatusSettings> {
  return apiFetch<StatusSettings>('/status/settings', {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}
