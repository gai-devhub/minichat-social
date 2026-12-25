import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Platform } from 'react-native';
import { getApiBaseUrl } from '@/services/apiBaseUrl';

export const OFFLINE_MONTHLY_LIMIT = 250;

const OFFLINE_MODE_KEY = '@minichat/offline-send-mode-v1';
const OFFLINE_QUOTA_KEY = '@minichat/offline-quota-v1';
const OFFLINE_OUTBOX_KEY = '@minichat/offline-outbox-v1';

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
  emergencySms?: boolean;
  recipientPhone?: string;
  queuedAt: string;
}

function currentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

async function authHeaders(): Promise<Record<string, string>> {
  const token = await AsyncStorage.getItem('@minichat_access_token');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export async function getOfflineSendMode(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_MODE_KEY);
    return raw === 'true';
  } catch {
    return false;
  }
}

export async function setOfflineSendMode(enabled: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(OFFLINE_MODE_KEY, enabled ? 'true' : 'false');
  } catch {}
}

export async function getLocalOfflineQuota(): Promise<OfflineQuotaState> {
  const month = currentMonthKey();
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_QUOTA_KEY);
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

async function saveLocalOfflineQuota(quota: OfflineQuotaState): Promise<void> {
  try {
    await AsyncStorage.setItem(OFFLINE_QUOTA_KEY, JSON.stringify(quota));
  } catch {}
}

export async function syncOfflineQuota(): Promise<OfflineQuotaState> {
  const local = await getLocalOfflineQuota();
  try {
    const headers = await authHeaders();
    const res = await fetch(`${getApiBaseUrl()}/chats/offline-quota`, { headers });
    if (res.ok) {
      const data = await res.json();
      const merged: OfflineQuotaState = {
        month: data.month || local.month,
        used: Math.max(local.used, Number(data.used) || 0),
        limit: Number(data.limit) || OFFLINE_MONTHLY_LIMIT,
        remaining: Math.max(0, (Number(data.limit) || OFFLINE_MONTHLY_LIMIT) - Math.max(local.used, Number(data.used) || 0)),
      };
      await saveLocalOfflineQuota(merged);
      return merged;
    }
  } catch {}
  return local;
}

export async function getOfflineOutbox(): Promise<QueuedOfflineMessage[]> {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_OUTBOX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveOfflineOutbox(items: QueuedOfflineMessage[]): Promise<void> {
  try {
    await AsyncStorage.setItem(OFFLINE_OUTBOX_KEY, JSON.stringify(items));
  } catch {}
}

/**
 * Send a text message without bringing the user online (uses the 250/month allowance).
 * If the device currently has no internet, queues it locally and returns `queued: true`
 * so it auto-delivers as soon as connectivity returns.
 */
export async function sendOfflineEmergencyText(params: {
  conversationId: string;
  text: string;
  emergencySms?: boolean;
  recipientPhone?: string;
}): Promise<{
  ok: boolean;
  delivered: boolean;
  queued: boolean;
  smsRelayed?: boolean;
  quota: OfflineQuotaState;
  error?: string;
}> {
  const cleanText = params.text.trim();
  const quota = await getLocalOfflineQuota();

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

  // Try sending silently via /api/chats/offline-send (never flips user online)
  try {
    const headers = await authHeaders();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    let res: Response;
    try {
      res = await fetch(`${getApiBaseUrl()}/chats/offline-send`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          conversation_id: params.conversationId,
          text: cleanText,
          emergency_sms: Boolean(params.emergencySms),
          client_queued_at: new Date().toISOString(),
        }),
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.ok) {
      const data = await res.json();
      const updatedQuota: OfflineQuotaState = data.quota || {
        ...quota,
        used: quota.used + 1,
        remaining: Math.max(0, quota.limit - (quota.used + 1)),
      };
      await saveLocalOfflineQuota(updatedQuota);
      return {
        ok: true,
        delivered: true,
        queued: false,
        smsRelayed: Boolean(data.sms_relayed),
        quota: updatedQuota,
      };
    }

    if (res.status === 429) {
      const errData = await res.json().catch(() => ({}));
      const exhausted: OfflineQuotaState = { ...quota, used: quota.limit, remaining: 0 };
      await saveLocalOfflineQuota(exhausted);
      return {
        ok: false,
        delivered: false,
        queued: false,
        quota: exhausted,
        error: errData.detail || `You have used all ${quota.limit} offline texts for this month.`,
      };
    }
  } catch {
    // Device is offline — queue in persistent local outbox below
  }

  const nextUsed = quota.used + 1;
  const updatedQuota: OfflineQuotaState = {
    ...quota,
    used: nextUsed,
    remaining: Math.max(0, quota.limit - nextUsed),
  };
  await saveLocalOfflineQuota(updatedQuota);

  const outbox = await getOfflineOutbox();
  outbox.push({
    id: `offline-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    conversationId: params.conversationId,
    text: cleanText,
    emergencySms: params.emergencySms,
    recipientPhone: params.recipientPhone,
    queuedAt: new Date().toISOString(),
  });
  await saveOfflineOutbox(outbox);

  return {
    ok: true,
    delivered: false,
    queued: true,
    quota: updatedQuota,
  };
}

/**
 * Flush queued offline texts silently via /api/chats/offline-send once connectivity returns.
 */
export async function flushOfflineOutbox(): Promise<number> {
  const outbox = await getOfflineOutbox();
  if (outbox.length === 0) return 0;

  const headers = await authHeaders();
  const remaining: QueuedOfflineMessage[] = [];
  let sentCount = 0;

  for (const item of outbox) {
    try {
      const res = await fetch(`${getApiBaseUrl()}/chats/offline-send`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          conversation_id: item.conversationId,
          text: item.text,
          emergency_sms: Boolean(item.emergencySms),
          client_queued_at: item.queuedAt,
        }),
      });
      if (res.ok) {
        sentCount += 1;
        const data = await res.json().catch(() => null);
        if (data?.quota) await saveLocalOfflineQuota(data.quota);
      } else if (res.status >= 400 && res.status < 500) {
        // Drop invalid/exhausted item so it doesn't block the queue forever
      } else {
        remaining.push(item);
      }
    } catch {
      remaining.push(item);
    }
  }

  await saveOfflineOutbox(remaining);
  return sentCount;
}

/**
 * True zero-internet emergency fallback: opens the native cellular SMS composer
 * (works with 0 mobile data / no Wi-Fi).
 */
export async function openEmergencySmsFallback(phone: string, text: string): Promise<boolean> {
  const cleanPhone = (phone || '').replace(/[^\d+]/g, '');
  if (!cleanPhone) return false;
  const sep = Platform.OS === 'ios' ? '&' : '?';
  const url = `sms:${cleanPhone}${sep}body=${encodeURIComponent(text)}`;
  try {
    const supported = await Linking.canOpenURL(url);
    if (!supported) return false;
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}
