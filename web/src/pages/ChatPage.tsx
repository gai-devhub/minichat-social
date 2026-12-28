import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { MessageCircle, Sparkles } from 'lucide-react';

import { Avatar } from '../components/common/Avatar';
import { EmptyState, LoadingBlock } from '../components/common/EmptyState';
import { useToast } from '../components/common/Toast';
import { MediaPreviewModal, detectMediaType, type SelectedMediaItem } from '../components/chat/MediaPreviewModal';
import { MediaViewerModal, type MediaViewerItem } from '../components/chat/MediaViewerModal';
import { MediaGroupBubble } from '../components/chat/ChatMediaTile';
import { UserProfileModal } from '../components/chat/UserProfileModal';
import { GroupProfileModal } from '../components/chat/GroupProfileModal';
import { ChannelInfoModal } from '../components/chat/ChannelInfoModal';
import { StartConversationDrawer } from '../components/chat/StartConversationDrawer';
import { StoryViewerModal, type StoryUserGroup } from '../components/status/StoryViewerModal';
import { ChatDateJump, dateKeyFor, dateLabelFor } from '../components/chat/chat-helpers';
import { PinnedMessageBar } from '../components/chat/PinnedMessageBar';
import {
  AiChatPane,
  ChatComposer,
  ChatContextMenu,
  ChatHeader,
  ChatSidebar,
  ConversationIntroCard,
  DeleteMessageModal,
  FlyingBubblesOverlay,
  MessageBubble,
  buildReplyTargetSnapshot,
  formatReplyPreviewText,
  groupFeedMessages,
  resolveReplySenderLabel,
  type ChatFilter,
  type ChatMenuAnchor,
} from '../components/chat/thread';
import {
  encodeEphemeralText,
  getWebChatDraft,
  readWebChatDrafts,
  saveWebChatDraft,
  type EphemeralViewLimit,
} from '../lib/chatEnhancements';
import { useAuth } from '../lib/context';
import { useTheme } from '../lib/ThemeContext';
import { playMessageCue } from '../lib/audioFeedback';
import { useCall } from '../lib/callContext';
import { clockTime, truncate } from '../lib/format';
import { navigate } from '../lib/router';
import { useWorkspace } from '../lib/socialStore';
import type { Conversation, DirectoryEmployee, Message, StatusStory } from '../lib/types';
import {
  clearConversation,
  createConversation,
  deleteConversation,
  editMessage,
  fetchMessages,
  markConversationRead,
  pinMessage,
  sendMessage,
  setConversationBlocked,
  toggleReaction,
  updateConversationSettings,
} from '../services/chats';
import { commentOnStory, deleteStory, fetchStories, markStoryViewed, toggleStoryLike } from '../services/status';
import { preloadImages, preloadStoryMedia, preloadVideo } from '../services/mediaPreload';
import {
  getWebMediaLoadingPolicy,
  loadWebDataSettings,
  readCachedWebDataSettings,
  subscribeWebDataSettings,
} from '../services/dataSettings';
import { discoverPeople as fetchDirectory } from '../services/contacts';
import { resolveMediaUrl, uploadFile } from '../services/upload';
import { useAsyncData } from '../hooks/useAsyncData';
import { useChatTyping } from '../hooks/chat/useChatTyping';
import { useVoiceRecorder } from '../hooks/chat/useVoiceRecorder';
import { useSidebarResize } from '../hooks/chat/useSidebarResize';
import { useMessageDeleteAnimation } from '../hooks/chat/useMessageDeleteAnimation';

export default function ChatPage({
  conversationId,
  newConversation = false,
}: {
  conversationId?: string;
  newConversation?: boolean;
}) {
  const { user } = useAuth();
  const { resolvedTheme, systemPrefs } = useTheme();
  const aiIconSrc = resolvedTheme === 'dark' ? './ai/icon-white.png' : './ai/icon-black.png';
  const { startCall } = useCall();
  const {
    conversations,
    conversationsLoading,
    conversationsError,
    refreshConversations,
    replaceConversation,
    setActiveConversation,
    typingUserIds,
    sendTyping,
  } = useWorkspace();
  const { notifyError, notify } = useToast();

  const thread = useAsyncData(
    () => (conversationId ? fetchMessages(conversationId) : Promise.resolve([])),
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
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [draftsByChat, setDraftsByChat] = useState<Record<string, string>>(() => readWebChatDrafts());
  const [draft, setDraft] = useState(() => getWebChatDraft(conversationId));
  const [viewLimit, setViewLimit] = useState<EphemeralViewLimit | null>(() =>
    systemPrefs.defaultViewLimit === 1 || systemPrefs.defaultViewLimit === 2
      ? systemPrefs.defaultViewLimit
      : null,
  );
  const [sending, setSending] = useState(false);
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
  const [chatMenu, setChatMenu] = useState<ChatMenuAnchor | null>(null);
  const [infoConversation, setInfoConversation] = useState<Conversation | null>(null);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [people, setPeople] = useState<DirectoryEmployee[]>([]);
  const [peopleLoading, setPeopleLoading] = useState(false);
  const [peopleError, setPeopleError] = useState<string>();
  const [peopleQuery, setPeopleQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [aiChatOpen, setAiChatOpen] = useState(false);
  const [viewerTarget, setViewerTarget] = useState<{ userId: string; storyIndex: number } | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const selected = conversations.find((conversation) => conversation.id === conversationId);

  const {
    chatRef,
    sidebarRef,
    sidebarWidth,
    isResizingSidebar,
    startSidebarResize,
    onSidebarResizerKeyDown,
    resetSidebarWidth,
  } = useSidebarResize();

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

  const updateTypingState = useChatTyping(selected?.id, sendTyping);

  const statusDockItems = useMemo(() => {
    const items = (storiesQuery.data ?? []).filter(
      (story) =>
        !(
          !story.user_id ||
          story.user_id.toLowerCase() === 'you' ||
          story.user_name === 'You' ||
          (user?.id && story.user_id.toLowerCase() === String(user.id).toLowerCase())
        ),
    );
    const source = selected
      ? (() => {
          const targetUserIds = new Set<string>();
          if (selected.peer_user_id) targetUserIds.add(selected.peer_user_id);
          if (selected.is_team) {
            selected.members.forEach((m) => targetUserIds.add(m.user_id));
          }
          const peerName = selected.name.trim().toLowerCase();
          return items.filter(
            (story) =>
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
  }, [storiesQuery.data, selected, user?.id]);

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
    storiesQuery.setData(
      (storiesQuery.data ?? []).map((item) => (item.id === updated.id ? updated : item)),
    );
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
      const msgs =
        conversation.id === selected?.id && thread.data
          ? thread.data
          : await fetchMessages(conversation.id);
      const lines = msgs
        .filter((m) => !m.is_deleted)
        .map(
          (m) =>
            `[${clockTime(m.created_at)}] ${(m.is_me ?? m.sender === 'me') ? user?.full_name || 'You' : conversation.name}: ${m.text || m.media_type || ''}`,
        );
      const blob = new Blob([lines.join('\n') || 'No messages yet.'], {
        type: 'text/plain;charset=utf-8',
      });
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
      thread.setData(
        [...thread.data, ...incoming].sort(
          (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
        ),
      );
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
          msg.id === editingMessage.id
            ? { ...msg, ...updated, text: updated.text ?? text, is_edited: true }
            : msg,
        );
        thread.setData(nextList);
        replaceConversation({ ...selected, messages: nextList });
        setEditingMessage(null);
        setDraft('');
        return;
      }

      const replySnapshot = replyingTo
        ? buildReplyTargetSnapshot(replyingTo, selected, user)
        : undefined;

      const outgoingText = encodeEphemeralText(text, viewLimit);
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

  const removeThreadMessages = useCallback(
    (messageIds: string[]) => {
      if (!selected || messageIds.length === 0) return;
      const idSet = new Set(messageIds);
      thread.setData((prev) => {
        const currentMessages = prev ?? selected.messages;
        const nextList = currentMessages.filter((msg) => !idSet.has(msg.id));
        replaceConversation({ ...selected, messages: nextList });
        return nextList;
      });
    },
    [selected, thread.setData, replaceConversation],
  );

  const currentMessages = useMemo(
    () => (selected ? (thread.data ?? selected.messages) : []),
    [selected, thread.data],
  );

  const {
    throwingIds,
    flyingBubbles,
    trashBinPhase,
    headerDeleteBtnRef,
    animateThrowToBinAndDelete,
  } = useMessageDeleteAnimation({
    selected,
    currentMessages,
    scrollRef,
    removeThreadMessages,
    notify,
    notifyError,
  });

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

  const uploadAttachment = async (
    file?: File,
    extras?: { text?: string; audio_waveform?: number[]; audio_duration?: number },
  ) => {
    if (!file || !selected || sending) return;
    setSending(true);
    try {
      const uploaded = await uploadFile(file);
      const caption =
        extras?.text ??
        (uploaded.media_type === 'document' ? uploaded.name : draft.trim() || undefined);
      const message = await sendMessage(selected.id, {
        text: caption,
        media_url: uploaded.url,
        media_type: uploaded.media_type,
        audio_waveform: extras?.audio_waveform,
        audio_duration: extras?.audio_duration,
      });
      const list = thread.data ?? selected.messages;
      thread.setData([...list, { ...message, is_me: true, sender: 'me' }]);
      replaceConversation({
        ...selected,
        messages: [...list, { ...message, is_me: true, sender: 'me' }],
      });
      if (!extras) setDraft('');
      playMessageCue('sent');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not send attachment');
    } finally {
      setSending(false);
    }
  };

  const {
    recording,
    recordingSeconds,
    liveWaveform,
    startRecording,
    stopAndSendRecording,
    cancelRecording,
  } = useVoiceRecorder({
    disabled: !selected || sending,
    onRecorded: (file, meta) => {
      if (!selected) return;
      void uploadAttachment(file, meta);
    },
    onError: notifyError,
  });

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
      replaceConversation({ ...selected, messages: latestMessages });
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
      .filter(
        (msg) =>
          !msg.is_deleted &&
          msg.media_url &&
          (msg.media_type === 'image' || msg.media_type === 'video'),
      )
      .map((msg) => ({
        id: msg.id,
        url: resolveMediaUrl(msg.media_url!),
        type: msg.media_type === 'video' ? 'video' : 'image',
        senderName: (msg.is_me ?? msg.sender === 'me') ? user?.full_name || 'You' : selected.name,
        timestamp: clockTime(msg.created_at),
        caption: msg.text,
      }));
  }, [selected, thread.data, user?.full_name]);

  const visiblePeople = people.filter((person) => {
    const term = peopleQuery.trim().toLowerCase();
    return (
      person.id !== user?.id &&
      (!term || `${person.full_name} ${person.username} ${person.bio ?? ''}`.toLowerCase().includes(term))
    );
  });

  const canDeleteSelectedForEveryone = useMemo(() => {
    if (!selected || selectedMessageIds.length === 0) return false;
    return selectedMessageIds.every((id) => {
      const m = currentMessages.find((entry) => entry.id === id);
      return m ? (m.is_me ?? m.sender === 'me') : false;
    });
  }, [selected, selectedMessageIds, currentMessages]);

  return (
    <>
      <div
        ref={chatRef}
        className={`chat${selected || aiChatOpen ? '' : ' is-mobile-list'}`}
        style={
          sidebarWidth !== null
            ? ({ '--chat-sidebar-width': `${sidebarWidth}px` } as CSSProperties)
            : undefined
        }
      >
        <ChatSidebar
          sidebarRef={sidebarRef}
          isResizingSidebar={isResizingSidebar}
          onStartResize={startSidebarResize}
          onResizerKeyDown={onSidebarResizerKeyDown}
          onResetSidebarWidth={resetSidebarWidth}
          query={query}
          onQueryChange={setQuery}
          filter={filter}
          onFilterChange={setFilter}
          conversations={filtered}
          conversationsLoading={conversationsLoading}
          conversationsError={conversationsError}
          selectedId={selected?.id}
          currentUserId={user?.id}
          typingUserIds={typingUserIds}
          draftsByChat={draftsByChat}
          pinnedIds={pinnedIds}
          openChatMenuId={chatMenu?.conversation.id}
          aiChatOpen={aiChatOpen}
          aiIconSrc={aiIconSrc}
          onOpenNewChat={() => void openNewChat()}
          onSelectConversation={(id) => {
            setAiChatOpen(false);
            navigate(`/messages/${id}`);
          }}
          onOpenContextMenu={setChatMenu}
          onToggleDropdownMenu={(conversation, rect) => {
            setChatMenu((current) =>
              current?.conversation.id === conversation.id
                ? null
                : {
                    conversation,
                    right: Math.max(8, window.innerWidth - rect.right),
                    y: Math.min(rect.bottom + 6, window.innerHeight - 360),
                  },
            );
          }}
          onOpenAiChat={() => setAiChatOpen(true)}
        />

        <section className="chat__thread">
          {aiChatOpen ? (
            <AiChatPane
              aiIconSrc={aiIconSrc}
              onClose={() => setAiChatOpen(false)}
              notify={notify}
              notifyError={notifyError}
            />
          ) : selected ? (
            <>
              <ChatHeader
                conversation={selected}
                isTyping={(typingUserIds[selected.id] ?? []).some((id) => id !== user?.id)}
                selectedMessageCount={selectedMessageIds.length}
                canDeleteSelectedForEveryone={canDeleteSelectedForEveryone}
                selectionDeleteMenuOpen={selectionDeleteMenuOpen}
                trashBinPhase={trashBinPhase}
                headerDeleteBtnRef={headerDeleteBtnRef}
                onBack={() => navigate('/messages')}
                onOpenInfo={() => setInfoConversation(selected)}
                onCancelSelection={() => {
                  setSelectedMessageIds([]);
                  setSelectionDeleteMenuOpen(false);
                }}
                onToggleSelectionDeleteMenu={() => setSelectionDeleteMenuOpen((open) => !open)}
                onDeleteSelected={(scope) => void handleDeleteSelectedMessages(scope)}
                onStartCall={(type) =>
                  startCall({
                    type,
                    callerName: selected.name,
                    callerHandle: selected.username ? `@${selected.username}` : undefined,
                    callerAvatarUrl: selected.avatar_url || undefined,
                    conversationId: selected.id,
                    teamName: selected.is_team ? selected.name : undefined,
                    teamUsername:
                      selected.is_team && selected.username ? `@${selected.username}` : undefined,
                    teamAvatarUrl: selected.is_team ? selected.avatar_url || undefined : undefined,
                  })
                }
              />

              <div className="chat__scroll" ref={scrollRef}>
                {thread.error && (
                  <div className="error-banner" role="alert">
                    {thread.error}
                  </div>
                )}
                {thread.isLoading ? (
                  <LoadingBlock height={160} />
                ) : (
                  (() => {
                    const list = currentMessages.filter((m) => !m.is_deleted);
                    if (!list.length) {
                      const firstName = selected.is_team
                        ? selected.name
                        : selected.name.split(' ')[0];
                      return (
                        <div className="chat__thread-empty">
                          <span className="chat__thread-empty-icon" aria-hidden="true">
                            <Sparkles size={22} />
                          </span>
                          <h3 className="chat__thread-empty-title">Say hello to {firstName}</h3>
                          <p className="chat__thread-empty-copy">
                            Start the conversation with a quick message below.
                          </p>
                        </div>
                      );
                    }
                    const firstDate = list[0]?.created_at ?? selected.updated_at;
                    const pinnedMessages = [...list]
                      .reverse()
                      .filter((m) => m.is_pinned && !m.is_deleted);
                    const availableDateKeys = new Set(list.map((m) => dateKeyFor(m.created_at)));
                    const jumpToDate = (targetKey: string) => {
                      const match =
                        list.find((m) => dateKeyFor(m.created_at) >= targetKey) ??
                        list[list.length - 1];
                      if (match) scrollToMessage(match.id);
                    };
                    const feedItems = groupFeedMessages(list, selectedMessageIds.length === 0);

                    return (
                      <>
                        <PinnedMessageBar
                          pinnedMessages={pinnedMessages}
                          getPreviewText={(msg) =>
                            truncate(
                              formatReplyPreviewText(msg.text, msg.media_type, msg.media_url),
                              72,
                            )
                          }
                          onJumpToMessage={scrollToMessage}
                          onUnpin={(msg) => void handleTogglePin(msg)}
                        />
                        <ConversationIntroCard conversation={selected} startedAt={firstDate} />
                        {feedItems.map((item, index) => {
                          const itemDateKey = dateKeyFor(item.createdAt);
                          const prevDateKey =
                            index > 0 ? dateKeyFor(feedItems[index - 1].createdAt) : null;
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
                                  message.reply_target_snapshot?.text ||
                                  message.reply_target_snapshot?.mediaUrl
                                    ? resolveReplySenderLabel(message, selected, user, list)
                                    : undefined
                                }
                                highlighted={highlightedMessageId === message.id}
                                isSelecting={selectedMessageIds.length > 0}
                                isSelected={selectedMessageIds.includes(message.id)}
                                menuKind={
                                  openMessageMenu?.id === message.id ? openMessageMenu.kind : null
                                }
                                onToggleMenu={(kind) =>
                                  setOpenMessageMenu((prev) =>
                                    prev?.id === message.id && prev.kind === kind
                                      ? null
                                      : { id: message.id, kind },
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
                        })}
                      </>
                    );
                  })()
                )}
              </div>

              <FlyingBubblesOverlay bubbles={flyingBubbles} />

              <ChatComposer
                conversation={selected}
                currentUser={user}
                draft={draft}
                sending={sending}
                threadLoading={thread.isLoading}
                recording={recording}
                recordingSeconds={recordingSeconds}
                liveWaveform={liveWaveform}
                viewLimit={viewLimit}
                replyingTo={replyingTo}
                editingMessage={editingMessage}
                sendWithEnter={systemPrefs.sendWithEnter ?? true}
                inputRef={inputRef}
                onDraftChange={(nextVal) => {
                  setDraft(nextVal);
                  updateTypingState(Boolean(nextVal.trim()));
                  if (!editingMessage && selected) {
                    setDraftsByChat(saveWebChatDraft(selected.id, nextVal));
                  }
                }}
                onInsertEmoji={insertEmoji}
                onSubmit={(event) => void submitMessage(event)}
                onStageFiles={stagePendingFiles}
                onCycleViewLimit={() =>
                  setViewLimit((prev) => (prev === null ? 1 : prev === 1 ? 2 : null))
                }
                onCancelContext={() => {
                  setReplyingTo(null);
                  if (editingMessage) {
                    setEditingMessage(null);
                    setDraft('');
                  }
                }}
                onStartRecording={() => void startRecording()}
                onStopAndSendRecording={stopAndSendRecording}
                onCancelRecording={cancelRecording}
              />
            </>
          ) : (
            <div className="chat__empty">
              <EmptyState
                icon={<MessageCircle size={22} />}
                title="Your conversations"
                body="Choose a conversation or start a new one to catch up with your team."
              />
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
            setPendingMedia((current) =>
              current.map((item) => (item.id === id ? { ...item, caption } : item)),
            );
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
              callerHandle: infoConversation.username
                ? `@${infoConversation.username}`
                : undefined,
              callerAvatarUrl: infoConversation.avatar_url || undefined,
              conversationId: infoConversation.id,
            });
          }}
        />

        <GroupProfileModal
          open={Boolean(
            infoConversation &&
              infoConversation.is_team &&
              infoConversation.conversation_type !== 'channel',
          )}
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

      <ChatContextMenu
        menu={chatMenu}
        selectedId={selected?.id}
        pinnedIds={pinnedIds}
        onClose={() => setChatMenu(null)}
        onCloseActiveChat={() => navigate('/messages')}
        onToggleUnread={(c) => void handleToggleUnread(c)}
        onTogglePin={togglePinChat}
        onToggleBlock={(c) => void handleToggleBlockChat(c)}
        onToggleMute={(c) => void handleToggleMuteChat(c)}
        onOpenInfo={setInfoConversation}
        onExport={(c) => void handleExportChat(c)}
        onClear={(c) => void handleClearChat(c)}
        onDelete={(c) => void handleDeleteChat(c)}
      />

      <DeleteMessageModal
        message={deletingMessage}
        onClose={() => setDeletingMessage(null)}
        onDelete={(scope) => void handleDeleteMessage(scope)}
      />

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
            .then(() =>
              updateStoryInQuery({ ...story, viewed: true, views_count: story.views_count + 1 }),
            )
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
    </>
  );
}
