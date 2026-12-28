import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { fetchConversations, markConversationRead } from '../services/chats';
import { preloadImage, preloadImages } from '../services/mediaPreload';
import { fetchNotifications } from '../services/notifications';
import { realtime, type RealtimeEvent, type RawRealtimeMessage } from '../services/realtime';
import { useToast } from '../components/common/Toast';
import { useAuth } from './context';
import { playCoffeeRingtone, playMessageCue } from './audioFeedback';
import type { Conversation, Message, Notification } from './types';

const NOTIFICATION_REFRESH_DEBOUNCE_MS = 1200;

interface WorkspaceValue {
  conversations: Conversation[];
  conversationsLoading: boolean;
  conversationsError: string | undefined;
  refreshConversations: () => void;
  replaceConversation: (conversation: Conversation) => void;

  notifications: Notification[];
  notificationsLoading: boolean;
  refreshNotifications: () => void;

  unreadMessages: number;
  unreadNotifications: number;

  socketOnline: boolean;
  activeConversationId: string | undefined;
  setActiveConversation: (id: string | undefined) => void;
  typingUserIds: Record<string, string[]>;
  sendTyping: (conversationId: string, isTyping: boolean) => void;
}

const WorkspaceContext = createContext<WorkspaceValue | undefined>(undefined);

function toMessage(raw: RawRealtimeMessage, currentUserId: string | undefined): Message {
  return {
    id: raw.id,
    conversation_id: raw.conversation_id,
    sender_id: raw.sender_id ?? '',
    text: raw.text ?? undefined,
    media_url: raw.media_url ?? undefined,
    media_type: raw.media_type ?? undefined,
    audio_waveform: raw.audio_waveform ?? undefined,
    audio_duration: raw.audio_duration ?? undefined,
    call_duration: raw.call_duration ?? undefined,
    call_status: raw.call_status ?? undefined,
    reply_to_id: raw.reply_to_id ?? undefined,
    reply_target_snapshot: raw.reply_target_snapshot ?? undefined,
    status: raw.status ?? 'sent',
    is_edited: raw.is_edited,
    is_pinned: raw.is_pinned,
    is_deleted: raw.is_deleted,
    reactions: raw.reactions,
    is_me: raw.is_me ?? raw.sender_id === currentUserId,
    created_at: raw.created_at ?? new Date().toISOString(),
    expires_at: raw.expires_at ?? undefined,
  };
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { notifyError } = useToast();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(true);
  const [conversationsError, setConversationsError] = useState<string>();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(true);
  const [socketOnline, setSocketOnline] = useState(false);
  const [activeConversationId, setActiveConversationId] = useState<string>();
  const [typingUserIds, setTypingUserIds] = useState<Record<string, string[]>>({});
  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;
  const availabilityRef = useRef(user?.availability_status);
  availabilityRef.current = user?.availability_status;

  const activeConversationRef = useRef<string | undefined>(undefined);
  activeConversationRef.current = activeConversationId;
  const notificationTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (user?.avatar_url) {
      void preloadImage(user.avatar_url);
    }
    if (user?.cover_url) {
      void preloadImage(user.cover_url);
    }
  }, [user?.avatar_url, user?.cover_url]);

  useEffect(() => {
    if (!conversations.length) return;
    const urls: (string | null | undefined)[] = [];
    for (const conversation of conversations) {
      if (conversation.avatar_url) urls.push(conversation.avatar_url);
      if (conversation.cover_url) urls.push(conversation.cover_url);
      const recent = conversation.messages.slice(-6);
      for (const msg of recent) {
        if (msg.media_url && (!msg.media_type || msg.media_type === 'image')) {
          urls.push(msg.media_url);
        }
      }
    }
    preloadImages(urls, 96);
  }, [conversations]);

  const loadConversations = useCallback(async () => {
    setConversationsLoading(true);
    try {
      const data = await fetchConversations();
      setConversations(
        data.map((conversation) => ({
          ...conversation,
          messages: conversation.messages.filter((message) => !message.is_deleted),
        })),
      );
      setConversationsError(undefined);
    } catch (error) {
      setConversationsError(
        error instanceof Error ? error.message : 'Could not load your conversations',
      );
    } finally {
      setConversationsLoading(false);
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    setNotificationsLoading(true);
    try {
      const data = await fetchNotifications();
      setNotifications(data);
    } catch {
      setNotifications([]);
    } finally {
      setNotificationsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setConversations([]);
      setConversationsError(undefined);
      setConversationsLoading(false);
      setNotifications([]);
      setNotificationsLoading(false);
      return;
    }
    void loadConversations();
    void loadNotifications();
  }, [user?.id, loadConversations, loadNotifications]);

  const scheduleNotificationRefresh = useCallback(() => {
    if (notificationTimer.current) window.clearTimeout(notificationTimer.current);
    notificationTimer.current = window.setTimeout(() => {
      void loadNotifications();
    }, NOTIFICATION_REFRESH_DEBOUNCE_MS);
  }, [loadNotifications]);

  // Realtime connection, kept for the lifetime of the signed-in session.
  useEffect(() => {
    if (!user?.id) return undefined;
    realtime.connect(user.id);
    const offStatus = realtime.onStatus(setSocketOnline);
    const offEvents = realtime.subscribe((event: RealtimeEvent) => {
      if (
        event.type === 'new_message' ||
        event.type === 'message_updated' ||
        event.type === 'message_reactions_updated'
      ) {
        const incoming = toMessage(event.message, user.id);
        const targetConversation = conversationsRef.current.find(
          (item) => item.id === event.conversation_id,
        );
        const isCoffeeMessage =
          incoming.media_type === 'coffee_match' ||
          Boolean(incoming.text?.trim().startsWith('{"type":"coffee_match"')) ||
          Boolean(
            targetConversation?.messages.some(
              (m) =>
                m.media_type === 'coffee_match' ||
                m.text?.trim().startsWith('{"type":"coffee_match"'),
            ),
          );
        const isDnd = (availabilityRef.current || '').trim().toLowerCase() === 'do not disturb';
        if (event.type === 'new_message' && !incoming.is_me && !isDnd) {
          if (isCoffeeMessage) {
            playCoffeeRingtone();
          } else {
            playMessageCue('received');
          }
        }
        if (
          event.type === 'new_message' &&
          !incoming.is_me &&
          !isDnd &&
          document.visibilityState === 'hidden' &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted' &&
          localStorage.getItem('@minichat_web_notification_preferences') === 'true'
        ) {
          const conversation = conversationsRef.current.find((item) => item.id === event.conversation_id);
          try {
            new Notification(conversation?.name ?? 'MiniChat', {
              body: incoming.text || 'You received a new message.',
            });
          } catch (error) {
            notifyError(error instanceof Error ? error.message : 'Could not show a desktop notification');
          }
        }
        setConversations((current) =>
          current.map((conversation) => {
            if (conversation.id !== event.conversation_id) return conversation;
            if (incoming.is_deleted) {
              const messages = conversation.messages
                .filter((message) => message.id !== incoming.id)
                .map((message) =>
                  message.reply_to_id === incoming.id || message.reply_target_snapshot?.id === incoming.id
                    ? {
                        ...message,
                        reply_target_snapshot: message.reply_target_snapshot
                          ? {
                              ...message.reply_target_snapshot,
                              text: 'This message was deleted',
                              media_url: undefined,
                              media_type: undefined,
                            }
                          : undefined,
                      }
                    : message,
                );
              return { ...conversation, messages };
            }
            const existingIndex = conversation.messages.findIndex(
              (message) => message.id === incoming.id,
            );
            const isViewingChat =
              event.type === 'new_message' &&
              !incoming.is_me &&
              activeConversationRef.current === conversation.id;
            const normalizedIncoming = isViewingChat
              ? { ...incoming, status: 'read' as const }
              : incoming;
            const messages =
              existingIndex >= 0
                ? conversation.messages.map((message, index) =>
                    index === existingIndex ? { ...message, ...normalizedIncoming } : message,
                  )
                : [...conversation.messages, normalizedIncoming];
            const shouldCount =
              !incoming.is_me &&
              activeConversationRef.current !== conversation.id &&
              existingIndex < 0;
            return {
              ...conversation,
              messages,
              updated_at: incoming.created_at,
              unread_count: shouldCount
                ? conversation.unread_count + 1
                : conversation.unread_count,
            };
          }),
        );
        if (
          event.type === 'new_message' &&
          !incoming.is_me &&
          activeConversationRef.current === event.conversation_id
        ) {
          void markConversationRead(event.conversation_id).catch(() => {});
        }
        if (!incoming.is_me && activeConversationRef.current !== event.conversation_id) {
          scheduleNotificationRefresh();
        }
        return;
      }

      if (event.type === 'messages_read') {
        const readByMe = event.reader_id === user.id;
        setConversations((current) =>
          current.map((conversation) => {
            if (conversation.id !== event.conversation_id) return conversation;
            return {
              ...conversation,
              unread_count: readByMe ? 0 : conversation.unread_count,
              messages: conversation.messages.map((message) => {
                if (message.status === 'blocked') return message;
                if (readByMe && !message.is_me) return { ...message, status: 'read' };
                if (!readByMe && message.is_me) return { ...message, status: 'read' };
                return message;
              }),
            };
          }),
        );
        return;
      }

      if (event.type === 'message_hidden_for_user') {
        setConversations((current) =>
          current.map((conversation) =>
            conversation.id === event.conversation_id
              ? {
                  ...conversation,
                  messages: conversation.messages.filter((m) => m.id !== event.message_id),
                }
              : conversation,
          ),
        );
        return;
      }

      if (event.type === 'conversation_history_cleared') {
        setConversations((current) =>
          current.map((conversation) =>
            conversation.id === event.conversation_id
              ? { ...conversation, messages: [] }
              : conversation,
          ),
        );
        return;
      }

      if (event.type === 'typing') {
        setTypingUserIds((current) => {
          const existing = new Set(current[event.conversation_id] ?? []);
          if (event.is_typing) existing.add(event.user_id);
          else existing.delete(event.user_id);
          return { ...current, [event.conversation_id]: [...existing] };
        });
        return;
      }

      if (event.type === 'presence_update') {
        setConversations((current) =>
          current.map((conversation) =>
            conversation.peer_user_id === event.user_id
              ? {
                  ...conversation,
                  online: event.online,
                  ...(event.availability_status !== undefined
                    ? { availability_status: event.availability_status }
                    : {}),
                }
              : conversation,
          ),
        );
        return;
      }

      if (event.type === 'message_rejected' || event.type === 'session_limit_reached') {
        notifyError(event.reason);
      }
    });

    return () => {
      offStatus();
      offEvents();
      realtime.disconnect();
    };
  }, [user?.id, notifyError, scheduleNotificationRefresh]);

  const sendTyping = useCallback((conversationId: string, isTyping: boolean) => {
    realtime.sendTyping(conversationId, isTyping);
  }, []);

  const replaceConversation = useCallback((next: Conversation) => {
    setConversations((current) => {
      const index = current.findIndex((conversation) => conversation.id === next.id);
      if (index < 0) return [next, ...current];
      const copy = [...current];
      copy[index] = next;
      return copy;
    });
  }, []);

  const unreadMessages = useMemo(
    () => conversations.reduce((total, conversation) => total + conversation.unread_count, 0),
    [conversations],
  );
  const unreadNotifications = useMemo(
    () => notifications.filter((notification) => !notification.is_read).length,
    [notifications],
  );

  const refreshConversations = useCallback(() => {
    void loadConversations();
  }, [loadConversations]);

  const refreshNotifications = useCallback(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const value = useMemo<WorkspaceValue>(
    () => ({
      conversations,
      conversationsLoading,
      conversationsError,
      refreshConversations,
      replaceConversation,
      notifications,
      notificationsLoading,
      refreshNotifications,
      unreadMessages,
      unreadNotifications,
      socketOnline,
      activeConversationId,
      setActiveConversation: setActiveConversationId,
      typingUserIds,
      sendTyping,
    }),
    [
      conversations,
      conversationsLoading,
      conversationsError,
      refreshConversations,
      replaceConversation,
      notifications,
      notificationsLoading,
      refreshNotifications,
      unreadMessages,
      unreadNotifications,
      socketOnline,
      activeConversationId,
      typingUserIds,
      sendTyping,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return context;
}
