import { apiFetch } from '../lib/api';
import type { Contact, PublicProfile } from '../lib/types';

export function fetchContacts(favoritesOnly = false): Promise<Contact[]> {
  const suffix = favoritesOnly ? '?favorites_only=true' : '';
  return apiFetch<Contact[]>(`/contacts${suffix}`);
}

export function addContact(input: {
  user_id?: string;
  username?: string;
  phone?: string;
  qr_code?: string;
  nickname?: string;
}): Promise<Contact> {
  return apiFetch<Contact>('/contacts', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateContact(
  contactUserId: string,
  input: { nickname?: string; is_favorite?: boolean },
): Promise<Contact> {
  return apiFetch<Contact>(`/contacts/${contactUserId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function removeContact(contactUserId: string): Promise<void> {
  return apiFetch<void>(`/contacts/${contactUserId}`, { method: 'DELETE' });
}

export function discoverPeople(query = '', limit = 25): Promise<PublicProfile[]> {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  params.set('limit', String(limit));
  return apiFetch<PublicProfile[]>(`/contacts/discover?${params.toString()}`);
}

export function fetchBlockedUsers(): Promise<PublicProfile[]> {
  return apiFetch<PublicProfile[]>('/contacts/blocked');
}

export function blockUser(targetUserId: string): Promise<{ blocked: boolean; user_id: string }> {
  return apiFetch(`/contacts/block/${targetUserId}`, { method: 'POST' });
}

export function unblockUser(targetUserId: string): Promise<{ blocked: boolean; user_id: string }> {
  return apiFetch(`/contacts/block/${targetUserId}`, { method: 'DELETE' });
}
