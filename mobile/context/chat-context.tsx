import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Alert, Platform } from 'react-native';
import { useAuth } from './auth-context';
import { uploadMediaFile } from '../services/uploadService';
import { preloadImage, preloadImages } from '../services/mediaPreload';
import {
  getDefaultChatTone,
  chatSettingsStorageKey,
  getStoredChatToneSelection,
  playChatTone,
} from '../services/chatToneService';

import Constants from 'expo-constants';

export const getHostIp = () => {
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost ||
    (Constants as any).manifest?.debuggerHost;
  if (hostUri) {
    return hostUri.split(':')[0];
  }
  return null;
};

export type ReplyTarget = {
  id: string;
  text: string;
  sender: 'me' | 'them';
  senderName: string;
  mediaUrl?: string;
  mediaType?: string;
};

export type Message = {
  id: string;
  text: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'audio' | 'document' | 'contact' | 'voice_call' | 'video_call' | 'coffee_match';
  audioWaveform?: number[];
  audioDuration?: number;
  isEdited?: boolean;
  isPinned?: boolean;
  isDeleted?: boolean;
  ephemeralViewsUsed?: number;
  senderUsername?: string;
  reactions?: { reaction: string; count: number; reactedByMe: boolean }[];
  callDuration?: number;
  callStatus?: 'completed' | 'missed' | 'declined';
  createdAt: string;
  expiresAt?: string;
  sender: 'me' | 'them';
  status: 'sent' | 'read' | 'blocked';
  replyTo?: ReplyTarget;
};

export type TeamMember = {
  id: string;
  name: string;
  username: string;
  avatarUrl?: string;
  coverUrl?: string;
  role: 'admin' | 'member';
  joinedAt: string;
};

export type TeamPolicies = {
  membersCanMessage: boolean;
  mediaSharing: boolean;
  requireAdminApproval: boolean;
};

export type Conversation = {
  id: string;
  name: string;
  username?: string;
  initials: string;
  avatarUrl?: string;
  coverUrl?: string;
  online: boolean;
  availabilityStatus?: string;
  userId?: string;
  profileRole?: string;
  avatarTone: 'coral' | 'mint' | 'gold';
  conversationType?: 'direct' | 'group' | 'channel' | 'saved';
  isTeam?: boolean;
  isPublic?: boolean;
  inviteCode?: string;
  handle?: string;
  allowComments?: boolean;
  isBlocked?: boolean;
  isMuted?: boolean;
  disappearingSeconds?: 0 | 86400 | 604800;
  teamAbout?: string;
  teamMembers?: TeamMember[];
  teamPolicies?: TeamPolicies;
  messages: Message[];
};

function resolveTeamReplySenders(messages: Message[], _isTeam?: boolean): Message[] {
  const usernameByMessageId = new Map(
    messages
      .filter((message) => Boolean(message.senderUsername))
      .map((message) => [message.id, message.senderUsername!]),
  );

  return messages.map((message) => {
    const originalSenderUsername = message.replyTo?.id
      ? usernameByMessageId.get(message.replyTo.id)
      : undefined;
    if (!originalSenderUsername || message.replyTo?.senderName === originalSenderUsername) return message;
    return {
      ...message,
      replyTo: { ...message.replyTo!, senderName: originalSenderUsername },
    };
  });
}

export type ChatContextValue = {
  conversations: Conversation[];
  ready: boolean;
  sendMessage: (
    conversationId: string,
    text: string,
    mediaUrl?: string,
    mediaType?: 'image' | 'video' | 'audio' | 'document' | 'contact' | 'voice_call' | 'video_call' | 'coffee_match',
    replyTo?: ReplyTarget,
    audioWaveform?: number[],
    audioDuration?: number,
  ) => Promise<void>;
  logCall: (
    conversationId: string,
    callType: 'voice' | 'video',
    durationSeconds: number,
    sender?: 'me' | 'them',
  ) => Promise<void>;
  markRead: (conversationId: string) => Promise<void>;
  setActiveConversationId: (conversationId: string | null) => void;
  editMessage: (conversationId: string, messageId: string, text: string) => Promise<void>;
  pinMessage: (conversationId: string, messageId: string, pinned: boolean) => Promise<void>;
  deleteMessage: (conversationId: string, messageId: string, scope?: 'me' | 'everyone') => Promise<void>;
  toggleMessageReaction: (conversationId: string, messageId: string, reaction: string) => Promise<void>;
  createConversation: (
    name: string,
    avatarUrl?: string,
    username?: string,
  ) => Conversation;
  createTeam: (
    name: string,
    about: string,
    policies: TeamPolicies,
    members: Array<{
      id: string;
      name: string;
      username: string;
      avatarUrl?: string;
  coverUrl?: string;
    }>,
    teamAvatarUrl?: string,
  ) => Conversation;
  updateTeamPolicies: (conversationId: string, policies: TeamPolicies) => Promise<void>;
  updateConversationSettings: (
    conversationId: string,
    settings: { isMuted: boolean; disappearingSeconds?: 0 | 86400 | 604800 },
  ) => Promise<void>;
  addTeamMember: (conversationId: string, member: TeamMember) => Promise<void>;
  promoteToAdmin: (conversationId: string, memberId: string) => Promise<void>;
  removeTeamMember: (conversationId: string, memberId: string) => Promise<void>;
  blockTeamMember: (conversationId: string, memberId: string) => Promise<void>;
  deleteConversation: (conversationId: string) => Promise<void>;
  leaveConversation: (conversationId: string) => Promise<void>;
  clearConversationMessages: (conversationId: string) => Promise<void>;
  blockUser: (conversationId: string) => Promise<void>;
  unblockUser: (conversationId: string) => Promise<void>;
  toggleBlockUser: (conversationId: string) => Promise<void>;
  isUserBlocked: (conversationId: string) => boolean;
  typingConversationIds: Set<string>;
  sendTyping: (conversationId: string, isTyping: boolean) => void;
  getConversation: (conversationId: string) => Conversation | undefined;
  refreshChatsFromDatabase: () => Promise<void>;
  sendWebSocketMessage: (data: any) => boolean;
  registerCallListener: (cb: (data: any) => void) => () => void;
  registerStatusListener: (cb: (data: any) => void) => () => void;
};

const TOKEN_STORAGE_KEY = '@minichat_access_token';

export function normalizeServerMediaUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  // Device-local URIs cannot be shared between users or simulator instances.
  // Media rendered from server records must use a hosted URL.
  if (
    !/^https?:\/\//i.test(url) &&
    !url.startsWith('/uploads') &&
    !url.startsWith('/api/upload/media/')
  ) {
    return undefined;
  }

  let normalized = url;

  // Fix AWS S3 SSL certificate mismatch for buckets containing dots (e.g. mini.chat)
  if (normalized.includes('.s3.') && normalized.includes('.amazonaws.com/')) {
    const match = normalized.match(/^https?:\/\/([^/]+)\.s3\.([^/]+)\.amazonaws\.com\/(.+)$/);
    if (match && match[1].includes('.')) {
      const bucketName = match[1];
      const region = match[2];
      const objectKey = match[3];
      normalized = `https://s3.${region}.amazonaws.com/${bucketName}/${objectKey}`;
    }
  }

  const hostIp = getHostIp();
  const defaultHost = hostIp || (Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1');

  // Route legacy raw private S3 URLs through our presigned redirect endpoint
  const rawS3Match = normalized.match(/^https?:\/\/s3\.[^/]+\.amazonaws\.com\/minichat\.social\/([^?]+)$/);
  if (rawS3Match) {
    normalized = `http://${defaultHost}:8000/api/upload/media/${rawS3Match[1]}`;
  } else if (normalized.startsWith('/uploads') || normalized.startsWith('/api/upload/media/')) {
    normalized = `http://${defaultHost}:8000${normalized}`;
  } else if (hostIp) {
    normalized = normalized
      .replace('http://127.0.0.1:8000', `http://${hostIp}:8000`)
      .replace('http://localhost:8000', `http://${hostIp}:8000`)
      .replace('http://10.0.2.2:8000', `http://${hostIp}:8000`);
  } else if (Platform.OS === 'android') {
    normalized = normalized
      .replace('http://127.0.0.1:8000', 'http://10.0.2.2:8000')
      .replace('http://localhost:8000', 'http://10.0.2.2:8000');
  }

  return normalized;
}

const getApiBaseUrl = () => {
  const hostIp = getHostIp();
  if (hostIp) return `http://${hostIp}:8000/api`;
  if (Platform.OS === 'android') return 'http://10.0.2.2:8000/api';
  return 'http://127.0.0.1:8000/api';
};

const getWsBaseUrl = () => {
  const hostIp = getHostIp();
  if (hostIp) return `ws://${hostIp}:8000/ws/chat`;
  if (Platform.OS === 'android') return 'ws://10.0.2.2:8000/ws/chat';
  return 'ws://127.0.0.1:8000/ws/chat';
};

const ChatContext = createContext<ChatContextValue | undefined>(undefined);
let clientMessageSequence = 0;

// Helper for UI components that need a deterministic avatar if none exists
export function getAvatarForName(name: string, id: string): string {
  const defaultAvatars = [
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=200&auto=format&fit=crop&q=80',
  ];
  let hash = 0;
  for (let i = 0; i < (name + id).length; i++) {
    hash = (hash * 31 + (name + id).charCodeAt(i)) & 0xffffffff;
  }
  const index = Math.abs(hash) % defaultAvatars.length;
  return defaultAvatars[index];
}

export function usernameForName(name: string): string {
  const clean = name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '.')
    .replace(/\.+/g, '.')
    .replace(/^\.|\.$/g, '');
  return clean ? `@${clean}` : '@user';
}

export function ChatProvider({ children }: PropsWithChildren) {
  const { user, isAuthenticated } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const conversationsRef = useRef<Conversation[]>([]);
  const availabilityStatusRef = useRef<string | undefined>(user?.availabilityStatus);
  availabilityStatusRef.current = user?.availabilityStatus;
  const [ready, setReady] = useState(false);
  const [blockedConversations, setBlockedConversations] = useState<Set<string>>(new Set());
  const [typingConversationIds, setTypingConversationIds] = useState<Set<string>>(new Set());
  const typingTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const wsRef = useRef<WebSocket | null>(null);
  const activeConversationIdRef = useRef<string | null>(null);
  const setActiveConversationId = useCallback((conversationId: string | null) => {
    activeConversationIdRef.current = conversationId;
  }, []);
  const callListenersRef = useRef<Set<(data: any) => void>>(new Set());
  const statusListenersRef = useRef<Set<(data: any) => void>>(new Set());

  useEffect(() => () => {
    typingTimersRef.current.forEach((timer) => clearTimeout(timer));
    typingTimersRef.current.clear();
  }, []);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    if (user?.avatarUrl) {
      void preloadImage(user.avatarUrl);
    }
    if (user?.coverUrl) {
      void preloadImage(user.coverUrl);
    }
  }, [user?.avatarUrl, user?.coverUrl]);

  useEffect(() => {
    if (!conversations.length) return;
    const imageUrls: (string | undefined)[] = [];
    for (const conversation of conversations) {
      if (conversation.avatarUrl) imageUrls.push(conversation.avatarUrl);
      if (conversation.coverUrl) imageUrls.push(conversation.coverUrl);
      if (conversation.teamMembers?.length) {
        for (const member of conversation.teamMembers.slice(0, 4)) {
          if (member.avatarUrl) imageUrls.push(member.avatarUrl);
        }
      }
      // Preload recent shared images in groups, channels, and direct chats
      const recent = conversation.messages.slice(-6);
      for (const msg of recent) {
        if (msg.mediaUrl && (!msg.mediaType || msg.mediaType === 'image')) {
          imageUrls.push(msg.mediaUrl);
        }
      }
    }
    preloadImages(imageUrls, 96);
  }, [conversations]);

  useEffect(() => {
    const nextExpiry = conversations
      .flatMap((conversation) => conversation.messages)
      .map((message) => message.expiresAt ? Date.parse(message.expiresAt) : Number.NaN)
      .filter(Number.isFinite)
      .reduce((earliest, expiry) => Math.min(earliest, expiry), Number.POSITIVE_INFINITY);
    if (!Number.isFinite(nextExpiry)) return;

    const expiryTimer = setTimeout(() => {
      const now = Date.now();
      setConversations((current) =>
        current.map((conversation) => {
          const messages = conversation.messages.filter(
            (message) => !message.expiresAt || Date.parse(message.expiresAt) > now,
          );
          return messages.length === conversation.messages.length
            ? conversation
            : { ...conversation, messages };
        }),
      );
    }, Math.max(nextExpiry - Date.now(), 0));

    return () => clearTimeout(expiryTimer);
  }, [conversations]);

  const registerCallListener = (cb: (data: any) => void) => {
    callListenersRef.current.add(cb);
    return () => {
      callListenersRef.current.delete(cb);
    };
  };

  const registerStatusListener = (cb: (data: any) => void) => {
    statusListenersRef.current.add(cb);
    return () => {
      statusListenersRef.current.delete(cb);
    };
  };

  const sendWebSocketMessage = (data: any): boolean => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(typeof data === 'string' ? data : JSON.stringify(data));
      return true;
    }
    return false;
  };

  const sendTyping = (conversationId: string, isTyping: boolean) => {
    sendWebSocketMessage({
      type: isTyping ? 'typing_start' : 'typing_stop',
      conversation_id: conversationId,
    });
  };

  // Convert authoritative backend conversation model into frontend structure
  const formatConversationFromApi = (
    c: any,
    currentUsername?: string,
  ): Conversation => {
    const normalizedCurrentUsername = currentUsername?.replace(/^@/, '').toLowerCase();
    const peerMember = (c.members || []).find((member: any) => {
      const memberUsername = member.user?.username?.replace(/^@/, '').toLowerCase();
      return member.user && memberUsername !== normalizedCurrentUsername;
    });

    const initials = c.name
      ? c.name
        .split(' ')
        .map((n: string) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
      : 'U';

    const teamMembers: TeamMember[] = (c.members || []).map((m: any) => ({
      id: m.user_id,
      name: m.user?.full_name || 'Member',
      username: m.user?.username ? `@${m.user.username.replace(/^@/, '')}` : '@user',
      avatarUrl: normalizeServerMediaUrl(m.user?.avatar_url),
      role: m.role || 'member',
      joinedAt: m.joined_at,
    }));
    const usernameByMemberId = new Map(
      teamMembers.map((member) => [String(member.id), member.username]),
    );

    const messages: Message[] = (c.messages || [])
      .filter((m: any) => !m.is_deleted)
      .map((m: any) => ({
      id: String(m.id),
      text: m.text || '',
      mediaUrl: normalizeServerMediaUrl(m.media_url),
      mediaType: m.media_type,
      audioWaveform: m.audio_waveform,
      audioDuration: m.audio_duration,
      isEdited: Boolean(m.is_edited),
      isPinned: Boolean(m.is_pinned),
      isDeleted: Boolean(m.is_deleted),
      ephemeralViewsUsed: Number(m.ephemeral_views_used) || 0,
      senderUsername: m.sender_username
        ? `@${String(m.sender_username).replace(/^@/, '')}`
        : usernameByMemberId.get(String(m.sender_id)) || (
          m.is_me || m.sender === 'me'
            ? (normalizedCurrentUsername ? `@${normalizedCurrentUsername}` : undefined)
            : undefined
        ),
      reactions: (m.reactions || []).map((reaction: any) => ({
        reaction: reaction.reaction,
        count: Number(reaction.count) || 0,
        reactedByMe: Boolean(reaction.reacted_by_me),
      })),
      callDuration: m.call_duration,
      callStatus:
        (m.call_status === 'connected' || m.call_status === 'ended' || (m.call_duration && m.call_duration > 0))
          ? 'completed'
          : (m.call_status === 'declined' ? 'declined' : (m.call_status === 'missed' ? 'missed' : undefined)),
      createdAt: m.created_at,
      expiresAt: m.expires_at || undefined,
      sender: m.sender || (m.is_me ? 'me' : 'them'),
      status: m.status === 'blocked'
        ? 'blocked'
        : m.status === 'read'
          ? 'read'
          : 'sent',
      replyTo: m.reply_target_snapshot || m.reply_to || m.replyTo || undefined,
    }));

    const isSaved = c.conversation_type === 'saved';

    return {
      id: String(c.id),
      name: isSaved ? 'Me' : c.name,
      username: c.username
        ? c.username.startsWith('@')
          ? c.username
          : `@${c.username}`
        : undefined,
      initials: isSaved ? (user?.fullName?.slice(0, 2).toUpperCase() || 'ME') : initials,
      avatarUrl: isSaved
        ? (normalizeServerMediaUrl(c.avatar_url) || normalizeServerMediaUrl(user?.avatarUrl) || user?.avatarUrl)
        : normalizeServerMediaUrl(c.avatar_url),
      coverUrl: normalizeServerMediaUrl(c.cover_url),
      online: Boolean(c.online ?? peerMember?.user?.is_online),
      availabilityStatus: c.availability_status || undefined,
      userId: c.peer_user_id
        ? String(c.peer_user_id)
        : peerMember?.user_id
          ? String(peerMember.user_id)
          : undefined,
      profileRole: c.profile_role || peerMember?.user?.role || undefined,
      avatarTone: (c.avatar_tone as any) || 'coral',
      conversationType: c.conversation_type || (c.is_team ? 'group' : 'direct'),
      isTeam: c.is_team,
      isPublic: Boolean(c.is_public),
      inviteCode: c.invite_code || undefined,
      handle: c.handle || undefined,
      allowComments: Boolean(c.allow_comments),
      isBlocked: Boolean(c.is_blocked) || blockedConversations.has(String(c.id)),
      isMuted: Boolean(c.is_muted),
      disappearingSeconds: c.disappearing_seconds || 0,
      teamAbout: c.team_about,
      teamMembers,
      teamPolicies: c.is_team
        ? {
          membersCanMessage: c.members_can_message ?? true,
          mediaSharing: c.media_sharing ?? true,
          requireAdminApproval: c.require_admin_approval ?? false,
        }
        : undefined,
      messages: resolveTeamReplySenders(messages, c.is_team),
    };
  };

  // 1. Fetch all conversations directly from PostgreSQL database
  const refreshChatsFromDatabase = async () => {
    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (!token) return;

      const response = await fetch(`${getApiBaseUrl()}/chats`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) {
          const formatted = data.map((c) =>
            formatConversationFromApi(c, user?.username),
          );
          setConversations(formatted);
        }
      }
    } catch (e) {
      console.warn('Error fetching chats from backend:', e);
    } finally {
      setReady(true);
    }
  };

  const applyMessageState = (conversationId: string, record: any) => {
    const targetMessageId = String(record.id);
    const isDeleted = Boolean(record.is_deleted);
    setConversations((current) => current.map((conversation) => conversation.id === conversationId
      ? {
          ...conversation,
          messages: resolveTeamReplySenders(
            (isDeleted
              ? conversation.messages.filter((message) => message.id !== targetMessageId)
              : conversation.messages
            ).map((message) => {
              if (!isDeleted && message.id === targetMessageId) {
                return {
                  ...message,
                  text: record.text ?? message.text,
                  mediaUrl: normalizeServerMediaUrl(record.media_url),
                  mediaType: record.media_type || undefined,
                  isEdited: Boolean(record.is_edited),
                  isPinned: Boolean(record.is_pinned),
                  isDeleted: false,
                  ephemeralViewsUsed:
                    record.ephemeral_views_used !== undefined
                      ? Number(record.ephemeral_views_used) || 0
                      : message.ephemeralViewsUsed,
                  senderUsername: record.sender_username
                    ? `@${String(record.sender_username).replace(/^@/, '')}`
                    : message.senderUsername,
                  replyTo: message.replyTo,
                  reactions: (record.reactions || []).map((reaction: any) => ({
                    reaction: reaction.reaction,
                    count: Number(reaction.count) || 0,
                    reactedByMe: Boolean(reaction.reacted_by_me),
                  })),
                  sender: String(record.sender_id) === String(user?.id) ? 'me' : 'them',
                };
              }
              if (isDeleted && message.replyTo?.id === targetMessageId) {
                return {
                  ...message,
                  replyTo: {
                    ...message.replyTo,
                    text: 'This message was deleted',
                    mediaUrl: undefined,
                    mediaType: undefined,
                  },
                };
              }
              return message;
            }),
            conversation.isTeam,
          ),
        }
      : conversation));
  };

  const mutateMessage = async (conversationId: string, messageId: string, route: string, method: string, body?: unknown) => {
    const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) throw new Error('You must be signed in to update messages.');
    const response = await fetch(`${getApiBaseUrl()}/chats/${conversationId}/messages/${messageId}${route}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(detail || `Message update failed (${response.status}).`);
    }
    if (response.status !== 204) {
      applyMessageState(conversationId, await response.json());
    } else if (method === 'DELETE') {
      const isForMeOnly = route.includes('scope=me');
      setConversations((current) => current.map((conversation) => conversation.id === conversationId
        ? {
            ...conversation,
            messages: conversation.messages
              .filter((message) => message.id !== messageId)
              .map((message) => {
                if (!isForMeOnly && message.replyTo?.id === messageId) {
                  return {
                    ...message,
                    replyTo: {
                      ...message.replyTo,
                      text: 'This message was deleted',
                      mediaUrl: undefined,
                      mediaType: undefined,
                    },
                  };
                }
                return message;
              }),
          }
        : conversation));
    }
  };

  // Initial load
  useEffect(() => {
    if (isAuthenticated && user?.username) {
      refreshChatsFromDatabase();
    } else {
      setConversations([]);
      setReady(true);
    }
  }, [isAuthenticated, user?.username]);

  // 2. Real-time WebSocket connection for Chat Messages & End-to-End Calls
  useEffect(() => {
    if (!isAuthenticated || !user?.username) return;

    let socket: WebSocket | null = null;
    let reconnectTimer: any = null;
    let initialConnectTimer: any = null;
    let disposed = false;

    const connectWebSocket = () => {
      if (disposed) return;
      try {
        const wsUrl = `${getWsBaseUrl()}/${user.username}?device=mobile`;
        socket = new WebSocket(wsUrl);
        wsRef.current = socket;

        socket.onopen = () => {
          console.log('🟢 Connected to Chat & Call WebSocket');
        };

        socket.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);

            if (data.type === 'session_limit_reached') {
              Alert.alert(
                'Session limit reached',
                data.reason || 'Maximum of 3 active sessions reached. Please close another session to connect.',
              );
              return;
            }

            if (data.type === 'typing') {
              const conversationId = String(data.conversation_id || '');
              if (!conversationId || String(data.user_id) === String(user?.id)) return;
              const currentTimer = typingTimersRef.current.get(conversationId);
              if (currentTimer) clearTimeout(currentTimer);
              if (data.is_typing) {
                setTypingConversationIds((current) => new Set([...current, conversationId]));
                const timer = setTimeout(() => {
                  setTypingConversationIds((current) => {
                    const next = new Set(current);
                    next.delete(conversationId);
                    return next;
                  });
                  typingTimersRef.current.delete(conversationId);
                }, 3500);
                typingTimersRef.current.set(conversationId, timer);
              } else {
                setTypingConversationIds((current) => {
                  const next = new Set(current);
                  next.delete(conversationId);
                  return next;
                });
                typingTimersRef.current.delete(conversationId);
              }
              return;
            }

            if (data.type === 'message_rejected') {
              setConversations((current) =>
                current.map((conversation) =>
                  conversation.id === data.conversation_id
                    ? { ...conversation, messages: conversation.messages.filter((message) => message.id !== data.client_message_id) }
                    : conversation,
                ),
              );
              console.warn('Message was rejected:', data.reason);
              Alert.alert('Message not sent', data.reason || 'This message could not be delivered.');
            }

            if (data.type === 'message_updated' || data.type === 'message_reactions_updated') {
              applyMessageState(String(data.conversation_id), data.message);
              return;
            }

            if (data.type === 'message_hidden_for_user' && String(data.user_id) === String(user?.id)) {
              setConversations((current) => current.map((conversation) => conversation.id === String(data.conversation_id)
                ? { ...conversation, messages: conversation.messages.filter((message) => message.id !== String(data.message_id)) }
                : conversation));
              return;
            }

            if (data.type === 'messages_read') {
              const targetConvId = String(data.conversation_id || '');
              const readerId = String(data.reader_id || '');
              const readByMe = Boolean(user?.id && readerId === String(user.id));
              setConversations((current) =>
                current.map((conversation) =>
                  conversation.id === targetConvId
                    ? {
                        ...conversation,
                        messages: conversation.messages.map((message) => {
                          if (message.status === 'blocked') return message;
                          if (readByMe && message.sender === 'them') {
                            return { ...message, status: 'read' };
                          }
                          if (!readByMe && message.sender === 'me') {
                            return { ...message, status: 'read' };
                          }
                          return message;
                        }),
                      }
                    : conversation,
                ),
              );
              return;
            }

            if (data.type === 'conversation_history_cleared' && String(data.user_id) === String(user?.id)) {
              setConversations((current) => current.map((conversation) => conversation.id === String(data.conversation_id)
                ? { ...conversation, messages: [] }
                : conversation));
              return;
            }

            // Handle incoming real-time chat message from backend
            if (data.type === 'new_message') {
              const { conversation_id, message } = data;
              const messageConversation = conversations.find((item) => item.id === String(conversation_id));
              const messageSender = messageConversation?.teamMembers?.find(
                (member) => String(member.id) === String(message.sender_id),
              );
              const isMine =
                Boolean(message.is_me) ||
                (user?.id && message.sender_id === user.id) ||
                message.sender === 'me';

              const isViewingThisChat =
                !isMine &&
                Boolean(conversation_id) &&
                activeConversationIdRef.current === String(conversation_id);

              const incomingMsg: Message = {
                id: String(message.id),
                text: message.text || '',
                mediaUrl: normalizeServerMediaUrl(message.media_url),
                mediaType: message.media_type,
                audioWaveform: message.audio_waveform,
                audioDuration: message.audio_duration,
                isEdited: Boolean(message.is_edited),
                isPinned: Boolean(message.is_pinned),
                isDeleted: Boolean(message.is_deleted),
                ephemeralViewsUsed: Number(message.ephemeral_views_used) || 0,
                senderUsername: message.sender_username
                  ? `@${String(message.sender_username).replace(/^@/, '')}`
                  : messageSender?.username || (
                    isMine && user?.username ? `@${user.username.replace(/^@/, '')}` : undefined
                  ),
                reactions: (message.reactions || []).map((reaction: any) => ({
                  reaction: reaction.reaction,
                  count: Number(reaction.count) || 0,
                  reactedByMe: Boolean(reaction.reacted_by_me),
                })),
                callDuration: message.call_duration,
                callStatus:
                  (message.call_status === 'connected' || message.call_status === 'ended' || (message.call_duration && message.call_duration > 0))
                    ? 'completed'
                    : (message.call_status === 'declined' ? 'declined' : (message.call_status === 'missed' ? 'missed' : undefined)),
                replyTo: message.reply_target_snapshot || message.reply_to || undefined,
                createdAt: message.created_at || new Date().toISOString(),
                expiresAt: message.expires_at || undefined,
                sender: isMine ? 'me' : 'them',
                status: message.status === 'blocked'
                  ? 'blocked'
                  : (message.status === 'read' || isViewingThisChat)
                    ? 'read'
                    : 'sent',
              };

              if (isViewingThisChat) {
                void markRead(String(conversation_id));
              }

              setConversations((current) => {
                const convIndex = current.findIndex(
                  (c) => c.id === conversation_id,
                );
                if (convIndex === -1) {
                  refreshChatsFromDatabase();
                  return current;
                }

                const targetConv = current[convIndex];
                const clientMessageId = message.client_message_id
                  ? String(message.client_message_id)
                  : null;
                const optimisticIndex = isMine && clientMessageId
                  ? targetConv.messages.findIndex((item) => item.id === clientMessageId)
                  : -1;
                if (optimisticIndex >= 0) {
                  const reconciledMessages = [...targetConv.messages];
                  reconciledMessages[optimisticIndex] = incomingMsg;
                  const updatedConv = {
                    ...targetConv,
                    messages: resolveTeamReplySenders(reconciledMessages, targetConv.isTeam),
                  };
                  const rest = current.filter((c) => c.id !== conversation_id);
                  return [updatedConv, ...rest];
                }
                const exists = targetConv.messages.some((m) => m.id === incomingMsg.id);
                if (exists) return current;

                const updatedConv = {
                  ...targetConv,
                  messages: resolveTeamReplySenders([...targetConv.messages, incomingMsg], targetConv.isTeam),
                };

                const rest = current.filter((c) => c.id !== conversation_id);
                return [updatedConv, ...rest];
              });

              const isDnd = (availabilityStatusRef.current || '').trim().toLowerCase() === 'do not disturb';
              if (!isMine && !isDnd) {
                void AsyncStorage.getItem(chatSettingsStorageKey(String(conversation_id)))
                  .then((raw) => {
                    const settings = raw
                      ? JSON.parse(raw) as { notificationTone?: unknown }
                      : {};
                    const conversationMuted = conversationsRef.current
                      .find((conversation) => conversation.id === String(conversation_id))
                      ?.isMuted;
                    const notificationTone = getStoredChatToneSelection(
                      settings.notificationTone,
                      'notification',
                    );
                    if (!conversationMuted) {
                      playChatTone(notificationTone || getDefaultChatTone('notification'));
                    }
                  })
                  .catch((error) => console.warn('Could not play the chat notification tone:', error));
              }
            }

            if (data.type === 'presence_update') {
              const presenceUserId = String(data.user_id || '');
              const presenceUsername = String(data.username || '').replace(/^@/, '').toLowerCase();
              setConversations((current) => current.map((conversation) => {
                const conversationUsername = (conversation.username || '').replace(/^@/, '').toLowerCase();
                const matchesUser = Boolean(presenceUserId && conversation.userId === presenceUserId);
                const matchesUsername = Boolean(presenceUsername && conversationUsername === presenceUsername);
                return matchesUser || matchesUsername
                  ? {
                      ...conversation,
                      online: Boolean(data.online),
                      ...(data.availability_status !== undefined
                        ? { availabilityStatus: String(data.availability_status) }
                        : {}),
                    }
                  : conversation;
              }));
            }

            // Handle incoming real-time Call signaling events
            if (
              [
                'call_offer',
                'call_answer',
                'call_decline',
                'call_end',
                'call_ended',
                'ice_candidate',
                'incoming_call',
                'video_switch_request',
                'video_switch_accepted',
                'video_switch_declined',
                'offer',
                'answer',
              ].includes(data.type) ||
              data.type?.startsWith('call_') ||
              data.type?.startsWith('video_switch')
            ) {
              callListenersRef.current.forEach((listener) => {
                try {
                  listener(data);
                } catch (err) {
                  console.warn('Error in call listener:', err);
                }
              });
            }

            // Handle incoming real-time Status & Channel membership events
            if (data.type?.startsWith('status_') || data.type === 'channel_membership_updated') {
              statusListenersRef.current.forEach((listener) => {
                try {
                  listener(data);
                } catch (err) {
                  console.warn('Error in status listener:', err);
                }
              });
            }
          } catch (e) {
            console.warn('Error parsing socket message:', e);
          }
        };

        socket.onclose = (event) => {
          if (disposed) return;
          // The server closes older sessions when this account connects
          // elsewhere. Do not let that replaced client reclaim the socket.
          if (event?.code === 4001 || event?.code === 4003) return;
          console.log('🔴 Chat WebSocket closed. Reconnecting...');
          reconnectTimer = setTimeout(() => {
            if (!disposed) connectWebSocket();
          }, 3500);
        };

        socket.onerror = (err) => {
          console.warn('WebSocket error:', err);
          socket?.close();
        };
      } catch (e) {
        console.warn('Failed to establish socket:', e);
      }
    };

    // Defer the first connection by one tick so a development-only immediate
    // effect cleanup (such as React Strict Mode or Fast Refresh) can cancel it
    // before it opens a socket that the next effect setup would duplicate.
    initialConnectTimer = setTimeout(connectWebSocket, 0);

    return () => {
      disposed = true;
      if (initialConnectTimer) clearTimeout(initialConnectTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (socket) socket.close();
    };
  }, [isAuthenticated, user?.username]);

  // 3. Send Message through WebSocket (or HTTP fallback) to Backend
  const sendMessage = async (
    conversationId: string,
    text: string,
    mediaUrl?: string,
    mediaType?: 'image' | 'video' | 'audio' | 'document' | 'contact' | 'voice_call' | 'video_call' | 'coffee_match',
    replyTo?: ReplyTarget,
    audioWaveform?: number[],
    audioDuration?: number,
  ) => {
    const cleanText = text.trim();
    if (!cleanText && !mediaUrl) return;

    const tempId = `${Date.now()}-${++clientMessageSequence}`;
    const optimisticMsg: Message = {
      id: tempId,
      text: cleanText,
      mediaUrl,
      mediaType,
      audioWaveform,
      audioDuration,
      replyTo,
      createdAt: new Date().toISOString(),
      sender: 'me',
      senderUsername: user?.username ? `@${user.username.replace(/^@/, '')}` : undefined,
      status: 'sent',
    };

    // Optimistically show message with reply preview immediately
    setConversations((current) =>
      current.map((c) =>
        c.id === conversationId
          ? { ...c, messages: [...c.messages, optimisticMsg] }
          : c,
      ),
    );

    // If mediaUrl is a local file URI (e.g. file://, content://, ph://, blob:), upload to backend S3/storage
    let serverMediaUrl = mediaUrl;
    if (
      mediaType !== 'contact' &&
      mediaUrl &&
      (mediaUrl.startsWith('file://') ||
        mediaUrl.startsWith('content://') ||
        mediaUrl.startsWith('ph://') ||
        mediaUrl.startsWith('blob:') ||
        (!mediaUrl.startsWith('http://') && !mediaUrl.startsWith('https://')))
    ) {
      try {
        const uploaded = await uploadMediaFile(mediaUrl, {
          folder: mediaType === 'document' ? 'media' : mediaType === 'audio' ? 'audios' : 'media',
        });
        if (uploaded) {
          serverMediaUrl = uploaded;
          setConversations((current) =>
            current.map((conversation) =>
              conversation.id === conversationId
                ? {
                    ...conversation,
                    messages: conversation.messages.map((message) =>
                      message.id === tempId ? { ...message, mediaUrl: uploaded } : message,
                    ),
                  }
                : conversation,
            ),
          );
        }
      } catch (uploadErr) {
        console.warn('Media upload failed before sending message:', uploadErr);
        setConversations((current) =>
          current.map((conversation) =>
            conversation.id === conversationId
              ? { ...conversation, messages: conversation.messages.filter((message) => message.id !== tempId) }
              : conversation,
          ),
        );
        return;
      }
    }

    const currentConv = conversations.find((c) => c.id === conversationId);
    const targetHint = currentConv?.username || currentConv?.name;

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'chat_message',
          conversation_id: conversationId,
          conversation_name: currentConv?.name,
          peer_username: currentConv?.username,
          target_user_id: targetHint,
          text: cleanText,
          media_url: serverMediaUrl,
          media_type: mediaType,
          audio_waveform: audioWaveform,
          audio_duration: audioDuration,
          client_message_id: tempId,
          reply_target_snapshot: replyTo || null,
          reply_to: replyTo || null,
        }),
      );
      // Refresh to guarantee authoritative database persistence
      setTimeout(refreshChatsFromDatabase, 400);
    } else {
      try {
        const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
        if (token) {
          const res = await fetch(`${getApiBaseUrl()}/chats/${conversationId}/messages`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              text: cleanText,
              media_url: serverMediaUrl,
              media_type: mediaType,
              audio_waveform: audioWaveform,
              audio_duration: audioDuration,
              reply_target_snapshot: replyTo,
            }),
          });
          if (res.ok) {
            refreshChatsFromDatabase();
          } else {
            const reason = await res.text().catch(() => '');
            setConversations((current) =>
              current.map((conversation) =>
                conversation.id === conversationId
                  ? { ...conversation, messages: conversation.messages.filter((message) => message.id !== tempId) }
                  : conversation,
              ),
            );
            Alert.alert('Message not sent', reason || 'This message could not be delivered.');
          }
        }
      } catch (e) {
        console.warn('Error sending message to backend:', e);
      }
    }
  };

  // 4. Mark Conversation as Read on Backend
  const markRead = async (conversationId: string) => {
    setConversations((current) =>
      current.map((conversation) =>
        conversation.id === conversationId
          ? {
            ...conversation,
            messages: conversation.messages.map((message) =>
              message.sender === 'them' && message.status !== 'blocked'
                ? { ...message, status: 'read' }
                : message,
            ),
          }
          : conversation,
      ),
    );

    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        await fetch(`${getApiBaseUrl()}/chats/${conversationId}/read`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
      }
    } catch (e) {
      console.warn('Error marking read on backend:', e);
    }
  };

  const editMessage = (conversationId: string, messageId: string, text: string) =>
    mutateMessage(conversationId, messageId, '', 'PATCH', { text });

  const pinMessage = (conversationId: string, messageId: string, pinned: boolean) =>
    mutateMessage(conversationId, messageId, '/pin', 'PATCH', { pinned });

  const deleteMessage = (conversationId: string, messageId: string, scope: 'me' | 'everyone' = 'everyone') =>
    mutateMessage(conversationId, messageId, `?scope=${scope}`, 'DELETE');

  const toggleMessageReaction = (conversationId: string, messageId: string, reaction: string) => {
    return mutateMessage(conversationId, messageId, '/reaction', 'PUT', { reaction });
  };

  // 5. Create 1-on-1 Conversation and sync to Backend
  const createConversation = (
    name: string,
    avatarUrl?: string,
    username?: string,
  ): Conversation => {
    const trimmedName = name.trim();
    const finalUsername = username?.trim() || usernameForName(trimmedName);
    const tempId = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });

    const newConv: Conversation = {
      id: tempId,
      name: trimmedName,
      username: finalUsername,
      initials: trimmedName
        .split(/\s+/)
        .map((part) => part[0] ?? '')
        .join('')
        .slice(0, 2)
        .toUpperCase(),
      avatarUrl,
      online: true,
      avatarTone: 'coral',
      messages: [],
    };

    setConversations((current) => [newConv, ...current.filter((c) => c.id !== tempId)]);

    // Persist to PostgreSQL database
    (async () => {
      try {
        const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
        if (token) {
          const res = await fetch(`${getApiBaseUrl()}/chats`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              id: tempId,
              name: trimmedName,
              username: finalUsername,
              avatar_url: avatarUrl,
              is_team: false,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            const formatted = formatConversationFromApi(data, user?.username);
            setConversations((current) =>
              current.map((c) => (c.id === tempId ? formatted : c)),
            );
          }
        }
      } catch (e) {
        console.warn('Error persisting conversation on backend:', e);
      }
    })();

    return newConv;
  };

  // 6. Create Team Conversation and sync to Backend
  const createTeam = (
    name: string,
    about: string,
    policies: TeamPolicies,
    members: Array<{
      id: string;
      name: string;
      username: string;
      avatarUrl?: string;
  coverUrl?: string;
    }>,
    teamAvatarUrl?: string,
  ): Conversation => {
    const trimmedName = name.trim();
    const teamId = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });

    const newTeam: Conversation = {
      id: teamId,
      name: trimmedName,
      username: usernameForName(trimmedName),
      initials: trimmedName
        .split(/\s+/)
        .map((p) => p[0] ?? '')
        .join('')
        .slice(0, 2)
        .toUpperCase(),
      avatarUrl: teamAvatarUrl,
      online: true,
      avatarTone: 'mint',
      isTeam: true,
      teamAbout: about.trim(),
      teamPolicies: policies,
      teamMembers: [
        ...(user?.id && !members.some((member) => member.id === user.id)
          ? [{
              id: user.id,
              name: user.fullName || user.username,
              username: user.username,
              avatarUrl: user.avatarUrl,
              role: 'admin' as const,
              joinedAt: new Date().toISOString(),
            }]
          : []),
        ...members.map((m) => ({
          id: m.id,
          name: m.name,
          username: m.username,
          avatarUrl: m.avatarUrl,
          role: 'member' as const,
          joinedAt: new Date().toISOString(),
        })),
      ],
      messages: [],
    };

    setConversations((current) => [newTeam, ...current.filter((c) => c.id !== teamId)]);

    // Persist to Backend
    (async () => {
      try {
        const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
        if (token) {
          const participantIds = members
            .map((m) => m.id)
            .filter((id) => id && id !== 'you' && id.includes('-'));

          const res = await fetch(`${getApiBaseUrl()}/chats`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              id: teamId,
              name: trimmedName,
              username: usernameForName(trimmedName),
              avatar_url: teamAvatarUrl,
              is_team: true,
              team_about: about.trim(),
              members_can_message: policies.membersCanMessage,
              media_sharing: policies.mediaSharing,
              require_admin_approval: policies.requireAdminApproval,
              participant_ids: participantIds,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            const formatted = formatConversationFromApi(data, user?.username);
            setConversations((current) =>
              current.map((c) => (c.id === teamId ? formatted : c)),
            );
          }
        }
      } catch (e) {
        console.warn('Error creating team on backend:', e);
      }
    })();

    return newTeam;
  };

  // 7. Update Team Policies on Backend
  const updateTeamPolicies = async (
    conversationId: string,
    policies: TeamPolicies,
  ) => {
    const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) throw new Error('You must be signed in to update team policies.');
    const response = await fetch(`${getApiBaseUrl()}/chats/${conversationId}/policies`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(policies),
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(detail || `Could not update team policies (${response.status}).`);
    }
    setConversations((current) =>
      current.map((c) => c.id === conversationId ? { ...c, teamPolicies: policies } : c),
    );
  };

  const updateConversationSettings: ChatContextValue['updateConversationSettings'] = async (
    conversationId,
    settings,
  ) => {
    const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) throw new Error('You must be signed in to update chat settings.');

    const existingDisappearing =
      (conversations.find((c) => c.id === conversationId)?.disappearingSeconds ?? 0) as
        | 0
        | 86400
        | 604800;
    const resolvedDisappearing = settings.disappearingSeconds ?? existingDisappearing;

    const response = await fetch(`${getApiBaseUrl()}/chats/${conversationId}/settings`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        is_muted: settings.isMuted,
        disappearing_seconds: resolvedDisappearing,
      }),
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(detail || `Could not update chat settings (${response.status}).`);
    }

    setConversations((current) =>
      current.map((conversation) =>
        conversation.id === conversationId
          ? {
            ...conversation,
            isMuted: settings.isMuted,
            disappearingSeconds: resolvedDisappearing,
          }
          : conversation,
      ),
    );
  };

  // 8. Add Team Member on Backend
  const addTeamMember = async (conversationId: string, member: TeamMember) => {
    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        const res = await fetch(`${getApiBaseUrl()}/chats/${conversationId}/members`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            user_id: member.id,
            role: member.role || 'member',
          }),
        });
        if (res.ok) {
          refreshChatsFromDatabase();
        }
      }
    } catch (e) {
      console.warn('Error adding team member on backend:', e);
    }
  };

  const promoteToAdmin = async (conversationId: string, memberId: string) => {
    await addTeamMember(conversationId, {
      id: memberId,
      name: '',
      username: '',
      role: 'admin',
      joinedAt: new Date().toISOString(),
    });
  };

  // 9. Remove Team Member on Backend
  const removeTeamMember = async (conversationId: string, memberId: string) => {
    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        const res = await fetch(`${getApiBaseUrl()}/chats/${conversationId}/members/${memberId}`, {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        if (res.ok) {
          refreshChatsFromDatabase();
        }
      }
    } catch (e) {
      console.warn('Error removing team member on backend:', e);
    }
  };

  const blockTeamMember = async (conversationId: string, memberId: string) => {
    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (!token) return;
      const res = await fetch(`${getApiBaseUrl()}/chats/${conversationId}/members/${memberId}/block`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) await refreshChatsFromDatabase();
      else console.warn('Could not block team member:', await res.text());
    } catch (e) {
      console.warn('Error blocking team member:', e);
    }
  };

  // 10. Log Call to Backend
  const logCall = async (
    conversationId: string,
    callType: 'voice' | 'video',
    durationSeconds: number,
    sender: 'me' | 'them' = 'me',
  ) => {
    const isCompleted = durationSeconds > 0;
    const callLogEvent = {
      type: 'call_log',
      conversation_id: conversationId,
      call_type: callType,
      status: isCompleted ? 'connected' : 'missed',
      duration_seconds: durationSeconds,
    };

    // Persist and distribute call logs through the same real-time socket path
    // as chat messages. The server broadcasts the saved message to both users.
    if (sendWebSocketMessage(callLogEvent)) return;

    // Keep an HTTP fallback for cases where the socket is not connected.
    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        await fetch(`${getApiBaseUrl()}/chats/calls`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            conversation_id: conversationId,
            call_type: callType,
            status: isCompleted ? 'connected' : 'missed',
            duration_seconds: durationSeconds,
          }),
        });
        refreshChatsFromDatabase();
      }
    } catch (e) {
      console.warn('Error logging call to backend:', e);
    }
  };

  // 11. Delete Conversation on Backend
  const deleteConversation = async (conversationId: string) => {
    setConversations((current) =>
      current.filter((c) => c.id !== conversationId),
    );

    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        await fetch(`${getApiBaseUrl()}/chats/${conversationId}`, {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
      }
    } catch (e) {
      console.warn('Error deleting conversation on backend:', e);
    }
  };

  // 11b. Leave Group / Unsubscribe from Channel on Current User's End
  const leaveConversation = async (conversationId: string) => {
    setConversations((current) =>
      current.filter((c) => c.id !== conversationId),
    );

    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        await fetch(`${getApiBaseUrl()}/chats/${conversationId}/leave`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
      }
    } catch (e) {
      console.warn('Error leaving conversation on backend:', e);
    }
  };

  // 12. Clear Conversation Messages on Backend
  const clearConversationMessages = async (conversationId: string) => {
    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (!token) throw new Error('You must be signed in to clear chat history.');
      const response = await fetch(`${getApiBaseUrl()}/chats/${conversationId}/messages`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error(await response.text());
      setConversations((current) =>
        current.map((c) => (c.id === conversationId ? { ...c, messages: [] } : c)),
      );
    } catch (e) {
      console.warn('Error clearing messages on backend:', e);
    }
  };

  const blockUser = async (conversationId: string) => {
    const conversation = conversations.find((item) => item.id === conversationId);
    if (!conversation || conversation.isTeam) return;
    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (!token) return;
      const response = await fetch(`${getApiBaseUrl()}/chats/${conversationId}/block`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error(await response.text());
    } catch (error) {
      console.warn('Could not block contact:', error);
      return;
    }
    setBlockedConversations((prev) => new Set([...prev, conversationId]));
    setConversations((current) =>
      current.map((c) =>
        c.id === conversationId ? { ...c, isBlocked: true } : c,
      ),
    );
  };

  const unblockUser = async (conversationId: string) => {
    const conversation = conversations.find((item) => item.id === conversationId);
    if (!conversation || conversation.isTeam) return;
    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (!token) return;
      const response = await fetch(`${getApiBaseUrl()}/chats/${conversationId}/block`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error(await response.text());
    } catch (error) {
      console.warn('Could not unblock contact:', error);
      return;
    }
    setBlockedConversations((prev) => {
      const next = new Set(prev);
      next.delete(conversationId);
      return next;
    });
    setConversations((current) =>
      current.map((c) =>
        c.id === conversationId ? { ...c, isBlocked: false } : c,
      ),
    );
  };

  const toggleBlockUser = async (conversationId: string) => {
    if (isUserBlocked(conversationId)) {
      await unblockUser(conversationId);
    } else {
      await blockUser(conversationId);
    }
  };

  const isUserBlocked = (conversationId: string): boolean => {
    return blockedConversations.has(conversationId) || Boolean(
      conversations.find((conversation) => conversation.id === conversationId)?.isBlocked,
    );
  };

  const value = useMemo<ChatContextValue>(
    () => ({
      conversations,
      ready,
      sendMessage,
      logCall,
      markRead,
      setActiveConversationId,
      editMessage,
      pinMessage,
      deleteMessage,
      toggleMessageReaction,
      createConversation,
      createTeam,
      updateTeamPolicies,
      updateConversationSettings,
      addTeamMember,
      promoteToAdmin,
      removeTeamMember,
      blockTeamMember,
      deleteConversation,
      leaveConversation,
      clearConversationMessages,
      blockUser,
      unblockUser,
      toggleBlockUser,
      isUserBlocked,
      getConversation: (conversationId: string) =>
        conversations.find((conversation) => conversation.id === conversationId),
      refreshChatsFromDatabase,
      sendWebSocketMessage,
      sendTyping,
      typingConversationIds,
      registerCallListener,
      registerStatusListener,
    }),
    [conversations, ready, blockedConversations, typingConversationIds, registerCallListener, registerStatusListener],
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat must be used inside ChatProvider');
  }
  return context;
}
