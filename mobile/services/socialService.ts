import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApiBaseUrl } from './apiBaseUrl';

export interface PublicProfile {
  id: string;
  username: string;
  full_name: string;
  avatar_url?: string | null;
  location?: string | null;
  bio?: string | null;
  website?: string | null;
  is_online: boolean;
  people_connected_count?: number;
  qr_code?: string | null;
  is_contact?: boolean;
  is_blocked?: boolean;
}

export interface ContactItem {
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

async function authHeaders(): Promise<Record<string, string>> {
  const token =
    (await AsyncStorage.getItem('@minichat_access_token')) ||
    (await AsyncStorage.getItem('@minichat_jwt_token'));
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = await authHeaders();
  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) },
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err?.detail) message = typeof err.detail === 'string' ? err.detail : JSON.stringify(err.detail);
    } catch {
      // ignore
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export function fetchContacts(favoritesOnly = false): Promise<ContactItem[]> {
  return request(`/contacts${favoritesOnly ? '?favorites_only=true' : ''}`);
}

export function addContact(payload: { user_id?: string; username?: string; phone?: string; qr_code?: string }): Promise<ContactItem> {
  return request('/contacts', { method: 'POST', body: JSON.stringify(payload) });
}

export function removeContact(contactUserId: string): Promise<void> {
  return request(`/contacts/${contactUserId}`, { method: 'DELETE' });
}

export function discoverPeople(query = '', limit = 30): Promise<PublicProfile[]> {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  params.set('limit', String(limit));
  return request(`/contacts/discover?${params.toString()}`);
}

const PHONE_MATCH_CACHE_TTL_MS = 5 * 60 * 1000;
let phoneMatchCache: { key: string; expiresAt: number; data: Record<string, PublicProfile> } | null = null;
let phoneMatchInFlight: { key: string; promise: Promise<Record<string, PublicProfile>> } | null = null;

export async function matchPhoneContacts(
  phones: string[],
  options?: { force?: boolean },
): Promise<Record<string, PublicProfile>> {
  if (!phones.length) return {};
  const normalizedKey = Array.from(new Set(phones.map((p) => p.replace(/\D+/g, '')).filter((d) => d.length >= 7)))
    .sort()
    .join(',');
  if (!normalizedKey) return {};

  const now = Date.now();
  if (!options?.force && phoneMatchCache && phoneMatchCache.key === normalizedKey && phoneMatchCache.expiresAt > now) {
    return phoneMatchCache.data;
  }
  if (!options?.force && phoneMatchInFlight && phoneMatchInFlight.key === normalizedKey) {
    return phoneMatchInFlight.promise;
  }

  const promise = request<{ matches?: Record<string, PublicProfile> }>('/contacts/match-phones', {
    method: 'POST',
    body: JSON.stringify({ phones }),
  })
    .then((data) => {
      const matches = data?.matches || {};
      phoneMatchCache = { key: normalizedKey, expiresAt: Date.now() + PHONE_MATCH_CACHE_TTL_MS, data: matches };
      return matches;
    })
    .finally(() => {
      if (phoneMatchInFlight?.key === normalizedKey) {
        phoneMatchInFlight = null;
      }
    });

  phoneMatchInFlight = { key: normalizedKey, promise };
  return promise;
}

export function getOrCreateSavedMessages(): Promise<{ id: string; name: string }> {
  return request('/chats/saved', { method: 'POST' });
}

export function createDirectChat(user: PublicProfile): Promise<{ id: string; name: string }> {
  return request('/chats', {
    method: 'POST',
    body: JSON.stringify({
      name: user.full_name,
      username: `@${user.username}`,
      conversation_type: 'direct',
      participant_ids: [user.id],
    }),
  });
}

export function createGroup(payload: {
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
}): Promise<{ id: string; name: string; invite_code?: string | null }> {
  return request('/chats/groups', { method: 'POST', body: JSON.stringify(payload) });
}

export function createChannel(payload: {
  name: string;
  description?: string;
  handle?: string;
  avatar_url?: string;
  cover_url?: string;
  avatar_tone?: string;
  is_public?: boolean;
  media_sharing?: boolean;
  allow_comments?: boolean;
  participant_ids?: string[];
}): Promise<{ id: string; name: string; invite_code?: string | null }> {
  return request('/chats/channels', { method: 'POST', body: JSON.stringify(payload) });
}

export function discoverCommunities(query = '', type?: 'group' | 'channel'): Promise<DiscoverCommunity[]> {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (type) params.set('type', type);
  const qs = params.toString();
  return request(`/chats/discover${qs ? `?${qs}` : ''}`);
}

export function generateCommunityInviteLink(
  conversationId: string,
): Promise<{ invite_code: string; invite_url: string }> {
  return request(`/chats/${conversationId}/invite-link`, { method: 'POST' });
}

export function joinByInviteCode(code: string): Promise<{ id: string; name: string }> {
  let clean = code.trim();
  if (clean.includes('/join/')) {
    clean = clean.split('/join/').pop()?.split('?')[0]?.replace(/\/+$/, '') || clean;
  }
  return request(`/chats/join/${encodeURIComponent(clean)}`, { method: 'POST' });
}

export function subscribeCommunity(conversationId: string): Promise<{ id: string; name: string }> {
  return request(`/chats/${conversationId}/subscribe`, { method: 'POST' });
}

export function leaveCommunity(conversationId: string): Promise<{ left: boolean }> {
  return request(`/chats/${conversationId}/leave`, { method: 'POST' });
}
