import { apiFetch } from '../lib/api';
import type { Notification } from '../lib/types';

export function fetchNotifications(): Promise<Notification[]> {
  return apiFetch<Notification[]>('/notifications');
}

export function markNotificationRead(notificationId: string): Promise<Notification> {
  return apiFetch<Notification>(`/notifications/${notificationId}/read`, { method: 'PATCH' });
}

export function markAllNotificationsRead(): Promise<unknown> {
  return apiFetch('/notifications/mark-all-read', { method: 'POST' });
}

export function clearReadNotifications(): Promise<unknown> {
  return apiFetch('/notifications/clear-read', { method: 'DELETE' });
}

export function deleteNotification(notificationId: string): Promise<void> {
  return apiFetch<void>(`/notifications/${notificationId}`, { method: 'DELETE' });
}
