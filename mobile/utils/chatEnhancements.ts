import AsyncStorage from '@react-native-async-storage/async-storage';

export type EphemeralViewLimit = 1 | 2;

const VIEW_LIMIT_PREFIX = /^\[\[mc:view:(1|2)\]\]\s*/;
const VIEW_COUNTS_KEY = '@mini-chat/ephemeral-views-v1';

let cachedCounts: Record<string, number> = {};
let hydrated = false;

export async function hydrateEphemeralViewCounts(): Promise<void> {
  if (hydrated) return;
  hydrated = true;
  try {
    const raw = await AsyncStorage.getItem(VIEW_COUNTS_KEY);
    if (raw) cachedCounts = JSON.parse(raw) as Record<string, number>;
  } catch {
    cachedCounts = {};
  }
}

export function getEphemeralViewCountSync(messageId: string): number {
  return cachedCounts[messageId] ?? 0;
}

export async function incrementEphemeralViewCount(messageId: string): Promise<number> {
  await hydrateEphemeralViewCounts();
  const next = (cachedCounts[messageId] ?? 0) + 1;
  cachedCounts[messageId] = next;
  AsyncStorage.setItem(VIEW_COUNTS_KEY, JSON.stringify(cachedCounts)).catch(() => {});
  return next;
}

export function encodeEphemeralText(text: string, maxViews: EphemeralViewLimit | null): string {
  const stripped = text.replace(VIEW_LIMIT_PREFIX, '').trim();
  if (!maxViews) return stripped;
  return `[[mc:view:${maxViews}]]${stripped ? ` ${stripped}` : ''}`;
}

export function parseEphemeralText(text?: string | null): {
  maxViews: EphemeralViewLimit | null;
  cleanText: string;
} {
  if (!text) return { maxViews: null, cleanText: '' };
  const match = text.match(VIEW_LIMIT_PREFIX);
  if (!match) return { maxViews: null, cleanText: text };
  return {
    maxViews: Number(match[1]) as EphemeralViewLimit,
    cleanText: text.replace(VIEW_LIMIT_PREFIX, ''),
  };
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

export function computeChatStreak(
  messages: Array<{ createdAt?: string | null; isDeleted?: boolean }>,
  now: Date = new Date(),
): StreakInfo | null {
  const days = new Set<string>();
  for (const m of messages) {
    if (m.isDeleted) continue;
    const key = localDayKey(m.createdAt);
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

const CHAT_DRAFTS_KEY = '@mini-chat/chat-drafts-v1';
let draftMap: Record<string, string> = {};
let draftsHydrated = false;
const draftListeners = new Set<() => void>();

function notifyDraftListeners() {
  draftListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

export async function hydrateChatDrafts(): Promise<Record<string, string>> {
  if (draftsHydrated) return draftMap;
  draftsHydrated = true;
  try {
    const raw = await AsyncStorage.getItem(CHAT_DRAFTS_KEY);
    if (raw) {
      draftMap = JSON.parse(raw) as Record<string, string>;
      notifyDraftListeners();
    }
  } catch {
    draftMap = {};
  }
  return draftMap;
}

export function getChatDraftSync(conversationId?: string | null): string {
  if (!conversationId) return '';
  return draftMap[conversationId] ?? '';
}

export function setChatDraft(conversationId: string | undefined | null, text: string): void {
  if (!conversationId) return;
  const hasContent = text.trim().length > 0;
  const prev = draftMap[conversationId] ?? '';
  const next = hasContent ? text : '';
  if (prev === next) return;

  if (hasContent) {
    draftMap = { ...draftMap, [conversationId]: text };
  } else {
    const copy = { ...draftMap };
    delete copy[conversationId];
    draftMap = copy;
  }
  AsyncStorage.setItem(CHAT_DRAFTS_KEY, JSON.stringify(draftMap)).catch(() => {});
  notifyDraftListeners();
}

export function clearChatDraft(conversationId?: string | null): void {
  setChatDraft(conversationId, '');
}

export function subscribeChatDrafts(listener: () => void): () => void {
  draftListeners.add(listener);
  return () => {
    draftListeners.delete(listener);
  };
}
