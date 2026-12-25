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
import { Message, normalizeServerMediaUrl, ReplyTarget, TeamPolicies, useChat } from '@/context/chat-context';
import { BackButton } from '@/components/BackButton';
import { ChatDoodleBackground, DOODLE_PRESET_ACCENT, isDoodlePreset, setBottomOverlayClipDisabled, WALLPAPER_TINTS } from '@/components/ChatDoodleBackground';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { AttachMediaModal } from '@/components/chat/AttachMediaModal';
import { MediaPreviewModal, SelectedMediaItem } from '@/components/chat/MediaPreviewModal';
import { MediaViewerModal } from '@/components/chat/MediaViewerModal';
import { UserProfileModal } from '@/components/chat/UserProfileModal';
import { GroupProfileModal } from '@/components/chat/GroupProfileModal';
import { ChannelInfoModal } from '@/components/chat/ChannelInfoModal';
import { SharedMediaModal } from '@/components/chat/SharedMediaModal';
import { ChatDateJump, TypingIndicator } from '@/components/chat/chat-helpers';
import { DocumentAttachment, LiveRecordingField, VoiceMessageAttachment, VoicePreviewField } from '@/components/chat/ChatMediaAttachments';
import { DocumentPreviewCard } from '@/components/chat/DocumentPreviewCard';
import { LinkifiedMessageText, LinkPreviewCard, extractFirstUrl } from '@/components/chat/LinkPreviewCard';
import { useTranslation } from '@/i18n/translations';
import { ViewOnceBubble } from '@/components/chat/ViewOnceBubble';
import { MessageTick } from '@/components/chat/MessageTick';
import { encodeEphemeralText, parseEphemeralText, type EphemeralViewLimit } from '@/utils/chatEnhancements';
import { ChatMediaTile, getMediaMosaicRows } from '@/components/chat/ChatMediaTile';
import {
  getMediaTailCorner,
  PointyMediaTail,
  StyledBubbleFrame,
  StyledMessageBubble,
} from '@/components/chat/StyledMessageBubble';
import { styles } from '@/components/chat/chat-thread-styles';
import { StoryViewerModal, StatusStory } from '@/components/stories';
import { EmojiKeyboardDrawer, KeyboardGlyphIcon } from '@/components/EmojiKeyboardDrawer';
import { useCall } from '@/context/call-context';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import { useChatTyping } from '@/hooks/chat/useChatTyping';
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
import { UserAvatar, Avatar } from '@/components/UserAvatar';
import { MiniChatAppIcon, resolveAppIconId } from '@/components/AppIcons';
import { useActiveOccasion } from '@/components/SeasonalDecor';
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

let ExpoAudio: any;
try {
  ExpoAudio = require('expo-audio');
} catch {
  ExpoAudio = null;
}

function formatMessageTime(date: string) {
  return new Date(date).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

type SharedContact = {
  name: string;
  phone?: string;
  email?: string;
  note?: string;
};

const SHARED_CONTACT_PREFIX = 'mini-chat-contact:';

function getSharedContact(text?: string): SharedContact | null {
  if (!text) return null;

  if (text.startsWith(SHARED_CONTACT_PREFIX)) {
    try {
      const parsed: unknown = JSON.parse(text.slice(SHARED_CONTACT_PREFIX.length));
      if (typeof parsed === 'object' && parsed !== null && 'name' in parsed && typeof parsed.name === 'string') {
        return {
          name: parsed.name,
          phone: 'phone' in parsed && typeof parsed.phone === 'string' ? parsed.phone : undefined,
          email: 'email' in parsed && typeof parsed.email === 'string' ? parsed.email : undefined,
          note: 'note' in parsed && typeof parsed.note === 'string' ? parsed.note : undefined,
        };
      }
    } catch (error) {
      console.warn('Could not read shared contact details:', error);
    }
    return { name: 'Shared Contact' };
  }

  const [name, ...details] = text.split(' • ');
  const phone = details.find((detail) => /[+\d][\d\s().-]{5,}/.test(detail));
  const email = details.find((detail) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(detail));
  return {
    name: name || 'Shared Contact',
    phone,
    email,
    note: details.filter((detail) => detail !== phone && detail !== email).join(' • ') || undefined,
  };
}

function getMessageDateKey(dateInput: string | Date): string | null {
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return null;

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatMessageDate(dateKey: string): string {
  const today = new Date();
  const todayKey = getMessageDateKey(today);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const yesterdayKey = getMessageDateKey(yesterday);

  if (dateKey === todayKey) return 'Today';
  if (dateKey === yesterdayKey) return 'Yesterday';

  const [year, month, day] = dateKey.split('-').map(Number);
  if (!year || !month || !day) return '';
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${day} ${monthNames[month - 1]} ${year}`;
}

function formatChatStartDate(dateStr?: string): string {
  if (!dateStr) return 'Today';
  const target = new Date(dateStr);
  if (isNaN(target.getTime())) return 'Today';

  const now = new Date();
  const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const nowDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((nowDay.getTime() - targetDay.getTime()) / (1000 * 60 * 60 * 24));
  const diffYears = now.getFullYear() - target.getFullYear();

  const day = target.getDate().toString().padStart(2, '0');
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = monthNames[target.getMonth()];
  const year = target.getFullYear();
  const formattedDate = `${day} ${month} ${year}`;

  if (diffDays === 0) {
    return 'Today';
  } else if (diffDays === 1) {
    return 'Yesterday';
  } else if (diffYears === 0) {
    return formattedDate;
  } else if (diffYears === 1) {
    return `${formattedDate} · Last year`;
  } else {
    return `${formattedDate} · ${diffYears} years ago`;
  }
}

function isEmojiOnly(str: string): boolean {
  if (!str) return false;
  const clean = str.trim();
  if (!clean) return false;
  const emojiRegex = /^(\p{Extended_Pictographic}|\p{Emoji_Presentation}|\p{Emoji_Modifier}|\p{Emoji_Component}|\s)+$/u;
  return emojiRegex.test(clean) && clean.length <= 20;
}

function getReplyPreviewLabel(message?: Message | ReplyTarget | null): string {
  if (!message) return 'Message';
  if (message.mediaType === 'coffee_match') return '☕ Coffee break pairing';
  if (message.mediaType === 'contact') {
    return `👤 ${getSharedContact(message.text)?.name || 'Contact Card'}`;
  }
  if (message.mediaType === 'audio' || /\.(mp3|m4a|wav|aac|ogg)(\?.*)?$/i.test(message.mediaUrl || '')) {
    return '🎙 Audio';
  }
  const isVideo = message.mediaType === 'video' || (Boolean(message.mediaUrl) && /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(message.mediaUrl!));
  if (isVideo) return 'Video';
  const trimmedText = message.text?.trim() || '';
  if (trimmedText === '🎥 Video') return 'Video';
  if (trimmedText === '📷 Photo') return 'Photo';
  if (
    trimmedText &&
    trimmedText.toLowerCase() !== 'image attachment' &&
    trimmedText.toLowerCase() !== 'video attachment'
  ) {
    return trimmedText;
  }
  if (message.mediaType === 'image') {
    if (message.mediaUrl?.endsWith('.gif') || message.mediaUrl?.includes('giphy') || message.mediaUrl?.includes('tenor')) {
      return 'GIF';
    }
    return 'Photo';
  }
  if (message.mediaType === 'document') return 'Document';
  if (message.mediaType === 'contact') return '👤 Contact Card';
  if (message.mediaType === 'video_call') return '📹 Video Call';
  if (message.mediaType === 'voice_call') return '📞 Voice Call';
  if (message.mediaUrl) {
    if (message.mediaUrl.endsWith('.gif') || message.mediaUrl.includes('giphy') || message.mediaUrl.includes('tenor')) {
      return 'GIF';
    }
    return 'Photo';
  }
  return 'Message';
}

function QuotedReplyPreview({
  replyTo,
  accentColor,
  onPress,
  autoDownloadMedia,
  mediaLoadingPolicy,
}: {
  replyTo: NonNullable<Message['replyTo']>;
  accentColor: string;
  onPress?: (replyTo: NonNullable<Message['replyTo']>) => void;
  autoDownloadMedia: boolean;
  mediaLoadingPolicy: MediaLoadingPolicy;
}) {
  const colors = useColors();
  const rawName = replyTo.senderName?.trim() || '';
  const displaySender = rawName || 'Contact';
  const labelText = getReplyPreviewLabel(replyTo);
  const isAudio = replyTo.mediaType === 'audio' || /\.(mp3|m4a|wav|aac|ogg)(\?.*)?$/i.test(replyTo.mediaUrl || '');
  const isVideo = !isAudio && (replyTo.mediaType === 'video' || (Boolean(replyTo.mediaUrl) && /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(replyTo.mediaUrl!)));
  const resolvedReplyUri = normalizeServerMediaUrl(replyTo.mediaUrl);
  const canLoadReplyPreview = autoDownloadMedia &&
    (isVideo ? mediaLoadingPolicy.videos : mediaLoadingPolicy.photos);

  return (
    <Pressable
      onPress={() => {
        if (onPress) {
          onPress(replyTo);
        }
      }}
      style={({ pressed }) => [
        styles.quotedReplyBox,
        {
          backgroundColor:
            colors.scheme === 'dark'
              ? (pressed ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.09)')
              : (pressed ? 'rgba(17, 32, 42, 0.14)' : 'rgba(17, 32, 42, 0.08)'),
          borderWidth: 0,
          borderColor: 'transparent',
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={styles.quotedReplyContent}>
        <Text style={[styles.quotedReplySender, { color: accentColor }]} numberOfLines={1}>
          {displaySender}
        </Text>
        <Text style={[styles.quotedReplyText, { color: colors.mutedForeground }]} numberOfLines={1}>
          {labelText}
        </Text>
      </View>
      {Boolean(resolvedReplyUri && canLoadReplyPreview) && (
        <View style={styles.quotedReplyThumbWrap}>
          {isVideo ? (
            <View style={styles.quotedReplyThumb}>
              <Video
                source={{ uri: (resolvedReplyUri || '').includes('#t=') ? (resolvedReplyUri || '') : `${resolvedReplyUri || ''}#t=0.001` }}
                style={styles.quotedReplyVideoInner}
                videoStyle={{ objectFit: 'cover', width: '100%', height: '100%' } as any}
                resizeMode={ResizeMode.COVER}
                useNativeControls={false}
                isLooping={false}
                shouldPlay={false}
                positionMillis={100}
              />
              <View style={styles.quotedVideoBadge}>
                <Ionicons name="play" size={10} color="#FFFFFF" />
              </View>
            </View>
          ) : (
            <Image
              source={{ uri: resolvedReplyUri }}
              style={styles.quotedReplyThumb}
              contentFit="cover"
              cachePolicy="memory-disk"
              autoplay={mediaLoadingPolicy.autoplayGifs}
              onLoad={() => markImageLoaded(resolvedReplyUri)}
            />
          )}
        </View>
      )}
    </Pressable>
  );
}

export type ChatFeedItem =
  | { type: 'single'; message: Message }
  | {
      type: 'media_group';
      id: string;
      messages: Message[];
      sender: 'me' | 'them';
      createdAt: string;
      status: 'sent' | 'read' | 'blocked';
    };

function getChatFeedItemCreatedAt(item: ChatFeedItem): string {
  return item.type === 'single' ? item.message.createdAt : item.createdAt;
}

type MediaLoadingPolicy = {
  photos: boolean;
  videos: boolean;
  documents: boolean;
  voice: boolean;
  autoplayVideos: boolean;
  autoplayGifs: boolean;
};

function getMediaCornerRadii(bubbleStyle: string, mine: boolean) {
  const r = bubbleStyle === 'neo' ? 10 : bubbleStyle === 'elevated' ? 12 : 16;
  if (bubbleStyle === 'line') {
    return {
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      borderBottomLeftRadius: 16,
      borderBottomRightRadius: 16,
    };
  }
  const tailCornerR = Math.min(r, 12);
  if (bubbleStyle === 'leaf') {
    return {
      borderTopLeftRadius: mine ? r : tailCornerR,
      borderTopRightRadius: mine ? tailCornerR : r,
      borderBottomLeftRadius: r,
      borderBottomRightRadius: r,
    };
  }
  return {
    borderTopLeftRadius: r,
    borderTopRightRadius: r,
    borderBottomLeftRadius: mine ? r : tailCornerR,
    borderBottomRightRadius: mine ? tailCornerR : r,
  };
}

function MediaGridBubble({
  messages,
  mine,
  activeColor,
  status,
  createdAt,
  onPressMedia,
  autoDownloadMedia,
  mediaLoadingPolicy,
}: {
  messages: Message[];
  mine: boolean;
  activeColor: string;
  status: 'sent' | 'read' | 'blocked';
  createdAt: string;
  autoDownloadMedia: boolean;
  mediaLoadingPolicy: MediaLoadingPolicy;
  onPressMedia?: (message: Message, resolvedUri: string, groupMessages?: Message[], itemIndex?: number) => void;
}) {
  const colors = useColors();
  const { systemPrefs } = useThemePreference();
  const chatBubbleStyle = systemPrefs.chatBubbleStyle ?? 'line';
  const chatTickStyle = systemPrefs.chatTickStyle ?? 'classic';
  const isLightTextBubble =
    mine && (chatBubbleStyle === 'bubble' || chatBubbleStyle === 'gradient' || chatBubbleStyle === 'leaf' || chatBubbleStyle === 'neo');
  const count = messages.length;
  const GRID_WIDTH = 264;
  const GAP = 2;
  const rowSizes = getMediaMosaicRows(count);
  const visibleCount = Math.min(count, 9);
  const extraCount = count > 9 ? count - 9 : 0;
  const combinedCaptions = messages.map((m) => m.text).filter(Boolean).join('\n');
  const hasCaption = Boolean(combinedCaptions);

  let cursor = 0;
  const rows = rowSizes.map((size) => {
    const slice = messages.slice(cursor, cursor + size).map((msg, offset) => ({
      msg,
      index: cursor + offset,
    }));
    cursor += size;
    return slice;
  });

  const getRowHeight = (rowLength: number, totalRows: number) => {
    if (rowLength === 1) return 146;
    if (rowLength === 2) return totalRows === 1 ? 168 : 148;
    return 104;
  };

  const renderTile = (msg: Message, index: number, width: number, height: number, compact = false) => {
    const rawMediaUri = msg.mediaUrl || '';
    const resolvedUri = normalizeServerMediaUrl(rawMediaUri) || (
      msg.sender === 'me' && /^(file|content|ph|blob):/i.test(rawMediaUri)
        ? rawMediaUri
        : undefined
    );
    const isVideo =
      msg.mediaType !== 'audio' &&
      (msg.mediaType === 'video' ||
        (Boolean(msg.mediaUrl) && /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(msg.mediaUrl!)));
    const canAutoDownload =
      autoDownloadMedia && (isVideo ? mediaLoadingPolicy.videos : mediaLoadingPolicy.photos);
    const isLastVisible = index === visibleCount - 1;

    return (
      <ChatMediaTile
        key={msg.id}
        uri={resolvedUri}
        isVideo={isVideo}
        autoDownload={canAutoDownload}
        autoplayGifs={mediaLoadingPolicy.autoplayGifs}
        width={width}
        height={height}
        compact={compact}
        moreCount={isLastVisible && extraCount > 0 ? extraCount : undefined}
        timestampOverlay={
          isLastVisible && !hasCaption
            ? {
                text: formatMessageTime(createdAt),
                mine,
                status,
              }
            : undefined
        }
        style={{ borderRadius: 0 }}
        onOpen={() => resolvedUri && onPressMedia?.(msg, resolvedUri, messages, index)}
      />
    );
  };

  const mediaCorners = getMediaCornerRadii(chatBubbleStyle, mine);

  const mosaicNode = (
    <View
      style={[
        {
          width: GRID_WIDTH,
          overflow: 'hidden',
          gap: GAP,
          backgroundColor: 'transparent',
        },
        hasCaption && chatBubbleStyle !== 'line'
          ? { borderRadius: 13 }
          : mediaCorners,
      ]}
    >
      {count === 3 ? (
        <View style={{ flexDirection: 'row', gap: GAP }}>
          {renderTile(messages[0], 0, Math.round((GRID_WIDTH - GAP) * 0.62), 268)}
          <View style={{ gap: GAP }}>
            {renderTile(messages[1], 1, GRID_WIDTH - GAP - Math.round((GRID_WIDTH - GAP) * 0.62), 133)}
            {renderTile(messages[2], 2, GRID_WIDTH - GAP - Math.round((GRID_WIDTH - GAP) * 0.62), 133)}
          </View>
        </View>
      ) : (
        rows.map((row, rowIdx) => {
          const tileWidth = (GRID_WIDTH - GAP * (row.length - 1)) / row.length;
          const tileHeight = getRowHeight(row.length, rows.length);
          return (
            <View key={`row_${rowIdx}`} style={{ flexDirection: 'row', gap: GAP }}>
              {row.map(({ msg, index }) => renderTile(msg, index, tileWidth, tileHeight, row.length >= 3))}
            </View>
          );
        })
      )}
    </View>
  );

  // No card behind pure image/video albums — the corner image itself draws the pointy tail
  if (!hasCaption && chatBubbleStyle !== 'line') {
    const tailCorner = getMediaTailCorner(chatBubbleStyle, mine);
    const isRightTail = tailCorner === 'bottom-right' || tailCorner === 'top-right';
    const isBottomTail = tailCorner === 'bottom-right' || tailCorner === 'bottom-left';

    // Pick the tile that sits at the tail corner so its exact photo pixels fill the pointy tail
    let cornerTileMsg: Message | undefined;
    let cornerTileW = GRID_WIDTH;
    let cornerTileH = 168;
    if (count === 3) {
      if (isRightTail) {
        cornerTileMsg = isBottomTail ? messages[2] : messages[1];
        cornerTileW = GRID_WIDTH - GAP - Math.round((GRID_WIDTH - GAP) * 0.62);
        cornerTileH = 133;
      } else {
        cornerTileMsg = messages[0];
        cornerTileW = Math.round((GRID_WIDTH - GAP) * 0.62);
        cornerTileH = 268;
      }
    } else if (rows.length > 0) {
      const targetRow = isBottomTail ? rows[rows.length - 1] : rows[0];
      const targetEntry = isRightTail ? targetRow[targetRow.length - 1] : targetRow[0];
      cornerTileMsg = targetEntry?.msg;
      cornerTileW = (GRID_WIDTH - GAP * (targetRow.length - 1)) / targetRow.length;
      cornerTileH = getRowHeight(targetRow.length, rows.length);
    }

    const cornerIsVideo =
      cornerTileMsg &&
      cornerTileMsg.mediaType !== 'audio' &&
      (cornerTileMsg.mediaType === 'video' ||
        (Boolean(cornerTileMsg.mediaUrl) && /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(cornerTileMsg.mediaUrl!)));
    const cornerRawUri = cornerTileMsg?.mediaUrl || '';
    const cornerImageUri = !cornerIsVideo
      ? (normalizeServerMediaUrl(cornerRawUri) ||
          (cornerTileMsg?.sender === 'me' && /^(file|content|ph|blob):/i.test(cornerRawUri) ? cornerRawUri : undefined))
      : undefined;

    const videoTailFallback = mine ? activeColor : (colors.scheme === 'dark' ? '#232A34' : '#FFFFFF');

    return (
      <View
        style={{
          paddingRight: isRightTail ? 7 : 0,
          paddingLeft: !isRightTail && tailCorner ? 7 : 0,
        }}
      >
        <View style={{ position: 'relative' }}>
          <PointyMediaTail
            corner={tailCorner}
            tileWidth={cornerTileW}
            tileHeight={cornerTileH}
            imageUri={cornerImageUri}
            fallbackColor={videoTailFallback}
            radius={chatBubbleStyle === 'neo' ? 10 : chatBubbleStyle === 'elevated' ? 12 : 16}
          />
          {mosaicNode}
        </View>
      </View>
    );
  }

  return (
    <StyledBubbleFrame
      bubbleStyle={chatBubbleStyle}
      mine={mine}
      accentColor={activeColor}
      padding={chatBubbleStyle === 'line' ? 0 : 3}
    >
      <View style={{ width: GRID_WIDTH }}>
        {mosaicNode}

        {/* Combined Captions if any */}
        {hasCaption && (
          <View
            style={[
              styles.textContentWrap,
              mine && chatBubbleStyle === 'line' && { alignItems: 'flex-end' },
              {
                marginTop: 5,
                paddingHorizontal: chatBubbleStyle === 'line' ? 0 : 8,
                paddingBottom: chatBubbleStyle === 'line' ? 0 : 2,
                width: GRID_WIDTH,
              },
            ]}
          >
            <Text
              {...({ preserveFont: true } as any)}
              style={[
                styles.bubbleTextClean,
                {
                  color: isLightTextBubble ? '#FFFFFF' : colors.foreground,
                  textAlign: chatBubbleStyle === 'line' && mine ? 'right' : 'left',
                  fontFamily: colors.chatFontFamily,
                },
              ]}
            >
              {combinedCaptions}
            </Text>
          </View>
        )}

        {/* Timestamp and Read Status below when caption is present */}
        {hasCaption && (
          <View
            style={[
              styles.bubbleMetaClean,
              mine ? { alignSelf: 'flex-end' } : { alignSelf: 'flex-start' },
              chatBubbleStyle !== 'line' && { paddingHorizontal: 8, paddingBottom: 4 },
            ]}
          >
            <Text
              style={[
                styles.bubbleTimeClean,
                { color: isLightTextBubble ? 'rgba(255,255,255,0.82)' : colors.mutedForeground },
              ]}
            >
              {formatMessageTime(createdAt)}
            </Text>
            {mine && (
              <MessageTick
                status={status}
                tickStyle={chatTickStyle}
                accentColor={isLightTextBubble ? '#FFFFFF' : activeColor}
                mutedColor={isLightTextBubble ? 'rgba(255,255,255,0.82)' : colors.mutedForeground}
                size={13}
              />
            )}
          </View>
        )}
      </View>
    </StyledBubbleFrame>
  );
}

function CoffeeMatchChatCard(_props: { matchId?: string; peerIds?: string[] }) {
  return null;
}

function Bubble({
  item,
  accentColor,
  isHighlighted,
  onPressQuotedReply,
  onPressMedia,
  onPressContact,
  onQuickReply,
  autoDownloadMedia,
  mediaLoadingPolicy,
  compactActionLayout,
  conversationIsTeam,
}: {
  item: ChatFeedItem;
  accentColor?: string;
  isHighlighted?: boolean;
  onPressQuotedReply?: (replyTo: NonNullable<Message['replyTo']>) => void;
  onPressMedia?: (message: Message, resolvedUri: string, groupMessages?: Message[], itemIndex?: number) => void;
  onPressContact?: (contact: SharedContact) => void;
  onQuickReply?: (message: Message, replyText: string) => void | Promise<void>;
  autoDownloadMedia: boolean;
  mediaLoadingPolicy: MediaLoadingPolicy;
  compactActionLayout?: boolean;
  conversationIsTeam?: boolean;
}) {
  const colors = useColors();
  const { systemPrefs } = useThemePreference();
  const chatBubbleStyle = systemPrefs.chatBubbleStyle ?? 'line';
  const chatFontSize = systemPrefs.chatFontSize ?? 15;
  const chatTickStyle = systemPrefs.chatTickStyle ?? 'classic';
  const activeColor = accentColor || colors.primary;

  if (item.type === 'media_group') {
    const mine = item.sender === 'me';
    return (
      <View
        style={[
          styles.bubbleRow,
          compactActionLayout && styles.compactBubbleRow,
          mine ? styles.bubbleRowMine : styles.bubbleRowThem,
          isHighlighted && [styles.bubbleRowHighlighted, { backgroundColor: activeColor + '20' }],
        ]}
      >
        {conversationIsTeam && (mine || Boolean(item.messages[0]?.senderUsername)) && (
          <Text style={[styles.teamSenderUsername, { color: colors.mutedForeground }]}>
            {mine ? '@you' : item.messages[0].senderUsername}
          </Text>
        )}
        <MediaGridBubble
          messages={item.messages}
          mine={mine}
          activeColor={activeColor}
          status={item.status}
          createdAt={item.createdAt}
          onPressMedia={onPressMedia}
          autoDownloadMedia={autoDownloadMedia}
          mediaLoadingPolicy={mediaLoadingPolicy}
        />
      </View>
    );
  }

  const message = item.message;
  const mine = message.sender === 'me';
  const bubbleIndicatorColor = mine ? activeColor : colors.foreground;
  if (message.mediaType === 'coffee_match') {
    let cardData: { match_id?: string; peer_ids?: string[] } = {};
    try { cardData = JSON.parse(message.text || '{}'); } catch { /* ignore malformed legacy card */ }
    return <CoffeeMatchChatCard matchId={cardData.match_id} peerIds={cardData.peer_ids} />;
  }
  const hasMedia = Boolean(message.mediaUrl) || message.mediaType === 'contact';
  const isCallLog = message.mediaType === 'voice_call' || message.mediaType === 'video_call';
  const emojiOnly = !hasMedia && !isCallLog && Boolean(message.text && isEmojiOnly(message.text));

  if (isCallLog) {
    const isVideo = message.mediaType === 'video_call';
    const isMissed = message.callStatus === 'missed' || message.callStatus === 'declined' || (!message.callDuration && message.callStatus !== 'completed');
    const callIcon = isVideo ? 'videocam-outline' : 'call-outline';
    const durationLabel = message.callDuration && message.callDuration > 0
      ? `${Math.floor(message.callDuration / 60)}:${(message.callDuration % 60).toString().padStart(2, '0')}`
      : '';
    const statusLabel = durationLabel || (isMissed ? 'Missed' : '');
    const baseText = message.text?.trim() || (isVideo ? 'Video call' : 'Voice call');
    const displayText = statusLabel && !baseText.includes('·') ? `${baseText} · ${statusLabel}` : baseText;

    return (
      <View
        style={[
          styles.bubbleRow,
          { justifyContent: 'center', alignItems: 'center', marginVertical: 0 },
          isHighlighted && [styles.bubbleRowHighlighted, { backgroundColor: activeColor + '20' }],
        ]}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            paddingVertical: 3,
            paddingHorizontal: 9,
            borderRadius: 999,
            backgroundColor: colors.card,
          }}
        >
          <Ionicons name={callIcon} size={11} color={colors.mutedForeground} />
          <Text style={{ fontSize: 11, lineHeight: 14, fontWeight: '500', color: colors.mutedForeground }}>
            {displayText}
          </Text>
          <Text style={{ fontSize: 10, lineHeight: 14, color: colors.mutedForeground, opacity: 0.7 }}>
            {formatMessageTime(message.createdAt)}
          </Text>
        </View>
      </View>
    );
  }

  if (hasMedia) {
    const parsedMediaEph = parseEphemeralText(message.text);
    const isAudio = message.mediaType === 'audio' || (Boolean(message.mediaUrl) && /\.(mp3|m4a|wav|aac|ogg)(\?.*)?$/i.test(message.mediaUrl!));
    const isVideo = !isAudio && (message.mediaType === 'video' || (Boolean(message.mediaUrl) && /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(message.mediaUrl!)));
    const isDoc = message.mediaType === 'document' || (Boolean(message.mediaUrl) && /\.(pdf|doc|docx|txt|xls|xlsx|zip)(\?.*)?$/i.test(message.mediaUrl!));
    const isContact = message.mediaType === 'contact' || Boolean(message.mediaUrl?.startsWith('contact:'));
    const canLoadVideo = mine || (autoDownloadMedia && mediaLoadingPolicy.videos);
    const canLoadPhoto = mine || (autoDownloadMedia && mediaLoadingPolicy.photos);
    const sharedContact = isContact ? getSharedContact(message.text) : null;
    const docName = isContact
      ? sharedContact?.name || 'Shared Contact'
      : parsedMediaEph.cleanText || message.mediaUrl?.split('/').pop() || 'Document';
    const rawMediaUri = message.mediaUrl || '';
    const resolvedUri = normalizeServerMediaUrl(rawMediaUri) || (
      message.sender === 'me' && /^(file|content|ph|blob):/i.test(rawMediaUri)
        ? rawMediaUri
        : undefined
    );

    const isLightTextMediaBubble =
      mine && (chatBubbleStyle === 'bubble' || chatBubbleStyle === 'gradient' || chatBubbleStyle === 'leaf' || chatBubbleStyle === 'neo');
    const mediaTimeLabel = `${formatMessageTime(message.createdAt)}${message.isEdited && !message.isDeleted ? ' · edited' : ''}`;
    const mediaCorners = getMediaCornerRadii(chatBubbleStyle, mine);
    const mediaTailCorner = getMediaTailCorner(chatBubbleStyle, mine);
    const hasVisualMediaOnly = !isDoc && !isContact && !isAudio && !message.text && !message.replyTo && !conversationIsTeam;

    if (parsedMediaEph.maxViews && !message.isDeleted) {
      return (
        <View
          style={[
            styles.bubbleRow,
            compactActionLayout && styles.compactBubbleRow,
            mine ? styles.bubbleRowMine : styles.bubbleRowThem,
            isHighlighted && [styles.bubbleRowHighlighted, { backgroundColor: activeColor + '20' }],
          ]}
        >
          <StyledBubbleFrame
            bubbleStyle={chatBubbleStyle}
            mine={mine}
            accentColor={activeColor}
            padding={chatBubbleStyle === 'line' ? 0 : 4}
            maxWidth={compactActionLayout ? '100%' : '84%'}
          >
            <View>
              {conversationIsTeam && (mine || Boolean(message.senderUsername)) && (
                <Text
                  style={[
                    styles.teamSenderUsername,
                    {
                      color: isLightTextMediaBubble ? 'rgba(255,255,255,0.85)' : colors.mutedForeground,
                      paddingHorizontal: chatBubbleStyle === 'line' ? 0 : 8,
                      paddingTop: chatBubbleStyle === 'line' ? 0 : 4,
                    },
                  ]}
                >
                  {mine ? '@you' : message.senderUsername}
                </Text>
              )}
              {Boolean(message.replyTo) && !message.isDeleted && (
                <QuotedReplyPreview
                  replyTo={message.replyTo!}
                  accentColor={isLightTextMediaBubble ? '#FFFFFF' : bubbleIndicatorColor}
                  onPress={onPressQuotedReply}
                  autoDownloadMedia={autoDownloadMedia}
                  mediaLoadingPolicy={mediaLoadingPolicy}
                />
              )}
              <ViewOnceBubble
                messageId={message.id}
                maxViews={parsedMediaEph.maxViews}
                cleanText={parsedMediaEph.cleanText}
                mediaUrl={resolvedUri}
                mediaType={isVideo ? 'video' : isDoc ? 'document' : 'image'}
                mine={mine}
                lightText={isLightTextMediaBubble}
                accentColor={activeColor}
                onReplySubmit={onQuickReply ? (text) => onQuickReply(message, text) : undefined}
                timestampOverlay={{
                  text: mediaTimeLabel,
                  mine,
                  status: message.status,
                  tickStyle: chatTickStyle,
                }}
              />
            </View>
          </StyledBubbleFrame>
        </View>
      );
    }

    // Pure photo or video with no caption — image/video itself draws the pointy tail, no card behind it
    if (hasVisualMediaOnly && chatBubbleStyle !== 'line') {
      const isRightTail = mediaTailCorner === 'bottom-right' || mediaTailCorner === 'top-right';
      const videoTailFallback = mine ? activeColor : (colors.scheme === 'dark' ? '#232A34' : '#FFFFFF');
      return (
        <View
          style={[
            styles.bubbleRow,
            compactActionLayout && styles.compactBubbleRow,
            mine ? styles.bubbleRowMine : styles.bubbleRowThem,
            isHighlighted && [styles.bubbleRowHighlighted, { backgroundColor: activeColor + '20' }],
          ]}
        >
          <View
            style={{
              paddingRight: isRightTail ? 7 : 0,
              paddingLeft: !isRightTail && mediaTailCorner ? 7 : 0,
            }}
          >
            <View style={{ position: 'relative' }}>
              <PointyMediaTail
                corner={mediaTailCorner}
                tileWidth={256}
                tileHeight={296}
                imageUri={!isVideo ? resolvedUri : undefined}
                fallbackColor={videoTailFallback}
                radius={chatBubbleStyle === 'neo' ? 10 : chatBubbleStyle === 'elevated' ? 12 : 16}
              />
              <ChatMediaTile
                uri={resolvedUri}
                isVideo={isVideo}
                autoDownload={isVideo ? canLoadVideo : canLoadPhoto}
                autoplayGifs={mediaLoadingPolicy.autoplayGifs}
                width={256}
                height={296}
                timestampOverlay={{
                  text: mediaTimeLabel,
                  mine,
                  status: message.status,
                }}
                style={mediaCorners}
                onOpen={() => resolvedUri && onPressMedia?.(message, resolvedUri)}
              />
            </View>
          </View>
        </View>
      );
    }

    const mediaInnerRadius = chatBubbleStyle === 'line' ? 16 : 13;

    return (
      <View
        style={[
          styles.bubbleRow,
          compactActionLayout && styles.compactBubbleRow,
          mine ? styles.bubbleRowMine : styles.bubbleRowThem,
          isHighlighted && [styles.bubbleRowHighlighted, { backgroundColor: activeColor + '20' }],
        ]}
      >
        <StyledBubbleFrame
          bubbleStyle={chatBubbleStyle}
          mine={mine}
          accentColor={activeColor}
          padding={chatBubbleStyle === 'line' ? 0 : (isDoc || isContact || isAudio ? 6 : 3)}
          maxWidth={compactActionLayout ? '100%' : '84%'}
        >
          <View style={chatBubbleStyle === 'line' ? [styles.mediaContainer, mine && { alignItems: 'flex-end' }] : { width: isDoc || isContact || isAudio ? undefined : 256 }}>
            {conversationIsTeam && (mine || Boolean(message.senderUsername)) && (
              <Text
                style={[
                  styles.teamSenderUsername,
                  {
                    color: isLightTextMediaBubble ? 'rgba(255,255,255,0.85)' : colors.mutedForeground,
                    paddingHorizontal: chatBubbleStyle === 'line' ? 0 : 8,
                    paddingTop: chatBubbleStyle === 'line' ? 0 : 4,
                  },
                ]}
              >
                {mine ? '@you' : message.senderUsername}
              </Text>
            )}
            {Boolean(message.replyTo) && !message.isDeleted && (
              <QuotedReplyPreview
                replyTo={message.replyTo!}
                accentColor={isLightTextMediaBubble ? '#FFFFFF' : bubbleIndicatorColor}
                onPress={onPressQuotedReply}
                autoDownloadMedia={autoDownloadMedia}
                mediaLoadingPolicy={mediaLoadingPolicy}
              />
            )}
            {isVideo ? (
              <ChatMediaTile
                uri={resolvedUri}
                isVideo={true}
                autoDownload={canLoadVideo}
                autoplayGifs={mediaLoadingPolicy.autoplayGifs}
                width={256}
                height={296}
                timestampOverlay={
                  !message.text
                    ? {
                        text: mediaTimeLabel,
                        mine,
                        status: message.status,
                      }
                    : undefined
                }
                style={{
                  borderRadius: mediaInnerRadius,
                  borderWidth: chatBubbleStyle === 'line' ? StyleSheet.hairlineWidth : 0,
                  borderColor: colors.border,
                }}
                onOpen={() => resolvedUri && onPressMedia?.(message, resolvedUri)}
              />
            ) : isContact ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open contact ${sharedContact?.name || 'Shared Contact'}`}
                onPress={() => sharedContact && onPressContact?.(sharedContact)}
                style={[
                  styles.docBubbleCard,
                  { width: 220, backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={[styles.docIconWrap, { backgroundColor: 'rgba(129, 140, 248, 0.2)' }]}>
                  <Ionicons name="person" size={20} color="#818CF8" />
                </View>
                <View style={styles.docMetaWrap}>
                  <Text style={[styles.docTitleText, { color: colors.foreground }]} numberOfLines={1}>
                    {docName}
                  </Text>
                  <Text style={[styles.docSubText, { color: colors.mutedForeground }]} numberOfLines={1}>
                    {sharedContact?.phone || sharedContact?.email || 'No phone number or email shared'}
                  </Text>
                </View>
              </Pressable>
            ) : isDoc ? (
              resolvedUri ? (
                <DocumentPreviewCard
                  uri={resolvedUri}
                  fileName={docName}
                  mine={mine}
                />
              ) : (
                <View style={[styles.docBubbleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={[styles.docIconWrap, { backgroundColor: activeColor + '20' }]}>
                    <Ionicons name="document-text" size={22} color={activeColor} />
                  </View>
                  <View style={styles.docMetaWrap}>
                    <Text style={[styles.docTitleText, { color: colors.foreground }]} numberOfLines={1}>{docName}</Text>
                    <Text style={[styles.docSubText, { color: colors.mutedForeground }]}>File unavailable</Text>
                  </View>
                </View>
              )
            ) : isAudio ? (
              resolvedUri ? (
                <VoiceMessageAttachment
                  uri={resolvedUri}
                  accentColor={activeColor}
                  audioWaveform={message.audioWaveform}
                  audioDuration={message.audioDuration}
                  onColoredBubble={isLightTextMediaBubble}
                  mine={mine}
                  timestampSlot={
                    !message.text ? (
                      <>
                        <Text
                          style={[
                            styles.bubbleTimeClean,
                            { color: isLightTextMediaBubble ? 'rgba(255,255,255,0.85)' : colors.mutedForeground },
                          ]}
                        >
                          {mediaTimeLabel}
                        </Text>
                        {mine && (
                          <MessageTick
                            status={message.status}
                            tickStyle={chatTickStyle}
                            accentColor={isLightTextMediaBubble ? '#FFFFFF' : activeColor}
                            mutedColor={isLightTextMediaBubble ? 'rgba(255,255,255,0.85)' : colors.mutedForeground}
                            size={13}
                          />
                        )}
                      </>
                    ) : undefined
                  }
                />
              ) : (
                <View style={[styles.docBubbleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={[styles.docIconWrap, { backgroundColor: activeColor + '20' }]}>
                    <Ionicons name="play" size={20} color={activeColor} />
                  </View>
                  <View style={styles.docMetaWrap}>
                    <Text style={[styles.docTitleText, { color: colors.foreground }]}>Audio Message</Text>
                    <Text style={[styles.docSubText, { color: colors.mutedForeground }]}>File unavailable</Text>
                  </View>
                </View>
              )
            ) : (
              <ChatMediaTile
                uri={resolvedUri}
                isVideo={false}
                autoDownload={canLoadPhoto}
                autoplayGifs={mediaLoadingPolicy.autoplayGifs}
                width={256}
                height={296}
                timestampOverlay={
                  !message.text
                    ? {
                        text: mediaTimeLabel,
                        mine,
                        status: message.status,
                      }
                    : undefined
                }
                style={{
                  borderRadius: mediaInnerRadius,
                  borderWidth: chatBubbleStyle === 'line' ? StyleSheet.hairlineWidth : 0,
                  borderColor: colors.border,
                }}
                onOpen={() => resolvedUri && onPressMedia?.(message, resolvedUri)}
              />
            )}
            {Boolean(message.text && !isDoc && !isContact) && (
              <View
                style={[
                  styles.textContentWrap,
                  mine && chatBubbleStyle === 'line' && { alignItems: 'flex-end' },
                  {
                    marginTop: 5,
                    paddingHorizontal: chatBubbleStyle === 'line' ? 0 : 8,
                    paddingBottom: chatBubbleStyle === 'line' ? 0 : 2,
                  },
                ]}
              >
                <Text
                  {...({ preserveFont: true } as any)}
                  style={[
                    styles.bubbleTextClean,
                    {
                      color: isLightTextMediaBubble ? '#FFFFFF' : colors.foreground,
                      textAlign: chatBubbleStyle === 'line' && mine ? 'right' : 'left',
                      fontFamily: colors.chatFontFamily,
                    },
                  ]}
                >
                  {message.text}
                </Text>
              </View>
            )}
            {Boolean(message.text || isDoc || isContact || (isAudio && !resolvedUri)) && (
              <View
                style={[
                  styles.bubbleMetaClean,
                  mine ? { alignSelf: 'flex-end' } : { alignSelf: 'flex-start' },
                  chatBubbleStyle !== 'line' && { paddingHorizontal: 8, paddingBottom: 4 },
                ]}
              >
                <Text
                  style={[
                    styles.bubbleTimeClean,
                    { color: isLightTextMediaBubble ? 'rgba(255,255,255,0.82)' : colors.mutedForeground },
                  ]}
                >
                  {mediaTimeLabel}
                </Text>
                {mine && (
                  <MessageTick
                    status={message.status}
                    tickStyle={chatTickStyle}
                    accentColor={isLightTextMediaBubble ? '#FFFFFF' : activeColor}
                    mutedColor={isLightTextMediaBubble ? 'rgba(255,255,255,0.82)' : colors.mutedForeground}
                    size={13}
                  />
                )}
              </View>
            )}
          </View>
        </StyledBubbleFrame>
      </View>
    );
  }

  if (emojiOnly) {
    return (
      <View
        style={[
          styles.bubbleRow,
          compactActionLayout && styles.compactBubbleRow,
          mine ? styles.bubbleRowMine : styles.bubbleRowThem,
          isHighlighted && [styles.bubbleRowHighlighted, { backgroundColor: activeColor + '20' }],
        ]}
      >
        <View style={[styles.emojiContainer, mine && { alignItems: 'flex-end' }]}>
          {conversationIsTeam && (mine || Boolean(message.senderUsername)) && (
            <Text style={[styles.teamSenderUsername, { color: colors.mutedForeground }]}>
              {mine ? '@you' : message.senderUsername}
            </Text>
          )}
          {Boolean(message.replyTo) && !message.isDeleted && (
            <QuotedReplyPreview
              replyTo={message.replyTo!}
              accentColor={bubbleIndicatorColor}
              onPress={onPressQuotedReply}
              autoDownloadMedia={autoDownloadMedia}
              mediaLoadingPolicy={mediaLoadingPolicy}
            />
          )}
          <Text style={styles.emojiOnlyText}>{message.text}</Text>
          <View style={[styles.bubbleMetaClean, mine ? { alignSelf: 'flex-end' } : { alignSelf: 'flex-start' }]}>
            <Text style={[styles.bubbleTimeClean, { color: colors.mutedForeground }]}>
              {formatMessageTime(message.createdAt)}{message.isEdited && !message.isDeleted ? ' · edited' : ''}
            </Text>
            {mine && (
              <MessageTick
                status={message.status}
                accentColor={activeColor}
                mutedColor={colors.mutedForeground}
                size={13}
              />
            )}
          </View>
        </View>
      </View>
    );
  }

  if (chatBubbleStyle !== 'line') {
    const parsedEph = parseEphemeralText(message.text);
    const isLightTextBubble =
      mine && (chatBubbleStyle === 'bubble' || chatBubbleStyle === 'gradient' || chatBubbleStyle === 'leaf' || chatBubbleStyle === 'neo');
    const firstUrl =
      systemPrefs.linkPreviews !== false && !message.isDeleted && !parsedEph.maxViews
        ? extractFirstUrl(parsedEph.cleanText)
        : null;
    const effectiveFontSize = (colors.compactBubbles || colors.compactUi) ? Math.max(11, chatFontSize - 1) : chatFontSize;
    const headerNode = (
      <>
        {conversationIsTeam && (mine || Boolean(message.senderUsername)) && (
          <Text
            style={[
              styles.teamSenderUsername,
              { color: isLightTextBubble ? 'rgba(255,255,255,0.85)' : activeColor, marginBottom: 2 },
            ]}
          >
            {mine ? '@you' : message.senderUsername}
          </Text>
        )}
        {Boolean(message.replyTo) && !message.isDeleted && (
          <QuotedReplyPreview
            replyTo={message.replyTo!}
            accentColor={isLightTextBubble ? '#FFFFFF' : bubbleIndicatorColor}
            onPress={onPressQuotedReply}
            autoDownloadMedia={autoDownloadMedia}
            mediaLoadingPolicy={mediaLoadingPolicy}
          />
        )}
      </>
    );

    if (parsedEph.maxViews && !message.isDeleted) {
      return (
        <View
          style={[
            styles.bubbleRow,
            compactActionLayout && styles.compactBubbleRow,
            mine ? styles.bubbleRowMine : styles.bubbleRowThem,
            isHighlighted && [styles.bubbleRowHighlighted, { backgroundColor: activeColor + '20' }],
          ]}
        >
          <StyledBubbleFrame
            bubbleStyle={chatBubbleStyle}
            mine={mine}
            accentColor={activeColor}
            padding={4}
            maxWidth={compactActionLayout ? '100%' : '84%'}
          >
            <ViewOnceBubble
              messageId={message.id}
              maxViews={parsedEph.maxViews}
              cleanText={parsedEph.cleanText}
              mediaUrl={message.mediaUrl}
              mediaType={message.mediaType}
              mine={mine}
              lightText={isLightTextBubble}
              accentColor={activeColor}
              onReplySubmit={onQuickReply ? (text) => onQuickReply(message, text) : undefined}
              timestampOverlay={{
                text: `${formatMessageTime(message.createdAt)}${message.isEdited && !message.isDeleted ? ' · edited' : ''}`,
                mine,
                status: message.status,
                tickStyle: chatTickStyle,
              }}
            />
          </StyledBubbleFrame>
        </View>
      );
    }

    return (
      <View
        style={[
          styles.bubbleRow,
          compactActionLayout && styles.compactBubbleRow,
          mine ? styles.bubbleRowMine : styles.bubbleRowThem,
          isHighlighted && [styles.bubbleRowHighlighted, { backgroundColor: activeColor + '20' }],
        ]}
      >
        <StyledMessageBubble
          bubbleStyle={chatBubbleStyle}
          mine={mine}
          text={parsedEph.cleanText}
          time={`${formatMessageTime(message.createdAt)}${message.isEdited && !message.isDeleted ? ' · edited' : ''}`}
          accentColor={activeColor}
          fontFamily={colors.chatFontFamily}
          fontSize={effectiveFontSize}
          tickStyle={chatTickStyle}
          status={message.status}
          isDeleted={message.isDeleted}
          headerSlot={
            headerNode || firstUrl ? (
              <>
                {headerNode}
                {firstUrl ? (
                  <LinkPreviewCard url={firstUrl} mine={mine} onColoredBubble={isLightTextBubble} />
                ) : null}
              </>
            ) : undefined
          }
          maxWidth={compactActionLayout ? '100%' : '84%'}
        />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.bubbleRow,
        compactActionLayout && styles.compactBubbleRow,
        mine ? styles.bubbleRowMine : styles.bubbleRowThem,
        isHighlighted && [styles.bubbleRowHighlighted, { backgroundColor: activeColor + '20' }],
      ]}
    >
      <View style={[styles.textMessageContainer, compactActionLayout && { maxWidth: '100%' }, mine ? styles.textMessageContainerMine : styles.textMessageContainerThem]}>
        {!mine && <View style={[styles.indicatorLine, { backgroundColor: colors.foreground }]} />}
        <View style={[styles.textContentWrap, (colors.compactBubbles || colors.compactUi) && { gap: 1 }, mine && { alignItems: 'flex-end' }]}>
          {conversationIsTeam && (mine || Boolean(message.senderUsername)) && (
            <Text style={[styles.teamSenderUsername, { color: colors.mutedForeground }]}>
              {mine ? '@you' : message.senderUsername}
            </Text>
          )}
          {Boolean(message.replyTo) && !message.isDeleted && (
            <QuotedReplyPreview
              replyTo={message.replyTo!}
              accentColor={bubbleIndicatorColor}
              onPress={onPressQuotedReply}
              autoDownloadMedia={autoDownloadMedia}
              mediaLoadingPolicy={mediaLoadingPolicy}
            />
          )}
          {(() => {
            const parsedEph = parseEphemeralText(message.text);
            if (parsedEph.maxViews && !message.isDeleted) {
              return (
                <ViewOnceBubble
                  messageId={message.id}
                  maxViews={parsedEph.maxViews}
                  cleanText={parsedEph.cleanText}
                  mediaUrl={message.mediaUrl}
                  mediaType={message.mediaType}
                  mine={mine}
                  onReplySubmit={onQuickReply ? (text) => onQuickReply(message, text) : undefined}
                />
              );
            }
            const firstUrl =
              systemPrefs.linkPreviews !== false && !message.isDeleted
                ? extractFirstUrl(parsedEph.cleanText)
                : null;
            const lineFontSize = (colors.compactBubbles || colors.compactUi) ? Math.max(11, chatFontSize - 1) : chatFontSize;
            return (
              <>
                {firstUrl && <LinkPreviewCard url={firstUrl} mine={mine} onColoredBubble={false} />}
                <LinkifiedMessageText
                  text={parsedEph.cleanText}
                  isDeleted={message.isDeleted}
                  linkColor={activeColor}
                  style={[
                    styles.bubbleTextClean,
                    message.isDeleted && styles.deletedMessageText,
                    {
                      fontSize: lineFontSize,
                      lineHeight: Math.round(lineFontSize * 1.4),
                      color: colors.foreground,
                      textAlign: mine ? 'right' : 'left',
                      fontFamily: colors.chatFontFamily,
                    },
                  ]}
                />
              </>
            );
          })()}
          <View style={[styles.bubbleMetaClean, mine && { alignSelf: 'flex-end' }]}>
            <Text style={[styles.bubbleTimeClean, { color: colors.mutedForeground }]}>
              {formatMessageTime(message.createdAt)}{message.isEdited && !message.isDeleted ? ' · edited' : ''}
            </Text>
            {mine && (
              <MessageTick
                status={message.status}
                accentColor={activeColor}
                mutedColor={colors.mutedForeground}
                size={13}
              />
            )}
          </View>
        </View>
        {mine && <View style={[styles.indicatorLine, { backgroundColor: activeColor }]} />}
      </View>
    </View>
  );
}

interface FlyingDeleteGhost {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
  dx: number;
  dy: number;
  mine: boolean;
  label: string;
  delay: number;
}

function FlyingDeleteBubble({ ghost, accentColor }: { ghost: FlyingDeleteGhost; accentColor: string }) {
  const colors = useColors();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 580,
      delay: ghost.delay,
      easing: Easing.bezier(0.22, 0.06, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [ghost.delay, progress]);

  const translateX = progress.interpolate({
    inputRange: [0, 0.2, 0.58, 1],
    outputRange: [0, ghost.dx * 0.16, ghost.dx * 0.64, ghost.dx],
  });
  const translateY = progress.interpolate({
    inputRange: [0, 0.2, 0.58, 1],
    outputRange: [0, ghost.dy * 0.14 - 14, ghost.dy * 0.66, ghost.dy],
  });
  const scale = progress.interpolate({
    inputRange: [0, 0.2, 0.56, 0.88, 1],
    outputRange: [1, 0.96, 0.52, 0.16, 0.05],
  });
  const rotate = progress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ['0deg', '10deg', '22deg'],
  });
  const opacity = progress.interpolate({
    inputRange: [0, 0.86, 1],
    outputRange: [1, 0.96, 0],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: ghost.left,
        top: ghost.top,
        width: ghost.width,
        minHeight: ghost.height,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 16,
        backgroundColor: ghost.mine ? `${accentColor}26` : colors.card,

        borderColor: ghost.mine ? `${accentColor}66` : colors.border,
        justifyContent: 'center',
        alignItems: ghost.mine ? 'flex-end' : 'flex-start',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
        elevation: 10,
        opacity,
        transform: [{ translateX }, { translateY }, { scale }, { rotate }],
      }}
    >
      <Text
        numberOfLines={2}
        style={{
          color: colors.foreground,
          fontSize: 14,
          lineHeight: 19,
          textAlign: ghost.mine ? 'right' : 'left',
        }}
      >
        {ghost.label}
      </Text>
    </Animated.View>
  );
}

function measureInWindowAsync(node: View | null): Promise<{ x: number; y: number; width: number; height: number } | null> {
  return new Promise((resolve) => {
    if (!node || typeof node.measureInWindow !== 'function') {
      resolve(null);
      return;
    }
    node.measureInWindow((x, y, width, height) => {
      resolve({ x, y, width, height });
    });
  });
}

function SwipeableBubble({
  item,
  accentColor,
  isHighlighted,
  onReply,
  onQuickReply,
  onPressQuotedReply,
  onPressMedia,
  onPressContact,
  autoDownloadMedia,
  mediaLoadingPolicy,
  onLongPressMessage,
  onEditMessage,
  onPinMessage,
  onDeleteMessage,
  onReactToMessage,
  onDismissActions,
  showActions,
  conversationIsTeam,
  onSelectMessages,
  isSelecting,
  isSelected,
  isThrowingToBin,
  registerRowRef,
}: {
  item: ChatFeedItem;
  accentColor?: string;
  isHighlighted?: boolean;
  onReply: (message: Message) => void;
  onQuickReply?: (message: Message, replyText: string) => void | Promise<void>;
  onPressQuotedReply?: (replyTo: NonNullable<Message['replyTo']>) => void;
  onPressMedia?: (message: Message, resolvedUri: string, groupMessages?: Message[], itemIndex?: number) => void;
  onPressContact?: (contact: SharedContact) => void;
  autoDownloadMedia: boolean;
  mediaLoadingPolicy: MediaLoadingPolicy;
  onLongPressMessage?: (message: Message) => void;
  onEditMessage?: (message: Message) => void;
  onPinMessage?: (message: Message) => void;
  onDeleteMessage?: (message: Message) => void;
  onReactToMessage?: (message: Message, reaction: string) => void;
  onDismissActions?: () => void;
  showActions?: boolean;
  conversationIsTeam?: boolean;
  onSelectMessages?: (messages: Message[]) => void;
  isSelecting?: boolean;
  isSelected?: boolean;
  isThrowingToBin?: boolean;
  registerRowRef?: (id: string, node: View | null) => void;
}) {
  const colors = useColors();
  const selectionAccent = accentColor || colors.primary;
  const mine = item.type === 'single' ? item.message.sender === 'me' : item.sender === 'me';
  const isCallLog = item.type === 'single' && (item.message.mediaType === 'voice_call' || item.message.mediaType === 'video_call');
  const effectiveShowActions = Boolean(showActions) && !isCallLog;
  const leadMessage = item.type === 'single' ? item.message : item.messages[0];
  const panX = useRef(new Animated.Value(0)).current;
  const hasTriggeredHaptic = useRef(false);
  const longPressTriggered = useRef(false);

  const openMessageActionMenu = () => {
    if (isSelecting || item.type !== 'single' || !onLongPressMessage) return;
    longPressTriggered.current = true;
    onLongPressMessage(item.message);
  };

  const inlineActions = item.type === 'single' && effectiveShowActions ? (
    <View style={{ flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', gap: 1, paddingHorizontal: 1 }}>
      {conversationIsTeam && !item.message.isDeleted && (
        <View style={{ flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', gap: 0 }}>
          {['❤️', '👍', '😂', '😮', '😢', '🙏'].map((emoji) => (
            <Pressable key={emoji} accessibilityLabel={`React ${emoji}`} onPress={() => onReactToMessage?.(item.message, emoji)} style={{ width: 21, height: 28, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 14 }}>{emoji}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <Pressable accessibilityLabel="Reply" onPress={() => { onDismissActions?.(); onReply(item.message); }} style={{ width: 25, height: 30, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="arrow-undo-outline" size={17} color={colors.foreground} />
      </Pressable>
      {item.message.sender === 'me' && Boolean(item.message.text) && !item.message.isDeleted && (
        <Pressable accessibilityLabel="Edit message" onPress={() => onEditMessage?.(item.message)} style={{ width: 25, height: 30, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="pencil-outline" size={16} color={colors.foreground} />
        </Pressable>
      )}
      {!item.message.isDeleted && (
        <Pressable accessibilityLabel={item.message.isPinned ? 'Unpin message' : 'Pin message'} onPress={() => onPinMessage?.(item.message)} style={{ width: 25, height: 30, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={item.message.isPinned ? 'pin' : 'pin-outline'} size={16} color={colors.foreground} />
        </Pressable>
      )}
      {!item.message.isDeleted && (
        <Pressable accessibilityLabel="Select messages to delete" onPress={() => onDeleteMessage?.(item.message)} style={{ width: 25, height: 30, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="trash-outline" size={16} color="#EF4444" />
        </Pressable>
      )}
    </View>
  ) : null;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) => {
          if (isCallLog) return false;
          const isHorizontal = Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.3;
          if (!isHorizontal || Math.abs(gestureState.dx) < 10) return false;
          // Incoming (them): swipe right -> dx > 10
          if (!mine && gestureState.dx > 10) return true;
          // Outgoing (me): swipe left -> dx < -10
          if (mine && gestureState.dx < -10) return true;
          return false;
        },
        onPanResponderGrant: () => {
          hasTriggeredHaptic.current = false;
        },
        onPanResponderMove: (_, gestureState) => {
          const dx = gestureState.dx;
          if (!mine) {
            // Drag right
            if (dx > 0) {
              const clamped = Math.min(dx * 0.7, 72);
              panX.setValue(clamped);
              if (clamped >= 44 && !hasTriggeredHaptic.current) {
                hasTriggeredHaptic.current = true;
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              } else if (clamped < 44) {
                hasTriggeredHaptic.current = false;
              }
            } else {
              panX.setValue(0);
            }
          } else {
            // Drag left
            if (dx < 0) {
              const clamped = Math.max(dx * 0.7, -72);
              panX.setValue(clamped);
              if (clamped <= -44 && !hasTriggeredHaptic.current) {
                hasTriggeredHaptic.current = true;
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              } else if (clamped > -44) {
                hasTriggeredHaptic.current = false;
              }
            } else {
              panX.setValue(0);
            }
          }
        },
        onPanResponderRelease: (_, gestureState) => {
          const dx = gestureState.dx;
          const passedThreshold = (!mine && dx >= 44) || (mine && dx <= -44);
          if (passedThreshold) {
            onReply(leadMessage);
          }
          Animated.spring(panX, {
            toValue: 0,
            friction: 7,
            tension: 70,
            useNativeDriver: true,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(panX, {
            toValue: 0,
            friction: 7,
            tension: 70,
            useNativeDriver: true,
          }).start();
        },
      }),
    [mine, isCallLog, leadMessage, onReply, panX],
  );

  const iconScale = panX.interpolate({
    inputRange: mine ? [-50, -20, 0] : [0, 20, 50],
    outputRange: mine ? [1, 0.6, 0.001] : [0.001, 0.6, 1],
    extrapolate: 'clamp',
  });

  const iconOpacity = panX.interpolate({
    inputRange: mine ? [-45, -15, 0] : [0, 15, 45],
    outputRange: mine ? [1, 0.4, 0] : [0, 0.4, 1],
    extrapolate: 'clamp',
  });

  const iconTranslateX = panX.interpolate({
    inputRange: mine ? [-60, 0] : [0, 60],
    outputRange: mine ? [-4, 18] : [-18, 4],
    extrapolate: 'clamp',
  });

  return (
    <Pressable
      accessibilityRole={isSelecting ? 'button' : undefined}
      accessibilityLabel={isSelecting
        ? item.type === 'media_group'
          ? isSelected ? 'Deselect media messages' : 'Select media messages'
          : isSelected ? 'Deselect message' : 'Select message'
        : undefined}
      onPress={isSelecting
        ? () => onSelectMessages?.(item.type === 'single' ? [item.message] : item.messages)
        : undefined}
      style={[
        styles.swipeableRowContainer,
        mine ? styles.swipeableRowMine : styles.swipeableRowThem,
        showActions && { flexDirection: 'row', alignItems: 'center', justifyContent: mine ? 'flex-end' : 'flex-start', gap: 3 },
      ]}
    >
      {isSelected && (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, bottom: 0, left: -8, right: -8, backgroundColor: `${selectionAccent}12` }}
        />
      )}
      {/* Swipe Action Icon reveal */}
      {!showActions && !mine ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.swipeReplyIconWrap,
            styles.swipeReplyIconLeft,
            {
              opacity: iconOpacity,
              transform: [{ scale: iconScale }, { translateX: iconTranslateX }],
              backgroundColor: accentColor || colors.primary,
            },
          ]}
        >
          <Ionicons name="arrow-undo" size={15} color="#FFFFFF" />
        </Animated.View>
      ) : !showActions ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.swipeReplyIconWrap,
            styles.swipeReplyIconRight,
            {
              opacity: iconOpacity,
              transform: [{ scale: iconScale }, { translateX: iconTranslateX }],
              backgroundColor: accentColor || colors.primary,
            },
          ]}
        >
          <Ionicons name="arrow-undo" size={15} color="#FFFFFF" />
        </Animated.View>
      ) : null}

      {effectiveShowActions && !mine && inlineActions}

      {/* Main message bubble with panResponder */}
      <Pressable
        style={effectiveShowActions ? { flexShrink: 0, alignItems: mine ? 'flex-end' : 'flex-start' } : { width: '100%' }}
        pointerEvents={isSelecting ? 'none' : 'auto'}
        delayLongPress={450}
        onPress={() => {
          if (longPressTriggered.current) {
            longPressTriggered.current = false;
            return;
          }
          onDismissActions?.();
        }}
        onLongPress={openMessageActionMenu}
        disabled={item.type !== 'single' || (!onLongPressMessage && !isSelecting)}
      >
        <Animated.View
          style={{
            transform: [{ translateX: panX }],
            opacity: isThrowingToBin ? 0 : 1,
            width: effectiveShowActions ? 'auto' : '100%',
            position: 'relative',
            alignSelf: mine ? 'flex-end' : 'flex-start',
          }}
          {...panResponder.panHandlers}
        >
          <View
            collapsable={false}
            ref={(node) => {
              if (!registerRowRef) return;
              if (item.type === 'single') {
                registerRowRef(item.message.id, node);
              } else {
                for (const m of item.messages) registerRowRef(m.id, node);
              }
            }}
            style={{ width: effectiveShowActions ? 'auto' : '100%', alignSelf: mine ? 'flex-end' : 'flex-start' }}
          >
            <Bubble
            item={item}
            accentColor={accentColor}
            isHighlighted={Boolean(isHighlighted)}
            onPressQuotedReply={onPressQuotedReply}
            onPressMedia={onPressMedia}
            onPressContact={onPressContact}
            onQuickReply={onQuickReply}
            autoDownloadMedia={autoDownloadMedia}
            mediaLoadingPolicy={mediaLoadingPolicy}
            compactActionLayout={effectiveShowActions}
            conversationIsTeam={conversationIsTeam}
          />
          </View>
          {item.type === 'single' && Boolean(item.message.isPinned || item.message.reactions?.length) && (
            <View style={{ alignSelf: item.message.sender === 'me' ? 'flex-end' : 'flex-start', flexDirection: 'row', gap: 5, marginTop: -3, marginHorizontal: 8 }}>
              {item.message.isPinned && <Text style={{ color: colors.mutedForeground, fontSize: 11 }}>📌 Pinned</Text>}
              {(item.message.reactions || []).map((reaction) => (
                <View key={reaction.reaction} style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 12, backgroundColor: colors.card,  borderColor: colors.border }}>
                  <Text style={{ color: colors.foreground, fontSize: 12 }}>{reaction.reaction} {reaction.count}</Text>
                </View>
              ))}
            </View>
          )}
        </Animated.View>
      </Pressable>
      {effectiveShowActions && mine && inlineActions}
    </Pressable>
  );
}

const themeColorOptions = [
  { key: 'coral', hex: '#FF6B55', label: 'Coral' },
  { key: 'mint', hex: '#2DD4BF', label: 'Mint' },
  { key: 'gold', hex: '#FBBF24', label: 'Gold' },
  { key: 'blue', hex: '#38BDF8', label: 'Blue' },
  { key: 'purple', hex: '#A855F7', label: 'Purple' },
];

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
  const canSendTeamMessages = !conversation?.isBlocked && (!conversation?.isTeam ||
    Boolean(conversation.teamPolicies?.membersCanMessage ?? true) || currentTeamMember?.role === 'admin');
  const canShareTeamMedia = !conversation?.isTeam || Boolean(conversation.teamPolicies?.mediaSharing ?? true);
  const activeOccasion = useActiveOccasion();
  const isChannel = conversation?.conversationType === 'channel';
  const hideComposer = Boolean(isChannel && !canSendTeamMessages && !conversation?.isBlocked);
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
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [pendingVoiceNote, setPendingVoiceNote] = useState<{
    uri: string;
    waveform: number[];
    duration: number;
  } | null>(null);
  const voiceRecorderRef = useRef<any>(null);
  const voiceWaveformRef = useRef<number[]>([]);
  useEffect(() => () => {
    const recorder = voiceRecorderRef.current;
    if (recorder) void recorder.stop().catch(() => {});
  }, []);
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
  const rootScreenRef = useRef<View>(null);
  const headerTrashRef = useRef<View>(null);
  const messageRowRefs = useRef<Record<string, View | null>>({});
  const binScale = useRef(new Animated.Value(1)).current;
  const binShake = useRef(new Animated.Value(0)).current;

  const registerMessageRowRef = useCallback((id: string, node: View | null) => {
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

  const chatFeedItems = useMemo<ChatFeedItem[]>(() => {
    const conversationMessages = conversation?.messages ?? [];
    const messageById = new Map(conversationMessages.map((message) => [message.id, message]));
    const allMessages = conversationMessages.filter((message) => !message.isDeleted);
    const myHandleLower = user?.username ? user.username.replace(/^@/, '').toLowerCase() : '';
    const myNameLower = user?.fullName?.trim().toLowerCase() || '';
    const peerHandle = conversation?.username ? `@${conversation.username.replace(/^@/, '')}` : '';
    const peerName = conversation?.name?.trim() || '';
    const peerNameLower = peerName.toLowerCase();

    const raw = allMessages.map((message) => {
      if (!message.replyTo) return message;
      const targetMsg = message.replyTo.id ? messageById.get(message.replyTo.id) : undefined;
      const rawSender = message.replyTo.senderName?.trim() || '';
      const rawSenderLower = rawSender.toLowerCase();
      const rawHandleLower = rawSender.replace(/^@/, '').toLowerCase();
      const rawIsGenericYou = rawSenderLower === 'you' || rawSenderLower === '@you';

      let resolvedSenderName = '';

      if (targetMsg) {
        if (targetMsg.sender === 'me') {
          resolvedSenderName = '@you';
        } else if (targetMsg.senderUsername) {
          resolvedSenderName = `@${targetMsg.senderUsername.replace(/^@/, '')}`;
        } else if (!conversation?.isTeam) {
          resolvedSenderName = peerHandle || peerName || (rawIsGenericYou ? '' : rawSender);
        } else {
          resolvedSenderName = rawIsGenericYou ? 'Team member' : (rawSender || 'Team member');
        }
      } else if (rawSender && !rawIsGenericYou) {
        const matchesMe =
          (Boolean(myHandleLower) && rawHandleLower === myHandleLower) ||
          (Boolean(myNameLower) && rawSenderLower === myNameLower);

        if (matchesMe) {
          resolvedSenderName = '@you';
        } else if (rawSender.startsWith('@')) {
          resolvedSenderName = rawSender;
        } else if (!conversation?.isTeam && peerNameLower && rawSenderLower === peerNameLower && peerHandle) {
          resolvedSenderName = peerHandle;
        } else {
          resolvedSenderName = rawSender;
        }
      } else {
        // Legacy snapshot where senderName was saved as 'You' or empty:
        // replyTo.sender was recorded from the perspective of the message's sender.
        if (message.sender === 'me') {
          resolvedSenderName = message.replyTo.sender === 'me'
            ? '@you'
            : (!conversation?.isTeam ? (peerHandle || peerName) : '');
        } else if (message.replyTo.sender === 'me') {
          resolvedSenderName = message.senderUsername
            ? `@${message.senderUsername.replace(/^@/, '')}`
            : (!conversation?.isTeam ? (peerHandle || peerName) : '');
        } else if (!conversation?.isTeam) {
          resolvedSenderName = '@you';
        }
      }

      if (!resolvedSenderName || message.replyTo.senderName === resolvedSenderName) return message;
      return {
        ...message,
        replyTo: { ...message.replyTo, senderName: resolvedSenderName },
      };
    });
    const grouped: ChatFeedItem[] = [];
    let i = 0;

    while (i < raw.length) {
      const msg = raw[i];
      const isMedia =
        !msg.isDeleted &&
        Boolean(msg.mediaUrl) &&
        !parseEphemeralText(msg.text).maxViews &&
        (msg.mediaType === 'image' ||
          msg.mediaType === 'video' ||
          (!msg.mediaType && /\.(jpe?g|png|webp|gif|mp4|mov|webm|m4v)(\?.*)?$/i.test(msg.mediaUrl || '')));

      if (isMedia && !msg.replyTo) {
        const mediaGroup: Message[] = [msg];
        let j = i + 1;
        while (j < raw.length) {
          const nextMsg = raw[j];
          const isNextMedia =
            !nextMsg.isDeleted &&
            Boolean(nextMsg.mediaUrl) &&
            !parseEphemeralText(nextMsg.text).maxViews &&
            (nextMsg.mediaType === 'image' ||
              nextMsg.mediaType === 'video' ||
              (!nextMsg.mediaType && /\.(jpe?g|png|webp|gif|mp4|mov|webm|m4v)(\?.*)?$/i.test(nextMsg.mediaUrl || '')));

          if (
            isNextMedia &&
            !nextMsg.replyTo &&
            nextMsg.sender === msg.sender &&
            Math.abs(new Date(nextMsg.createdAt).getTime() - new Date(msg.createdAt).getTime()) <= 120000
          ) {
            mediaGroup.push(nextMsg);
            j++;
          } else {
            break;
          }
        }

        if (mediaGroup.length > 1) {
          const lastInGroup = mediaGroup[mediaGroup.length - 1];
          grouped.push({
            type: 'media_group',
            id: `group_${mediaGroup.map((m) => m.id).join('_')}`,
            messages: mediaGroup,
            sender: msg.sender,
            createdAt: lastInGroup.createdAt,
            status: lastInGroup.status,
          });
          i = j;
          continue;
        }
      }

      grouped.push({ type: 'single', message: msg });
      i++;
    }

    return grouped.slice().reverse();
  }, [conversation?.isTeam, conversation?.messages]);

  const chatFeedDateKeys = useMemo(() => {
    return chatFeedItems.map((item) => getMessageDateKey(getChatFeedItemCreatedAt(item)));
  }, [chatFeedItems]);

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

  const handleVoiceRecord = async () => {
    if (!conversation || !canSendTeamMessages || !canShareTeamMedia) return;
    if (isRecordingVoice) {
      const recorder = voiceRecorderRef.current;
      try {
        const durationMillis = recorder?.getStatus?.()?.durationMillis ?? (recorder?.currentTime ? recorder.currentTime * 1000 : 0);
        const audioDuration = Math.max(1, Math.round(durationMillis / 1000));
        await recorder?.stop();
        const uri = recorder?.uri;
        voiceRecorderRef.current = null;
        setIsRecordingVoice(false);
        await ExpoAudio?.setAudioModeAsync?.({ allowsRecording: false, playsInSilentMode: true });
        if (uri) {
          setPendingVoiceNote({
            uri,
            waveform: [...voiceWaveformRef.current],
            duration: audioDuration,
          });
        }
        voiceWaveformRef.current = [];
      } catch (error) {
        voiceRecorderRef.current = null;
        setIsRecordingVoice(false);
        Alert.alert('Recording failed', 'The voice message could not be saved. Please try again.');
        console.warn('Could not finish voice recording:', error);
      }
      return;
    }

    try {
      const permission = await ExpoAudio?.requestRecordingPermissionsAsync?.();
      if (!permission?.granted) {
        Alert.alert('Microphone access needed', 'Allow microphone access to record a voice message.');
        return;
      }
      await ExpoAudio.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      voiceWaveformRef.current = [];
      const recorder = new ExpoAudio.AudioModule.AudioRecorder({
        ...ExpoAudio.RecordingPresets.HIGH_QUALITY,
        isMeteringEnabled: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      voiceRecorderRef.current = recorder;
      setIsRecordingVoice(true);
      if (emojiModalVisible) setEmojiModalVisible(false);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (error) {
      Alert.alert('Recording unavailable', 'Voice recording is not available on this device.');
      console.warn('Could not start voice recording:', error);
    }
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

  const handleSendPendingVoice = async () => {
    if (!conversation || !pendingVoiceNote) return;
    const note = pendingVoiceNote;
    setPendingVoiceNote(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await sendMessage(
        conversation.id,
        '',
        note.uri,
        'audio',
        replyingTo || undefined,
        note.waveform,
        note.duration,
      );
      setReplyingTo(null);
    } catch (error) {
      console.warn('Could not send voice message:', error);
    }
  };

  const hasAvatar = Boolean(conversation.avatarUrl) && !imgError;
  const canSend = Boolean(draft.trim() || selectedMedia || pendingVoiceNote);

  const canvasBackground = colors.canvas;
  const composerBottomPadding = emojiModalVisible
    ? Math.max(insets.bottom, 8)
    : Math.max(insets.bottom, 14);
  const composerBaseHeight = canSendTeamMessages
    ? 14 + 44 + composerBottomPadding
    : 14 + 40 + composerBottomPadding;
  const composerAreaHeight = composerBaseHeight + (emojiModalVisible ? 296 : 0);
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
          <View
            style={[
              styles.chatHeader,
              {
                paddingTop: topInset + 4,
                paddingBottom: 10,
              },
            ]}
          >
            <BackButton />

            <Pressable
              style={styles.headerIdentity}
              disabled={isChannel}
              onPress={() => {
                if (isChannel || selectedMessageIds.length > 0) return;
                Haptics.selectionAsync();
                setProfileModalVisible(true);
              }}
            >
              <View style={styles.threadAvatarWrapper}>
                {isOfficialMiniChatChannel ? (
                  <MiniChatAppIcon
                    iconId={resolveAppIconId(systemPrefs.appIcon ?? 'auto', activeOccasion?.id ?? null)}
                    size={36}
                  />
                ) : isChannel && !conversation.avatarUrl ? (
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      backgroundColor: colors.primary + '22',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="megaphone" size={18} color={colors.primary} />
                  </View>
                ) : (
                  <Avatar
                    conversation={conversation}
                    size={36}
                    showStatusDot={conversation.conversationType !== 'saved'}
                  />
                )}
              </View>
              <View style={styles.headerTitles}>
                <Text style={[styles.threadName, { color: colors.foreground }]} numberOfLines={1}>
                  {conversation.name}
                </Text>
                {typingConversationIds.has(conversation.id) ? (
                  <TypingIndicator color={colors.primary} />
                ) : (
                  <Text
                    style={[
                      styles.presence,
                      { color: colors.primary },
                    ]}
                    numberOfLines={1}
                  >
                    {isChannel
                      ? channelSubtitle
                      : conversation.conversationType === 'saved'
                        ? (user?.username ? `@${user.username.replace(/^@/, '')}` : conversation.username || '')
                        : conversation.isTeam
                          ? teamMembersSubtitle
                          : conversation.profileRole || ''}
                  </Text>
                )}
              </View>
            </Pressable>

            <View style={styles.headerRightActions}>
              {selectedMessageIds.length > 0 || trashBinAnimating ? (
                <>
                  {selectedMessageIds.length > 0 && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Cancel message selection"
                      onPress={() => setSelectedMessageIds([])}
                      style={({ pressed }) => [
                        styles.headerActionBtn,
                        { backgroundColor: pressed ? colors.muted : 'transparent' },
                      ]}
                      hitSlop={6}
                    >
                      <Ionicons name="close" size={21} color={colors.foreground} />
                    </Pressable>
                  )}
                  <View ref={headerTrashRef} collapsable={false}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${selectedMessageIds.length} selected ${selectedMessageIds.length === 1 ? 'message' : 'messages'}`}
                    onPress={() => {
                      if (selectedMessageIds.length > 0) setDeleteChoiceVisible(true);
                    }}
                    style={({ pressed }) => [
                      styles.headerActionBtn,
                      { position: 'relative' },
                      { backgroundColor: pressed ? '#EF444430' : 'transparent' },
                    ]}
                    hitSlop={6}
                  >
                    <Animated.View
                      style={{
                        transform: [
                          { scale: binScale },
                          {
                            rotate: binShake.interpolate({
                              inputRange: [-1, 0, 1],
                              outputRange: ['-14deg', '0deg', '14deg'],
                            }),
                          },
                        ],
                      }}
                    >
                      <Ionicons name="trash-outline" size={20} color="#EF4444" />
                    </Animated.View>
                    {selectedMessageIds.length > 0 && (
                      <View style={[styles.selectionCountBadge, { borderColor: colors.background }]}>
                        <Text style={styles.selectionCountBadgeText}>
                          {selectedMessageIds.length > 99 ? '99+' : selectedMessageIds.length}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                  </View>
                </>
              ) : (
                <>
              {!isChannel && conversation?.conversationType !== 'saved' && (
                <>
              <Pressable
                testID="audio-call-button"
                accessibilityLabel="Audio Call"
                onPress={() => {
                  Haptics.selectionAsync();
                  startCall({
                    type: 'voice',
                    callerName: conversation?.name || 'Contact',
                    callerHandle: conversation?.username,
                    callerAvatarUrl: conversation?.avatarUrl,
                    conversationId: conversation?.id,
                    teamName: conversation?.isTeam ? conversation.name : undefined,
                    teamUsername: conversation?.isTeam ? conversation.username : undefined,
                    teamAvatarUrl: conversation?.isTeam ? conversation.avatarUrl : undefined,
                  });
                }}
                style={({ pressed }) => [
                  styles.headerActionBtn,
                  { backgroundColor: pressed ? colors.muted : 'transparent' },
                ]}
                hitSlop={6}
              >
                <Ionicons name="call-outline" size={19} color={colors.foreground} />
              </Pressable>

              <Pressable
                testID="video-call-button"
                accessibilityLabel="Video Call"
                onPress={() => {
                  Haptics.selectionAsync();
                  startCall({
                    type: 'video',
                    callerName: conversation?.name || 'Contact',
                    callerHandle: conversation?.username,
                    callerAvatarUrl: conversation?.avatarUrl,
                    conversationId: conversation?.id,
                    teamName: conversation?.isTeam ? conversation.name : undefined,
                    teamUsername: conversation?.isTeam ? conversation.username : undefined,
                    teamAvatarUrl: conversation?.isTeam ? conversation.avatarUrl : undefined,
                  });
                }}
                style={({ pressed }) => [
                  styles.headerActionBtn,
                  { backgroundColor: pressed ? colors.muted : 'transparent' },
                ]}
                hitSlop={6}
              >
                <Ionicons name="videocam-outline" size={20} color={colors.foreground} />
              </Pressable>
                </>
              )}

              <Pressable
                testID="chat-menu-button"
                accessibilityLabel="Open chat options"
                onPress={() => {
                  Haptics.selectionAsync();
                  setMenuVisible((v) => !v);
                }}
                style={({ pressed }) => [
                  styles.headerActionBtn,
                  {
                    backgroundColor: menuVisible ? colors.muted : 'transparent',
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
                hitSlop={6}
              >
                <Ionicons name="ellipsis-vertical" size={19} color={colors.foreground} />
              </Pressable>
                </>
              )}
            </View>
          </View>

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
              ) : null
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

          {/* Reply preview bar (sits on top of the curved edges inside the chat card) */}
          {canSendTeamMessages && Boolean(replyingTo) && (
            <View style={[styles.replyPreviewBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={[styles.replyPreviewIndicator, { backgroundColor: activeAccent }]} />
              <Ionicons name="arrow-undo" size={14} color={activeAccent} style={{ marginLeft: 6, marginRight: 2 }} />
              <View style={styles.replyPreviewInfo}>
                <Text style={[styles.replyPreviewTitle, { color: activeAccent }]} numberOfLines={1}>
                  Replying to {replyingTo?.sender === 'me' ? '@you' : (replyingTo?.senderName || 'Contact')}
                </Text>
                <Text style={[styles.replyPreviewText, { color: colors.mutedForeground }]} numberOfLines={1}>
                  {replyingTo?.text || getReplyPreviewLabel(replyingTo!)}
                </Text>
              </View>
              {Boolean(replyingTo?.mediaUrl) && (() => {
                const resolvedReplyingUri = normalizeServerMediaUrl(replyingTo!.mediaUrl);
                const isReplyingVideo =
                  replyingTo!.mediaType === 'video' ||
                  (Boolean(replyingTo!.mediaUrl) && /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(replyingTo!.mediaUrl!));

                return (
                  <View style={styles.replyPreviewThumbWrap}>
                    {isReplyingVideo ? (
                      <View style={styles.replyPreviewThumb}>
                        <Video
                          source={{ uri: (resolvedReplyingUri || '').includes('#t=') ? (resolvedReplyingUri || '') : `${resolvedReplyingUri || ''}#t=0.001` }}
                          style={styles.quotedReplyVideoInner}
                          videoStyle={{ objectFit: 'cover', width: '100%', height: '100%' } as any}
                          resizeMode={ResizeMode.COVER}
                          useNativeControls={false}
                          isLooping={false}
                          shouldPlay={false}
                          positionMillis={100}
                        />
                        <View style={styles.quotedVideoBadge}>
                          <Ionicons name="play" size={9} color="#FFFFFF" />
                        </View>
                      </View>
                    ) : (
                      <Image source={{ uri: resolvedReplyingUri || '' }} style={styles.replyPreviewThumb} contentFit="cover" />
                    )}
                  </View>
                );
              })()}
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setReplyingTo(null);
                }}
                style={[styles.mediaPreviewRemoveBtn, { backgroundColor: colors.muted }]}
                hitSlop={8}
              >
                <Ionicons name="close" size={13} color={colors.foreground} />
              </Pressable>
            </View>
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
                Only channel admins can post in this channel
              </Text>
            </View>
          )}
        </View>

        {/* 2. Bottom Composer Area sitting on the Canvas Background */}
        {!hideComposer && (
        <View
          style={[
            styles.composerArea,
            {
              backgroundColor: canvasBackground,
              height: composerAreaHeight,
              paddingBottom: composerBottomPadding,
            },
          ]}
        >
          {!canSendTeamMessages ? (
            <View style={styles.restrictedComposerNotice}>
              <Text style={[styles.restrictedComposerText, { color: colors.mutedForeground }]}>
                {conversation?.isBlocked
                  ? 'You blocked this contact. Unblock them to send messages.'
                  : isChannel
                    ? 'Only channel admins can post updates'
                    : 'Only team admins can send messages'}
              </Text>
            </View>
          ) : (
            <>
          {/* Offline / Emergency Text Mode Banner */}
          {offlineSendMode && (
            <View
              style={{
                position: emojiModalVisible ? 'relative' : 'absolute',
                left: emojiModalVisible ? 0 : 16,
                right: emojiModalVisible ? 0 : 16,
                bottom: emojiModalVisible ? 4 : composerBottomPadding + Math.max(44, Math.min(112, inputHeight)) + 8,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 12,
                backgroundColor: colors.card,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: `${activeAccent}55`,
                zIndex: 15,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <Ionicons name="cloud-offline-outline" size={14} color={activeAccent} />
                <Text style={{ fontSize: 11.5, fontWeight: '600', color: colors.foreground }} numberOfLines={1}>
                  Offline Mode · {offlineQuota.remaining}/{offlineQuota.limit} texts left
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setOfflineSendModeState(false);
                  void setOfflineSendMode(false);
                }}
                hitSlop={8}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: activeAccent }}>Go Online</Text>
              </Pressable>
            </View>
          )}

          {/* Composer Row */}
          <View style={[styles.composerRow, { position: emojiModalVisible ? 'relative' : 'absolute', left: emojiModalVisible ? 0 : 16, right: emojiModalVisible ? 0 : 16, bottom: emojiModalVisible ? 0 : composerBottomPadding }]}>
            {/* 1. Left Standalone Attachment Button (Paperclip) */}
            <Pressable
              testID="add-media-button"
              accessibilityLabel={editingMessage ? 'Cancel editing' : 'Attach media'}
              onPress={() => {
                Haptics.selectionAsync();
                if (editingMessage) {
                  setEditingMessage(null);
                  setDraft('');
                  draftRef.current = '';
                  inputContentBaseHeightRef.current = null;
                  setInputHeight(44);
                  return;
                }
                if (pendingVoiceNote) {
                  Haptics.selectionAsync();
                  setPendingVoiceNote(null);
                  return;
                }
                if (!canSendTeamMessages || !canShareTeamMedia) return;
                if (emojiModalVisible) setEmojiModalVisible(false);
                setMediaSheetVisible(true);
              }}
              disabled={!canSendTeamMessages || !canShareTeamMedia}
              style={({ pressed }) => [
                styles.attachRoundBtn,
                {
                  backgroundColor: selectedMedia ? activeAccent : colors.card,
                  borderColor: colors.border,
                  opacity: !canSendTeamMessages || !canShareTeamMedia ? 0.35 : pressed ? 0.75 : 1,
                },
              ]}
              hitSlop={6}
            >
              <Ionicons
                name={pendingVoiceNote ? 'trash-outline' : editingMessage ? 'close-outline' : 'attach-outline'}
                size={20}
                color={pendingVoiceNote ? '#E5484D' : selectedMedia ? '#FFFFFF' : colors.foreground}
                style={!editingMessage && !pendingVoiceNote ? { transform: [{ rotate: '40deg' }] } : undefined}
              />
            </Pressable>

            {/* 2. Middle Rounded Pill Input (Text + Emoji Smiley inside) */}
            <View
              style={[
                styles.inputPillContainer,
                {
                  height: Math.max(44, Math.min(112, inputHeight)),
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                },
              ]}
            >
              {isRecordingVoice ? (
                <LiveRecordingField recorder={voiceRecorderRef.current} samplesRef={voiceWaveformRef} />
              ) : pendingVoiceNote ? (
                <VoicePreviewField
                  uri={pendingVoiceNote.uri}
                  waveform={pendingVoiceNote.waveform}
                  duration={pendingVoiceNote.duration}
                  accentColor={activeAccent}
                />
              ) : <TextInput
                ref={inputRef}
                testID="message-input"
                value={draft}
                onFocus={() => {
                  setMessageActionTarget(null);
                  if (emojiModalVisible) {
                    setEmojiModalVisible(false);
                  }
                }}
                onBlur={() => updateTypingState(false)}
                onChangeText={(text) => {
                  if (!canSendTeamMessages) return;
                  updateTypingState(Boolean(text.trim()));
                  draftRef.current = text;
                  setDraft(text);
                  if (!text.trim()) {
                    setInputHeight(44);
                    inputContentBaseHeightRef.current = null;
                  } else {
                    const explicitLines = text.split('\n').length;
                    const explicitLineHeight = Math.min(112, 44 + (explicitLines - 1) * 18);
                    setInputHeight((currentHeight) => Math.max(currentHeight, explicitLineHeight));
                  }
                }}
                onContentSizeChange={(e) => {
                  const contentH = e.nativeEvent?.contentSize?.height || 18;
                  if (!draftRef.current.trim()) {
                    inputContentBaseHeightRef.current = contentH;
                    setInputHeight(44);
                    return;
                  }

                  const baseContentH = inputContentBaseHeightRef.current ?? contentH;
                  inputContentBaseHeightRef.current = baseContentH;
                  const additionalLines = Math.ceil(Math.max(0, contentH - baseContentH) / 18);
                  const newH = Math.min(112, 44 + additionalLines * 18);
                  // Native multiline measurements can arrive out of order. Keep
                  // the field from snapping back to one line while text remains.
                  setInputHeight((currentHeight) => Math.max(currentHeight, newH));
                }}
                editable={canSendTeamMessages && !isRecordingVoice}
                placeholder={
                  isRecordingVoice
                    ? 'Recording voice message…'
                    : !canSendTeamMessages
                    ? (isChannel ? 'Only channel admins can post updates' : 'Only team admins can send messages')
                    : editingMessage
                      ? 'Edit message...'
                      : selectedMedia
                      ? 'Add a caption...'
                      : t('messages.writePlaceholder')
                }
                placeholderTextColor={colors.mutedForeground}
                style={[
                  styles.composerTextInput,
                  {
                    height: Math.max(28, Math.min(96, inputHeight - 16)),
                    color: colors.foreground,
                    paddingRight: 30,
                    textAlignVertical: inputHeight > 44 ? 'top' : 'center',
                    transform: [{ translateY: inputHeight <= 44 ? 4 : 0 }],
                  },
                ]}
                multiline={true}
                submitBehavior="newline"
                scrollEnabled={inputHeight >= 112}
                maxLength={2000}
                onKeyPress={(e: any) => {
                  if (Platform.OS === 'web' && e.nativeEvent?.key === 'Enter' && !e.nativeEvent?.shiftKey) {
                    e.preventDefault?.();
                    handleSend();
                  }
                }}
              />}

              {!isRecordingVoice && !pendingVoiceNote && <Pressable
                accessibilityLabel={emojiModalVisible ? 'Close emoji picker' : 'Open emoji picker'}
                accessibilityRole="button"
                onPress={() => {
                  if (!canSendTeamMessages) return;
                  Haptics.selectionAsync();
                  if (emojiModalVisible) {
                    setEmojiModalVisible(false);
                    inputRef.current?.focus();
                  } else {
                    Keyboard.dismiss();
                    setEmojiModalVisible(true);
                  }
                }}
                style={({ pressed }) => [
                  styles.emojiInsideBtn,
                  { opacity: !canSendTeamMessages ? 0.35 : pressed ? 0.6 : 1 },
                ]}
                disabled={!canSendTeamMessages}
                hitSlop={6}
              >
                {emojiModalVisible ? (
                  <KeyboardGlyphIcon size={20} color={activeAccent} />
                ) : (
                  <Ionicons
                    name="happy-outline"
                    size={20}
                    color={colors.mutedForeground}
                  />
                )}
              </Pressable>}
            </View>

            {/* Show one primary action: send drafted content or record a voice message. */}
            {canSend ? <Pressable
              testID="send-button"
              accessibilityLabel={
                pendingVoiceNote
                  ? 'Send voice message'
                  : editingMessage
                    ? 'Save edited message'
                    : 'Send message'
              }
              onPress={pendingVoiceNote ? () => void handleSendPendingVoice() : handleSend}
              disabled={!canSendTeamMessages || (Boolean(selectedMedia) && !canShareTeamMedia)}
              style={({ pressed }) => [
                styles.sendRoundBtn,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
              hitSlop={6}
            >
              <Ionicons
                name={editingMessage ? 'checkmark' : 'send'}
                size={20}
                color={activeAccent}
              />
            </Pressable> : <Pressable
              testID="voice-record-button"
              accessibilityRole="button"
              accessibilityLabel={isRecordingVoice ? 'Stop and send voice message' : 'Record voice message'}
              onPress={handleVoiceRecord}
              disabled={!canSendTeamMessages || !canShareTeamMedia}
              style={({ pressed }) => [
                styles.sendRoundBtn,
                {
                  backgroundColor: isRecordingVoice ? '#E5484D' : colors.card,
                  borderColor: isRecordingVoice ? '#E5484D' : colors.border,
                  opacity: !canSendTeamMessages || !canShareTeamMedia ? 0.35 : pressed ? 0.75 : 1,
                },
              ]}
              hitSlop={6}
            >
              <Ionicons
                name={isRecordingVoice ? 'stop' : 'mic-outline'}
                size={20}
                color={isRecordingVoice ? '#FFFFFF' : colors.foreground}
              />
            </Pressable>}
          </View>

          {/* 4. Modular Emoji / Stickers / GIFs Keyboard Drawer */}
          <EmojiKeyboardDrawer
            visible={emojiModalVisible}
            activeAccent={activeAccent}
            onInsertEmoji={handleInsertEmoji}
            onSendSticker={handleSendSticker}
            onSendGif={handleSendGif}
            onBackspace={handleEmojiBackspace}
          />
            </>
          )}
        </View>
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
        <Modal
          visible={menuVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setMenuVisible(false)}
        >
          <Pressable
            style={styles.popoverBackdrop}
            onPress={() => setMenuVisible(false)}
          >
            <Pressable
              style={[
                styles.popoverCard,
                {
                  top: topInset + 46,
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                },
              ]}
              onPress={(e) => e.stopPropagation()}
            >
              {/* Menu options */}
              {isChannel ? (
                <>
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setMenuVisible(false);
                      setProfileModalVisible(true);
                    }}
                    style={({ pressed }) => [
                      styles.popoverItem,
                      { backgroundColor: pressed ? colors.muted : 'transparent' },
                    ]}
                  >
                    <Ionicons name="information-circle-outline" size={15} color={colors.foreground} />
                    <Text style={[styles.popoverItemText, { color: colors.foreground }]}>
                      Channel Info
                    </Text>
                  </Pressable>
                  <View style={[styles.popoverDivider, { backgroundColor: colors.border }]} />

                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setMenuVisible(false);
                      Alert.alert(
                        'Leave Channel',
                        `Leave "${conversation.name}"? You can subscribe again anytime from Channels.`,
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Leave',
                            style: 'destructive',
                            onPress: async () => {
                              await leaveConversation(conversation.id);
                              router.back();
                            },
                          },
                        ],
                      );
                    }}
                    style={({ pressed }) => [
                      styles.popoverItem,
                      { backgroundColor: pressed ? colors.muted : 'transparent' },
                    ]}
                  >
                    <Ionicons name="exit-outline" size={15} color={colors.foreground} />
                    <Text style={[styles.popoverItemText, { color: colors.foreground }]}>
                      Leave Channel
                    </Text>
                  </Pressable>
                  <View style={[styles.popoverDivider, { backgroundColor: colors.border }]} />

                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setMenuVisible(false);
                      Alert.alert(
                        'Delete Channel',
                        `Delete "${conversation.name}" and clear its messages on your end?`,
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Delete',
                            style: 'destructive',
                            onPress: async () => {
                              await clearConversationMessages(conversation.id);
                              await leaveConversation(conversation.id);
                              router.back();
                            },
                          },
                        ],
                      );
                    }}
                    style={({ pressed }) => [
                      styles.popoverItem,
                      { backgroundColor: pressed ? colors.muted : 'transparent' },
                    ]}
                  >
                    <Ionicons name="trash-outline" size={16} color="#EF4444" />
                    <Text style={[styles.popoverItemText, { color: '#EF4444' }]}>
                      Delete
                    </Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setMenuVisible(false);
                      setProfileModalVisible(true);
                    }}
                    style={({ pressed }) => [
                      styles.popoverItem,
                      { backgroundColor: pressed ? colors.muted : 'transparent' },
                    ]}
                  >
                    <Ionicons name="person-outline" size={15} color={colors.foreground} />
                    <Text style={[styles.popoverItemText, { color: colors.foreground }]}>
                      View Profile
                    </Text>
                  </Pressable>
                  <View style={[styles.popoverDivider, { backgroundColor: colors.border }]} />

                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setMenuVisible(false);
                      setSharedMediaModalVisible(true);
                    }}
                    style={({ pressed }) => [
                      styles.popoverItem,
                      { backgroundColor: pressed ? colors.muted : 'transparent' },
                    ]}
                  >
                    <Ionicons name="images-outline" size={15} color={colors.foreground} />
                    <Text style={[styles.popoverItemText, { color: colors.foreground }]}>
                      Shared Media
                    </Text>
                  </Pressable>
                  <View style={[styles.popoverDivider, { backgroundColor: colors.border }]} />

                  {/* Settings Menu Option */}
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setMenuVisible(false);
                      setSettingsVisible(true);
                    }}
                    style={({ pressed }) => [
                      styles.popoverItem,
                      { backgroundColor: pressed ? colors.muted : 'transparent' },
                    ]}
                  >
                    <Ionicons name="settings-outline" size={15} color={colors.foreground} />
                    <Text style={[styles.popoverItemText, { color: colors.foreground }]}>
                      Chat Settings
                    </Text>
                  </Pressable>
                </>
              )}
            </Pressable>
          </Pressable>
        </Modal>

        {/* Interactive Chat Settings Modal */}
        <Modal
          visible={settingsVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setSettingsVisible(false)}
        >
          <View style={[styles.settingsModalOverlay, { backgroundColor: 'rgba(17, 32, 42, 0.55)' }]}>
            <View style={[styles.settingsModalSheet, { backgroundColor: colors.background, borderColor: colors.border, maxHeight: '88%' }]}>
              {/* Settings Header */}
              <View style={styles.settingsHeader}>
                <View>
                  <Text style={[styles.settingsEyebrow, { color: activeAccent }]}>CONVERSATION</Text>
                  <Text style={[styles.settingsTitle, { color: colors.foreground }]}>
                    Chat Settings
                  </Text>
                </View>
                <ModalCloseButton onPress={() => setSettingsVisible(false)} />
              </View>

              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.settingsScrollContent}>
                {/* User Identity Card */}
                <View style={[styles.settingsUserCard, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <View style={styles.settingsUserAvatarWrap}>
                    <UserAvatar
                      conversation={conversation}
                      size={44}
                      shape="squircle"
                      showStatusDot={false}
                    />
                  </View>
                  <View style={styles.settingsUserMeta}>
                    <Text style={[styles.settingsUserName, { color: colors.foreground }]}>{conversation.name}</Text>
                    <Text style={[styles.settingsUserHandle, { color: activeAccent }]}>
                      {conversation.username || `@${conversation.name.toLowerCase().replace(/\s+/g, '.')}`}
                    </Text>
                  </View>
                </View>

                {conversation.isTeam && currentTeamMember?.role === 'admin' && (
                  <>
                    <Text style={[styles.settingsSectionHeader, { color: colors.mutedForeground }]}>
                      TEAM PERMISSIONS
                    </Text>
                    <View style={[styles.settingsBlock, { backgroundColor: colors.background, borderColor: colors.border }]}>
                      <View style={[styles.settingsRow, { borderBottomColor: colors.border }]}>
                        <View style={styles.settingsRowLeft}>
                          <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.foreground} />
                          <View>
                            <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>Members can send messages</Text>
                            <Text style={[styles.settingsRowSub, { color: colors.mutedForeground }]}>Admins can always send messages</Text>
                          </View>
                        </View>
                        <Switch
                          accessibilityLabel="Allow team members to send messages"
                          disabled={teamPolicySaving}
                          value={teamPolicySettings.membersCanMessage}
                          onValueChange={(value) => void saveTeamPolicy('membersCanMessage', value)}
                          trackColor={{ false: colors.muted, true: activeAccent }}
                          thumbColor="#FFFFFF"
                        />
                      </View>

                      <View style={[styles.settingsRow, { borderBottomColor: colors.border }]}>
                        <View style={styles.settingsRowLeft}>
                          <Ionicons name="images-outline" size={18} color={colors.foreground} />
                          <View>
                            <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>Allow media & file sharing</Text>
                            <Text style={[styles.settingsRowSub, { color: colors.mutedForeground }]}>Photos, videos, audio, and files</Text>
                          </View>
                        </View>
                        <Switch
                          accessibilityLabel="Allow media and file sharing in this team"
                          disabled={teamPolicySaving}
                          value={teamPolicySettings.mediaSharing}
                          onValueChange={(value) => void saveTeamPolicy('mediaSharing', value)}
                          trackColor={{ false: colors.muted, true: activeAccent }}
                          thumbColor="#FFFFFF"
                        />
                      </View>

                      <View style={styles.settingsRow}>
                        <View style={styles.settingsRowLeft}>
                          <Ionicons name="person-add-outline" size={18} color={colors.foreground} />
                          <View>
                            <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>Require admin approval to join</Text>
                            <Text style={[styles.settingsRowSub, { color: colors.mutedForeground }]}>Only admins can add members</Text>
                          </View>
                        </View>
                        <Switch
                          accessibilityLabel="Require admin approval for new team members"
                          disabled={teamPolicySaving}
                          value={teamPolicySettings.requireAdminApproval}
                          onValueChange={(value) => void saveTeamPolicy('requireAdminApproval', value)}
                          trackColor={{ false: colors.muted, true: activeAccent }}
                          thumbColor="#FFFFFF"
                        />
                      </View>
                    </View>
                  </>
                )}

                {/* SECTION: NOTIFICATIONS */}
                <Text style={[styles.settingsSectionHeader, { color: colors.mutedForeground }]}>
                  NOTIFICATIONS & SOUNDS
                </Text>
                <View style={[styles.settingsBlock, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <View style={[styles.settingsRow, { borderBottomColor: colors.border }]}>
                    <View style={styles.settingsRowLeft}>
                      <Ionicons name="notifications-outline" size={18} color={colors.foreground} />
                      <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>Mute Chat</Text>
                    </View>
                    <Switch
                      value={isMuted}
                      onValueChange={(val) => {
                        Haptics.selectionAsync();
                        setIsMuted(val);
                        void saveConversationSettings(val, disappearingMsg);
                      }}
                      trackColor={{ false: colors.muted, true: activeAccent }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Choose notification tone, current tone ${getChatToneLabel(soundTone)}`}
                    onPress={() => openTonePicker('notificationTone')}
                    style={({ pressed }) => [
                      styles.settingsRow,
                      pressed && { backgroundColor: colors.muted },
                    ]}
                  >
                    <View style={styles.settingsRowLeft}>
                      <Ionicons name="volume-medium-outline" size={18} color={colors.foreground} />
                      <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>Notification Tone</Text>
                    </View>
                    <View style={styles.toneSelectionSummary}>
                      <Text style={[styles.toneSelectionText, { color: colors.mutedForeground }]} numberOfLines={1}>
                        {getChatToneLabel(soundTone)}
                      </Text>
                      <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
                    </View>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Choose ringtone, current tone ${getChatToneLabel(ringtone)}`}
                    onPress={() => openTonePicker('ringtone')}
                    style={({ pressed }) => [
                      styles.settingsRow,
                      pressed && { backgroundColor: colors.muted },
                    ]}
                  >
                    <View style={styles.settingsRowLeft}>
                      <Ionicons name="call-outline" size={18} color={colors.foreground} />
                      <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>Ringtone</Text>
                    </View>
                    <View style={styles.toneSelectionSummary}>
                      <Text style={[styles.toneSelectionText, { color: colors.mutedForeground }]} numberOfLines={1}>
                        {getChatToneLabel(ringtone)}
                      </Text>
                      <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
                    </View>
                  </Pressable>
                </View>

                {/* SECTION: PRIVACY & DISAPPEARING MESSAGES */}
                <Text style={[styles.settingsSectionHeader, { color: colors.mutedForeground }]}>
                  PRIVACY & SECURITY
                </Text>
                <View style={[styles.settingsBlock, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <View style={[styles.settingsRow, { borderBottomColor: colors.border }]}>
                    <View style={styles.settingsRowLeft}>
                      <Ionicons name="timer-outline" size={18} color={colors.foreground} />
                      <View>
                        <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>Disappearing Messages</Text>
                        <Text style={[styles.settingsRowSub, { color: colors.mutedForeground }]}>Auto delete sent messages</Text>
                      </View>
                    </View>
                    <View style={styles.disappearPills}>
                      {(['Off', '24h', '7d'] as const).map((opt) => (
                        <Pressable
                          key={opt}
                          onPress={() => {
                            Haptics.selectionAsync();
                            setDisappearingMsg(opt);
                            void saveConversationSettings(isMuted, opt);
                          }}
                          style={[
                            styles.disappearPill,
                            {
                              backgroundColor: disappearingMsg === opt ? activeAccent : colors.card,
                              borderColor: colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.disappearPillText,
                              { color: disappearingMsg === opt ? '#FFFFFF' : colors.mutedForeground },
                            ]}
                          >
                            {opt}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  <View style={styles.settingsRow}>
                    <View style={styles.settingsRowLeft}>
                      <Ionicons name="lock-closed-outline" size={18} color={colors.mutedForeground} />
                      <View>
                        <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>Encryption</Text>
                        <Text style={[styles.settingsRowSub, { color: colors.mutedForeground }]}>Messages are not end-to-end encrypted</Text>
                      </View>
                    </View>
                    <View style={[styles.badgePill, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
                      <Text style={[styles.badgePillText, { color: '#10B981' }]}>Verified</Text>
                    </View>
                  </View>
                </View>

                {/* SECTION: DATA & STORAGE */}
                <Text style={[styles.settingsSectionHeader, { color: colors.mutedForeground }]}>
                  DATA & ATTACHMENTS
                </Text>
                <View style={[styles.settingsBlock, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <View style={styles.settingsRow}>
                    <View style={styles.settingsRowLeft}>
                      <Ionicons name="cloud-download-outline" size={18} color={colors.foreground} />
                      <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>Auto-Download Media</Text>
                    </View>
                    <Switch
                      value={autoDownload}
                      onValueChange={(val) => {
                        Haptics.selectionAsync();
                        setAutoDownload(val);
                        void persistDeviceSettings({ autoDownload: val }).catch((error) => {
                          Alert.alert('Could not save media setting', error instanceof Error ? error.message : 'Please try again.');
                        });
                      }}
                      trackColor={{ false: colors.muted, true: activeAccent }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                </View>

              </ScrollView>
            </View>
            {tonePickerType !== null && (
              <View
                style={[
                  styles.tonePickerOverlay,
                  StyleSheet.absoluteFill,
                  { backgroundColor: 'rgba(17, 32, 42, 0.55)' },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close tone picker"
                  onPress={closeTonePicker}
                  style={StyleSheet.absoluteFill}
                />
                <View style={[styles.tonePickerSheet, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <View style={styles.tonePickerHeader}>
                    <View style={styles.tonePickerHeading}>
                      <Text style={[styles.settingsEyebrow, { color: activeAccent }]}>SOUND</Text>
                      <Text style={[styles.settingsTitle, { color: colors.foreground }]}>
                        {tonePickerType === 'ringtone' ? 'Choose ringtone' : 'Choose notification tone'}
                      </Text>
                      <Text style={[styles.tonePickerDescription, { color: colors.mutedForeground }]}>
                        Choose a sound included with Mini Chat.
                      </Text>
                    </View>
                    <ModalCloseButton onPress={closeTonePicker} />
                  </View>

                  <ScrollView
                    style={styles.tonePickerOptions}
                    bounces={false}
                    showsVerticalScrollIndicator
                  >
                    {bundledChatTones.map((tone, index) => {
                      const selectedTone = tonePickerType === 'ringtone' ? ringtone : soundTone;
                      const isSelected = selectedTone === tone;
                      const isPreviewing = previewTone === tone;
                      return (
                        <Pressable
                          key={tone}
                          accessibilityRole="button"
                          accessibilityLabel={`Preview ${tone} tone${isPreviewing ? ', currently previewing' : ''}`}
                          onPress={() => {
                            if (!tonePickerType) return;
                            Haptics.selectionAsync();
                            setPreviewTone(tone);
                            playChatTone(tone);
                          }}
                          style={({ pressed }) => [
                            styles.tonePickerOption,
                            index < bundledChatTones.length - 1 && {
                              borderBottomWidth: StyleSheet.hairlineWidth,
                              borderBottomColor: colors.border,
                            },
                            isPreviewing && { backgroundColor: colors.muted },
                            pressed && { backgroundColor: colors.muted },
                          ]}
                        >
                          <Text style={[styles.tonePickerOptionText, { color: colors.foreground }]}>
                            {tone}
                          </Text>
                          {isSelected && <Ionicons name="checkmark-circle" size={20} color={activeAccent} />}
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: previewTone === null }}
                    disabled={previewTone === null}
                    onPress={() => {
                      if (!tonePickerType || !previewTone) return;
                      void saveToneSelection(tonePickerType, previewTone).then((saved) => {
                        if (saved) {
                          setTonePickerType(null);
                          setPreviewTone(null);
                        }
                      });
                    }}
                    style={({ pressed }) => [
                      styles.tonePickerConfirmButton,
                      { backgroundColor: previewTone ? activeAccent : colors.muted },
                      pressed && previewTone && { opacity: 0.85 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tonePickerConfirmText,
                        { color: previewTone ? '#FFFFFF' : colors.mutedForeground },
                      ]}
                    >
                      {tonePickerType === 'ringtone' ? 'Set ringtone' : 'Set notification tone'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        </Modal>


        {profileModalVisible && (isChannel ? (
          <ChannelInfoModal
            visible={profileModalVisible}
            onClose={() => setProfileModalVisible(false)}
            conversation={conversation}
            onOpenSearch={() => setSearchVisible(true)}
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
            <Pressable onPress={(event) => event.stopPropagation()} style={[styles.deleteChoiceSheet, { backgroundColor: colors.background, borderColor: colors.border }]}>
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

