export type EphemeralViewLimit = 1 | 2;

const VIEW_LIMIT_PREFIX = /^\[\[mc:view:(1|2)\]\]\s*/;
const VIEW_COUNTS_KEY = '@minichat_web_ephemeral_views_v1';

export interface ParsedEphemeral {
  maxViews: EphemeralViewLimit | null;
  cleanText: string;
}

export function encodeEphemeralText(text: string, maxViews: EphemeralViewLimit | null): string {
  const stripped = text.replace(VIEW_LIMIT_PREFIX, '').trim();
  if (!maxViews) return stripped;
  return `[[mc:view:${maxViews}]]${stripped ? ` ${stripped}` : ''}`;
}

export function parseEphemeralText(text?: string | null): ParsedEphemeral {
  if (!text) return { maxViews: null, cleanText: '' };
  const match = text.match(VIEW_LIMIT_PREFIX);
  if (!match) return { maxViews: null, cleanText: text };
  return {
    maxViews: Number(match[1]) as EphemeralViewLimit,
    cleanText: text.replace(VIEW_LIMIT_PREFIX, ''),
  };
}

function readViewCounts(): Record<string, number> {
  try {
    const raw = localStorage.getItem(VIEW_COUNTS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function getEphemeralViewCount(messageId: string): number {
  return readViewCounts()[messageId] ?? 0;
}

export function incrementEphemeralViewCount(messageId: string): number {
  const map = readViewCounts();
  const next = (map[messageId] ?? 0) + 1;
  map[messageId] = next;
  try {
    localStorage.setItem(VIEW_COUNTS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export interface StreakInfo {
  count: number;
  expiringSoon: boolean;
  emoji: string;
}

function localDayKey(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Computes a Snap-style consecutive-day chat streak from message timestamps.
 * Returns null if fewer than 2 consecutive days of activity.
 */
export function computeChatStreak(
  messages: Array<{ created_at?: string | null; is_deleted?: boolean }>,
  now: Date = new Date(),
): StreakInfo | null {
  const days = new Set<string>();
  for (const m of messages) {
    if (m.is_deleted) continue;
    const key = localDayKey(m.created_at);
    if (key) days.add(key);
  }
  if (days.size === 0) return null;

  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = localDayKey(cursor.toISOString())!;
  const hasToday = days.has(todayKey);

  if (!hasToday) {
    cursor.setDate(cursor.getDate() - 1);
    const yesterdayKey = localDayKey(cursor.toISOString())!;
    if (!days.has(yesterdayKey)) return null;
  }

  let streak = 0;
  while (true) {
    const k = localDayKey(cursor.toISOString())!;
    if (!days.has(k)) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  if (streak < 2) return null;

  const emoji = streak >= 100 ? '💯' : streak >= 14 ? '⚡' : '🔥';
  return {
    count: streak,
    expiringSoon: !hasToday,
    emoji,
  };
}

// ─── Local Per-Chat Drafts (never sent to backend) ──────────────────────────

const WEB_CHAT_DRAFTS_KEY = '@minichat_web_chat_drafts_v1';

export function readWebChatDrafts(): Record<string, string> {
  try {
    const raw = localStorage.getItem(WEB_CHAT_DRAFTS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function getWebChatDraft(conversationId?: string | null): string {
  if (!conversationId) return '';
  return readWebChatDrafts()[conversationId] ?? '';
}

export function saveWebChatDraft(conversationId: string | undefined | null, text: string): Record<string, string> {
  const current = readWebChatDrafts();
  if (!conversationId) return current;
  if (text.trim().length > 0) {
    current[conversationId] = text;
  } else {
    delete current[conversationId];
  }
  try {
    localStorage.setItem(WEB_CHAT_DRAFTS_KEY, JSON.stringify(current));
  } catch {
    // ignore quota errors
  }
  return current;
}
