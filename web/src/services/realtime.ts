import { getApiBaseUrl } from '../lib/api';

const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 15000;

export interface RawRealtimeMessage {
  id: string;
  conversation_id: string;
  sender_id?: string;
  sender_username?: string;
  text?: string | null;
  media_url?: string | null;
  media_type?: string | null;
  audio_waveform?: number[] | null;
  audio_duration?: number | null;
  call_duration?: number | null;
  call_status?: string | null;
  reply_to_id?: string | null;
  reply_target_snapshot?: Record<string, unknown> | null;
  status?: string;
  created_at?: string;
  expires_at?: string | null;
  is_me?: boolean;
  is_edited?: boolean;
  is_pinned?: boolean;
  is_deleted?: boolean;
  ephemeral_views_used?: number;
  reactions?: { reaction: string; count: number; reacted_by_me: boolean }[];
  client_message_id?: string;
}

export type RealtimeEvent =
  | { type: 'new_message'; conversation_id: string; message: RawRealtimeMessage }
  | { type: 'message_updated'; conversation_id: string; message: RawRealtimeMessage }
  | { type: 'message_reactions_updated'; conversation_id: string; message: RawRealtimeMessage }
  | { type: 'message_hidden_for_user'; conversation_id: string; message_id: string }
  | { type: 'messages_read'; conversation_id: string; reader_id: string }
  | { type: 'conversation_history_cleared'; conversation_id: string }
  | { type: 'presence_update'; user_id: string; username: string; online: boolean; availability_status?: string }
  | { type: 'typing'; conversation_id: string; user_id: string; is_typing: boolean }
  | { type: 'message_rejected'; conversation_id?: string; reason: string }
  | { type: 'call_rejected'; reason: string }
  | { type: 'session_limit_reached'; reason: string; devices?: string[] }
  | { type: 'unknown'; payload: Record<string, unknown> };

function detectClientDevice(): 'desktop' | 'web' {
  if (
    (typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent)) ||
    (typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || window.location.protocol === 'tauri:'))
  ) {
    return 'desktop';
  }
  return 'web';
}

function getTabClientId(): string {
  const key = '@minichat_ws_tab_id';
  try {
    let existing = sessionStorage.getItem(key);
    if (!existing) {
      existing = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(key, existing);
    }
    return existing;
  } catch {
    return '';
  }
}

function wsRoot(): string {
  const apiBase = getApiBaseUrl();
  if (/^https?:\/\//.test(apiBase)) {
    return apiBase.replace(/\/api\/?$/, '').replace(/^http/, 'ws');
  }
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return 'ws://127.0.0.1:8000';
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}`;
}

type Listener = (event: RealtimeEvent) => void;

export class RealtimeClient {
  private socket: WebSocket | undefined;
  private listeners = new Set<Listener>();
  private statusListeners = new Set<(online: boolean) => void>();
  private reconnectAttempt = 0;
  private reconnectTimer: number | undefined;
  private userId: string | undefined;
  private closedByUser = false;
  private unloadBound = false;

  private handlePageUnload = () => {
    this.disconnect();
  };

  connect(userId: string): void {
    if (!userId) return;
    if (typeof window !== 'undefined' && !this.unloadBound) {
      window.addEventListener('beforeunload', this.handlePageUnload);
      this.unloadBound = true;
    }
    if (this.userId === userId && this.socket && this.socket.readyState === WebSocket.OPEN) {
      return;
    }
    this.userId = userId;
    this.closedByUser = false;
    this.openSocket();
  }

  private openSocket(): void {
    if (!this.userId) return;
    this.teardownSocket();
    try {
      const device = detectClientDevice();
      const clientId = getTabClientId();
      const qs = clientId
        ? `device=${device}&client_id=${encodeURIComponent(clientId)}`
        : `device=${device}`;
      this.socket = new WebSocket(`${wsRoot()}/ws/${encodeURIComponent(this.userId)}?${qs}`);
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.socket.onopen = () => {
      this.reconnectAttempt = 0;
      this.statusListeners.forEach((listener) => listener(true));
    };

    this.socket.onmessage = (event) => {
      let payload: Record<string, unknown>;
      try {
        payload = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }
      const typed = normalizeEvent(payload);
      this.listeners.forEach((listener) => listener(typed));
    };

    this.socket.onclose = (event) => {
      this.statusListeners.forEach((listener) => listener(false));
      if (event.code === 4003 || event.code === 4001) {
        this.closedByUser = true;
        return;
      }
      if (!this.closedByUser) this.scheduleReconnect();
    };

    this.socket.onerror = () => {
      this.socket?.close();
    };
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    const delay = Math.min(RECONNECT_BASE_MS * 2 ** this.reconnectAttempt, RECONNECT_MAX_MS);
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => this.openSocket(), delay);
  }

  private teardownSocket(): void {
    if (!this.socket) return;
    this.socket.onopen = null;
    this.socket.onmessage = null;
    this.socket.onclose = null;
    this.socket.onerror = null;
    if (
      this.socket.readyState === WebSocket.OPEN ||
      this.socket.readyState === WebSocket.CONNECTING
    ) {
      this.socket.close();
    }
    this.socket = undefined;
  }

  send(payload: Record<string, unknown>): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(payload));
    }
  }

  sendTyping(conversationId: string, isTyping: boolean): void {
    this.send({
      type: isTyping ? 'typing_start' : 'typing_stop',
      conversation_id: conversationId,
    });
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  onStatus(listener: (online: boolean) => void): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  disconnect(): void {
    this.closedByUser = true;
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    this.teardownSocket();
  }
}

function normalizeEvent(payload: Record<string, unknown>): RealtimeEvent {
  const type = String(payload.type ?? 'unknown');
  switch (type) {
    case 'new_message':
    case 'message_updated':
    case 'message_reactions_updated':
      return {
        type,
        conversation_id: String(payload.conversation_id ?? ''),
        message: (payload.message ?? {}) as RawRealtimeMessage,
      };
    case 'message_hidden_for_user':
      return {
        type,
        conversation_id: String(payload.conversation_id ?? ''),
        message_id: String(payload.message_id ?? ''),
      };
    case 'messages_read':
      return {
        type,
        conversation_id: String(payload.conversation_id ?? ''),
        reader_id: String(payload.reader_id ?? ''),
      };
    case 'conversation_history_cleared':
      return { type, conversation_id: String(payload.conversation_id ?? '') };
    case 'presence_update':
      return {
        type,
        user_id: String(payload.user_id ?? ''),
        username: String(payload.username ?? ''),
        online: Boolean(payload.online),
        ...(payload.availability_status !== undefined && payload.availability_status !== null
          ? { availability_status: String(payload.availability_status) }
          : {}),
      };
    case 'typing':
      return {
        type,
        conversation_id: String(payload.conversation_id ?? ''),
        user_id: String(payload.user_id ?? ''),
        is_typing: Boolean(payload.is_typing),
      };
    case 'message_rejected':
      return {
        type,
        conversation_id: payload.conversation_id ? String(payload.conversation_id) : undefined,
        reason: String(payload.reason ?? 'Message was rejected'),
      };
    case 'call_rejected':
      return { type, reason: String(payload.reason ?? 'Call was rejected') };
    case 'session_limit_reached':
      return {
        type,
        reason: String(payload.reason ?? 'Maximum of 3 active sessions reached.'),
        devices: Array.isArray(payload.devices) ? payload.devices.map(String) : undefined,
      };
    default:
      return { type: 'unknown', payload };
  }
}

export const realtime = new RealtimeClient();
