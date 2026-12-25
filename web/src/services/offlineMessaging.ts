import { apiFetch } from '../lib/api';

export const OFFLINE_MONTHLY_LIMIT = 250;

const OFFLINE_MODE_KEY = '@minichat/web-offline-send-mode-v1';
const OFFLINE_QUOTA_KEY = '@minichat/web-offline-quota-v1';
const OFFLINE_OUTBOX_KEY = '@minichat/web-offline-outbox-v1';

export interface OfflineQuotaState {
  month: string;
  used: number;
  limit: number;
  remaining: number;
}

export interface QueuedOfflineMessage {
  id: string;
  conversationId: string;
  text: string;
  queuedAt: string;
}

function currentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getOfflineSendMode(): boolean {
  try {
    return localStorage.getItem(OFFLINE_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setOfflineSendMode(enabled: boolean): void {
  try {
    localStorage.setItem(OFFLINE_MODE_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('minichat:offline-mode-changed', { detail: enabled }));
  } catch {}
}

export function getLocalOfflineQuota(): OfflineQuotaState {
  const month = currentMonthKey();
  try {
    const raw = localStorage.getItem(OFFLINE_QUOTA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as OfflineQuotaState;
      if (parsed.month === month) {
        const limit = parsed.limit || OFFLINE_MONTHLY_LIMIT;
        const used = Math.max(0, parsed.used || 0);
        return { month, used, limit, remaining: Math.max(0, limit - used) };
      }
    }
  } catch {}
  return { month, used: 0, limit: OFFLINE_MONTHLY_LIMIT, remaining: OFFLINE_MONTHLY_LIMIT };
}

function saveLocalOfflineQuota(quota: OfflineQuotaState): void {
  try {
    localStorage.setItem(OFFLINE_QUOTA_KEY, JSON.stringify(quota));
  } catch {}
}

export async function syncOfflineQuota(): Promise<OfflineQuotaState> {
  const local = getLocalOfflineQuota();
  try {
    const data = await apiFetch<OfflineQuotaState>('/chats/offline-quota');
    const limit = Number(data.limit) || OFFLINE_MONTHLY_LIMIT;
    const used = Math.max(local.used, Number(data.used) || 0);
    const merged: OfflineQuotaState = {
      month: data.month || local.month,
      used,
      limit,
      remaining: Math.max(0, limit - used),
    };
    saveLocalOfflineQuota(merged);
    return merged;
  } catch {
    return local;
  }
}

export async function sendOfflineEmergencyText(params: {
  conversationId: string;
  text: string;
  emergencySms?: boolean;
}): Promise<{
  ok: boolean;
  delivered: boolean;
  queued: boolean;
  quota: OfflineQuotaState;
  error?: string;
}> {
  const cleanText = params.text.trim();
  const quota = getLocalOfflineQuota();
  if (!cleanText) {
    return { ok: false, delivered: false, queued: false, quota, error: 'Message text is empty.' };
  }
  if (quota.remaining <= 0) {
    return {
      ok: false,
      delivered: false,
      queued: false,
      quota,
      error: `Monthly limit reached (${quota.limit}/${quota.limit} offline texts used this month).`,
    };
  }

  try {
    const data = await apiFetch<{ quota?: OfflineQuotaState }>('/chats/offline-send', {
      method: 'POST',
      body: JSON.stringify({
        conversation_id: params.conversationId,
        text: cleanText,
        emergency_sms: Boolean(params.emergencySms),
        client_queued_at: new Date().toISOString(),
      }),
    });
    const updated: OfflineQuotaState = data?.quota || {
      ...quota,
      used: quota.used + 1,
      remaining: Math.max(0, quota.limit - (quota.used + 1)),
    };
    saveLocalOfflineQuota(updated);
    return { ok: true, delivered: true, queued: false, quota: updated };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (/429|limit|all 250/i.test(msg)) {
      const exhausted: OfflineQuotaState = { ...quota, used: quota.limit, remaining: 0 };
      saveLocalOfflineQuota(exhausted);
      return { ok: false, delivered: false, queued: false, quota: exhausted, error: msg };
    }
    // Queue locally when offline
    const nextUsed = quota.used + 1;
    const updated: OfflineQuotaState = {
      ...quota,
      used: nextUsed,
      remaining: Math.max(0, quota.limit - nextUsed),
    };
    saveLocalOfflineQuota(updated);
    try {
      const raw = localStorage.getItem(OFFLINE_OUTBOX_KEY);
      const list: QueuedOfflineMessage[] = raw ? JSON.parse(raw) : [];
      list.push({
        id: `offline-${Date.now()}`,
        conversationId: params.conversationId,
        text: cleanText,
        queuedAt: new Date().toISOString(),
      });
      localStorage.setItem(OFFLINE_OUTBOX_KEY, JSON.stringify(list));
    } catch {}
    return { ok: true, delivered: false, queued: true, quota: updated };
  }
}

export async function flushOfflineOutbox(): Promise<number> {
  let list: QueuedOfflineMessage[] = [];
  try {
    const raw = localStorage.getItem(OFFLINE_OUTBOX_KEY);
    list = raw ? JSON.parse(raw) : [];
  } catch {
    return 0;
  }
  if (!list.length) return 0;

  const remaining: QueuedOfflineMessage[] = [];
  let sent = 0;
  for (const item of list) {
    try {
      const data = await apiFetch<{ quota?: OfflineQuotaState }>('/chats/offline-send', {
        method: 'POST',
        body: JSON.stringify({
          conversation_id: item.conversationId,
          text: item.text,
          client_queued_at: item.queuedAt,
        }),
      });
      sent += 1;
      if (data?.quota) saveLocalOfflineQuota(data.quota);
    } catch {
      remaining.push(item);
    }
  }
  try {
    localStorage.setItem(OFFLINE_OUTBOX_KEY, JSON.stringify(remaining));
  } catch {}
  return sent;
}
