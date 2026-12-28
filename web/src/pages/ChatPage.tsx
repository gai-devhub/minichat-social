import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { Ban, Bell, BellOff, CalendarDays, ChevronDown, ChevronLeft, Copy, Download, Info, Loader2, MessageCircle, Mic, Paperclip, Pencil, Phone, Pin, Plus, Reply, Search, Send, Smile, Sparkles, Trash2, Users, Video, X, XCircle } from 'lucide-react';

import { Avatar } from '../components/common/Avatar';
import { EmptyState, LoadingBlock } from '../components/common/EmptyState';
import { Modal } from '../components/common/Modal';
import { useToast } from '../components/common/Toast';
import { VoiceMessagePlayer, formatAudioTime, getWaveformBarLevels } from '../components/chat/VoiceMessagePlayer';
import { MediaPreviewModal, detectMediaType, type SelectedMediaItem } from '../components/chat/MediaPreviewModal';
import { MediaViewerModal, type MediaViewerItem } from '../components/chat/MediaViewerModal';
import { ChatMediaTile, MediaGroupBubble, isGroupableMediaMessage } from '../components/chat/ChatMediaTile';
import { UserProfileModal } from '../components/chat/UserProfileModal';
import { GroupProfileModal } from '../components/chat/GroupProfileModal';
import { ChannelInfoModal } from '../components/chat/ChannelInfoModal';
import { StartConversationDrawer } from '../components/chat/StartConversationDrawer';
import { StoryViewerModal, type StoryUserGroup } from '../components/status/StoryViewerModal';
import { ChatDateJump, /* OfflineModeFloatingBadge, */ TypingIndicator, dateKeyFor, dateLabelFor } from '../components/chat/chat-helpers';
import { MarkdownText } from '../components/chat/MarkdownText';
import { LinkifiedMessageText, LinkPreviewCard, extractFirstUrl } from '../components/chat/LinkPreviewCard';
import { DocumentPreviewCard } from '../components/chat/DocumentPreviewCard';
import { ViewOnceBubble } from '../components/chat/ViewOnceBubble';
import { MessageTick } from '../components/chat/MessageTick';
// Offline Mode sending is disabled on web (web receives offline messages normally).
// import {
//   flushOfflineOutbox,
//   getLocalOfflineQuota,
//   getOfflineSendMode,
//   sendOfflineEmergencyText,
//   setOfflineSendMode,
//   syncOfflineQuota,
//   type OfflineQuotaState,
// } from '../services/offlineMessaging';
import {
  encodeEphemeralText,
  getWebChatDraft,
  parseEphemeralText,
  readWebChatDrafts,
  saveWebChatDraft,
  type EphemeralViewLimit,
} from '../lib/chatEnhancements';
import { ExpandingMessageInput } from '../components/common/ExpandingMessageInput';
import { useAuth } from '../lib/context';
import { useTheme } from '../lib/ThemeContext';
import { playMessageCue } from '../lib/audioFeedback';
import { useCall } from '../lib/callContext';
import { clockTime, messagePreviewText, truncate } from '../lib/format';
import { navigate } from '../lib/router';
import { useWorkspace } from '../lib/socialStore';
import type { Conversation, DirectoryEmployee, Message, StatusStory } from '../lib/types';
import { chatWithAi, clearConversation, createConversation, deleteConversation, deleteMessage, editMessage, fetchAiMessages, fetchMessages, markConversationRead, pinMessage, sendMessage, setConversationBlocked, toggleReaction, updateConversationSettings } from '../services/chats';
import { commentOnStory, deleteStory, fetchStories, markStoryViewed, toggleStoryLike } from '../services/status';
import { preloadImages, preloadStoryMedia, preloadVideo } from '../services/mediaPreload';
import {
  getWebMediaLoadingPolicy,
  loadWebDataSettings,
  readCachedWebDataSettings,
  subscribeWebDataSettings,
  type WebMediaLoadingPolicy,
} from '../services/dataSettings';
import { discoverPeople as fetchDirectory } from '../services/contacts';
import { resolveMediaUrl, uploadFile } from '../services/upload';
import { useAsyncData } from '../hooks/useAsyncData';
import { useChatTyping } from '../hooks/chat/useChatTyping';

const QUICK_EMOJIS = [
  '😀', '😂', '😊', '😍', '🥹', '😎', '🤔', '😭',
  '👍', '🙌', '👏', '🤝', '🙏', '❤️', '🔥', '✨',
  '🎉', '🥳', '👀', '💯',
];

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '👏', '🎉', '💯', '😍', '🤔'];

export default function ChatPage({ conversationId, newConversation = false }: { conversationId?: string; newConversation?: boolean }) {
  const { user } = useAuth();
  const { resolvedTheme } = useTheme();
  const aiIconSrc = resolvedTheme === 'dark' ? './ai/icon-white.png' : './ai/icon-black.png';
  const { startCall } = useCall();
  const { conversations, conversationsLoading, conversationsError, refreshConversations, replaceConversation, setActiveConversation, typingUserIds, sendTyping } = useWorkspace();
  const { notifyError, notify } = useToast();
  const thread = useAsyncData(
    () => conversationId ? fetchMessages(conversationId) : Promise.resolve([]),
    [conversationId],
  );
  const storiesQuery = useAsyncData(fetchStories, []);
  const [dataSettings, setDataSettings] = useState(() => readCachedWebDataSettings());
  const mediaPolicy = useMemo(() => getWebMediaLoadingPolicy(dataSettings), [dataSettings]);

  useEffect(() => {
    let active = true;
    void loadWebDataSettings().then((settings) => {
      if (active) setDataSettings(settings);
    });
    const unsubscribe = subscribeWebDataSettings((settings) => {
      if (active) setDataSettings(settings);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [user?.id]);

  useEffect(() => {
    if (storiesQuery.data?.length) {
      preloadStoryMedia(storiesQuery.data);
    }
  }, [storiesQuery.data]);

  useEffect(() => {
    const messages = thread.data;
    if (!messages?.length) return;
    const recent = messages.slice(-24);
    if (mediaPolicy.photos) {
      const recentImages = recent
        .filter((m) => m.media_url && m.media_type === 'image')
        .map((m) => m.media_url);
      preloadImages(recentImages, 16);
    }
    if (mediaPolicy.videos) {
      const recentVideos = recent
        .filter((m) => m.media_url && m.media_type === 'video')
        .slice(-3)
        .map((m) => m.media_url);
      for (const videoUrl of recentVideos) {
        preloadVideo(videoUrl);
      }
    }
  }, [thread.data, mediaPolicy.photos, mediaPolicy.videos]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread' | 'teams'>('all');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const { systemPrefs } = useTheme();
  const [draftsByChat, setDraftsByChat] = useState<Record<string, string>>(() => readWebChatDrafts());
  const [draft, setDraft] = useState(() => getWebChatDraft(conversationId));
  const [viewLimit, setViewLimit] = useState<EphemeralViewLimit | null>(() =>
    systemPrefs.defaultViewLimit === 1 || systemPrefs.defaultViewLimit === 2
      ? systemPrefs.defaultViewLimit
      : null,
  );
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [liveWaveform, setLiveWaveform] = useState<number[]>(() => Array.from({ length: 28 }, () => 0));
  const [pendingMedia, setPendingMedia] = useState<SelectedMediaItem[]>([]);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [deletingMessage, setDeletingMessage] = useState<Message | null>(null);
  const [selectedMessageIds, setSelectedMessageIds] = useState<string[]>([]);
  const [selectionDeleteMenuOpen, setSelectionDeleteMenuOpen] = useState(false);
  const [openMessageMenu, setOpenMessageMenu] = useState<{ id: string; kind: 'menu' | 'emoji' } | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('minichat.pinnedChats');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [chatMenu, setChatMenu] = useState<{ conversation: Conversation; x?: number; right?: number; y: number } | null>(null);
  const [infoConversation, setInfoConversation] = useState<Conversation | null>(null);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [people, setPeople] = useState<DirectoryEmployee[]>([]);
  const [peopleLoading, setPeopleLoading] = useState(false);
  const [peopleError, setPeopleError] = useState<string>();
  const [peopleQuery, setPeopleQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [aiChatOpen, setAiChatOpen] = useState(false);
  const [aiMessages, setAiMessages] = useState<Array<{ id: string; role: 'user' | 'assistant'; content: string }>>([]);
  const [aiDraft, setAiDraft] = useState('');
  const [aiSending, setAiSending] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState<number | null>(null);
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);
  const [throwingIds, setThrowingIds] = useState<string[]>([]);
  const [flyingBubbles, setFlyingBubbles] = useState<
    Array<{
      id: string;
      left: number;
      top: number;
      width: number;
      height: number;
      dx: number;
      dy: number;
      mine: boolean;
      label: string;
    }>
  >([]);
  const [trashBinPhase, setTrashBinPhase] = useState<'hidden' | 'open' | 'catch'>('hidden');
  const chatRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const headerDeleteBtnRef = useRef<HTMLButtonElement>(null);
  const filterWrapRef = useRef<HTMLDivElement>(null);
  const chatMenuRef = useRef<HTMLDivElement>(null);
  const emojiWrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingCancelledRef = useRef(false);
  const recordingSamplesRef = useRef<number[]>([]);
  const recordingDurationRef = useRef(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const meterTimerRef = useRef<number | null>(null);

  const selected = conversations.find((conversation) => conversation.id === conversationId);

  useEffect(() => {
    if (conversationId) setAiChatOpen(false);
    setSelectedMessageIds([]);
    setSelectionDeleteMenuOpen(false);
    setOpenMessageMenu(null);
    setEditingMessage(null);
    setDraft(getWebChatDraft(conversationId));
  }, [conversationId]);

  useEffect(() => {
    if (!openMessageMenu && !selectionDeleteMenuOpen) return;
    const closeMenus = () => {
      setOpenMessageMenu(null);
      setSelectionDeleteMenuOpen(false);
    };
    window.addEventListener('click', closeMenus);
    return () => window.removeEventListener('click', closeMenus);
  }, [openMessageMenu, selectionDeleteMenuOpen]);

  useEffect(() => {
    if (!aiChatOpen) return;
    let active = true;
    void fetchAiMessages()
      .then((res) => {
        if (!active) return;
        setAiMessages(
          (res.messages ?? []).map((m, idx) => ({
            id: `ai-hist-${idx}`,
            role: m.role,
            content: m.content,
          })),
        );
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [aiChatOpen]);
  // Offline Mode sending & floating badge disabled on web (web receives offline messages normally).
  // const [offlineMode, setOfflineMode] = useState<boolean>(() => getOfflineSendMode());
  // const [offlineQuota, setOfflineQuota] = useState<OfflineQuotaState>(() => getLocalOfflineQuota());
  //
  // useEffect(() => {
  //   void syncOfflineQuota().then(setOfflineQuota);
  //   const onOfflineChange = (ev: Event) => {
  //     const detail = (ev as CustomEvent<boolean>).detail;
  //     setOfflineMode(typeof detail === 'boolean' ? detail : getOfflineSendMode());
  //     void syncOfflineQuota().then(setOfflineQuota);
  //   };
  //   window.addEventListener('minichat:offline-mode-changed', onOfflineChange);
  //   return () => window.removeEventListener('minichat:offline-mode-changed', onOfflineChange);
  // }, []);

  const updateTypingState = useChatTyping(selected?.id, sendTyping);
  const statusDockItems = useMemo(() => {
    const items = (storiesQuery.data ?? []).filter((story) => !(
      !story.user_id ||
      story.user_id.toLowerCase() === 'you' ||
      story.user_name === 'You' ||
      (user?.id && story.user_id.toLowerCase() === String(user.id).toLowerCase())
    ));
    const source = selected
      ? (() => {
          const targetUserIds = new Set<string>();
          if (selected.peer_user_id) targetUserIds.add(selected.peer_user_id);
          if (selected.is_team) {
            selected.members.forEach((m) => targetUserIds.add(m.user_id));
          }
          const peerName = selected.name.trim().toLowerCase();
          return items.filter((story) =>
            targetUserIds.has(story.user_id) ||
            (!selected.is_team && story.user_name.trim().toLowerCase() === peerName),
          );
        })()
      : items;

    const byUser = new Map<string, StatusStory>();
    for (const story of source) {
      const existing = byUser.get(story.user_id);
      if (!existing) {
        byUser.set(story.user_id, story);
      } else if (existing.viewed && !story.viewed) {
        byUser.set(story.user_id, story);
      }
    }
    return [...byUser.values()].slice(0, 5);
  }, [storiesQuery.data, selected]);
  const [viewerTarget, setViewerTarget] = useState<{ userId: string; storyIndex: number } | null>(null);
  const storyGroups = useMemo<StoryUserGroup[]>(() => {
    const map = new Map<string, StoryUserGroup>();
    for (const story of storiesQuery.data ?? []) {
      const existing = map.get(story.user_id);
      if (existing) {
        existing.stories.push(story);
        if (!story.viewed) existing.hasUnviewed = true;
      } else {
        map.set(story.user_id, {
          userId: story.user_id,
          userName: story.user_name,
          userAvatar: story.user_avatar,
          hasUnviewed: !story.viewed,
          stories: [story],
        });
      }
    }
    return [...map.values()];
  }, [storiesQuery.data]);
  const activeViewerGroup = useMemo(
    () => (viewerTarget ? storyGroups.find((g) => g.userId === viewerTarget.userId) ?? null : null),
    [storyGroups, viewerTarget],
  );
  const openStatusForStory = (target: StatusStory) => {
    const grp = storyGroups.find((g) => g.userId === target.user_id);
    if (!grp) return;
    const sIdx = grp.stories.findIndex((s) => s.id === target.id);
    setViewerTarget({ userId: target.user_id, storyIndex: sIdx >= 0 ? sIdx : 0 });
  };
  const updateStoryInQuery = (updated: StatusStory) => {
    storiesQuery.setData((storiesQuery.data ?? []).map((item) => (item.id === updated.id ? updated : item)));
  };
  const filtered = useMemo(() => {
    const list = conversations.filter((conversation) => {
      if (filter === 'unread' && conversation.unread_count === 0) return false;
      if (filter === 'teams' && !conversation.is_team) return false;
      return !query || conversation.name.toLowerCase().includes(query.toLowerCase());
    });
    const pinnedSet = new Set(pinnedIds);
    return [...list].sort((a, b) => Number(pinnedSet.has(b.id)) - Number(pinnedSet.has(a.id)));
  }, [conversations, filter, query, pinnedIds]);

  useEffect(() => {
    if (!chatMenu) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (chatMenuRef.current && !chatMenuRef.current.contains(event.target as Node)) {
        setChatMenu(null);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setChatMenu(null);
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [chatMenu]);

  const togglePinChat = (id: string) => {
    setPinnedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [id, ...prev];
      try {
        localStorage.setItem('minichat.pinnedChats', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleToggleUnread = async (conversation: Conversation) => {
    setChatMenu(null);
    if (conversation.unread_count > 0) {
      try {
        await markConversationRead(conversation.id);
        await refreshConversations();
      } catch (error) {
        notifyError(error instanceof Error ? error.message : 'Could not mark as read');
      }
    } else {
      replaceConversation({ ...conversation, unread_count: 1 });
    }
  };

  const handleToggleMuteChat = async (conversation: Conversation) => {
    setChatMenu(null);
    try {
      const nextMuted = !conversation.is_muted;
      await updateConversationSettings(conversation.id, {
        is_muted: nextMuted,
        disappearing_seconds: (conversation.disappearing_seconds as 0 | 86400 | 604800) || 0,
      });
      replaceConversation({ ...conversation, is_muted: nextMuted });
      notify(nextMuted ? 'Notifications muted' : 'Notifications unmuted');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not update mute setting');
    }
  };

  const handleToggleBlockChat = async (conversation: Conversation) => {
    setChatMenu(null);
    try {
      const nextBlocked = !conversation.is_blocked;
      await setConversationBlocked(conversation.id, nextBlocked);
      replaceConversation({ ...conversation, is_blocked: nextBlocked });
      notify(nextBlocked ? `Blocked ${conversation.name}` : `Unblocked ${conversation.name}`);
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not update block status');
    }
  };

  const handleExportChat = async (conversation: Conversation) => {
    setChatMenu(null);
    try {
      const msgs = conversation.id === selected?.id && thread.data ? thread.data : await fetchMessages(conversation.id);
      const lines = msgs
        .filter((m) => !m.is_deleted)
        .map((m) => `[${clockTime(m.created_at)}] ${(m.is_me ?? m.sender === 'me') ? (user?.full_name || 'You') : conversation.name}: ${m.text || m.media_type || ''}`);
      const blob = new Blob([lines.join('\n') || 'No messages yet.'], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${conversation.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-chat.txt`;
      a.click();
      URL.revokeObjectURL(url);
      notify('Chat exported');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not export chat');
    }
  };

  const handleClearChat = async (conversation: Conversation) => {
    setChatMenu(null);
    try {
      await clearConversation(conversation.id);
      if (selected?.id === conversation.id) thread.setData([]);
      replaceConversation({ ...conversation, messages: [] });
      notify('Chat cleared');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not clear chat');
    }
  };

  const handleDeleteChat = async (conversation: Conversation) => {
    setChatMenu(null);
    try {
      await deleteConversation(conversation.id);
      if (selected?.id === conversation.id) navigate('/messages');
      await refreshConversations();
      notify('Chat deleted');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not delete chat');
    }
  };

  useEffect(() => {
    setActiveConversation(conversationId);
    if (!conversationId || !selected || selected.unread_count === 0) {
      return () => setActiveConversation(undefined);
    }
    void markConversationRead(conversationId)
      .then(() => refreshConversations())
      .catch(notifyError);
    return () => setActiveConversation(undefined);
  }, [conversationId, selected?.unread_count, setActiveConversation, refreshConversations, notifyError]);

  useEffect(() => {
    if (!emojiOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (emojiWrapRef.current && !emojiWrapRef.current.contains(event.target as Node)) {
        setEmojiOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setEmojiOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [emojiOpen]);

  const insertEmoji = (emoji: string) => {
    if (!selected) return;
    setDraft((current) => `${current}${emoji}`);
    updateTypingState(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, []);

  useEffect(() => {
    if (!selected || thread.isLoading) return;
    scrollToBottom();
    const raf1 = requestAnimationFrame(() => {
      scrollToBottom();
      requestAnimationFrame(scrollToBottom);
    });
    const settleTimer = window.setTimeout(scrollToBottom, 140);
    return () => {
      cancelAnimationFrame(raf1);
      window.clearTimeout(settleTimer);
    };
  }, [selected?.id, thread.isLoading, thread.data?.length, selected?.messages.length, scrollToBottom]);

  useEffect(() => {
    if (!selected || thread.isLoading || !thread.data) return;
    const knownIds = new Set(thread.data.map((message) => message.id));
    const incoming = selected.messages.filter((message) => !knownIds.has(message.id));
    if (incoming.length) {
      thread.setData([...thread.data, ...incoming].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
      ));
    }
  }, [selected?.messages, thread.data, thread.isLoading, thread.setData]);

  const openNewChat = useCallback(async () => {
    setNewChatOpen(true);
    setPeopleLoading(true);
    setPeopleError(undefined);
    try {
      setPeople(await fetchDirectory());
    } catch (error) {
      setPeopleError(error instanceof Error ? error.message : 'Could not load teammates');
    } finally {
      setPeopleLoading(false);
    }
  }, []);

  useEffect(() => {
    if (newConversation) void openNewChat();
  }, [newConversation, openNewChat]);

  const startConversation = async (person: DirectoryEmployee) => {
    setCreating(true);
    try {
      const conversation = await createConversation({
        name: person.full_name,
        username: person.username,
        participant_ids: [person.id],
      });
      replaceConversation(conversation);
      setNewChatOpen(false);
      navigate(`/messages/${conversation.id}`);
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not start conversation');
    } finally {
      setCreating(false);
    }
  };

  const submitMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!selected || !text || sending || thread.isLoading) return;
    setSending(true);
    updateTypingState(false);
    try {
      const currentMessages = thread.data ?? selected.messages;
      if (editingMessage) {
        const updated = await editMessage(selected.id, editingMessage.id, text);
        const nextList = currentMessages.map((msg) =>
          msg.id === editingMessage.id ? { ...msg, ...updated, text: updated.text ?? text, is_edited: true } : msg,
        );
        thread.setData(nextList);
        replaceConversation({ ...selected, messages: nextList });
        setEditingMessage(null);
        setDraft('');
        return;
      }

      const replySnapshot = replyingTo
        ? {
            id: replyingTo.id,
            senderName: (replyingTo.is_me ?? replyingTo.sender === 'me')
              ? (formatReplyHandle(user?.username) || user?.full_name || 'You')
              : selected.is_team
                ? (formatReplyHandle(replyingTo.sender_username) || selected.name)
                : (formatReplyHandle(selected.username) || selected.name),
            text: formatReplyPreviewText(replyingTo.text, replyingTo.media_type, replyingTo.media_url),
            mediaUrl: replyingTo.media_url ?? undefined,
            mediaType: replyingTo.media_type ?? undefined,
          }
        : undefined;

      const outgoingText = encodeEphemeralText(text, viewLimit);
      // Offline sending disabled on web (web still receives offline messages sent from mobile).
      // if (getOfflineSendMode() && !viewLimit) {
      //   const offlineRes = await sendOfflineEmergencyText({
      //     conversationId: selected.id,
      //     text: outgoingText,
      //   });
      //   if (!offlineRes.ok) {
      //     notifyError(offlineRes.error || 'Offline text limit reached');
      //     return;
      //   }
      //   const localMsg: Message = {
      //     id: `offline-${Date.now()}`,
      //     conversation_id: selected.id,
      //     sender_id: user?.id || 'me',
      //     text: outgoingText,
      //     status: offlineRes.queued ? 'sent' : 'sent',
      //     created_at: new Date().toISOString(),
      //     is_me: true,
      //     sender: 'me',
      //   };
      //   thread.setData([...currentMessages, localMsg]);
      //   setDraft('');
      //   setReplyingTo(null);
      //   notify(
      //     offlineRes.queued
      //       ? `Queued offline (${offlineRes.quota.remaining}/${offlineRes.quota.limit} left this month)`
      //       : `Sent offline (${offlineRes.quota.remaining}/${offlineRes.quota.limit} left this month)`,
      //   );
      //   playMessageCue('sent');
      //   setOfflineQuota(offlineRes.quota);
      //   void flushOfflineOutbox();
      //   void syncOfflineQuota().then(setOfflineQuota);
      //   return;
      // }

      const message = await sendMessage(selected.id, {
        text: outgoingText,
        reply_to_id: replyingTo?.id,
        reply_target_snapshot: replySnapshot,
      });
      const nextMessage: Message = { ...message, is_me: true, sender: 'me' };
      thread.setData([...currentMessages, nextMessage]);
      replaceConversation({
        ...selected,
        messages: [...currentMessages, nextMessage],
        updated_at: message.created_at,
      });
      setDraft('');
      setDraftsByChat(saveWebChatDraft(selected.id, ''));
      setReplyingTo(null);
      if (viewLimit && !systemPrefs.defaultViewLimit) setViewLimit(null);
      playMessageCue('sent');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Message could not be sent');
    } finally {
      setSending(false);
    }
  };

  const updateThreadMessage = (messageId: string, updater: (msg: Message) => Message | null) => {
    if (!selected) return;
    thread.setData((prev) => {
      const currentMessages = prev ?? selected.messages;
      const nextList = currentMessages
        .map((msg) => (msg.id === messageId ? updater(msg) : msg))
        .filter((msg): msg is Message => Boolean(msg));
      replaceConversation({ ...selected, messages: nextList });
      return nextList;
    });
  };

  const removeThreadMessages = (messageIds: string[]) => {
    if (!selected || messageIds.length === 0) return;
    const idSet = new Set(messageIds);
    thread.setData((prev) => {
      const currentMessages = prev ?? selected.messages;
      const nextList = currentMessages.filter((msg) => !idSet.has(msg.id));
      replaceConversation({ ...selected, messages: nextList });
      return nextList;
    });
  };

  const handleToggleReaction = async (message: Message, reaction: string) => {
    if (!selected) return;
    try {
      const updated = await toggleReaction(selected.id, message.id, reaction);
      updateThreadMessage(message.id, (msg) => ({ ...msg, reactions: updated.reactions }));
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not update reaction');
    }
  };

  const handleTogglePin = async (message: Message) => {
    if (!selected) return;
    try {
      const nextPinned = !message.is_pinned;
      await pinMessage(selected.id, message.id, nextPinned);
      updateThreadMessage(message.id, (msg) => ({ ...msg, is_pinned: nextPinned }));
      notify(nextPinned ? 'Message pinned' : 'Message unpinned');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not update pin');
    }
  };

  const animateThrowToBinAndDelete = async (
    ids: string[],
    scope: 'me' | 'everyone',
    showToast = false,
  ) => {
    if (!selected || ids.length === 0) return;
    const container = scrollRef.current;
    const containerRect = container?.getBoundingClientRect();
    const binRect = headerDeleteBtnRef.current?.getBoundingClientRect();
    const targetX = binRect
      ? binRect.left + binRect.width / 2
      : containerRect
        ? containerRect.right - 34
        : window.innerWidth - 48;
    const targetY = binRect
      ? binRect.top + binRect.height / 2
      : containerRect
        ? containerRect.top + 32
        : 48;

    const currentList = thread.data ?? selected.messages;
    const ghosts: typeof flyingBubbles = [];
    for (const id of ids) {
      const rowEl = container?.querySelector(`[data-message-id="${id}"]`) as HTMLElement | null;
      const bubbleEl = (rowEl?.querySelector('.bubble-clean') as HTMLElement | null) ?? rowEl;
      const msg = currentList.find((m) => m.id === id);
      if (bubbleEl) {
        const rect = bubbleEl.getBoundingClientRect();
        ghosts.push({
          id,
          left: rect.left,
          top: rect.top,
          width: Math.max(rect.width, 64),
          height: Math.max(rect.height, 36),
          dx: Math.round(targetX - (rect.left + rect.width / 2)),
          dy: Math.round(targetY - (rect.top + rect.height / 2)),
          mine: Boolean(msg ? (msg.is_me ?? msg.sender === 'me') : true),
          label: msg
            ? formatReplyPreviewText(msg.text, msg.media_type, msg.media_url) || 'Message'
            : 'Message',
        });
      }
    }

    setThrowingIds(ids);
    setFlyingBubbles(ghosts);
    setTrashBinPhase('open');

    const maxDelay = Math.min(Math.max(ghosts.length - 1, 0) * 35, 140);
    const catchTimer = window.setTimeout(() => {
      setTrashBinPhase('catch');
    }, 520 + maxDelay);

    try {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 640 + maxDelay));
      const results = await Promise.allSettled(ids.map((id) => deleteMessage(selected.id, id, scope)));
      const deletedIds: string[] = [];
      let firstError: unknown = null;
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          deletedIds.push(ids[index]);
        } else if (!firstError) {
          firstError = result.reason;
        }
      });

      if (deletedIds.length > 0) {
        removeThreadMessages(deletedIds);
      }

      if (firstError) {
        notifyError(
          firstError instanceof Error
            ? firstError.message
            : ids.length === 1
              ? 'Could not delete message'
              : 'Some selected messages could not be deleted',
        );
      } else if (showToast) {
        notify(deletedIds.length === 1 ? 'Message deleted' : `${deletedIds.length} messages deleted`);
      }
    } catch (error) {
      notifyError(
        error instanceof Error
          ? error.message
          : ids.length === 1
            ? 'Could not delete message'
            : 'Could not delete selected messages',
      );
    } finally {
      window.clearTimeout(catchTimer);
      setFlyingBubbles([]);
      setThrowingIds([]);
      window.setTimeout(() => setTrashBinPhase('hidden'), 280);
    }
  };

  const handleDeleteMessage = async (scope: 'me' | 'everyone') => {
    if (!selected || !deletingMessage) return;
    const target = deletingMessage;
    setDeletingMessage(null);
    await animateThrowToBinAndDelete([target.id], scope, false);
  };

  const toggleSelectMessage = (messageId: string) => {
    setSelectedMessageIds((prev) =>
      prev.includes(messageId) ? prev.filter((id) => id !== messageId) : [...prev, messageId],
    );
  };

  const handleDeleteSelectedMessages = async (scope: 'me' | 'everyone') => {
    if (!selected || selectedMessageIds.length === 0) return;
    const ids = [...selectedMessageIds];
    setSelectedMessageIds([]);
    setSelectionDeleteMenuOpen(false);
    await animateThrowToBinAndDelete(ids, scope, true);
  };

  const handleCopyMessage = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('Copied to clipboard');
    } catch {
      notifyError('Could not copy message');
    }
  };

  const scrollToMessage = (messageId: string) => {
    const el = scrollRef.current?.querySelector<HTMLElement>(`[data-message-id="${messageId}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMessageId(messageId);
    window.setTimeout(() => {
      setHighlightedMessageId((current) => (current === messageId ? null : current));
    }, 1600);
  };

  useEffect(() => {
    if (!filterMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!filterWrapRef.current?.contains(event.target as Node)) {
        setFilterMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    return () => window.removeEventListener('mousedown', handlePointerDown);
  }, [filterMenuOpen]);

  useEffect(() => {
    if (!recording) {
      setRecordingSeconds(0);
      recordingDurationRef.current = 0;
      return;
    }
    const timer = window.setInterval(() => {
      setRecordingSeconds((prev) => {
        const next = prev + 1;
        recordingDurationRef.current = next;
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  const stopTracks = () => {
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
    }
    recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
    recordingStreamRef.current = null;
  };

  useEffect(() => () => {
    stopTracks();
  }, []);

  const startRecording = async () => {
    if (!selected || sending || recording) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      notifyError('Audio recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingStreamRef.current = stream;
      recordingCancelledRef.current = false;
      audioChunksRef.current = [];
      recordingSamplesRef.current = [];
      setLiveWaveform(Array.from({ length: 28 }, () => 0));

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioContextRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        meterTimerRef.current = window.setInterval(() => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) {
            const norm = (data[i] - 128) / 128;
            sum += norm * norm;
          }
          const rms = Math.sqrt(sum / data.length);
          const level = Math.min(1, rms * 3.2);
          const captured = [...recordingSamplesRef.current, level].slice(-1200);
          recordingSamplesRef.current = captured;
          setLiveWaveform(getWaveformBarLevels(captured, 28));
        }, 100);
      }

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        const samples = [...recordingSamplesRef.current];
        const durationSec = recordingDurationRef.current;
        stopTracks();
        const wasCancelled = recordingCancelledRef.current;
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        recordingSamplesRef.current = [];
        setRecording(false);
        setLiveWaveform(Array.from({ length: 28 }, () => 0));
        if (wasCancelled || !chunks.length || !selected) return;
        const mimeType = recorder.mimeType || 'audio/webm';
        const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
        const file = new File(chunks, `voice-message.${ext}`, { type: mimeType });
        void uploadAttachment(file, {
          audio_waveform: getWaveformBarLevels(samples, 36).map((v) => Number(v.toFixed(3))),
          audio_duration: durationSec,
        });
      };

      recorder.start();
      setRecording(true);
    } catch (error) {
      stopTracks();
      notifyError(error instanceof Error ? error.message : 'Microphone access denied');
    }
  };

  const stopAndSendRecording = () => {
    if (!recording || !mediaRecorderRef.current) return;
    recordingCancelledRef.current = false;
    mediaRecorderRef.current.stop();
  };

  const cancelRecording = () => {
    if (!recording || !mediaRecorderRef.current) return;
    recordingCancelledRef.current = true;
    mediaRecorderRef.current.stop();
  };

  const stagePendingFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const next: SelectedMediaItem[] = Array.from(files).map((file, idx) => ({
      id: `${Date.now()}-${idx}-${file.name}`,
      file,
      previewUrl: URL.createObjectURL(file),
      type: detectMediaType(file),
      name: file.name,
      caption: '',
    }));
    setPendingMedia((current) => [...current, ...next]);
  };

  const clearPendingMedia = () => {
    setPendingMedia((current) => {
      current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      return [];
    });
  };

  const removePendingMedia = (id: string) => {
    setPendingMedia((current) => {
      const target = current.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return current.filter((item) => item.id !== id);
    });
  };

  const sendPendingMedia = async () => {
    if (!selected || !pendingMedia.length || sending) return;
    setSending(true);
    try {
      let latestMessages = thread.data ?? selected.messages;
      for (const item of pendingMedia) {
        const uploaded = await uploadFile(item.file);
        const trimmedCaption = item.caption.trim();
        const rawCaption = trimmedCaption || (uploaded.media_type === 'document' ? item.name : '');
        const caption = viewLimit
          ? encodeEphemeralText(rawCaption, viewLimit)
          : rawCaption || undefined;
        const message = await sendMessage(selected.id, {
          text: caption,
          media_url: uploaded.url,
          media_type: uploaded.media_type,
        });
        latestMessages = [...latestMessages, { ...message, is_me: true, sender: 'me' }];
      }
      thread.setData(latestMessages);
      replaceConversation({
        ...selected,
        messages: latestMessages,
      });
      clearPendingMedia();
      playMessageCue('sent');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not send attachment');
    } finally {
      setSending(false);
    }
  };

  const viewerItems = useMemo<MediaViewerItem[]>(() => {
    if (!selected) return [];
    const list = thread.data ?? selected.messages;
    return list
      .filter((msg) => !msg.is_deleted && msg.media_url && (msg.media_type === 'image' || msg.media_type === 'video'))
      .map((msg) => ({
        id: msg.id,
        url: resolveMediaUrl(msg.media_url!),
        type: msg.media_type === 'video' ? 'video' : 'image',
        senderName: (msg.is_me ?? msg.sender === 'me') ? (user?.full_name || 'You') : selected.name,
        timestamp: clockTime(msg.created_at),
        caption: msg.text,
      }));
  }, [selected, thread.data, user?.full_name]);

  const uploadAttachment = async (
    file?: File,
    extras?: { text?: string; audio_waveform?: number[]; audio_duration?: number },
  ) => {
    if (!file || !selected || sending) return;
    setSending(true);
    try {
      const uploaded = await uploadFile(file);
      const caption = extras?.text ?? (uploaded.media_type === 'document' ? uploaded.name : draft.trim() || undefined);
      const message = await sendMessage(selected.id, {
        text: caption,
        media_url: uploaded.url,
        media_type: uploaded.media_type,
        audio_waveform: extras?.audio_waveform,
        audio_duration: extras?.audio_duration,
      });
      const currentMessages = thread.data ?? selected.messages;
      thread.setData([...currentMessages, { ...message, is_me: true, sender: 'me' }]);
      replaceConversation({
        ...selected,
        messages: [...currentMessages, { ...message, is_me: true, sender: 'me' }],
      });
      if (!extras) setDraft('');
      playMessageCue('sent');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not send attachment');
    } finally {
      setSending(false);
    }
  };

  const visiblePeople = people.filter((person) => {
    const term = peopleQuery.trim().toLowerCase();
    return person.id !== user?.id && (!term || `${person.full_name} ${person.username} ${person.bio ?? ''}`.toLowerCase().includes(term));
  });

  const getSidebarBounds = () => {
    const rawDefault = chatRef.current ? parseFloat(getComputedStyle(chatRef.current).getPropertyValue('--chat-sidebar-default')) : NaN;
    const minWidth = Number.isFinite(rawDefault) && rawDefault > 0 ? rawDefault : 320;
    const maxWidth = Math.round(minWidth * 1.5);
    return { minWidth, maxWidth };
  };

  const clampSidebarWidth = (width: number) => {
    const { minWidth, maxWidth } = getSidebarBounds();
    return Math.min(Math.max(width, minWidth), maxWidth);
  };

  const startSidebarResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || window.innerWidth <= 960 || !sidebarRef.current) return;
    event.preventDefault();

    const startX = event.clientX;
    const startWidth = sidebarRef.current.getBoundingClientRect().width;
    setIsResizingSidebar(true);

    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onPointerMove = (moveEvent: PointerEvent) => {
      const nextWidth = clampSidebarWidth(startWidth + (moveEvent.clientX - startX));
      setSidebarWidth(Math.round(nextWidth));
    };

    const stopResize = () => {
      setIsResizingSidebar(false);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', stopResize);
      window.removeEventListener('pointercancel', stopResize);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', stopResize);
    window.addEventListener('pointercancel', stopResize);
  };

  const onSidebarResizerKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const { minWidth, maxWidth } = getSidebarBounds();
    if (event.key === 'Home') {
      setSidebarWidth(minWidth);
      return;
    }
    if (event.key === 'End') {
      setSidebarWidth(maxWidth);
      return;
    }
    const currentWidth = sidebarWidth ?? sidebarRef.current?.getBoundingClientRect().width ?? minWidth;
    const delta = event.key === 'ArrowRight' ? 8 : -8;
    setSidebarWidth(Math.round(clampSidebarWidth(currentWidth + delta)));
  };

  const handleSendAi = async () => {
    const content = aiDraft.trim();
    if (!content || aiSending) return;
    const userMsg = { id: `ai-u-${Date.now()}`, role: 'user' as const, content };
    const nextHistory = [...aiMessages, userMsg];
    setAiMessages(nextHistory);
    setAiDraft('');
    setAiSending(true);
    try {
      const res = await chatWithAi(nextHistory.map((m) => ({ role: m.role, content: m.content })));
      setAiMessages((prev) => [...prev, { id: `ai-a-${Date.now()}`, role: 'assistant', content: res.reply }]);
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'AI could not reply right now');
    } finally {
      setAiSending(false);
    }
  };

  return (
    <>
      <div
        ref={chatRef}
        className={`chat${selected || aiChatOpen ? '' : ' is-mobile-list'}`}
        style={sidebarWidth !== null ? ({ '--chat-sidebar-width': `${sidebarWidth}px` } as CSSProperties) : undefined}
      >
        <aside ref={sidebarRef} className="chat__sidebar">
          <div
            className={`chat__sidebar-resizer${isResizingSidebar ? ' is-dragging' : ''}`}
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize conversations list"
            tabIndex={0}
            onPointerDown={startSidebarResize}
            onKeyDown={onSidebarResizerKeyDown}
            onDoubleClick={() => setSidebarWidth(null)}
          />
          <div className="chat__sidebar-head">
            <div className="chat__title-row">
              <h1 className="chat__title">Messages</h1>
              <button type="button" className="icon-btn" onClick={() => void openNewChat()} title="Start a conversation" aria-label="Start a conversation"><Plus size={17} /></button>
            </div>
            <div className="chat__search-row">
              <label className="chat__search">
                <Search size={15} />
                <input className="input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search conversations" />
              </label>
              <div className="chat__filter-wrap" ref={filterWrapRef}>
                <button
                  type="button"
                  className={`chat__filter-btn${filterMenuOpen ? ' is-open' : ''}`}
                  onClick={() => setFilterMenuOpen((open) => !open)}
                  aria-label="Filter conversations"
                  aria-expanded={filterMenuOpen}
                  title={`Filter: ${filter === 'all' ? 'All' : filter === 'unread' ? 'Unread' : 'Teams'}`}
                >
                  <svg viewBox="0 0 16 13" width="16" height="13" aria-hidden="true">
                    <rect x="0" y="0" width="16" height="2.8" rx="1.4" className={filter === 'all' ? 'is-active' : ''} />
                    <rect x="0" y="5.1" width="16" height="2.8" rx="1.4" className={filter === 'unread' ? 'is-active' : ''} />
                    <rect x="0" y="10.2" width="16" height="2.8" rx="1.4" className={filter === 'teams' ? 'is-active' : ''} />
                  </svg>
                </button>
                {filterMenuOpen && (
                  <div className="chat__filter-menu" role="menu" aria-label="Conversation filter">
                    {([
                      ['all', 'All'],
                      ['unread', 'Unread'],
                      ['teams', 'Teams'],
                    ] as const).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        role="menuitemradio"
                        aria-checked={filter === value}
                        className={`chat__filter-option${filter === value ? ' is-active' : ''}`}
                        onClick={() => {
                          setFilter(value);
                          setFilterMenuOpen(false);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="chat__list">
            {conversationsError && <div className="error-banner" role="alert">{conversationsError}</div>}
            {conversationsLoading ? <LoadingBlock height={220} /> : filtered.length ? filtered.map((conversation) => {
              const lastMessage = conversation.messages.at(-1);
              const timeLabel = lastMessage?.created_at
                ? clockTime(lastMessage.created_at)
                : (conversation.updated_at ? clockTime(conversation.updated_at) : '');
              return (
              <div
                role="button"
                tabIndex={0}
                key={conversation.id}
                className={`list__row${selected?.id === conversation.id ? ' is-active' : ''}`}
                onClick={() => {
                  setAiChatOpen(false);
                  navigate(`/messages/${conversation.id}`);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setAiChatOpen(false);
                    navigate(`/messages/${conversation.id}`);
                  }
                }}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setChatMenu({
                    conversation,
                    x: Math.min(event.clientX, window.innerWidth - 230),
                    y: Math.min(event.clientY, window.innerHeight - 360),
                  });
                }}
              >
                <Avatar name={conversation.name} src={conversation.avatar_url} online={conversation.online} availabilityStatus={conversation.availability_status} showPresence={!conversation.is_team} />
                <span className="list__body">
                  <span className="list__title">
                    <span className="list__title-text">{conversation.name}</span>
                    {conversation.is_team && <Users size={13} />}
                  </span>
                  <span className="list__meta">
                    {(typingUserIds[conversation.id] ?? []).some((id) => id !== user?.id) ? (
                      <TypingIndicator />
                    ) : draftsByChat[conversation.id]?.trim() ? (
                      <>
                        <strong className="list__draft-label">Draft: </strong>
                        {draftsByChat[conversation.id].replace(/\s+/g, ' ').trim()}
                      </>
                    ) : (
                      messagePreviewText(lastMessage, 'No messages yet')
                    )}
                  </span>
                </span>
                <span className="list__aside">
                  {timeLabel && <span className="list__time">{timeLabel}</span>}
                  <span className="list__aside-icons">
                    {pinnedIds.includes(conversation.id) && <Pin size={12} className="list__pin-icon" aria-label="Pinned" />}
                    {conversation.is_muted && <BellOff size={12} className="list__mute-icon" aria-label="Muted" />}
                    <span className="list__aside-slot">
                      {conversation.unread_count > 0 && <span className="nav__badge">{conversation.unread_count}</span>}
                      <button
                        type="button"
                        className={`list__menu-btn${chatMenu?.conversation.id === conversation.id ? ' is-open' : ''}`}
                        aria-label={`Chat options for ${conversation.name}`}
                        aria-haspopup="menu"
                        aria-expanded={chatMenu?.conversation.id === conversation.id}
                        onClick={(event) => {
                          event.stopPropagation();
                          const rect = event.currentTarget.getBoundingClientRect();
                          setChatMenu((current) => (
                            current?.conversation.id === conversation.id
                              ? null
                              : {
                                  conversation,
                                  right: Math.max(8, window.innerWidth - rect.right),
                                  y: Math.min(rect.bottom + 6, window.innerHeight - 360),
                                }
                          ));
                        }}
                        onKeyDown={(event) => event.stopPropagation()}
                      >
                        <ChevronDown size={14} />
                      </button>
                    </span>
                  </span>
                </span>
              </div>
              );
            }) : (
              <EmptyState
                icon={<MessageCircle size={22} />}
                title={query ? 'No matching chats' : filter === 'unread' ? 'All caught up' : filter === 'teams' ? 'No team chats' : 'No messages yet'}
                body={query ? 'Try a different name or keyword.' : filter === 'unread' ? 'You have no unread conversations.' : 'Your conversations will appear here.'}
              />
            )}
          </div>
          <button
            type="button"
            className={`chat__ai-fab${aiChatOpen ? ' is-active' : ''}`}
            onClick={() => setAiChatOpen(true)}
            title="Open chat with Gil"
            aria-label="Open chat with Gil"
          >
            <img src={aiIconSrc} alt="" aria-hidden="true" />
          </button>
        </aside>

        <section className="chat__thread">
          {aiChatOpen ? (
            <>
              <header className="chat__thread-head">
                <div className="chat__thread-pill">
                  <button type="button" className="icon-btn chat__back" onClick={() => setAiChatOpen(false)} aria-label="Back to conversations"><ChevronLeft size={17} /></button>
                  <div className="chat__thread-profile-trigger" style={{ cursor: 'default' }}>
                    <img src={aiIconSrc} alt="Gil" style={{ width: 34, height: 34, objectFit: 'contain', flexShrink: 0 }} />
                    <div className="chat__thread-titles">
                      <div className="chat__thread-name">Gil</div>
                      <div className="chat__thread-sub" style={{ color: 'var(--primary)' }}>Staff AI Researcher</div>
                    </div>
                  </div>
                </div>
              </header>
              <div className="chat__scroll" style={aiMessages.length === 0 ? { display: 'flex', alignItems: 'center', justifyContent: 'center' } : undefined}>
                {aiMessages.length === 0 ? (
                  <div className="ai-chat__welcome" style={{ paddingTop: 64, paddingBottom: 80 }}>
                    <img src={aiIconSrc} alt="" aria-hidden="true" style={{ width: 68, height: 68, objectFit: 'contain' }} />
                    <h2>Hi, I’m Gil</h2>
                    <p>Ask me a question or share a file to get started.</p>
                  </div>
                ) : (
                  <div className="chat__day-group" style={{ paddingTop: 12 }}>
                    {aiMessages.map((msg) => {
                      const isMe = msg.role === 'user';
                      return (
                        <div key={msg.id} className={`bubble-row${isMe ? ' is-me' : ''}`}>
                          <article className={`bubble-clean${isMe ? ' is-me' : ' bubble-clean--ai'}`}>
                            {!isMe && <span className="bubble-clean__indicator" aria-hidden="true" />}
                            <div className="bubble-clean__body">
                              {isMe ? (
                                <span className="bubble-clean__text" style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</span>
                              ) : (
                                <MarkdownText content={msg.content} />
                              )}
                            </div>
                            {isMe && <span className="bubble-clean__indicator" aria-hidden="true" />}
                          </article>
                        </div>
                      );
                    })}
                    {aiSending && (
                      <div className="bubble-row">
                        <article className="bubble-clean">
                          <span className="bubble-clean__indicator" aria-hidden="true" />
                          <div className="bubble-clean__body">
                            <TypingIndicator />
                          </div>
                        </article>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <form
                className="composer"
                onSubmit={(event) => {
                  event.preventDefault();
                  void handleSendAi();
                }}
              >
                <div className="composer__row">
                  <button
                    type="button"
                    className="composer__action"
                    title="Attach file"
                    aria-label="Attach file"
                    onClick={() => notify('Text prompts are ready; file attachments for AI are coming soon')}
                  >
                    <Paperclip size={18} />
                  </button>
                  <div className="composer__box">
                    <textarea
                      className="composer__input"
                      rows={1}
                      value={aiDraft}
                      disabled={aiSending}
                      aria-label="Write a message"
                      placeholder="Write a message..."
                      onChange={(event) => setAiDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.shiftKey) {
                          event.preventDefault();
                          void handleSendAi();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="composer__emoji-btn"
                      aria-label="Add emoji"
                      title="Emoji"
                      onClick={() => setAiDraft((prev) => `${prev}😊`)}
                    >
                      <Smile size={18} />
                    </button>
                  </div>
                  <button
                    type={aiDraft.trim() ? 'submit' : 'button'}
                    className="composer__send"
                    disabled={aiSending}
                    aria-label={aiDraft.trim() ? 'Send message' : 'Record voice message'}
                    title={aiDraft.trim() ? 'Send' : 'Voice message'}
                    onClick={!aiDraft.trim() ? () => notify('Type a message to chat with Gil') : undefined}
                  >
                    {aiDraft.trim() ? <Send size={17} /> : <Mic size={18} />}
                  </button>
                </div>
              </form>
            </>
          ) : selected ? (
            <>
              <header className="chat__thread-head">
                <div className="chat__thread-pill">
                  <button type="button" className="icon-btn chat__back" onClick={() => navigate('/messages')} aria-label="Back to conversations"><ChevronLeft size={17} /></button>
                  <button
                    type="button"
                    className="chat__thread-profile-trigger"
                    onClick={() => setInfoConversation(selected)}
                    aria-label={selected.is_team ? 'Open team info' : 'Open contact info'}
                  >
                    <Avatar name={selected.name} src={selected.avatar_url} online={selected.online} availabilityStatus={selected.availability_status} showPresence={!selected.is_team} />
                    <div className="chat__thread-titles">
                      <div className="chat__thread-name">{selected.name}</div>
                      <div className="chat__thread-sub">
                        {(typingUserIds[selected.id] ?? []).some((id) => id !== user?.id)
                          ? <TypingIndicator />
                          : (selected.is_team
                              ? `${selected.members.length} members`
                              : selected.online && (selected.availability_status || '').trim().toLowerCase() !== 'appear offline'
                                ? (['do not disturb', 'away', 'busy'].includes((selected.availability_status || '').trim().toLowerCase())
                                    ? selected.availability_status
                                    : 'Online')
                                : selected.profile_role || 'Conversation')}
                      </div>
                    </div>
                  </button>
                  <div className="chat__head-btns">
                    {selectedMessageIds.length > 0 || trashBinPhase !== 'hidden' ? (
                      <>
                        {selectedMessageIds.length > 0 && (
                          <button
                            type="button"
                            className="chat__head-btn"
                            title="Cancel selection"
                            aria-label="Cancel selection"
                            onClick={() => {
                              setSelectedMessageIds([]);
                              setSelectionDeleteMenuOpen(false);
                            }}
                          >
                            <X size={17} />
                          </button>
                        )}
                        <div className="chat__delete-wrap" onClick={(e) => e.stopPropagation()}>
                          <button
                            ref={headerDeleteBtnRef}
                            type="button"
                            className={`chat__head-btn chat__head-btn--danger${trashBinPhase === 'open' ? ' is-bin-open' : ''}${trashBinPhase === 'catch' ? ' is-bin-catch' : ''}`}
                            title={`Delete ${selectedMessageIds.length} selected`}
                            aria-label={`Delete ${selectedMessageIds.length} selected`}
                            onClick={() => {
                              if (selectedMessageIds.length > 0) {
                                setSelectionDeleteMenuOpen((open) => !open);
                              }
                            }}
                          >
                            <svg className="chat__head-trash-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <g className="chat__head-trash-lid">
                                <path d="M3 6h18" />
                                <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                              </g>
                              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                              <path d="M10 11v6" />
                              <path d="M14 11v6" />
                            </svg>
                            {selectedMessageIds.length > 0 && (
                              <span className="chat__selection-badge">
                                {selectedMessageIds.length > 99 ? '99+' : selectedMessageIds.length}
                              </span>
                            )}
                          </button>
                          {selectionDeleteMenuOpen && (
                            <div className="chat__delete-popover" role="menu">
                              <div className="chat__delete-popover__label">
                                Delete {selectedMessageIds.length} {selectedMessageIds.length === 1 ? 'message' : 'messages'}
                              </div>
                              {selectedMessageIds.every((id) => {
                                const m = (thread.data ?? selected.messages).find((entry) => entry.id === id);
                                return m ? (m.is_me ?? m.sender === 'me') : false;
                              }) && (
                                <button
                                  type="button"
                                  className="chat__delete-popover__item is-danger"
                                  onClick={() => void handleDeleteSelectedMessages('everyone')}
                                >
                                  Delete for everyone
                                </button>
                              )}
                              <button
                                type="button"
                                className="chat__delete-popover__item"
                                onClick={() => void handleDeleteSelectedMessages('me')}
                              >
                                Delete for me
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                    {selected.conversation_type !== 'saved' && selected.conversation_type !== 'channel' && (
                      <>
                    <button
                      type="button"
                      className="chat__head-btn chat__head-btn--call"
                      title="Voice call"
                      aria-label="Voice call"
                      onClick={() => startCall({
                        type: 'voice',
                        callerName: selected.name,
                        callerHandle: selected.username ? `@${selected.username}` : undefined,
                        callerAvatarUrl: selected.avatar_url || undefined,
                        conversationId: selected.id,
                        teamName: selected.is_team ? selected.name : undefined,
                        teamUsername: selected.is_team && selected.username ? `@${selected.username}` : undefined,
                        teamAvatarUrl: selected.is_team ? selected.avatar_url || undefined : undefined,
                      })}
                    >
                      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path className="call-wave call-wave--1" d="M14.5 5.5a4 4 0 0 1 4 4" />
                        <path className="call-wave call-wave--2" d="M14.5 2a7.5 7.5 0 0 1 7.5 7.5" />
                        <path d="M22 16.92v2.4a1.8 1.8 0 0 1-1.96 1.8 17.8 17.8 0 0 1-7.77-2.76 17.5 17.5 0 0 1-5.4-5.4A17.8 17.8 0 0 1 4.1 5.16 1.8 1.8 0 0 1 5.9 3.2h2.4a1.8 1.8 0 0 1 1.8 1.55c.11.86.32 1.7.62 2.5a1.8 1.8 0 0 1-.4 1.9l-1.02 1.02a14.4 14.4 0 0 0 5.4 5.4l1.02-1.02a1.8 1.8 0 0 1 1.9-.4c.8.3 1.64.51 2.5.62A1.8 1.8 0 0 1 22 16.92Z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className="chat__head-btn chat__head-btn--video"
                      title="Video call"
                      aria-label="Video call"
                      onClick={() => startCall({
                        type: 'video',
                        callerName: selected.name,
                        callerHandle: selected.username ? `@${selected.username}` : undefined,
                        callerAvatarUrl: selected.avatar_url || undefined,
                        conversationId: selected.id,
                        teamName: selected.is_team ? selected.name : undefined,
                        teamUsername: selected.is_team && selected.username ? `@${selected.username}` : undefined,
                        teamAvatarUrl: selected.is_team ? selected.avatar_url || undefined : undefined,
                      })}
                    >
                      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect x="2.5" y="6" width="13.5" height="12" rx="3" />
                        <circle className="video-lens" cx="9.25" cy="12" r="2.25" />
                        <path d="m16 10.2 4.3-2.5a1.1 1.1 0 0 1 1.7.95v6.7a1.1 1.1 0 0 1-1.7.95L16 13.8Z" />
                      </svg>
                    </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="chat__head-btn chat__head-btn--more"
                      title={selected.is_blocked ? 'Blocked' : 'Secure chat'}
                      aria-label="Conversation options"
                    >
                      <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                        <circle className="more-dot more-dot--1" cx="12" cy="5.5" r="1.75" />
                        <circle className="more-dot more-dot--2" cx="12" cy="12" r="1.75" />
                        <circle className="more-dot more-dot--3" cx="12" cy="18.5" r="1.75" />
                      </svg>
                    </button>
                      </>
                    )}
                  </div>
                </div>
              </header>
              <div className="chat__scroll" ref={scrollRef}>
                {thread.error && <div className="error-banner" role="alert">{thread.error}</div>}
                {thread.isLoading ? <LoadingBlock height={160} /> : (() => {
                  const list = (thread.data ?? selected.messages).filter((m) => !m.is_deleted);
                  if (!list.length) {
                    const firstName = selected.is_team ? selected.name : selected.name.split(' ')[0];
                    return (
                      <div className="chat__thread-empty">
                        <span className="chat__thread-empty-icon" aria-hidden="true">
                          <Sparkles size={22} />
                        </span>
                        <h3 className="chat__thread-empty-title">Say hello to {firstName}</h3>
                        <p className="chat__thread-empty-copy">Start the conversation with a quick message below.</p>
                      </div>
                    );
                  }
                  const firstDate = list[0]?.created_at ?? selected.updated_at;
                  const pinnedMessage = [...list].reverse().find((m) => m.is_pinned && !m.is_deleted);
                  const availableDateKeys = new Set(list.map((m) => dateKeyFor(m.created_at)));
                  const jumpToDate = (targetKey: string) => {
                    const match = list.find((m) => dateKeyFor(m.created_at) >= targetKey) ?? list[list.length - 1];
                    if (match) scrollToMessage(match.id);
                  };
                  return (
                    <>
                      {pinnedMessage && (
                        <div className="chat__pin-banner">
                          <Pin size={14} className="chat__pin-icon" />
                          <button
                            type="button"
                            className="chat__pin-body"
                            onClick={() => scrollToMessage(pinnedMessage.id)}
                          >
                            <strong>Pinned message</strong>
                            <span>{truncate(formatReplyPreviewText(pinnedMessage.text, pinnedMessage.media_type, pinnedMessage.media_url), 72)}</span>
                          </button>
                          <button
                            type="button"
                            className="chat__pin-close"
                            onClick={() => void handleTogglePin(pinnedMessage)}
                            aria-label="Unpin message"
                            title="Unpin"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      )}
                      <ConversationIntroCard conversation={selected} startedAt={firstDate} />
                      {(() => {
                        type WebFeedItem =
                          | { type: 'single'; message: Message; createdAt: string }
                          | { type: 'media_group'; id: string; messages: Message[]; mine: boolean; createdAt: string };
                        const feedItems: WebFeedItem[] = [];
                        const allowGrouping = selectedMessageIds.length === 0;
                        let i = 0;
                        while (i < list.length) {
                          const msg = list[i];
                          if (allowGrouping && isGroupableMediaMessage(msg)) {
                            const group: Message[] = [msg];
                            const msgSenderKey = (msg.is_me ?? msg.sender === 'me') ? '__me__' : (msg.sender_username || msg.sender || '__them__');
                            let j = i + 1;
                            while (j < list.length) {
                              const nextMsg = list[j];
                              const nextSenderKey = (nextMsg.is_me ?? nextMsg.sender === 'me') ? '__me__' : (nextMsg.sender_username || nextMsg.sender || '__them__');
                              if (
                                isGroupableMediaMessage(nextMsg) &&
                                nextSenderKey === msgSenderKey &&
                                Math.abs(new Date(nextMsg.created_at).getTime() - new Date(msg.created_at).getTime()) <= 120000
                              ) {
                                group.push(nextMsg);
                                j += 1;
                              } else {
                                break;
                              }
                            }
                            if (group.length > 1) {
                              feedItems.push({
                                type: 'media_group',
                                id: `group_${group.map((m) => m.id).join('_')}`,
                                messages: group,
                                mine: msg.is_me ?? msg.sender === 'me',
                                createdAt: group[group.length - 1].created_at,
                              });
                              i = j;
                              continue;
                            }
                          }
                          feedItems.push({ type: 'single', message: msg, createdAt: msg.created_at });
                          i += 1;
                        }

                        return feedItems.map((item, index) => {
                          const itemDateKey = dateKeyFor(item.createdAt);
                          const prevDateKey = index > 0 ? dateKeyFor(feedItems[index - 1].createdAt) : null;
                          const showDateChip = index > 0 && itemDateKey !== prevDateKey;

                          if (item.type === 'media_group') {
                            return (
                              <div key={item.id} className="chat__day-group">
                                {showDateChip && (
                                  <ChatDateJump
                                    dateKey={itemDateKey}
                                    label={dateLabelFor(itemDateKey)}
                                    availableDateKeys={availableDateKeys}
                                    onSelectDate={jumpToDate}
                                  />
                                )}
                                <MediaGroupBubble
                                  messages={item.messages}
                                  mine={item.mine}
                                  isTeam={Boolean(selected.is_team)}
                                  mediaPolicy={mediaPolicy}
                                  onOpenMedia={(messageId) => {
                                    const idx = viewerItems.findIndex((v) => v.id === messageId);
                                    if (idx >= 0) setViewerIndex(idx);
                                  }}
                                />
                              </div>
                            );
                          }

                          const message = item.message;
                          return (
                            <div key={message.id} className="chat__day-group">
                              {showDateChip && (
                                <ChatDateJump
                                  dateKey={itemDateKey}
                                  label={dateLabelFor(itemDateKey)}
                                  availableDateKeys={availableDateKeys}
                                  onSelectDate={jumpToDate}
                                />
                              )}
                              <MessageBubble
                                message={message}
                                conversation={selected}
                                mediaPolicy={mediaPolicy}
                                replySenderLabel={
                                  (message.reply_target_snapshot?.text || message.reply_target_snapshot?.mediaUrl)
                                    ? resolveReplySenderLabel(message, selected, user, list)
                                    : undefined
                                }
                                highlighted={highlightedMessageId === message.id}
                                isSelecting={selectedMessageIds.length > 0}
                                isSelected={selectedMessageIds.includes(message.id)}
                                menuKind={openMessageMenu?.id === message.id ? openMessageMenu.kind : null}
                                onToggleMenu={(kind) =>
                                  setOpenMessageMenu((prev) =>
                                    prev?.id === message.id && prev.kind === kind ? null : { id: message.id, kind },
                                  )
                                }
                                onCloseMenu={() => setOpenMessageMenu(null)}
                                onToggleSelect={() => toggleSelectMessage(message.id)}
                                onOpenMedia={(messageId) => {
                                  const idx = viewerItems.findIndex((v) => v.id === messageId);
                                  if (idx >= 0) setViewerIndex(idx);
                                }}
                                onReply={(msg) => {
                                  setEditingMessage(null);
                                  setReplyingTo(msg);
                                  requestAnimationFrame(() => inputRef.current?.focus());
                                }}
                                onEdit={(msg) => {
                                  setReplyingTo(null);
                                  setEditingMessage(msg);
                                  setDraft(msg.text || '');
                                  requestAnimationFrame(() => inputRef.current?.focus());
                                }}
                                onPin={(msg) => void handleTogglePin(msg)}
                                onReact={(msg, emoji) => void handleToggleReaction(msg, emoji)}
                                onCopy={(text) => void handleCopyMessage(text)}
                                onDelete={(msg) => toggleSelectMessage(msg.id)}
                                onJumpToMessage={scrollToMessage}
                                isThrowing={throwingIds.includes(message.id)}
                              />
                            </div>
                          );
                        });
                      })()}
                    </>
                  );
                })()}
              </div>
              {flyingBubbles.length > 0 && (
                <div className="chat-flying-layer" aria-hidden="true">
                  {flyingBubbles.map((ghost, idx) => (
                    <div
                      key={ghost.id}
                      className={`chat-flying-bubble${ghost.mine ? ' is-me' : ''}`}
                      style={
                        {
                          left: ghost.left,
                          top: ghost.top,
                          width: ghost.width,
                          minHeight: ghost.height,
                          '--throw-x': `${ghost.dx}px`,
                          '--throw-y': `${ghost.dy}px`,
                          animationDelay: `${Math.min(idx * 35, 140)}ms`,
                        } as CSSProperties
                      }
                    >
                      <span className="chat-flying-bubble__text">{ghost.label}</span>
                    </div>
                  ))}
                </div>
              )}
              {selected.is_blocked ? (
                <div className="composer"><div className="composer__box">This conversation is blocked.</div></div>
              ) : (
                <form className="composer" onSubmit={(event) => void submitMessage(event)}>
                  {(replyingTo || editingMessage) && (
                    <div className="composer__context-bar">
                      {replyingTo && (
                        <Avatar
                          name={(replyingTo.is_me ?? replyingTo.sender === 'me') ? (user?.full_name || 'You') : selected.name}
                          src={(replyingTo.is_me ?? replyingTo.sender === 'me') ? user?.avatar_url : selected.avatar_url}
                          size="sm"
                        />
                      )}
                      <div className="composer__context-info">
                        <strong>
                          {editingMessage
                            ? 'Editing message'
                            : `Replying to ${(replyingTo?.is_me ?? replyingTo?.sender === 'me') ? 'You' : (selected.is_team ? (formatReplyHandle(replyingTo?.sender_username) || selected.name) : (formatReplyHandle(selected.username) || selected.name))}`}
                        </strong>
                        <span>
                          {truncate(
                            formatReplyPreviewText((editingMessage ?? replyingTo)?.text, (editingMessage ?? replyingTo)?.media_type, (editingMessage ?? replyingTo)?.media_url),
                            80,
                          )}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="composer__context-close"
                        onClick={() => {
                          setReplyingTo(null);
                          if (editingMessage) {
                            setEditingMessage(null);
                            setDraft('');
                          }
                        }}
                        aria-label="Cancel"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  )}
                  <div className="composer__row">
                  <label className="composer__action" title="Attach file" aria-label="Attach file">
                    <Paperclip size={18} />
                    <input
                      type="file"
                      multiple
                      hidden
                      disabled={sending || recording || thread.isLoading}
                      onChange={(event) => {
                        stagePendingFiles(event.target.files);
                        event.currentTarget.value = '';
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className={`composer__action composer__view-limit${viewLimit ? ' is-active' : ''}`}
                    title={
                      viewLimit === 1
                        ? 'View Once (1×) active — click for View Twice (2×)'
                        : viewLimit === 2
                          ? 'View Twice (2×) active — click to turn off'
                          : 'Enable View Once (1×) or View Twice (2×)'
                    }
                    aria-label="Toggle View Once or View Twice"
                    onClick={() =>
                      setViewLimit((prev) => (prev === null ? 1 : prev === 1 ? 2 : null))
                    }
                  >
                    <span className="view-limit-badge">{viewLimit ? `${viewLimit}×` : '1×'}</span>
                  </button>
                  <div className="composer__box">
                    {recording ? (
                      <div className="composer__recording" aria-label={`Recording audio, ${formatAudioTime(recordingSeconds)}`}>
                        <span className="composer__rec-dot" />
                        <span className="composer__rec-time">{formatAudioTime(recordingSeconds)}</span>
                        <div className="composer__rec-waveform" aria-hidden="true">
                          {liveWaveform.map((level, index) => (
                            <span
                              key={index}
                              className="composer__rec-bar"
                              style={{ height: `${3 + level * 23}px` }}
                            />
                          ))}
                        </div>
                        <span className="composer__rec-label">REC</span>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={cancelRecording}>Cancel</button>
                      </div>
                    ) : (
                      <ExpandingMessageInput
                        ref={inputRef}
                        value={draft}
                        sendWithEnter={systemPrefs.sendWithEnter ?? true}
                        onChange={(nextVal) => {
                          setDraft(nextVal);
                          updateTypingState(Boolean(nextVal.trim()));
                          if (!editingMessage && selected) {
                            setDraftsByChat(saveWebChatDraft(selected.id, nextVal));
                          }
                        }}
                        rightAccessory={
                          <div className="composer__emoji-wrap" ref={emojiWrapRef}>
                            {emojiOpen && (
                              <div className="composer__emoji-popover" role="dialog" aria-label="Emoji picker">
                                {QUICK_EMOJIS.map((emoji) => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    className="composer__emoji-option"
                                    onClick={() => insertEmoji(emoji)}
                                  >
                                    {emoji}
                                  </button>
                                ))}
                              </div>
                            )}
                            <button
                              type="button"
                              className={`composer__emoji-btn${emojiOpen ? ' is-active' : ''}`}
                              onClick={() => setEmojiOpen((open) => !open)}
                              aria-label="Insert emoji"
                              title="Insert emoji"
                            >
                              <Smile size={19} />
                            </button>
                          </div>
                        }
                      />
                    )}
                  </div>
                  {recording ? (
                    <button className="composer__send is-recording" type="button" onClick={stopAndSendRecording} aria-label="Send voice message" title="Send voice message">
                      <Send size={17} />
                    </button>
                  ) : draft.trim() ? (
                    <button className={`composer__send${sending ? ' is-loading' : ''}`} type="submit" disabled={sending || thread.isLoading} aria-label="Send message">
                      {sending ? <Loader2 size={17} className="btn-spin" /> : <Send size={17} />}
                    </button>
                  ) : (
                    <button className="composer__send composer__mic" type="button" disabled={sending || thread.isLoading} onClick={() => void startRecording()} aria-label="Record voice message" title="Record voice message">
                      <Mic size={18} />
                    </button>
                  )}
                  </div>
                </form>
              )}
            </>
          ) : (
            <div className="chat__empty">
              <EmptyState icon={<MessageCircle size={22} />} title="Your conversations" body="Choose a conversation or start a new one to catch up with your team." />
            </div>
          )}
        </section>

        {statusDockItems.length > 0 && (
          <aside className="chat__status-dock" aria-label="Recent statuses">
            {statusDockItems.map((story) => (
              <button
                key={story.id}
                type="button"
                className={`chat__status-ring${story.viewed ? ' is-viewed' : ''}`}
                onClick={() => openStatusForStory(story)}
                title={`${story.user_name} · View status`}
                aria-label={`View ${story.user_name}'s status`}
              >
                <Avatar name={story.user_name} src={story.user_avatar} size="sm" />
              </button>
            ))}
          </aside>
        )}

        <MediaPreviewModal
          open={pendingMedia.length > 0}
          items={pendingMedia}
          sending={sending}
          contained
          onClose={clearPendingMedia}
          onRemove={removePendingMedia}
          onCaptionChange={(id, caption) => {
            setPendingMedia((current) => current.map((item) => (item.id === id ? { ...item, caption } : item)));
          }}
          onAddMore={stagePendingFiles}
          onSend={() => void sendPendingMedia()}
        />

        <MediaViewerModal
          open={viewerIndex !== null}
          items={viewerItems}
          initialIndex={viewerIndex ?? 0}
          contained
          onClose={() => setViewerIndex(null)}
        />

        <UserProfileModal
          open={Boolean(infoConversation && !infoConversation.is_team)}
          conversation={infoConversation}
          onClose={() => setInfoConversation(null)}
          onStartCall={(type) => {
            if (!infoConversation) return;
            startCall({
              type,
              callerName: infoConversation.name,
              callerHandle: infoConversation.username ? `@${infoConversation.username}` : undefined,
              callerAvatarUrl: infoConversation.avatar_url || undefined,
              conversationId: infoConversation.id,
            });
          }}
        />

        <GroupProfileModal
          open={Boolean(infoConversation && infoConversation.is_team && infoConversation.conversation_type !== 'channel')}
          conversation={infoConversation}
          onClose={() => setInfoConversation(null)}
          onRefresh={refreshConversations}
        />

        <ChannelInfoModal
          open={Boolean(infoConversation && infoConversation.conversation_type === 'channel')}
          conversation={infoConversation}
          onClose={() => setInfoConversation(null)}
          onRefresh={refreshConversations}
          onLeft={() => setActiveConversation(undefined)}
        />
      </div>

      {chatMenu && (
        <div
          ref={chatMenuRef}
          className="chat-context-menu"
          role="menu"
          style={chatMenu.right !== undefined ? { right: chatMenu.right, top: chatMenu.y } : { left: chatMenu.x, top: chatMenu.y }}
        >
          {selected?.id === chatMenu.conversation.id && (
            <button
              type="button"
              role="menuitem"
              className="chat-context-menu__item"
              onClick={() => {
                setChatMenu(null);
                navigate('/messages');
              }}
            >
              <X size={15} />
              <span>Close Chat</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="chat-context-menu__item"
            onClick={() => void handleToggleUnread(chatMenu.conversation)}
          >
            <MessageCircle size={15} />
            <span>{chatMenu.conversation.unread_count > 0 ? 'Mark as read' : 'Mark as unread'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="chat-context-menu__item"
            onClick={() => {
              togglePinChat(chatMenu.conversation.id);
              setChatMenu(null);
            }}
          >
            <Pin size={15} />
            <span>{pinnedIds.includes(chatMenu.conversation.id) ? 'Unpin' : 'Pin'}</span>
          </button>
          {!chatMenu.conversation.is_team && (
            <button
              type="button"
              role="menuitem"
              className="chat-context-menu__item"
              onClick={() => void handleToggleBlockChat(chatMenu.conversation)}
            >
              <Ban size={15} />
              <span>{chatMenu.conversation.is_blocked ? `Unblock ${chatMenu.conversation.name.split(' ')[0]}` : `Block ${chatMenu.conversation.name.split(' ')[0]}`}</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="chat-context-menu__item"
            onClick={() => void handleToggleMuteChat(chatMenu.conversation)}
          >
            {chatMenu.conversation.is_muted ? <Bell size={15} /> : <BellOff size={15} />}
            <span>{chatMenu.conversation.is_muted ? 'Unmute' : 'Mute'}</span>
          </button>
          <div className="chat-context-menu__sep" role="separator" />
          <button
            type="button"
            role="menuitem"
            className="chat-context-menu__item"
            onClick={() => {
              setInfoConversation(chatMenu.conversation);
              setChatMenu(null);
            }}
          >
            <Info size={15} />
            <span>{chatMenu.conversation.is_team ? 'Team info' : 'Contact info'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="chat-context-menu__item"
            onClick={() => void handleExportChat(chatMenu.conversation)}
          >
            <Download size={15} />
            <span>Export chat</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="chat-context-menu__item"
            onClick={() => void handleClearChat(chatMenu.conversation)}
          >
            <XCircle size={15} />
            <span>Clear chat</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="chat-context-menu__item is-danger"
            onClick={() => void handleDeleteChat(chatMenu.conversation)}
          >
            <Trash2 size={15} />
            <span>Delete chat</span>
          </button>
        </div>
      )}

      <Modal
        open={Boolean(deletingMessage)}
        title="Delete message"
        subtitle="Choose how you want to delete this message."
        onClose={() => setDeletingMessage(null)}
      >
        <div className="delete-choice-actions">
          {(deletingMessage?.is_me ?? deletingMessage?.sender === 'me') && (
            <button
              type="button"
              className="delete-choice-btn is-danger"
              onClick={() => void handleDeleteMessage('everyone')}
            >
              <Trash2 size={16} />
              <span>Delete for everyone</span>
            </button>
          )}
          <button
            type="button"
            className="delete-choice-btn"
            onClick={() => void handleDeleteMessage('me')}
          >
            <Trash2 size={16} />
            <span>Delete for me</span>
          </button>
          <button
            type="button"
            className="delete-choice-btn"
            onClick={() => setDeletingMessage(null)}
          >
            <X size={16} />
            <span>Cancel</span>
          </button>
        </div>
      </Modal>

      <StartConversationDrawer
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        people={visiblePeople}
        peopleLoading={peopleLoading}
        peopleError={peopleError}
        peopleQuery={peopleQuery}
        onPeopleQueryChange={setPeopleQuery}
        creating={creating}
        onCallPerson={(person) => {
          setNewChatOpen(false);
          startCall({
            type: 'voice',
            callerName: person.full_name,
            callerHandle: person.username ? `@${person.username}` : undefined,
            callerAvatarUrl: person.avatar_url || undefined,
          });
        }}
        onSelectPerson={(person) => void startConversation(person)}
      />

      <StoryViewerModal
        open={activeViewerGroup !== null}
        groups={activeViewerGroup ? [activeViewerGroup] : []}
        initialGroupIndex={0}
        initialStoryIndex={viewerTarget?.storyIndex ?? 0}
        currentUserId={user?.id}
        onClose={() => setViewerTarget(null)}
        onStoryViewed={(story) => {
          void markStoryViewed(story.id)
            .then(() => updateStoryInQuery({ ...story, viewed: true, views_count: story.views_count + 1 }))
            .catch(() => undefined);
        }}
        onToggleLike={async (story) => {
          try {
            const res = await toggleStoryLike(story.id);
            updateStoryInQuery({
              ...story,
              is_liked: res.is_liked,
              likes_count: res.likes_count,
              likers: res.likers,
            });
          } catch (error) {
            notifyError(error instanceof Error ? error.message : 'Could not update like');
          }
        }}
        onSendComment={async (story, body) => {
          try {
            const nextComment = await commentOnStory(story.id, body);
            updateStoryInQuery({ ...story, comments: [...story.comments, nextComment] });
          } catch (error) {
            notifyError(error instanceof Error ? error.message : 'Could not send your reply');
          }
        }}
        onDeleteStory={async (story) => {
          try {
            await deleteStory(story.id);
            const remaining = (storiesQuery.data ?? []).filter((item) => item.id !== story.id);
            storiesQuery.setData(remaining);
            if (!remaining.some((item) => item.user_id === story.user_id)) {
              setViewerTarget(null);
            }
            notify('Status deleted');
          } catch (error) {
            notifyError(error instanceof Error ? error.message : 'Could not delete status');
          }
        }}
      />
      {/* Offline Mode floating badge disabled on web (mobile-only sender)
      <OfflineModeFloatingBadge
        visible={offlineMode}
        quota={offlineQuota}
        onGoOnline={() => {
          setOfflineMode(false);
          setOfflineSendMode(false);
          notify('Switched back to Online Mode');
        }}
      />
      */}
    </>
  );
}

function ConversationIntroCard({ conversation, startedAt }: { conversation: Conversation; startedAt?: string }) {
  const firstName = conversation.is_team ? conversation.name : conversation.name.split(' ')[0];
  const dateObj = startedAt ? new Date(startedAt) : new Date();
  const dateText = Number.isNaN(dateObj.getTime())
    ? ''
    : dateObj.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div className="chat__intro-wrap">
      <div className="chat__intro-card">
        <div className="chat__intro-content">
          <Avatar name={conversation.name} src={conversation.avatar_url} size="lg" />
          <h3 className="chat__intro-name">{conversation.name}</h3>
          <p className="chat__intro-sub">This is the beginning of your conversation with {firstName}</p>
          {dateText && (
            <span className="chat__intro-date">
              <CalendarDays size={13} />
              <span>{dateText}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function formatReplyPreviewText(text?: string | null, mediaType?: string | null, mediaUrl?: string | null): string {
  const clean = text?.trim() || '';
  const lower = clean.toLowerCase();
  const type = (mediaType || '').toLowerCase();
  const isVideo =
    type === 'video' ||
    (Boolean(mediaUrl) && /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(mediaUrl!));
  if (isVideo) return 'Video';
  if (
    !clean ||
    lower === `${type} attachment` ||
    lower === 'image attachment' ||
    lower === 'video attachment' ||
    clean === '📷 Photo' ||
    clean === '🎥 Video'
  ) {
    if (type === 'image' || clean === '📷 Photo') return 'Photo';
    if (type === 'video' || clean === '🎥 Video') return 'Video';
    if (type === 'audio') return 'Voice message';
    if (type === 'document') return 'Document';
    return clean || 'Attachment';
  }
  return clean;
}

function formatReplyHandle(username?: string | null): string | undefined {
  const trimmed = username?.trim();
  if (!trimmed) return undefined;
  return `@${trimmed.replace(/^@/, '')}`;
}

function resolveReplySenderLabel(
  message: Message,
  conversation: Conversation,
  currentUser: { full_name?: string | null; username?: string | null } | null | undefined,
  threadMessages: Message[],
): string | undefined {
  const snapshot = message.reply_target_snapshot;
  const rawName = snapshot?.senderName ? String(snapshot.senderName).trim() : '';
  const targetId = (snapshot?.id ? String(snapshot.id) : '') || message.reply_to_id || '';
  const targetMessage = targetId ? threadMessages.find((item) => item.id === targetId) : undefined;

  const myName = currentUser?.full_name?.trim().toLowerCase() || '';
  const myHandle = currentUser?.username ? currentUser.username.replace(/^@/, '').toLowerCase() : '';

  const isMine =
    Boolean(targetMessage && (targetMessage.is_me ?? targetMessage.sender === 'me')) ||
    snapshot?.sender === 'me' ||
    rawName.toLowerCase() === 'you' ||
    (Boolean(myName) && rawName.toLowerCase() === myName) ||
    (Boolean(myHandle) && rawName.replace(/^@/, '').toLowerCase() === myHandle);

  if (isMine) return 'You';

  if (conversation.is_team) {
    return formatReplyHandle(targetMessage?.sender_username) || rawName || undefined;
  }

  return formatReplyHandle(conversation.username) || rawName || conversation.name;
}

function MessageBubble({
  message,
  conversation,
  mediaPolicy,
  replySenderLabel,
  highlighted = false,
  isSelecting = false,
  isSelected = false,
  menuKind = null,
  onToggleMenu,
  onCloseMenu,
  onToggleSelect,
  onOpenMedia,
  onReply,
  onEdit,
  onPin,
  onReact,
  onCopy,
  onDelete,
  onJumpToMessage,
  isThrowing = false,
}: {
  message: Message;
  conversation: Conversation;
  mediaPolicy: WebMediaLoadingPolicy;
  replySenderLabel?: string;
  highlighted?: boolean;
  isSelecting?: boolean;
  isSelected?: boolean;
  menuKind?: 'menu' | 'emoji' | null;
  onToggleMenu: (kind: 'menu' | 'emoji') => void;
  onCloseMenu: () => void;
  onToggleSelect: () => void;
  onOpenMedia: (messageId: string) => void;
  onReply: (message: Message) => void;
  onEdit: (message: Message) => void;
  onPin: (message: Message) => void;
  onReact: (message: Message, emoji: string) => void;
  onCopy: (text: string) => void;
  onDelete: (message: Message) => void;
  onJumpToMessage: (messageId: string) => void;
  isThrowing?: boolean;
}) {
  const mine = message.is_me ?? message.sender === 'me';
  const { systemPrefs } = useTheme();
  const parsedEphemeral = parseEphemeralText(message.text);
  const resolvedMedia = message.media_url ? resolveMediaUrl(message.media_url) : '';
  const isDoc = message.media_type === 'document';
  const isAudio = message.media_type === 'audio';
  const isCall = message.media_type === 'voice_call' || message.media_type === 'video_call' || Boolean(message.call_status);
  const docName = parsedEphemeral.cleanText.trim() || (resolvedMedia ? decodeURIComponent(resolvedMedia.split('/').pop() || 'Attachment') : 'Attachment');
  const isImageOrVideo = Boolean(resolvedMedia && (message.media_type === 'image' || message.media_type === 'video'));
  const showText = Boolean(parsedEphemeral.cleanText && !isDoc && !(isAudio && parsedEphemeral.cleanText === 'Voice message'));
  const firstUrl = (systemPrefs.linkPreviews ?? true) && showText ? extractFirstUrl(parsedEphemeral.cleanText) : null;
  const overlayTimestampOnMedia =
    isImageOrVideo && !parsedEphemeral.maxViews && !message.is_deleted && !showText && !message.is_pinned;

  if (isCall) {
    const isVideoCall = message.media_type === 'video_call';
    const durationText = message.call_duration && message.call_duration > 0
      ? formatAudioTime(message.call_duration)
      : message.call_status === 'missed' ? 'Missed' : '';
    return (
      <div
        className={`bubble-row bubble-row--center${isSelecting ? ' is-selecting' : ''}${isSelected ? ' is-selected' : ''}`}
        data-message-id={message.id}
        onClick={isSelecting ? onToggleSelect : undefined}
      >
        <div className="call-log-pill">
          {isVideoCall ? <Video size={14} /> : <Phone size={14} />}
          <span>{message.text || (isVideoCall ? 'Video call' : 'Voice call')}</span>
          {durationText && !message.text?.includes('·') && <span>· {durationText}</span>}
          <span className="call-log-pill__time">{clockTime(message.created_at)}</span>
        </div>
      </div>
    );
  }

  const sideMenu = !message.is_deleted && !isSelecting ? (
    <div className="bubble-side-actions">
      <div className={`bubble-menu-wrap${menuKind === 'emoji' ? ' is-open' : ''}`} onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="bubble-menu-trigger"
          aria-label="React with emoji"
          aria-expanded={menuKind === 'emoji'}
          onClick={() => onToggleMenu('emoji')}
        >
          <Smile size={13} />
        </button>
        {menuKind === 'emoji' && (
          <div className="bubble-emoji-popover" role="menu" aria-label="Emoji reactions">
            {QUICK_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className="bubble-clean__act-btn bubble-clean__act-emoji"
                onClick={() => {
                  onReact(message, emoji);
                  onCloseMenu();
                }}
                title={`React ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className={`bubble-menu-wrap${menuKind === 'menu' ? ' is-open' : ''}`} onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="bubble-menu-trigger"
          aria-label="Message options"
          aria-expanded={menuKind === 'menu'}
          onClick={() => onToggleMenu('menu')}
        >
          <ChevronDown size={13} />
        </button>
        {menuKind === 'menu' && (
          <div className="bubble-menu-popover" role="menu">
            <button
              type="button"
              className="bubble-menu-item"
              onClick={() => {
                onReply(message);
                onCloseMenu();
              }}
            >
              <Reply size={13} />
              <span>Reply</span>
            </button>
            {mine && message.text && !message.media_url && (
              <button
                type="button"
                className="bubble-menu-item"
                onClick={() => {
                  onEdit(message);
                  onCloseMenu();
                }}
              >
                <Pencil size={13} />
                <span>Edit</span>
              </button>
            )}
            <button
              type="button"
              className="bubble-menu-item"
              onClick={() => {
                onPin(message);
                onCloseMenu();
              }}
            >
              <Pin size={13} />
              <span>{message.is_pinned ? 'Unpin' : 'Pin'}</span>
            </button>
            {message.text && (
              <button
                type="button"
                className="bubble-menu-item"
                onClick={() => {
                  onCopy(message.text!);
                  onCloseMenu();
                }}
              >
                <Copy size={13} />
                <span>Copy</span>
              </button>
            )}
            <div className="bubble-menu-divider" />
            <button
              type="button"
              className="bubble-menu-item is-danger"
              onClick={() => {
                onDelete(message);
                onCloseMenu();
              }}
            >
              <Trash2 size={13} />
              <span>Delete</span>
            </button>
          </div>
        )}
      </div>
    </div>
  ) : null;

  return (
    <div
      className={`bubble-row${mine ? ' is-me' : ''}${highlighted ? ' is-highlighted' : ''}${isSelecting ? ' is-selecting' : ''}${isSelected ? ' is-selected' : ''}${isThrowing ? ' is-throwing-hidden' : ''}`}
      data-message-id={message.id}
      onClick={isSelecting && !message.is_deleted ? onToggleSelect : undefined}
    >
      <article className={`bubble-clean${mine ? ' is-me' : ''}`}>
        {!mine && <span className="bubble-clean__indicator" aria-hidden="true" />}
        <div className="bubble-clean__body">
          {conversation.is_team && (mine || message.sender_username) && (
            <span className="bubble-clean__sender">{mine ? '@you' : message.sender_username}</span>
          )}
          {message.is_deleted ? (
            <span className="bubble__deleted">This message was deleted</span>
          ) : (
            <>
              {(message.reply_target_snapshot?.text || message.reply_target_snapshot?.mediaUrl) && (() => {
                const snap = message.reply_target_snapshot!;
                const replyMediaType = snap.mediaType ? String(snap.mediaType).toLowerCase() : '';
                const replyMediaUrl = snap.mediaUrl ? resolveMediaUrl(String(snap.mediaUrl)) : '';
                const showThumb = Boolean(replyMediaUrl && (replyMediaType === 'image' || replyMediaType === 'video'));
                const previewText = formatReplyPreviewText(snap.text ? String(snap.text) : '', replyMediaType, replyMediaUrl);
                return (
                  <button
                    type="button"
                    className="bubble-clean__quote"
                    onClick={() => message.reply_to_id && onJumpToMessage(message.reply_to_id)}
                  >
                    <span className="bubble-clean__quote-body">
                      {(replySenderLabel || snap.senderName) && (
                        <strong>{replySenderLabel || String(snap.senderName)}</strong>
                      )}
                      <span>{previewText}</span>
                    </span>
                    {showThumb && (
                      <span className="bubble-clean__quote-thumb" aria-hidden="true">
                        {replyMediaType === 'video' ? (
                          <>
                            <video src={replyMediaUrl} muted preload="metadata" />
                            <span className="bubble-clean__quote-play">▶</span>
                          </>
                        ) : (
                          <img src={replyMediaUrl} alt="" decoding="async" />
                        )}
                      </span>
                    )}
                  </button>
                );
              })()}
              {parsedEphemeral.maxViews ? (
                <ViewOnceBubble
                  messageId={message.id}
                  conversationId={conversation.id}
                  maxViews={parsedEphemeral.maxViews}
                  serverViewsUsed={message.ephemeral_views_used}
                  cleanText={parsedEphemeral.cleanText}
                  mediaUrl={resolvedMedia || null}
                  mediaType={message.media_type}
                  mine={mine}
                  status={message.status}
                />
              ) : (
                <>
                  {resolvedMedia && (message.media_type === 'image' || message.media_type === 'video') && (
                    <ChatMediaTile
                      src={resolvedMedia}
                      isVideo={message.media_type === 'video'}
                      autoDownload={message.media_type === 'video' ? mediaPolicy.videos : mediaPolicy.photos}
                      className="bubble__media-frame"
                      timestampOverlay={
                        overlayTimestampOnMedia
                          ? {
                              text: `${clockTime(message.created_at)}${message.is_edited && !message.is_deleted ? ' · edited' : ''}`,
                              mine,
                              status: message.status,
                              tickStyle: systemPrefs.chatTickStyle ?? 'classic',
                            }
                          : undefined
                      }
                      onOpen={() => onOpenMedia(message.id)}
                    />
                  )}
                  {resolvedMedia && isAudio && (
                    <VoiceMessagePlayer
                      src={resolvedMedia}
                      audioWaveform={message.audio_waveform}
                      initialDuration={message.audio_duration}
                    />
                  )}
                  {resolvedMedia && isDoc && (
                    <DocumentPreviewCard url={resolvedMedia} fileName={docName} mine={mine} />
                  )}
                  {showText && (
                    <>
                      {firstUrl && <LinkPreviewCard url={firstUrl} mine={mine} />}
                      <div className="bubble-clean__text">
                        <LinkifiedMessageText text={parsedEphemeral.cleanText} />
                      </div>
                    </>
                  )}
                </>
              )}

              {Boolean(message.reactions?.length) && (
                <div className="bubble-clean__reactions">
                  {message.reactions!.map((item) => (
                    <button
                      key={item.reaction}
                      type="button"
                      className={`reaction-pill${item.reacted_by_me ? ' is-reacted' : ''}`}
                      onClick={() => onReact(message, item.reaction)}
                    >
                      <span>{item.reaction}</span>
                      <span>{item.count}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {!overlayTimestampOnMedia && (
            <span className="bubble-clean__meta">
              {message.is_pinned && !message.is_deleted && (
                <Pin size={11} className="bubble-clean__pin-icon" aria-label="Pinned" />
              )}
              <span>{clockTime(message.created_at)}{message.is_edited && !message.is_deleted ? ' · edited' : ''}</span>
              {mine && (
                <span className="bubble-clean__status" aria-label={message.status === 'read' ? 'Read' : 'Sent'}>
                  <MessageTick status={message.status} tickStyle={systemPrefs.chatTickStyle ?? 'classic'} size={13} />
                </span>
              )}
            </span>
          )}
        </div>
        {mine && <span className="bubble-clean__indicator" aria-hidden="true" />}
      </article>
      {sideMenu}
    </div>
  );
}
