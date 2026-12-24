import { apiFetch } from '../lib/api';
import type {
  ActiveSession,
  DataSettings,
  PrivacySettings,
  User,
} from '../lib/types';

export function fetchMe(): Promise<User> {
  return apiFetch<User>('/auth/me');
}

export function updateMe(patch: Partial<User>): Promise<User> {
  return apiFetch<User>('/auth/me', {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}

export function fetchUserByIdentifier(identifier: string): Promise<User> {
  return apiFetch<User>(`/auth/users/${encodeURIComponent(identifier)}`);
}

export function fetchPrivacy(): Promise<PrivacySettings> {
  return apiFetch<PrivacySettings>('/auth/privacy');
}

export function updatePrivacy(patch: Partial<PrivacySettings>): Promise<PrivacySettings> {
  return apiFetch<PrivacySettings>('/auth/privacy', {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}

export interface LinkedDevice {
  id: string;
  device_name: string;
  linked_at?: string | null;
}

export function fetchLinkedDevices(): Promise<LinkedDevice[]> {
  return apiFetch<LinkedDevice[]>('/auth/qr/devices');
}

export function unlinkLinkedDevice(deviceId: string): Promise<void> {
  return apiFetch<void>(`/auth/qr/devices/${deviceId}`, { method: 'DELETE' });
}

export function fetchSessions(): Promise<ActiveSession[]> {
  return apiFetch<ActiveSession[]>('/auth/sessions');
}

export function revokeSession(sessionId: string): Promise<void> {
  return apiFetch<void>(`/auth/sessions/${sessionId}`, { method: 'DELETE' });
}

export function revokeAllSessions(): Promise<void> {
  return apiFetch<void>('/auth/sessions', { method: 'DELETE' });
}

export function fetchDataSettings(): Promise<DataSettings> {
  return apiFetch<DataSettings>('/auth/data-settings');
}

export function updateDataSettings(patch: Partial<DataSettings>): Promise<DataSettings> {
  return apiFetch<DataSettings>('/auth/data-settings', {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}

export function clearCache(): Promise<{ cleared_bytes: number; formatted_cleared: string }> {
  return apiFetch('/auth/data/clear-cache', { method: 'POST' });
}

export function setupTwoStep(password: string, recoveryEmail?: string): Promise<unknown> {
  return apiFetch('/auth/two-step/setup', {
    method: 'POST',
    body: JSON.stringify({ password, recovery_email: recoveryEmail }),
  });
}

export function changeTwoStepPassword(
  oldPassword: string,
  newPassword: string,
): Promise<unknown> {
  return apiFetch('/auth/two-step/change', {
    method: 'POST',
    body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
  });
}

export function disableTwoStep(password: string): Promise<unknown> {
  return apiFetch('/auth/two-step/disable', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export function regenerateQrCode(): Promise<User> {
  return apiFetch<User>('/auth/qr/regenerate', { method: 'POST' });
}

export function verifyTwoStep(password: string): Promise<{ valid: boolean }> {
  return apiFetch<{ valid: boolean }>('/auth/two-step/verify', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export function exportPersonalData(): Promise<Record<string, unknown>> {
  return apiFetch<Record<string, unknown>>('/auth/data/export', { method: 'POST' });
}

export function deleteAccount(pinOrPassword?: string, reason?: string): Promise<void> {
  return apiFetch<void>('/auth/account', {
    method: 'DELETE',
    body: JSON.stringify({
      pin_or_password: pinOrPassword || undefined,
      reason: reason || undefined,
    }),
  });
}
