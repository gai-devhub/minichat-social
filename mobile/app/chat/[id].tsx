import { AppSwitch } from '@/components/common/AppSwitch';
import { Text, TextInput, useThemePreference } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { requireOptionalNativeModule } from 'expo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, Easing, FlatList, ImageBackground, Keyboard, Linking, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppVideo as Video, ResizeMode } from '@/components/common/AppVideo';
import { ExpandingMessageInput } from '@/components/common/ExpandingMessageInput';
import { Message, normalizeServerMediaUrl, ReplyTarget, TeamPolicies, useChat } from '@/context/chat-context';
import { BackButton } from '@/components/common/BackButton';
import { ChatDoodleBackground, DOODLE_PRESET_ACCENT, isDoodlePreset, setBottomOverlayClipDisabled, WALLPAPER_TINTS } from '@/components/common/ChatDoodleBackground';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { ModalSheetHandle } from '@/components/common/ModalSheetHeader';
import { AttachMediaModal } from '@/components/chat/AttachMediaModal';
import { MediaPreviewModal, SelectedMediaItem } from '@/components/chat/MediaPreviewModal';
import { MediaViewerModal } from '@/components/chat/MediaViewerModal';
import { UserProfileModal } from '@/components/chat/UserProfileModal';
import { GroupProfileModal } from '@/components/chat/GroupProfileModal';
import { ChannelInfoModal } from '@/components/chat/ChannelInfoModal';
import { SharedMediaModal } from '@/components/chat/SharedMediaModal';
import { ReplyPreviewBar } from '@/components/chat/ReplyPreviewBar';
import { PinnedMessageBar } from '@/components/chat/PinnedMessageBar';
import { ChatDateJump, OfflineModeFloatingBadge, TypingIndicator } from '@/components/chat/chat-helpers';
import { DocumentAttachment, LiveRecordingField, VoiceMessageAttachment, VoicePreviewField } from '@/components/chat/ChatMediaAttachments';
import { DocumentPreviewCard } from '@/components/chat/DocumentPreviewCard';
import { LinkifiedMessageText, LinkPreviewCard, extractFirstUrl } from '@/components/chat/LinkPreviewCard';
import { useTranslation } from '@/i18n/translations';
import { ViewOnceBubble } from '@/components/chat/ViewOnceBubble';
import { MessageTick } from '@/components/chat/MessageTick';
import {
  clearChatDraft,
  encodeEphemeralText,
  getChatDraftSync,
  hydrateChatDrafts,
  parseEphemeralText,
  setChatDraft,
  type EphemeralViewLimit,
} from '@/utils/chatEnhancements';
import { ChatMediaTile, getMediaMosaicRows } from '@/components/chat/ChatMediaTile';
import {
  getMediaTailCorner,
  PointyMediaTail,
  StyledBubbleFrame,
  StyledMessageBubble,
} from '@/components/chat/StyledMessageBubble';
import { styles } from '@/components/chat/chat-thread-styles';
import { StoryViewerModal, StatusStory } from '@/components/stories';
import { EmojiKeyboardDrawer, KeyboardGlyphIcon } from '@/components/common/EmojiKeyboardDrawer';
import { useCall } from '@/context/call-context';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import { useChatTyping } from '@/hooks/chat/useChatTyping';
import { useChatFeed } from '@/hooks/chat/useChatFeed';
import { useVoiceRecorder } from '@/hooks/chat/useVoiceRecorder';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import {
  flushOfflineOutbox,
  getOfflineSendMode,
  OFFLINE_MONTHLY_LIMIT,
  openEmergencySmsFallback,
  sendOfflineEmergencyText,
  setOfflineSendMode,
  syncOfflineQuota,
  type OfflineQuotaState,
} from '@/services/offlineMessagingService';
import { isImagePreloaded, markImageLoaded, preloadImages, preloadVideo } from '@/services/mediaPreload';
import { UserAvatar, Avatar } from '@/components/common/UserAvatar';
import { MiniChatAppIcon, resolveAppIconId } from '@/components/common/AppIcons';
import { useActiveOccasion } from '@/components/common/SeasonalDecor';
import {
  DEFAULT_MEDIA_BEHAVIOR_SETTINGS,
  fetchMediaBehaviorSettings,
  MediaBehaviorSettings,
} from '@/services/dataSettingsService';
import { applyMediaRetentionPeriod } from '@/services/downloadServices';
import { saveMediaToPhotosIfEnabled } from '@/services/saveMediaToPhotos';
import {
  bundledChatTones,
  chatSettingsStorageKey,
  ChatTone,
  ChatToneSelection,
  getChatToneLabel,
  getDefaultChatTone,
  getStoredChatToneSelection,
  pickAndroidSystemTone,
  playChatTone,
  stopChatTone,
} from '@/services/chatToneService';

import {
  CHAT_THEME_COLOR_OPTIONS as themeColorOptions,
  formatChatStartDate,
  formatMessageDate,
  formatMessageTime,
  getChatFeedItemCreatedAt,
  getMessageDateKey,
  getReplyPreviewLabel,
  getSharedContact,
  measureInWindowAsync,
  type ChatFeedItem,
  type MediaLoadingPolicy,
  type SharedContact,
} from '@/components/chat/chat-helpers/messageUtils';
import {
  FlyingDeleteBubble,
  SwipeableBubble,
  type FlyingDeleteGhost,
} from '@/components/chat/messages';
import {
  ChatComposer,
  ChatHeader,
  ChatOptionsPopover,
  ChatSettingsModal,
} from '@/components/chat/thread';

export type { ChatFeedItem };

export default function ChatThreadScreen() {
  const colors = useColors();
  const { t } = useTranslation();
  const [networkState, setNetworkState] = useState<{ type?: string | null; isConnected?: boolean | null }>({});
  useEffect(() => {
    let active = true;
    let subscription: { remove: () => void } | undefined;
    if (!requireOptionalNativeModule('ExpoNetwork')) {
      setNetworkState({});
      return () => { active = false; };
    }
    try {
      // Static require avoids Metro async-chunk stale module ID errors on Fast Refresh.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const network = require('expo-network');
      void Promise.resolve(network.getNetworkStateAsync?.())
        .then((initialState: any) => {
          if (active && initialState) setNetworkState(initialState);
        })
        .catch(() => {
          if (active) setNetworkState({});
        });
      subscription = network.addNetworkStateListener?.((state: any) => {
        if (active) setNetworkState(state);
      });
    } catch {
      if (active) setNetworkState({});
    }
    return () => {
      active = false;
      subscription?.remove();
    };
  }, []);
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 58);
  const bottomInset = Math.max(insets.bottom, 20);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const {
    getConversation,
    sendMessage,
    markRead,
    setActiveConversationId,
    updateConversationSettings,
    updateTeamPolicies,
    editMessage: saveMessageEdit,
    pinMessage,
    deleteMessage,
    leaveConversation,
    clearConversationMessages,
    toggleMessageReaction,
    typingConversationIds,
    sendTyping,
    refreshChatsFromDatabase,
  } = useChat();
  const { startCall } = useCall();
  const conversation = getConversation(id ?? '');
  const missingCheckedRef = useRef(false);

  useEffect(() => {
    if (conversation) {
      missingCheckedRef.current = false;
      return;
    }
    if (!id || missingCheckedRef.current) return;
    missingCheckedRef.current = true;
    let active = true;
    (async () => {
      try {
        await refreshChatsFromDatabase();
      } catch {
        // ignore
      }
      if (!active) return;
      // If the conversation still does not exist after refreshing, stay on the previous screen
      setTimeout(() => {
        if (!active) return;
        if (!getConversation(id)) {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace('/(tabs)/messages' as any);
          }
        }
      }, 120);
    })();
    return () => {
      active = false;
    };
  }, [conversation, id, getConversation, refreshChatsFromDatabase]);
  const currentTeamMember = conversation?.isTeam
    ? conversation.teamMembers?.find((member) =>
        (user?.id && member.id === user.id) ||
        member.username?.replace(/^@/, '').toLowerCase() === user?.username?.replace(/^@/, '').toLowerCase(),
      )
    : undefined;
  const isChannel = conversation?.conversationType === 'channel';
  const isOfficialMiniChatDm = Boolean(
    !isChannel &&
    !conversation?.isTeam &&
    (conversation?.teamPolicies?.membersCanMessage === false ||
      conversation?.username?.replace(/^@/, '').toLowerCase() === 'minichat'),
  );
  const canSendTeamMessages = !conversation?.isBlocked && !isOfficialMiniChatDm && (!conversation?.isTeam ||
    Boolean(conversation.teamPolicies?.membersCanMessage ?? true) || currentTeamMember?.role === 'admin');
  const canShareTeamMedia = !conversation?.isTeam || Boolean(conversation.teamPolicies?.mediaSharing ?? true);
  const activeOccasion = useActiveOccasion();
  const hideComposer = Boolean((isChannel || isOfficialMiniChatDm) && !canSendTeamMessages && !conversation?.isBlocked);
  const disableBottomOverlayClip = !conversation || hideComposer;

  useEffect(() => {
    setBottomOverlayClipDisabled(disableBottomOverlayClip);
    return () => setBottomOverlayClipDisabled(false);
  }, [disableBottomOverlayClip]);
  const isOfficialMiniChatChannel = Boolean(
    isChannel &&
    (conversation?.username?.replace(/^@/, '').toLowerCase() === 'minichat' ||
      conversation?.name?.trim().toLowerCase() === 'minichat updates'),
  );
  const channelSubtitle = (() => {
    if (!isChannel) return '';
    if (isOfficialMiniChatChannel) return 'Official Channel';
    const count = conversation?.teamMembers?.length ?? 0;
    return count > 0 ? `${count} ${count === 1 ? 'subscriber' : 'subscribers'}` : 'Broadcast Channel';
  })();
  const teamMembersSubtitle = conversation?.isTeam
    ? (() => {
        const currentUsername = user?.username?.replace(/^@/, '').toLowerCase();
        const labels = (conversation.teamMembers || []).map((member) => {
          const memberUsername = member.username?.replace(/^@/, '').trim();
          const isCurrentUser =
            (Boolean(user?.id) && member.id === user?.id) ||
            (Boolean(currentUsername) && memberUsername?.toLowerCase() === currentUsername);
          if (isCurrentUser) return 'You';
          if (memberUsername) return `@${memberUsername}`;
          return member.name;
        });

        if (!labels.includes('You')) labels.unshift('You');
        return labels.join(' · ');
      })()
    : '';

  useFocusEffect(
    useCallback(() => {
      if (!id) return undefined;
      setActiveConversationId(id);
      void markRead(id);
      void hydrateChatDrafts().then(() => {
        const saved = getChatDraftSync(id);
        draftRef.current = saved;
        setDraft(saved);
      });
      return () => {
        setActiveConversationId(null);
      };
    }, [id, setActiveConversationId]),
  );

  const [replyingTo, setReplyingTo] = useState<ReplyTarget | null>(null);
  const [messageActionTarget, setMessageActionTarget] = useState<Message | null>(null);
  const [selectedMessageIds, setSelectedMessageIds] = useState<string[]>([]);
  const [deleteChoiceVisible, setDeleteChoiceVisible] = useState(false);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const { systemPrefs } = useThemePreference();
  const [draft, setDraft] = useState('');
  const [offlineSendMode, setOfflineSendModeState] = useState(false);
  const [offlineQuota, setOfflineQuota] = useState<OfflineQuotaState>({
    month: '',
    used: 0,
    limit: OFFLINE_MONTHLY_LIMIT,
    remaining: OFFLINE_MONTHLY_LIMIT,
  });

  useEffect(() => {
    void getOfflineSendMode().then(setOfflineSendModeState);
    void syncOfflineQuota().then(setOfflineQuota);
    void flushOfflineOutbox().then((sent) => {
      if (sent > 0) void syncOfflineQuota().then(setOfflineQuota);
    });
  }, [conversation?.id]);
  const updateTypingState = useChatTyping(conversation?.id, sendTyping);
  const [inputHeight, setInputHeight] = useState(44);
  const inputContentBaseHeightRef = useRef<number | null>(null);
  const draftRef = useRef('');
  const [selectedMedia, setSelectedMedia] = useState<string | null>(null);
  const [selectedMediaType, setSelectedMediaType] = useState<'image' | 'video' | 'audio' | 'document' | 'contact' | null>(null);
  const [selectedMediaName, setSelectedMediaName] = useState<string | null>(null);
  const [previewBatch, setPreviewBatch] = useState<SelectedMediaItem[]>([]);
  const [mediaPreviewVisible, setMediaPreviewVisible] = useState(false);
  const previewAfterAttachDismissRef = useRef(false);
  const [sharedContact, setSharedContact] = useState<SharedContact | null>(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [sharedMediaModalVisible, setSharedMediaModalVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [tonePickerType, setTonePickerType] = useState<'notificationTone' | 'ringtone' | null>(null);
  const [previewTone, setPreviewTone] = useState<ChatTone | null>(null);
  const [mediaSheetVisible, setMediaSheetVisible] = useState(false);
  const [agendaModalVisible, setAgendaModalVisible] = useState(false);
  const [emojiModalVisible, setEmojiModalVisible] = useState(false);
  const [imgError, setImgError] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const flatListRef = useRef<FlatList<ChatFeedItem>>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [storyViewerVisible, setStoryViewerVisible] = useState(false);
  const [viewingStory, setViewingStory] = useState<StatusStory | null>(null);
  const [viewingMedia, setViewingMedia] = useState<{
    uri: string;
    type: string;
    senderName: string;
    timestamp: string;
    caption?: string;
    items?: {
      uri: string;
      type?: 'image' | 'video' | 'audio' | 'document' | string;
      senderName?: string;
      timestamp?: string;
      caption?: string;
    }[];
    initialIndex?: number;
  } | null>(null);

  const openSharedContactAction = async (action: 'call' | 'message') => {
    const phone = sharedContact?.phone?.trim();
    const email = sharedContact?.email?.trim();
    if (action === 'call' && !phone) {
      Alert.alert('No phone number', 'This shared contact does not include a phone number.');
      return;
    }
    if (action === 'message' && !phone && !email) {
      Alert.alert('No contact details', 'This shared contact does not include a phone number or email address.');
      return;
    }

    try {
      const url = action === 'call'
        ? `tel:${encodeURIComponent(phone!)}`
        : phone
          ? `sms:${encodeURIComponent(phone)}`
          : `mailto:${encodeURIComponent(email!)}`;
      await Linking.openURL(url);
    } catch (error) {
      console.warn(`Could not open ${action === 'call' ? 'phone' : 'messaging'} app for shared contact:`, error);
      Alert.alert(
        action === 'call' ? 'Could not call contact' : 'Could not message contact',
        `Your device could not open the ${action === 'call' ? 'phone' : 'messaging'} app.`,
      );
    }
  };

  const handlePressMedia = (
    msg: Message,
    resolvedUri: string,
    groupMessages?: Message[],
    itemIndex?: number
  ) => {
    Haptics.selectionAsync();
    const senderName = msg.sender === 'me'
      ? (user?.fullName || 'You')
      : (conversation?.name || 'Contact');

    let mappedItems: {
      uri: string;
      type?: string;
      senderName?: string;
      timestamp?: string;
      caption?: string;
    }[] | undefined = undefined;

    if (groupMessages && groupMessages.length > 0) {
      mappedItems = groupMessages
        .map((m) => {
          const itemUri = normalizeServerMediaUrl(m.mediaUrl) || '';
          const itemSenderName = m.sender === 'me'
            ? (user?.fullName || 'You')
            : (conversation?.name || 'Contact');
          return {
            uri: itemUri,
            type: m.mediaType || (/\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(itemUri) ? 'video' : 'image'),
            senderName: itemSenderName,
            timestamp: formatMessageTime(m.createdAt),
            caption: m.text || undefined,
          };
        })
        .filter((item) => Boolean(item.uri));
    }

    setViewingMedia({
      uri: resolvedUri,
      type: msg.mediaType || (/\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(resolvedUri) ? 'video' : 'image'),
      senderName,
      timestamp: formatMessageTime(msg.createdAt),
      caption: msg.text || undefined,
      items: mappedItems,
      initialIndex: typeof itemIndex === 'number' ? itemIndex : 0,
    });
  };

  const handlePressQuotedReply = (replyTarget: NonNullable<Message['replyTo']>) => {
    const targetId = replyTarget.id;
    const targetIndex = chatFeedItems.findIndex((item) =>
      item.type === 'single' ? item.message.id === targetId : item.messages.some((m) => m.id === targetId)
    );

    if (targetIndex !== -1) {
      Haptics.selectionAsync();
      try {
        flatListRef.current?.scrollToIndex({
          index: targetIndex,
          animated: true,
          viewPosition: 0.5,
        });
      } catch {
        // Safe fallback
      }
      setHighlightedMessageId(targetId);
      setTimeout(() => {
        setHighlightedMessageId((cur) => (cur === targetId ? null : cur));
      }, 1600);
    } else {
      // It is a status story reply! Open the story viewer to display that status
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      const storyObject: StatusStory = {
        id: replyTarget.id || `status-${Date.now()}`,
        userId: conversation?.username?.replace('@', '') || conversation?.id || 'contact',
        userName: replyTarget.senderName || conversation?.name || 'Contact',
        userAvatar: conversation?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
        timeAgo: 'Status update',
        timestamp: 'Status update',
        imageUrl: replyTarget.mediaUrl,
        text: replyTarget.text,
        bgColor: '#102A43',
        fontFamily: 'Inter_600SemiBold',
        viewed: true,
        likesCount: 0,
        comments: [],
      };

      setViewingStory(storyObject);
      setStoryViewerVisible(true);
    }
  };

  const formatHandle = (value?: string | null) => {
    const trimmed = value?.trim();
    if (!trimmed) return '';
    return `@${trimmed.replace(/^@/, '')}`;
  };

  const buildSafeReplyTarget = (msg: Message): ReplyTarget => {
    const senderName = msg.sender === 'me'
      ? (formatHandle(msg.senderUsername) || formatHandle(user?.username) || user?.fullName || 'You')
      : conversation?.isTeam
        ? (formatHandle(msg.senderUsername) || 'Team member')
        : (formatHandle(msg.senderUsername) || formatHandle(conversation?.username) || conversation?.name || 'Contact');
    const parsedEph = parseEphemeralText(msg.text);
    if (parsedEph.maxViews) {
      const modeLabel = parsedEph.maxViews === 1 ? 'View once' : 'View twice';
      const kind = msg.mediaType === 'video' ? 'video' : msg.mediaType === 'document' ? 'file' : msg.mediaUrl ? 'photo' : 'message';
      return {
        id: msg.id,
        text: `${modeLabel} ${kind}`,
        sender: msg.sender,
        senderName,
      };
    }
    return {
      id: msg.id,
      text: msg.text || getReplyPreviewLabel(msg),
      sender: msg.sender,
      senderName,
      mediaUrl: msg.mediaUrl,
      mediaType: msg.mediaType,
    };
  };

  const handleReply = (msg: Message) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setReplyingTo(buildSafeReplyTarget(msg));
    inputRef.current?.focus();
  };

  const handleQuickReply = async (msg: Message, replyText: string) => {
    if (!conversation) return;
    const clean = replyText.trim();
    if (!clean) return;
    await sendMessage(
      conversation.id,
      clean,
      undefined,
      undefined,
      buildSafeReplyTarget(msg),
    );
  };

  const reportMessageActionError = (error: unknown) => {
    Alert.alert('Could not update message', error instanceof Error ? error.message : 'Please try again.');
  };

  const handleMessageReaction = (message: Message, reaction: string) => {
    setMessageActionTarget(null);
    if (!conversation?.isTeam) return;
    void toggleMessageReaction(conversation.id, message.id, reaction).catch(reportMessageActionError);
  };

  const handleSaveMessageEdit = () => {
    if (!conversation || !editingMessage || !draft.trim()) return;
    const text = draft.trim();
    void saveMessageEdit(conversation.id, editingMessage.id, text)
      .then(() => {
        setEditingMessage(null);
        setDraft('');
        draftRef.current = '';
        inputContentBaseHeightRef.current = null;
        setInputHeight(44);
      })
      .catch(reportMessageActionError);
  };

  const toggleSelectedMessages = (messages: Message[]) => {
    const messageIds = messages.map((message) => message.id);
    setSelectedMessageIds((current) => {
      const allSelected = messageIds.every((id) => current.includes(id));
      return allSelected
        ? current.filter((id) => !messageIds.includes(id))
        : Array.from(new Set([...current, ...messageIds]));
    });
  };

  const beginDeleteSelection = (message: Message) => {
    setSelectedMessageIds([message.id]);
    setMessageActionTarget(null);
  };

  const selectedMessages = (conversation?.messages || []).filter((message) => selectedMessageIds.includes(message.id));
  const canDeleteSelectedForEveryone = selectedMessages.length > 0 && selectedMessages.every(
    (message) => message.sender === 'me' || currentTeamMember?.role === 'admin',
  );

  const [throwingMessageIds, setThrowingMessageIds] = useState<string[]>([]);
  const [flyingDeleteGhosts, setFlyingDeleteGhosts] = useState<FlyingDeleteGhost[]>([]);
  const [trashBinAnimating, setTrashBinAnimating] = useState(false);
  const rootScreenRef = useRef<React.ComponentRef<typeof View>>(null);
  const headerTrashRef = useRef<React.ComponentRef<typeof View>>(null);
  const messageRowRefs = useRef<Record<string, React.ComponentRef<typeof View> | null>>({});
  const binScale = useRef(new Animated.Value(1)).current;
  const binShake = useRef(new Animated.Value(0)).current;

  const registerMessageRowRef = useCallback((id: string, node: React.ComponentRef<typeof View> | null) => {
    if (node) {
      messageRowRefs.current[id] = node;
    } else {
      delete messageRowRefs.current[id];
    }
  }, []);

  const deleteSelectedMessages = async (scope: 'me' | 'everyone') => {
    if (!conversation || selectedMessageIds.length === 0) return;
    const ids = [...selectedMessageIds];
    setDeleteChoiceVisible(false);
    setTrashBinAnimating(true);

    const [rootRect, trashRect, ...rowRects] = await Promise.all([
      measureInWindowAsync(rootScreenRef.current),
      measureInWindowAsync(headerTrashRef.current),
      ...ids.map((id) => measureInWindowAsync(messageRowRefs.current[id] ?? null)),
    ]);

    const originX = rootRect?.x ?? 0;
    const originY = rootRect?.y ?? 0;
    const targetX = trashRect
      ? trashRect.x + trashRect.width / 2 - originX
      : (rootRect?.width ?? 360) - 34;
    const targetY = trashRect
      ? trashRect.y + trashRect.height / 2 - originY
      : 72;

    const ghosts: FlyingDeleteGhost[] = [];
    ids.forEach((id, idx) => {
      const msg = conversation.messages.find((m) => m.id === id);
      const rect = rowRects[idx];
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const mine = msg?.sender === 'me';
      const ghostWidth = Math.min(Math.max(rect.width * 0.65, 96), 240);
      const ghostHeight = Math.min(Math.max(rect.height, 40), 82);
      const left = mine
        ? rect.x + rect.width - ghostWidth - originX
        : rect.x - originX;
      const top = rect.y - originY;
      ghosts.push({
        id,
        left,
        top,
        width: ghostWidth,
        height: ghostHeight,
        dx: targetX - (left + ghostWidth / 2),
        dy: targetY - (top + ghostHeight / 2),
        mine: Boolean(mine),
        label: msg?.text?.trim() || (msg?.mediaType ? `Attachment (${msg.mediaType})` : 'Message'),
        delay: Math.min(idx * 35, 140),
      });
    });

    setSelectedMessageIds([]);
    setThrowingMessageIds(ids);
    setFlyingDeleteGhosts(ghosts);

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    binShake.setValue(0);
    Animated.spring(binScale, {
      toValue: 1.24,
      friction: 5,
      tension: 110,
      useNativeDriver: true,
    }).start();

    const catchTimer = setTimeout(() => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Animated.parallel([
        Animated.sequence([
          Animated.timing(binScale, { toValue: 1.44, duration: 90, useNativeDriver: true }),
          Animated.timing(binScale, { toValue: 0.9, duration: 90, useNativeDriver: true }),
          Animated.timing(binScale, { toValue: 1, duration: 100, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(binShake, { toValue: -1, duration: 65, useNativeDriver: true }),
          Animated.timing(binShake, { toValue: 1, duration: 65, useNativeDriver: true }),
          Animated.timing(binShake, { toValue: -0.5, duration: 60, useNativeDriver: true }),
          Animated.timing(binShake, { toValue: 0, duration: 60, useNativeDriver: true }),
        ]),
      ]).start();
    }, 490);

    try {
      await new Promise<void>((resolve) => setTimeout(resolve, 620));
      await Promise.all(ids.map((messageId) => deleteMessage(conversation.id, messageId, scope)));
    } catch (error) {
      reportMessageActionError(error);
    } finally {
      clearTimeout(catchTimer);
      setFlyingDeleteGhosts([]);
      setThrowingMessageIds([]);
      setTimeout(() => {
        binScale.setValue(1);
        binShake.setValue(0);
        setTrashBinAnimating(false);
      }, 240);
    }
  };

  const cancelDeleteChoice = () => setDeleteChoiceVisible(false);

  const openMessageActions = (message: Message) => {
    if (message.mediaType === 'voice_call' || message.mediaType === 'video_call') {
      beginDeleteSelection(message);
      return;
    }
    setMessageActionTarget((current) => current?.id === message.id ? null : message);
  };



  // Chat-specific Settings State
  const [isMuted, setIsMuted] = useState(false);
  const [disappearingMsg, setDisappearingMsg] = useState<'Off' | '24h' | '7d'>('Off');
  const [teamPolicySettings, setTeamPolicySettings] = useState<TeamPolicies>({
    membersCanMessage: true,
    mediaSharing: true,
    requireAdminApproval: false,
  });
  const [teamPolicySaving, setTeamPolicySaving] = useState(false);
  const [selectedTheme, setSelectedTheme] = useState<string | null>(null);
  const [autoDownload, setAutoDownload] = useState(true);
  const [mediaBehaviorSettings, setMediaBehaviorSettings] = useState<MediaBehaviorSettings>(
    DEFAULT_MEDIA_BEHAVIOR_SETTINGS,
  );
  const [soundTone, setSoundTone] = useState<ChatToneSelection>(
    () => getDefaultChatTone('notification'),
  );
  const [ringtone, setRingtone] = useState<ChatToneSelection>(
    () => getDefaultChatTone('ringtone'),
  );

  useFocusEffect(useCallback(() => {
    let mounted = true;
    void fetchMediaBehaviorSettings().then((settings) => {
      if (mounted) {
        setMediaBehaviorSettings(settings);
        void applyMediaRetentionPeriod(settings.keep_media_period);
      }
    });
    return () => { mounted = false; };
  }, [user?.id]));

  const canUseRule = (rule: 'Wi-Fi & Cellular' | 'Wi-Fi Only' | 'Never') => {
    if (mediaBehaviorSettings.low_data_mode || rule === 'Never') return false;
    if (rule === 'Wi-Fi Only') return networkState.type === 'WIFI';
    return networkState.isConnected !== false && networkState.type !== 'NONE';
  };

  const mediaLoadingPolicy: MediaLoadingPolicy = {
    photos: canUseRule(mediaBehaviorSettings.auto_download_photos),
    videos: canUseRule(mediaBehaviorSettings.auto_download_videos),
    documents: canUseRule(mediaBehaviorSettings.auto_download_documents),
    voice: canUseRule(mediaBehaviorSettings.auto_download_voice),
    autoplayVideos: !mediaBehaviorSettings.low_data_mode &&
      (mediaBehaviorSettings.auto_play_videos === 'Always' ||
        (mediaBehaviorSettings.auto_play_videos === 'Wi-Fi Only' && networkState.type === 'WIFI')),
    autoplayGifs: !mediaBehaviorSettings.low_data_mode && mediaBehaviorSettings.auto_play_gifs,
  };

  useEffect(() => {
    if (!conversation) return;
    setIsMuted(Boolean(conversation.isMuted));
    setDisappearingMsg(
      conversation.disappearingSeconds === 86400
        ? '24h'
        : conversation.disappearingSeconds === 604800
          ? '7d'
          : 'Off',
    );
    AsyncStorage.getItem(chatSettingsStorageKey(conversation.id))
      .then((raw) => {
        if (!raw) return;
        const settings = JSON.parse(raw) as {
          autoDownload?: boolean;
          notificationTone?: unknown;
          ringtone?: unknown;
        };
        if (typeof settings.autoDownload === 'boolean') setAutoDownload(settings.autoDownload);
        const notificationTone = getStoredChatToneSelection(
          settings.notificationTone,
          'notification',
        );
        const savedRingtone = getStoredChatToneSelection(settings.ringtone, 'ringtone');
        if (notificationTone) setSoundTone(notificationTone);
        if (savedRingtone) setRingtone(savedRingtone);
      })
      .catch((error) => console.warn('Could not load chat device settings:', error));
  }, [conversation?.id, conversation?.isMuted, conversation?.disappearingSeconds]);

  useEffect(() => {
    if (conversation?.isTeam && conversation.teamPolicies) {
      setTeamPolicySettings(conversation.teamPolicies);
    }
  }, [conversation?.id, conversation?.teamPolicies]);

  useEffect(() => {
    const msgs = conversation?.messages;
    if (!msgs?.length) return;
    const recent = msgs.slice(-24);
    if (autoDownload && mediaLoadingPolicy.photos) {
      const recentImageUrls = recent
        .filter((m) => m.mediaUrl && m.mediaType === 'image')
        .map((m) => m.mediaUrl);
      if (recentImageUrls.length > 0) {
        preloadImages(recentImageUrls, 16);
      }
    }
    if (autoDownload && mediaLoadingPolicy.videos) {
      const recentVideoUrls = recent
        .filter((m) => m.mediaUrl && m.mediaType === 'video')
        .slice(-3)
        .map((m) => m.mediaUrl);
      for (const videoUrl of recentVideoUrls) {
        void preloadVideo(videoUrl);
      }
    }
  }, [conversation?.id, conversation?.messages, autoDownload, mediaLoadingPolicy.photos, mediaLoadingPolicy.videos]);

  useEffect(() => {
    if (!canSendTeamMessages) {
      setEmojiModalVisible(false);
      setMediaSheetVisible(false);
      setMediaPreviewVisible(false);
      setPreviewBatch([]);
      setSelectedMedia(null);
      setSelectedMediaType(null);
      setSelectedMediaName(null);
    } else if (!canShareTeamMedia) {
      setMediaSheetVisible(false);
      setMediaPreviewVisible(false);
      setPreviewBatch([]);
      setSelectedMedia(null);
      setSelectedMediaType(null);
      setSelectedMediaName(null);
    }
  }, [canSendTeamMessages, canShareTeamMedia]);

  const persistDeviceSettings = async (
    patch: {
      autoDownload?: boolean;
      notificationTone?: ChatToneSelection;
      ringtone?: ChatToneSelection;
    },
  ) => {
    if (!conversation) return;
    const key = chatSettingsStorageKey(conversation.id);
    const raw = await AsyncStorage.getItem(key);
    const existing = raw ? JSON.parse(raw) : {};
    await AsyncStorage.setItem(key, JSON.stringify({ ...existing, ...patch }));
  };

  const saveToneSelection = async (
    type: 'notificationTone' | 'ringtone',
    tone: ChatToneSelection,
  ): Promise<boolean> => {
    try {
      if (type === 'notificationTone') {
        await persistDeviceSettings({ notificationTone: tone });
        setSoundTone(tone);
      } else {
        await persistDeviceSettings({ ringtone: tone });
        setRingtone(tone);
      }
      playChatTone(tone);
      return true;
    } catch (error) {
      Alert.alert(
        'Could not save tone',
        error instanceof Error ? error.message : 'Please try again.',
      );
      return false;
    }
  };

  const openTonePicker = (type: 'notificationTone' | 'ringtone') => {
    Haptics.selectionAsync();
    if (Platform.OS === 'android') {
      void chooseAndroidTone(type);
    } else {
      setPreviewTone(null);
      setTonePickerType(type);
    }
  };

  const chooseAndroidTone = async (type: 'notificationTone' | 'ringtone') => {
    try {
      const selectedTone = await pickAndroidSystemTone(
        type === 'ringtone' ? 'ringtone' : 'notification',
      );
      if (selectedTone) await saveToneSelection(type, selectedTone);
    } catch (error) {
      Alert.alert(
        'Could not select device tone',
        error instanceof Error ? error.message : 'Please try again.',
      );
    }
  };

  const closeTonePicker = () => {
    stopChatTone();
    setPreviewTone(null);
    setTonePickerType(null);
  };

  const saveConversationSettings = async (
    nextMuted: boolean,
    nextDisappearing: 'Off' | '24h' | '7d',
  ) => {
    if (!conversation) return;
    const duration = nextDisappearing === '24h' ? 86400 : nextDisappearing === '7d' ? 604800 : 0;
    try {
      await updateConversationSettings(conversation.id, {
        isMuted: nextMuted,
        disappearingSeconds: duration,
      });
    } catch (error) {
      Alert.alert('Could not update chat settings', error instanceof Error ? error.message : 'Please try again.');
      setIsMuted(Boolean(conversation.isMuted));
      setDisappearingMsg(
        conversation.disappearingSeconds === 86400
          ? '24h'
          : conversation.disappearingSeconds === 604800
            ? '7d'
            : 'Off',
      );
    }
  };

  const saveTeamPolicy = async <K extends keyof TeamPolicies,>(key: K, value: TeamPolicies[K]) => {
    if (!conversation?.isTeam || currentTeamMember?.role !== 'admin' || teamPolicySaving) return;
    const previous = teamPolicySettings;
    const next = { ...previous, [key]: value };
    setTeamPolicySettings(next);
    setTeamPolicySaving(true);
    try {
      await updateTeamPolicies(conversation.id, next);
    } catch (error) {
      setTeamPolicySettings(previous);
      Alert.alert('Could not update team policy', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setTeamPolicySaving(false);
    }
  };

  const activeAccent = useMemo(() => {
    if (selectedTheme) {
      const match = themeColorOptions.find((t) => t.key === selectedTheme);
      if (match) return match.hex;
    }
    return colors.primary;
  }, [selectedTheme, colors.primary]);



  const handleInsertEmoji = (emojiStr: string) => {
    Haptics.selectionAsync();
    setDraft((prev) => {
      const next = prev + emojiStr;
      draftRef.current = next;
      return next;
    });
  };

  const handleEmojiBackspace = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setDraft((prev) => {
      if (!prev) {
        draftRef.current = '';
        return '';
      }
      const chars = Array.from(prev);
      chars.pop();
      const next = chars.join('');
      draftRef.current = next;
      return next;
    });
  };

  const handleSendSticker = (stickerUrl: string) => {
    if (!conversation || !canSendTeamMessages || !canShareTeamMedia) return;
    Haptics.selectionAsync();
    setEmojiModalVisible(false);
    sendMessage(conversation.id, '', stickerUrl, 'image', replyingTo || undefined);
    setReplyingTo(null);
  };

  const handleSendGif = (gifUrl: string) => {
    if (!conversation || !canSendTeamMessages || !canShareTeamMedia) return;
    Haptics.selectionAsync();
    setEmojiModalVisible(false);
    sendMessage(conversation.id, '', gifUrl, 'image', replyingTo || undefined);
    setReplyingTo(null);
  };

  const { chatFeedItems, chatFeedDateKeys } = useChatFeed({
    conversation,
    currentUsername: user?.username,
    currentFullName: user?.fullName,
  });

  const {
    isRecordingVoice,
    pendingVoiceNote,
    voiceRecorderRef,
    voiceWaveformRef,
    handleVoiceRecord,
    handleSendPendingVoice,
    discardPendingVoice,
  } = useVoiceRecorder({
    conversationId: conversation?.id,
    canSendTeamMessages,
    canShareTeamMedia,
    replyingTo,
    onClearReply: () => setReplyingTo(null),
    onCloseEmojiDrawer: () => setEmojiModalVisible(false),
    sendAudioMessage: async (convId, uri, reply, waveform, duration) => {
      await sendMessage(convId, '', uri, 'audio', reply, waveform, duration);
    },
  });

  const jumpToChatDate = useCallback((selectedDateKey: string) => {
    if (chatFeedItems.length === 0) return;
    let targetIndex = chatFeedDateKeys.findIndex((dateKey) => dateKey === selectedDateKey);

    // For dates without messages, jump to the oldest loaded message at the
    // beginning of the conversation.
    if (targetIndex < 0) targetIndex = chatFeedItems.length - 1;

    if (targetIndex < 0) return;
    flatListRef.current?.scrollToIndex({ index: targetIndex, animated: true, viewPosition: 0.5 });
  }, [chatFeedDateKeys, chatFeedItems]);

  const handleCreateConversationAgenda = async (values: { title: string; date: Date; dateLabel: string; timeLabel: string; duration: string; category: string; participants?: string; location?: string; meetingLink?: string }) => {
    if (!conversation) return;
    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const date = values.date;
      const response = await fetch(`${getApiBaseUrl()}/agenda`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: values.title,
          event_date: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
          date_label: values.dateLabel,
          time_label: values.timeLabel,
          duration: values.duration,
          category: values.category,
          organizer: user?.fullName || 'A conversation member',
          participants: values.participants || (conversation.isTeam ? teamMembersSubtitle : `You · ${conversation.name}`),
          location: values.location || (values.meetingLink ? 'Cloud Meeting' : 'Studio Room'),
          meeting_link: values.meetingLink || undefined,
          status: 'upcoming',
          conversation_id: conversation.id,
        }),
      });

      if (!response.ok) {
        const errorBody = await response.text().catch(() => '');
        throw new Error(errorBody || `Request failed (${response.status})`);
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Event shared', `“${values.title}” was added for everyone in ${conversation.name}.`);
    } catch (error) {
      console.warn('Could not create shared conversation event:', error);
      Alert.alert('Could not create event', 'Please try again when the server is available.');
    }
  };

  const handleSend = () => {
    if (!conversation || !canSendTeamMessages) return;
    if (editingMessage) {
      handleSaveMessageEdit();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      return;
    }
    if (selectedMedia && !canShareTeamMedia) return;
    const cleanText = draft.trim();
    if (!cleanText && !selectedMedia) return;

    draftRef.current = '';
    updateTypingState(false);
    inputContentBaseHeightRef.current = null;
    setDraft('');
    clearChatDraft(conversation.id);
    setInputHeight(44);
    setSelectedMedia(null);
    setSelectedMediaType(null);
    setSelectedMediaName(null);
    setReplyingTo(null);

    // Offline / Emergency text mode (250 texts/month without coming online)
    if (offlineSendMode && !selectedMedia && cleanText) {
      void sendOfflineEmergencyText({
        conversationId: conversation.id,
        text: cleanText,
        recipientPhone: (conversation as any)?.phone,
      }).then((res) => {
        setOfflineQuota(res.quota);
        if (!res.ok) {
          Alert.alert('Offline Text Limit', res.error || 'Could not send offline message.');
        } else if (res.queued) {
          const recipientPhone = (conversation as any)?.phone;
          if (recipientPhone) {
            Alert.alert(
              'Queued for Offline Delivery',
              `Saved (${res.quota.remaining}/${res.quota.limit} offline texts left this month). It will send automatically when signal returns, or send via cellular SMS now.`,
              [
                { text: 'Keep Queued', style: 'cancel' },
                {
                  text: 'Emergency SMS',
                  onPress: () => void openEmergencySmsFallback(recipientPhone, cleanText),
                },
              ],
            );
          } else {
            Alert.alert(
              'Queued for Offline Delivery',
              `Saved (${res.quota.remaining}/${res.quota.limit} offline texts left this month). It will deliver automatically without bringing you online once signal returns.`,
            );
          }
        }
      });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      inputRef.current?.focus();
      return;
    }

    void sendMessage(
      conversation.id,
      cleanText,
      selectedMedia || undefined,
      selectedMediaType || (selectedMedia ? 'image' : undefined),
      replyingTo || undefined,
    ).catch((error) => {
      console.warn('Could not send chat message:', error);
    });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    inputRef.current?.focus();
  };

  if (!conversation) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <View style={[styles.missing, { backgroundColor: colors.background, paddingTop: topInset }]}>
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      </View>
    );
  }

  const firstMsgDate = conversation.messages.length > 0 ? conversation.messages[0]?.createdAt : undefined;
  const chatStartDateFormatted = formatChatStartDate(firstMsgDate);

  const hasAvatar = Boolean(conversation.avatarUrl) && !imgError;
  const canSend = Boolean(draft.trim() || selectedMedia || pendingVoiceNote);

  const canvasBackground = colors.canvas;
  const composerBottomPadding = emojiModalVisible
    ? 0
    : Math.max(insets.bottom, 10);
  const composerBaseHeight = canSendTeamMessages
    ? 14 + 44 + composerBottomPadding
    : 14 + 40 + composerBottomPadding;
  const composerAreaHeight = composerBaseHeight + (emojiModalVisible ? 296 + Math.max(insets.bottom, 10) : 0);
  const rawChatBg = colors.chatBackground || '';
  const presetTint = WALLPAPER_TINTS[rawChatBg];
  const isHexBg = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(rawChatBg.trim());
  const isImageBg =
    Boolean(rawChatBg) &&
    rawChatBg !== 'none' &&
    !isDoodlePreset(rawChatBg) &&
    !isHexBg;
  const chatSceneBg = presetTint
    ? (colors.scheme === 'dark' ? presetTint.darkBg : presetTint.lightBg)
    : isHexBg
      ? rawChatBg.trim()
      : colors.background;
  const dimWallpaper = Boolean(systemPrefs.wallpaperDim);

  return (
    <View ref={rootScreenRef} collapsable={false} style={[styles.rootWrapper, { backgroundColor: hideComposer ? chatSceneBg : canvasBackground }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        keyboardVerticalOffset={0}
      >
        {/* 1. Chat Screen Container */}
        <View
          style={[
            styles.curvedSceneContainer,
            { backgroundColor: chatSceneBg },
            hideComposer && { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
          ]}
        >
          {!isImageBg && rawChatBg !== 'none' && (
            <ChatDoodleBackground
              transparent
              opacity={
                rawChatBg === DOODLE_PRESET_ACCENT
                  ? colors.scheme === 'dark'
                    ? 0.11
                    : 0.09
                  : colors.scheme === 'dark'
                    ? 0.095
                    : 0.08
              }
              variant={rawChatBg === DOODLE_PRESET_ACCENT ? 'accent' : 'default'}
              tintColor={presetTint?.glyph}
            />
          )}
          {isImageBg && (
            <>
              <Image
                source={{ uri: rawChatBg }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
              <View
                style={[
                  StyleSheet.absoluteFill,
                  { backgroundColor: colors.background, opacity: dimWallpaper ? 0.72 : 0.42 },
                ]}
                pointerEvents="none"
              />
            </>
          )}
          {dimWallpaper && !isImageBg && (
            <View
              style={[
                StyleSheet.absoluteFill,
                {
                  backgroundColor: colors.scheme === 'dark' ? '#000000' : '#0F172A',
                  opacity: colors.scheme === 'dark' ? 0.35 : 0.08,
                },
              ]}
              pointerEvents="none"
            />
          )}
          {/* Header with clear space below camera */}
          <ChatHeader
            topInset={topInset}
            conversation={conversation}
            isChannel={isChannel}
            isOfficialMiniChatChannel={isOfficialMiniChatChannel}
            activeOccasionId={activeOccasion?.id ?? null}
            channelSubtitle={channelSubtitle}
            teamMembersSubtitle={teamMembersSubtitle}
            currentUsername={user?.username}
            isTyping={typingConversationIds.has(conversation.id)}
            selectedMessageCount={selectedMessageIds.length}
            trashBinAnimating={trashBinAnimating}
            headerTrashRef={headerTrashRef}
            binScale={binScale}
            binShake={binShake}
            menuVisible={menuVisible}
            onOpenProfile={() => setProfileModalVisible(true)}
            onCancelSelection={() => setSelectedMessageIds([])}
            onPressDeleteSelected={() => setDeleteChoiceVisible(true)}
            onStartVoiceCall={() =>
              startCall({
                type: 'voice',
                callerName: conversation?.name || 'Contact',
                callerHandle: conversation?.username,
                callerAvatarUrl: conversation?.avatarUrl,
                conversationId: conversation?.id,
                teamName: conversation?.isTeam ? conversation.name : undefined,
                teamUsername: conversation?.isTeam ? conversation.username : undefined,
                teamAvatarUrl: conversation?.isTeam ? conversation.avatarUrl : undefined,
              })
            }
            onStartVideoCall={() =>
              startCall({
                type: 'video',
                callerName: conversation?.name || 'Contact',
                callerHandle: conversation?.username,
                callerAvatarUrl: conversation?.avatarUrl,
                conversationId: conversation?.id,
                teamName: conversation?.isTeam ? conversation.name : undefined,
                teamUsername: conversation?.isTeam ? conversation.username : undefined,
                teamAvatarUrl: conversation?.isTeam ? conversation.avatarUrl : undefined,
              })
            }
            onToggleMenu={() => setMenuVisible((v) => !v)}
          />

          {/* Pinned Messages Bar (centered feathered overlay right under chat header) */}
          <PinnedMessageBar
            pinnedMessages={[...(conversation?.messages || [])]
              .reverse()
              .filter((m) => m.isPinned && !m.isDeleted)}
            accentColor={activeAccent}
            getPreviewText={(msg) => msg.text || getReplyPreviewLabel(msg)}
            onJumpToMessage={(messageId) =>
              handlePressQuotedReply({ id: messageId, sender: 'them', senderName: '', text: '' })
            }
            onUnpin={(msg) => {
              if (!conversation) return;
              void pinMessage(conversation.id, msg.id, false).catch(reportMessageActionError);
            }}
          />

          {/* Message Thread List */}
          <FlatList
            ref={flatListRef}
            inverted={chatFeedItems.length > 0}
            data={chatFeedItems}
            keyExtractor={(item) => (item.type === 'single' ? item.message.id : item.id)}
            onScrollToIndexFailed={(info) => {
              flatListRef.current?.scrollToOffset({
                offset: info.averageItemLength * info.index,
                animated: true,
              });
            }}
            renderItem={({ item, index }) => {
              const itemDateKey = chatFeedDateKeys[index];
              const nextItem = chatFeedItems[index + 1];
              const nextDateKey = nextItem ? chatFeedDateKeys[index + 1] : null;
              const showDateSeparator =
                itemDateKey !== null &&
                nextItem !== undefined &&
                itemDateKey !== nextDateKey;

              return (
                <>
                  <SwipeableBubble
                    item={item}
                    accentColor={activeAccent}
                    autoDownloadMedia={autoDownload}
                    mediaLoadingPolicy={mediaLoadingPolicy}
                    isHighlighted={
                      item.type === 'single'
                        ? highlightedMessageId === item.message.id
                        : item.messages.some((m) => m.id === highlightedMessageId)
                    }
                    onReply={handleReply}
                    onQuickReply={handleQuickReply}
                    onLongPressMessage={openMessageActions}
                    showActions={item.type === 'single' && messageActionTarget?.id === item.message.id}
                    conversationId={conversation.id}
                    conversationIsTeam={Boolean(conversation.isTeam)}
                    onEditMessage={(message) => {
                      draftRef.current = message.text;
                      setDraft(message.text);
                      setEditingMessage(message);
                      setReplyingTo(null);
                      setSelectedMedia(null);
                      setSelectedMediaType(null);
                      setSelectedMediaName(null);
                      setMessageActionTarget(null);
                      inputRef.current?.focus();
                    }}
                    onPinMessage={(message) => {
                      setMessageActionTarget(null);
                      void pinMessage(conversation.id, message.id, !message.isPinned).catch(reportMessageActionError);
                    }}
                    onDeleteMessage={beginDeleteSelection}
                    onReactToMessage={handleMessageReaction}
                    onDismissActions={() => setMessageActionTarget(null)}
                    isSelecting={selectedMessageIds.length > 0}
                    isSelected={item.type === 'single'
                      ? selectedMessageIds.includes(item.message.id)
                      : item.messages.some((message) => selectedMessageIds.includes(message.id))}
                    isThrowingToBin={item.type === 'single'
                      ? throwingMessageIds.includes(item.message.id)
                      : item.messages.some((message) => throwingMessageIds.includes(message.id))}
                    registerRowRef={registerMessageRowRef}
                    onSelectMessages={toggleSelectedMessages}
                    onPressQuotedReply={handlePressQuotedReply}
                    onPressMedia={handlePressMedia}
                    onPressContact={setSharedContact}
                  />
                  {showDateSeparator && (
                    <View style={styles.messageDateSeparatorContainer}>
                      {itemDateKey && (
                        <ChatDateJump
                          dateKey={itemDateKey}
                          label={formatMessageDate(itemDateKey)}
                          onSelectDate={jumpToChatDate}
                        />
                      )}
                    </View>
                  )}
                </>
              );
            }}
            contentContainerStyle={[
              styles.messageList,
              { paddingBottom: 16, paddingTop: 12 },
              (colors.compactBubbles || colors.compactUi) && { gap: 6, paddingHorizontal: 10 },
              chatFeedItems.length === 0 && styles.emptyListContent,
            ]}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            scrollEnabled={chatFeedItems.length > 0}
            onTouchStart={() => {
              if (emojiModalVisible) setEmojiModalVisible(false);
            }}
            onScrollBeginDrag={() => {
              if (emojiModalVisible) setEmojiModalVisible(false);
            }}
            ListFooterComponent={
              chatFeedItems.length > 0 ? (
                <View style={styles.chatStartContainer}>
                  <View
                    style={[
                      styles.chatStartAvatarCard,
                      {
                        backgroundColor:
                          colors.scheme === 'dark'
                            ? 'rgba(28,33,40,0.76)'
                            : 'rgba(255,255,255,0.68)',
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <View style={{ marginBottom: 4 }}>
                      <Avatar conversation={conversation} size={60} showStatusDot={false} />
                    </View>

                    <Text style={[styles.chatStartName, { color: colors.foreground }]}>
                      {conversation.name}
                    </Text>

                    <Text style={[styles.chatStartSubtext, { color: colors.mutedForeground }]}>
                      {conversation.isTeam
                        ? `Team created by ${conversation.teamMembers?.find((m) => m.role === 'admin')?.name || 'an Admin'}`
                        : `This is the beginning of your conversation with ${conversation.name.split(' ')[0]}`}
                    </Text>

                    <View style={[styles.chatStartDateBadge, { backgroundColor: colors.background, borderColor: colors.border }]}>
                      <Ionicons name="calendar-outline" size={13} color={activeAccent} />
                      <Text style={[styles.chatStartDateText, { color: colors.foreground }]}>
                        {chatStartDateFormatted}
                      </Text>
                    </View>
                  </View>
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              <View style={styles.emptyThread}>
                {isOfficialMiniChatChannel ? (
                  <MiniChatAppIcon
                    iconId={resolveAppIconId(systemPrefs.appIcon ?? 'auto', activeOccasion?.id ?? null)}
                    size={56}
                  />
                ) : (
                  <View style={[styles.emptyThreadIcon, { backgroundColor: colors.accent }]}>
                    <Ionicons
                      name={isChannel ? 'megaphone-outline' : 'sparkles-outline'}
                      size={24}
                      color={colors.foreground}
                    />
                  </View>
                )}
                <Text style={[styles.emptyThreadTitle, { color: colors.foreground, marginTop: isOfficialMiniChatChannel ? 10 : 0 }]}>
                  {isOfficialMiniChatChannel
                    ? 'MiniChat Updates'
                    : conversation.conversationType === 'saved'
                      ? 'Me'
                      : isChannel
                        ? conversation.name
                        : `Say hello to ${conversation.name.split(' ')[0]}`}
                </Text>
                <Text style={[styles.emptyThreadCopy, { color: colors.mutedForeground }]}>
                  {isOfficialMiniChatChannel
                    ? 'Official announcements, release notes, and new features will appear here.'
                    : isChannel
                      ? 'Broadcast updates from this channel will appear here.'
                      : t('messages.startConversation')}
                </Text>
              </View>
            }
          />

          {/* Reply preview bar */}
          {canSendTeamMessages && Boolean(replyingTo) && (
            <ReplyPreviewBar
              replyingTo={replyingTo!}
              avatarUrl={replyingTo?.sender === 'me' ? user?.avatarUrl : conversation?.avatarUrl}
              avatarName={replyingTo?.sender === 'me' ? (user?.fullName || 'You') : (replyingTo?.senderName || conversation?.name || 'Contact')}
              senderLabel={replyingTo?.sender === 'me' ? 'You' : (replyingTo?.senderName || conversation?.name || 'Contact')}
              previewText={replyingTo?.text || getReplyPreviewLabel(replyingTo!)}
              accentColor={activeAccent}
              onClose={() => setReplyingTo(null)}
            />
          )}

          {/* Attachment preview bar if media is chosen (sits on top of the curved edges inside the chat card) */}
          {canSendTeamMessages && Boolean(selectedMedia) && (
            <View style={[styles.mediaPreviewBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {selectedMediaType === 'contact' ? (
                <View style={[styles.mediaPreviewThumb, { backgroundColor: 'rgba(129, 140, 248, 0.15)', justifyContent: 'center', alignItems: 'center' }]}>
                  <Ionicons name="person" size={20} color="#818CF8" />
                </View>
              ) : selectedMediaType === 'audio' ? (
                <View style={[styles.mediaPreviewThumb, { backgroundColor: 'rgba(255, 107, 85, 0.15)', justifyContent: 'center', alignItems: 'center' }]}>
                  <Ionicons name="mic" size={20} color="#FF6B55" />
                </View>
              ) : selectedMediaType === 'document' ? (
                <View style={[styles.mediaPreviewThumb, { backgroundColor: 'rgba(251, 191, 36, 0.15)', justifyContent: 'center', alignItems: 'center' }]}>
                  <Ionicons name="document-text" size={20} color="#FBBF24" />
                </View>
              ) : (
                <Image source={{ uri: selectedMedia! }} style={styles.mediaPreviewThumb} contentFit="cover" />
              )}
              <View style={styles.mediaPreviewInfo}>
                <Text style={[styles.mediaPreviewTitle, { color: colors.foreground }]} numberOfLines={1}>
                  {selectedMediaName || (selectedMediaType === 'video' ? 'Attached Video' : selectedMediaType === 'document' ? 'Attached Document' : selectedMediaType === 'contact' ? 'Shared Contact' : selectedMediaType === 'audio' ? 'Attached Audio' : 'Attached Image')}
                </Text>
                <Text style={[styles.mediaPreviewHint, { color: colors.mutedForeground }]}>Ready to send with message</Text>
              </View>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setSelectedMedia(null);
                  setSelectedMediaType(null);
                  setSelectedMediaName(null);
                }}
                style={[styles.mediaPreviewRemoveBtn, { backgroundColor: colors.muted }]}
                hitSlop={6}
              >
                <Ionicons name="close" size={14} color={colors.foreground} />
              </Pressable>
            </View>
          )}

          {hideComposer && (
            <View
              pointerEvents="none"
              style={{
                paddingTop: 4,
                paddingBottom: Math.max(insets.bottom - 16, 10),
                paddingHorizontal: 20,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text
                style={{
                  fontSize: 11.5,
                  color: colors.mutedForeground,
                  opacity: 0.72,
                  textAlign: 'center',
                }}
              >
                {isOfficialMiniChatDm
                  ? 'Only MiniChat can send messages in this chat'
                  : 'Only channel admins can post in this channel'}
              </Text>
            </View>
          )}
        </View>

        {/* 2. Bottom Composer Area sitting on the Canvas Background */}
        {!hideComposer && (
          <ChatComposer
            canvasBackground={canvasBackground}
            composerAreaHeight={composerAreaHeight}
            composerBottomPadding={composerBottomPadding}
            canSendTeamMessages={canSendTeamMessages}
            canShareTeamMedia={canShareTeamMedia}
            isBlocked={Boolean(conversation?.isBlocked)}
            isChannel={isChannel}
            activeAccent={activeAccent}
            draft={draft}
            editingMessage={editingMessage}
            selectedMedia={selectedMedia}
            pendingVoiceNote={pendingVoiceNote}
            isRecordingVoice={isRecordingVoice}
            canSend={canSend}
            emojiModalVisible={emojiModalVisible}
            inputRef={inputRef}
            voiceRecorderRef={voiceRecorderRef}
            voiceWaveformRef={voiceWaveformRef}
            onCancelEditing={() => {
              setEditingMessage(null);
              setDraft('');
              draftRef.current = '';
              inputContentBaseHeightRef.current = null;
              setInputHeight(44);
            }}
            onDiscardPendingVoice={discardPendingVoice}
            onOpenMediaSheet={() => {
              if (emojiModalVisible) setEmojiModalVisible(false);
              setMediaSheetVisible(true);
            }}
            onInputFocus={() => {
              setMessageActionTarget(null);
              if (emojiModalVisible) setEmojiModalVisible(false);
            }}
            onInputBlur={() => updateTypingState(false)}
            onChangeDraft={(text) => {
              if (!canSendTeamMessages) return;
              updateTypingState(Boolean(text.trim()));
              draftRef.current = text;
              setDraft(text);
              if (!editingMessage) {
                setChatDraft(conversation?.id, text);
              }
            }}
            onSend={handleSend}
            onSendPendingVoice={() => void handleSendPendingVoice()}
            onToggleVoiceRecord={handleVoiceRecord}
            onToggleEmojiDrawer={() => setEmojiModalVisible((prev) => !prev)}
            onInsertEmoji={handleInsertEmoji}
            onSendSticker={handleSendSticker}
            onSendGif={handleSendGif}
            onEmojiBackspace={handleEmojiBackspace}
          />
        )}

        {/* 5. Modular Attach Media & Content Modal */}
        <AttachMediaModal
          visible={mediaSheetVisible}
          onOpenAgenda={() => setAgendaModalVisible(true)}
          onClose={() => {
            setMediaSheetVisible(false);
            if (Platform.OS !== 'ios' && previewAfterAttachDismissRef.current) {
              previewAfterAttachDismissRef.current = false;
              setTimeout(() => setMediaPreviewVisible(true), 350);
            }
          }}
          onDismiss={() => {
            if (Platform.OS === 'ios' && previewAfterAttachDismissRef.current) {
              previewAfterAttachDismissRef.current = false;
              setTimeout(() => setMediaPreviewVisible(true), 100);
            }
          }}
          alreadySelectedCount={previewBatch.length}
          onSelectMedia={(uri, type, name) => {
            const item: SelectedMediaItem = {
              id: `media_${Date.now()}`,
              uri,
              type,
              name: name || undefined,
            };
            if (!mediaPreviewVisible) previewAfterAttachDismissRef.current = true;
            setPreviewBatch([item]);
          }}
          onSelectMediaBatch={(batch) => {
            if (batch.length > 0) {
              if (!mediaPreviewVisible) previewAfterAttachDismissRef.current = true;
              setPreviewBatch((prev) => {
                const combined = [...prev, ...batch].slice(0, 10);
                return combined;
              });
            }
          }}
          activeAccent={activeAccent}
        />

        {/* 6. Multi-Media Preview & Caption Modal before sending */}
        {mediaPreviewVisible && <MediaPreviewModal
          visible
          items={previewBatch}
          onClose={() => {
            setMediaPreviewVisible(false);
            setPreviewBatch([]);
          }}
          onAddMore={() => {
            if (canSendTeamMessages && canShareTeamMedia) setMediaSheetVisible(true);
          }}
          recipientName={conversation.name}
          activeAccent={activeAccent}
          defaultViewLimit={
            systemPrefs.defaultViewLimit === 1 || systemPrefs.defaultViewLimit === 2
              ? systemPrefs.defaultViewLimit
              : null
          }
          onSend={async (finalItems) => {
            if (!conversation || finalItems.length === 0 || !canSendTeamMessages || !canShareTeamMedia) return;
            setMediaPreviewVisible(false);
            setPreviewBatch([]);

            await Promise.all(finalItems.map((item) => {
              const rawText = item.type === 'contact'
                ? [
                    item.contact?.name || item.name || 'Shared Contact',
                    item.contact?.phone,
                    item.contact?.email,
                    item.caption || item.contact?.note,
                  ].filter(Boolean).join(' • ')
                : item.caption || '';
              const text = item.viewLimit
                ? encodeEphemeralText(rawText, item.viewLimit)
                : rawText;
              return sendMessage(
                conversation.id,
                text,
                item.type === 'contact' ? undefined : item.uri,
                item.type,
                replyingTo || undefined,
              );
            }));
            setReplyingTo(null);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          }}
        />}

        <Modal
          visible={sharedContact !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setSharedContact(null)}
        >
          <Pressable
            onPress={() => setSharedContact(null)}
            style={{
              flex: 1,
              justifyContent: 'center',
              padding: 24,
              backgroundColor: 'rgba(0, 0, 0, 0.55)',
            }}
          >
            <Pressable
              onPress={(event) => event.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: 420,
                alignSelf: 'center',
                padding: 22,
                borderRadius: 24,
                backgroundColor: colors.background,
                borderWidth: 1,
                borderColor: colors.border,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 20 }}>
                <View
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 18,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: activeAccent + '22',
                    marginRight: 14,
                  }}
                >
                  <Ionicons name="person" size={28} color={activeAccent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: colors.foreground,
                      fontFamily: colors.systemFontFamilyBold,
                      fontSize: 20,
                    }}
                    numberOfLines={2}
                  >
                    {sharedContact?.name}
                  </Text>
                  <Text style={{ color: colors.mutedForeground, marginTop: 3 }}>Shared contact</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close contact details"
                  onPress={() => setSharedContact(null)}
                  hitSlop={10}
                >
                  <Ionicons name="close" size={22} color={colors.mutedForeground} />
                </Pressable>
              </View>

              {sharedContact?.phone && (
                <View style={{ marginBottom: 12 }}>
                  <Text style={{ color: colors.mutedForeground, fontSize: 12, marginBottom: 3 }}>PHONE</Text>
                  <Text style={{ color: colors.foreground, fontSize: 16 }}>{sharedContact.phone}</Text>
                </View>
              )}
              {sharedContact?.email && (
                <View style={{ marginBottom: 12 }}>
                  <Text style={{ color: colors.mutedForeground, fontSize: 12, marginBottom: 3 }}>EMAIL</Text>
                  <Text style={{ color: colors.foreground, fontSize: 16 }}>{sharedContact.email}</Text>
                </View>
              )}
              {sharedContact?.note && (
                <Text style={{ color: colors.foreground, marginBottom: 16 }}>{sharedContact.note}</Text>
              )}
              {!sharedContact?.phone && !sharedContact?.email && (
                <Text style={{ color: colors.mutedForeground, marginBottom: 8 }}>
                  This shared contact has no phone number or email address.
                </Text>
              )}

              <View style={{ flexDirection: 'row', marginTop: 12 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Call shared contact"
                  disabled={!sharedContact?.phone}
                  onPress={() => void openSharedContactAction('call')}
                  style={{
                    flex: 1,
                    minHeight: 48,
                    borderRadius: 15,
                    backgroundColor: sharedContact?.phone ? '#22C55E' : colors.muted,
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'row',
                    marginRight: 8,
                    opacity: sharedContact?.phone ? 1 : 0.55,
                  }}
                >
                  <Ionicons name="call" size={17} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontFamily: colors.systemFontFamilyBold, marginLeft: 8 }}>Call</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Message shared contact"
                  disabled={!sharedContact?.phone && !sharedContact?.email}
                  onPress={() => void openSharedContactAction('message')}
                  style={{
                    flex: 1,
                    minHeight: 48,
                    borderRadius: 15,
                    backgroundColor: sharedContact?.phone || sharedContact?.email ? activeAccent : colors.muted,
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'row',
                    marginLeft: 8,
                    opacity: sharedContact?.phone || sharedContact?.email ? 1 : 0.55,
                  }}
                >
                  <Ionicons name="chatbubble" size={17} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontFamily: colors.systemFontFamilyBold, marginLeft: 8 }}>Message</Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </Modal>

        {/* Popover Dropdown anchored directly below the 3 dots */}
        <ChatOptionsPopover
          visible={menuVisible}
          topInset={topInset}
          isChannel={isChannel}
          conversationName={conversation.name}
          onClose={() => setMenuVisible(false)}
          onOpenProfile={() => setProfileModalVisible(true)}
          onOpenSharedMedia={() => setSharedMediaModalVisible(true)}
          onOpenSettings={() => setSettingsVisible(true)}
          onLeaveChannel={async () => {
            await leaveConversation(conversation.id);
            router.back();
          }}
          onDeleteChannel={async () => {
            await clearConversationMessages(conversation.id);
            await leaveConversation(conversation.id);
            router.back();
          }}
        />

        {/* Interactive Chat Settings Modal */}
        <ChatSettingsModal
          visible={settingsVisible}
          onClose={() => setSettingsVisible(false)}
          conversation={conversation}
          activeAccent={activeAccent}
          isTeamAdmin={currentTeamMember?.role === 'admin'}
          teamPolicySaving={teamPolicySaving}
          teamPolicySettings={teamPolicySettings}
          onSaveTeamPolicy={(key, value) => void saveTeamPolicy(key, value)}
          isMuted={isMuted}
          onToggleMute={(val) => {
            setIsMuted(val);
            void saveConversationSettings(val, disappearingMsg);
          }}
          soundTone={soundTone}
          ringtone={ringtone}
          disappearingMsg={disappearingMsg}
          onChangeDisappearing={(opt) => {
            setDisappearingMsg(opt);
            void saveConversationSettings(isMuted, opt);
          }}
          autoDownload={autoDownload}
          onToggleAutoDownload={(val) => {
            setAutoDownload(val);
            void persistDeviceSettings({ autoDownload: val }).catch((error) => {
              Alert.alert(
                'Could not save media setting',
                error instanceof Error ? error.message : 'Please try again.',
              );
            });
          }}
          tonePickerType={tonePickerType}
          previewTone={previewTone}
          onOpenTonePicker={openTonePicker}
          onCloseTonePicker={closeTonePicker}
          onSelectPreviewTone={setPreviewTone}
          onConfirmTone={(type, tone) => {
            void saveToneSelection(type, tone).then((saved) => {
              if (saved) {
                setTonePickerType(null);
                setPreviewTone(null);
              }
            });
          }}
        />


        {profileModalVisible && (isChannel ? (
          <ChannelInfoModal
            visible={profileModalVisible}
            onClose={() => setProfileModalVisible(false)}
            conversation={conversation}
            onOpenSharedMedia={() => setSharedMediaModalVisible(true)}
          />
        ) : conversation.isTeam ? (
          <GroupProfileModal
            visible={profileModalVisible}
            onClose={() => setProfileModalVisible(false)}
            conversation={conversation}
          />
        ) : (
          <UserProfileModal
            visible={profileModalVisible}
            onClose={() => setProfileModalVisible(false)}
            conversation={conversation}
          />
        ))}

        {/* Shared Media Modal (Grouped Media, Files, Links) */}
        {sharedMediaModalVisible && <SharedMediaModal
          visible
          onClose={() => setSharedMediaModalVisible(false)}
          conversation={conversation}
        />}

        <Modal visible={deleteChoiceVisible} transparent animationType="slide" onRequestClose={cancelDeleteChoice}>
          <Pressable onPress={cancelDeleteChoice} style={styles.deleteChoiceOverlay}>
            <Pressable onPress={(event) => event.stopPropagation()} style={[styles.deleteChoiceSheet, { backgroundColor: colors.background, borderColor: colors.border, paddingTop: 0 }]}>
              <ModalSheetHandle />
              <View style={styles.deleteChoiceHeader}>
                <View style={styles.deleteChoiceHeading}>
                  <Text style={[styles.deleteChoiceEyebrow, { color: activeAccent }]}>CONVERSATION</Text>
                  <Text style={[styles.deleteChoiceTitle, { color: colors.foreground }]}>Delete {selectedMessageIds.length === 1 ? 'message' : `${selectedMessageIds.length} messages`}?</Text>
                </View>
                <ModalCloseButton onPress={cancelDeleteChoice} />
              </View>
              <Text style={[styles.deleteChoiceCopy, { color: colors.mutedForeground }]}>Choose who the selected messages should be removed for.</Text>
              <Pressable onPress={() => void deleteSelectedMessages('me')} style={styles.deleteChoiceAction}>
                <Ionicons name="person-outline" size={21} color={colors.foreground} /><Text style={[styles.deleteChoiceActionText, { color: colors.foreground }]}>Delete for me</Text>
              </Pressable>
              {canDeleteSelectedForEveryone && (
                <Pressable onPress={() => void deleteSelectedMessages('everyone')} style={styles.deleteChoiceAction}>
                  <Ionicons name="people-outline" size={21} color="#EF4444" /><Text style={[styles.deleteChoiceActionText, { color: '#EF4444' }]}>Delete for everyone</Text>
                </Pressable>
              )}
            </Pressable>
          </Pressable>
        </Modal>

        {/* Story Viewer Modal (When tapping quoted status replies in chat) */}
        {viewingStory && (
          <StoryViewerModal
            visible={storyViewerVisible}
            initialIndex={0}
            stories={[viewingStory]}
            onClose={() => {
              setStoryViewerVisible(false);
              setViewingStory(null);
            }}
            onUpdateStories={(updated) => {
              if (updated.length > 0) setViewingStory(updated[0]);
            }}
          />
        )}

        {/* Fullscreen Media Viewer Modal (Images and Videos) */}
        {viewingMedia && <MediaViewerModal
          visible
          onClose={() => setViewingMedia(null)}
          mediaUrl={viewingMedia?.uri}
          mediaType={viewingMedia?.type}
          senderName={viewingMedia?.senderName}
          timestamp={viewingMedia?.timestamp}
          caption={viewingMedia?.caption}
          items={viewingMedia?.items}
          initialIndex={viewingMedia?.initialIndex}
          autoPlayGifs={mediaLoadingPolicy.autoplayGifs}
        />}
      </KeyboardAvoidingView>
      <OfflineModeFloatingBadge
        visible={offlineSendMode && !hideComposer && canSendTeamMessages}
        quota={offlineQuota}
        accentColor={activeAccent}
        onGoOnline={() => {
          setOfflineSendModeState(false);
          void setOfflineSendMode(false);
        }}
      />
      {flyingDeleteGhosts.length > 0 && (
        <View style={[StyleSheet.absoluteFill, { zIndex: 999, elevation: 999 }]} pointerEvents="none">
          {flyingDeleteGhosts.map((ghost) => (
            <FlyingDeleteBubble key={ghost.id} ghost={ghost} accentColor={activeAccent} />
          ))}
        </View>
      )}
    </View>
  );
}

