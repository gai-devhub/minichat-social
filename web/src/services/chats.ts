import { apiFetch } from '../lib/api';
import type { Conversation, ConversationType, DiscoverCommunity, Message, SharedMediaResponse, WeeklyActivity } from '../lib/types';

export interface AiChatMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiChatResponse {
  reply: string;
  provider: 'groq' | 'openai' | 'claude';
  model: string;
}

export function fetchAiMessages(): Promise<{ messages: AiChatMessageInput[] }> {
  return apiFetch<{ messages: AiChatMessageInput[] }>('/ai/messages');
}

export function clearAiMessages(): Promise<{ status: string }> {
  return apiFetch<{ status: string }>('/ai/messages', { method: 'DELETE' });
}

export function chatWithAi(
  messages: AiChatMessageInput[],
  provider?: 'groq' | 'openai' | 'claude',
): Promise<AiChatResponse> {
  return apiFetch<AiChatResponse>('/ai/chat', {
    method: 'POST',
    body: JSON.stringify({ messages, provider }),
  });
}

export interface CallHistoryItem {
  id: string;
  conversation_id: string;
  call_type: 'voice' | 'video';
  direction: 'outgoing' | 'incoming';
  status: string;
  duration_seconds: number;
  is_team: boolean;
  peer_name: string;
  peer_avatar_url?: string | null;
  peer_username?: string | null;
  created_at?: string | null;
}

export function fetchCallHistory(): Promise<CallHistoryItem[]> {
  return apiFetch<CallHistoryItem[]>('/chats/calls');
}

export function fetchConversations(): Promise<Conversation[]> {
  return apiFetch<Conversation[]>('/chats');
}

export function fetchMessages(conversationId: string): Promise<Message[]> {
  return apiFetch<Message[]>(`/chats/${conversationId}/messages`);
}

export interface SendMessageInput {
  text?: string;
  media_url?: string;
  media_type?: string;
  audio_waveform?: number[];
  audio_duration?: number;
  call_duration?: number;
  call_status?: string;
  reply_to_id?: string;
  reply_target_snapshot?: Record<string, unknown>;
}

export function sendMessage(conversationId: string, input: SendMessageInput): Promise<Message> {
  return apiFetch<Message>(`/chats/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function markConversationRead(conversationId: string): Promise<{ status: string }> {
  return apiFetch<{ status: string }>(`/chats/${conversationId}/read`, { method: 'POST' });
}

export function openEphemeralMessage(
  conversationId: string,
  messageId: string,
): Promise<{ status: string; message_id: string; ephemeral_views_used: number }> {
  return apiFetch(`/chats/${conversationId}/messages/${messageId}/open-ephemeral`, { method: 'POST' });
}

export function updateConversationSettings(
  conversationId: string,
  settings: { is_muted: boolean; disappearing_seconds: 0 | 86400 | 604800 },
): Promise<{ is_muted: boolean; disappearing_seconds: number }> {
  return apiFetch(`/chats/${conversationId}/settings`, {
    method: 'PATCH',
    body: JSON.stringify(settings),
  });
}

export function editMessage(
  conversationId: string,
  messageId: string,
  text: string,
): Promise<Message> {
  return apiFetch<Message>(`/chats/${conversationId}/messages/${messageId}`, {
    method: 'PATCH',
    body: JSON.stringify({ text }),
  });
}

export function pinMessage(
  conversationId: string,
  messageId: string,
  pinned: boolean,
): Promise<Message> {
  return apiFetch<Message>(`/chats/${conversationId}/messages/${messageId}/pin`, {
    method: 'PATCH',
    body: JSON.stringify({ pinned }),
  });
}

export function toggleReaction(
  conversationId: string,
  messageId: string,
  reaction: string,
): Promise<Message> {
  return apiFetch<Message>(`/chats/${conversationId}/messages/${messageId}/reaction`, {
    method: 'PUT',
    body: JSON.stringify({ reaction }),
  });
}

export function deleteMessage(
  conversationId: string,
  messageId: string,
  scope: 'me' | 'everyone' = 'everyone',
): Promise<void> {
  return apiFetch<void>(
    `/chats/${conversationId}/messages/${messageId}?scope=${scope}`,
    { method: 'DELETE' },
  );
}

export function clearConversation(conversationId: string): Promise<void> {
  return apiFetch<void>(`/chats/${conversationId}/messages`, { method: 'DELETE' });
}

export function deleteConversation(conversationId: string): Promise<void> {
  return apiFetch<void>(`/chats/${conversationId}`, { method: 'DELETE' });
}

export function setConversationBlocked(conversationId: string, blocked: boolean): Promise<unknown> {
  return apiFetch(`/chats/${conversationId}/block`, { method: blocked ? 'POST' : 'DELETE' });
}

export interface CreateConversationInput {
  name: string;
  username?: string;
  handle?: string;
  conversation_type?: ConversationType;
  is_team?: boolean;
  is_public?: boolean;
  description?: string;
  team_about?: string;
  participant_ids?: string[];
}

export function createConversation(input: CreateConversationInput): Promise<Conversation> {
  return apiFetch<Conversation>('/chats', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function getOrCreateSavedMessages(): Promise<Conversation> {
  return apiFetch<Conversation>('/chats/saved', { method: 'POST' });
}

export function createGroup(input: {
  name: string;
  description?: string;
  handle?: string;
  avatar_url?: string;
  cover_url?: string;
  avatar_tone?: string;
  is_public?: boolean;
  members_can_message?: boolean;
  media_sharing?: boolean;
  require_admin_approval?: boolean;
  participant_ids?: string[];
}): Promise<Conversation> {
  return apiFetch<Conversation>('/chats/groups', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function createChannel(input: {
  name: string;
  description?: string;
  handle?: string;
  avatar_url?: string;
  cover_url?: string;
  avatar_tone?: string;
  is_public?: boolean;
  allow_comments?: boolean;
  media_sharing?: boolean;
  participant_ids?: string[];
}): Promise<Conversation> {
  return apiFetch<Conversation>('/chats/channels', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function discoverCommunities(
  query = '',
  type?: 'group' | 'channel',
): Promise<DiscoverCommunity[]> {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (type) params.set('type', type);
  const qs = params.toString();
  return apiFetch<DiscoverCommunity[]>(`/chats/discover${qs ? `?${qs}` : ''}`);
}

export function joinByInviteCode(inviteCode: string): Promise<Conversation> {
  let clean = inviteCode.trim();
  if (clean.includes('/join/')) {
    clean = clean.split('/join/').pop()?.split('?')[0]?.replace(/\/+$/, '') || clean;
  }
  return apiFetch<Conversation>(`/chats/join/${encodeURIComponent(clean)}`, { method: 'POST' });
}

export function generateCommunityInviteLink(
  conversationId: string,
): Promise<{ invite_code: string; invite_url: string }> {
  return apiFetch(`/chats/${conversationId}/invite-link`, { method: 'POST' });
}

export function subscribeCommunity(conversationId: string): Promise<Conversation> {
  return apiFetch<Conversation>(`/chats/${conversationId}/subscribe`, { method: 'POST' });
}

export function leaveCommunity(conversationId: string): Promise<{ left: boolean; conversation_id: string }> {
  return apiFetch(`/chats/${conversationId}/leave`, { method: 'POST' });
}

export function resetInviteLink(conversationId: string): Promise<{ conversation_id: string; invite_code: string }> {
  return apiFetch(`/chats/${conversationId}/invite-link/reset`, { method: 'POST' });
}

export function updateMemberState(
  conversationId: string,
  state: { is_pinned?: boolean; is_archived?: boolean; is_muted?: boolean; is_request?: boolean; folder?: string },
): Promise<unknown> {
  return apiFetch(`/chats/${conversationId}/member-state`, {
    method: 'PATCH',
    body: JSON.stringify(state),
  });
}

export function forwardMessage(
  conversationId: string,
  messageId: string,
  targetConversationIds: string[],
): Promise<{ forwarded_count: number; message_ids: string[] }> {
  return apiFetch(`/chats/${conversationId}/messages/${messageId}/forward`, {
    method: 'POST',
    body: JSON.stringify({ target_conversation_ids: targetConversationIds }),
  });
}

export function voteInPoll(
  conversationId: string,
  messageId: string,
  optionId: string,
): Promise<{ message_id: string; poll_data: unknown }> {
  return apiFetch(`/chats/${conversationId}/messages/${messageId}/poll-vote`, {
    method: 'POST',
    body: JSON.stringify({ option_id: optionId }),
  });
}

export function fetchSharedMedia(
  conversationId: string,
  query?: string,
): Promise<SharedMediaResponse> {
  const suffix = query ? `?q=${encodeURIComponent(query)}` : '';
  return apiFetch<SharedMediaResponse>(`/chats/${conversationId}/shared-media${suffix}`);
}

export function fetchWeeklyActivity(timezone: string): Promise<WeeklyActivity> {
  return apiFetch<WeeklyActivity>(`/chats/weekly-activity?tz=${encodeURIComponent(timezone)}`);
}

export function updateTeamPolicies(
  conversationId: string,
  policies: {
    membersCanMessage?: boolean;
    mediaSharing?: boolean;
    requireAdminApproval?: boolean;
  },
): Promise<unknown> {
  return apiFetch(`/chats/${conversationId}/policies`, {
    method: 'PUT',
    body: JSON.stringify(policies),
  });
}

export function addTeamMember(
  conversationId: string,
  userId: string,
  role: 'admin' | 'member' = 'member',
): Promise<unknown> {
  return apiFetch(`/chats/${conversationId}/members`, {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, role }),
  });
}

export function removeTeamMember(conversationId: string, userId: string): Promise<void> {
  return apiFetch<void>(`/chats/${conversationId}/members/${userId}`, { method: 'DELETE' });
}
