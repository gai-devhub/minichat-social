import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text, useThemePreference } from '@/context/theme-context';
import { Message, normalizeServerMediaUrl } from '@/context/chat-context';
import { VoiceMessageAttachment } from '@/components/chat/ChatMediaAttachments';
import { DocumentPreviewCard } from '@/components/chat/DocumentPreviewCard';
import { LinkifiedMessageText, LinkPreviewCard, extractFirstUrl } from '@/components/chat/LinkPreviewCard';
import { ViewOnceBubble } from '@/components/chat/ViewOnceBubble';
import { MessageTick } from '@/components/chat/MessageTick';
import { ChatMediaTile } from '@/components/chat/ChatMediaTile';
import {
  getMediaTailCorner,
  PointyMediaTail,
  StyledBubbleFrame,
  StyledMessageBubble,
} from '@/components/chat/StyledMessageBubble';
import { styles } from '@/components/chat/chat-thread-styles';
import { useColors } from '@/hooks/useColors';
import { parseEphemeralText } from '@/utils/chatEnhancements';
import {
  formatMessageTime,
  getMediaCornerRadii,
  getSharedContact,
  isEmojiOnly,
  type ChatFeedItem,
  type MediaLoadingPolicy,
  type SharedContact,
} from '@/components/chat/chat-helpers/messageUtils';
import { QuotedReplyPreview } from './QuotedReplyPreview';
import { MediaGridBubble } from './MediaGridBubble';

function CoffeeMatchChatCard(_props: { matchId?: string; peerIds?: string[] }) {
  return null;
}

export interface MessageBubbleProps {
  item: ChatFeedItem;
  accentColor?: string;
  isHighlighted?: boolean;
  onPressQuotedReply?: (replyTo: NonNullable<Message['replyTo']>) => void;
  onPressMedia?: (
    message: Message,
    resolvedUri: string,
    groupMessages?: Message[],
    itemIndex?: number,
  ) => void;
  onPressContact?: (contact: SharedContact) => void;
  onQuickReply?: (message: Message, replyText: string) => void | Promise<void>;
  autoDownloadMedia: boolean;
  mediaLoadingPolicy: MediaLoadingPolicy;
  compactActionLayout?: boolean;
  conversationId?: string;
  conversationIsTeam?: boolean;
}

export function MessageBubble({
  item,
  accentColor,
  onPressQuotedReply,
  onPressMedia,
  onPressContact,
  onQuickReply,
  autoDownloadMedia,
  mediaLoadingPolicy,
  compactActionLayout,
  conversationId,
  conversationIsTeam,
}: MessageBubbleProps) {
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
    try {
      cardData = JSON.parse(message.text || '{}');
    } catch {
      /* ignore malformed legacy card */
    }
    return <CoffeeMatchChatCard matchId={cardData.match_id} peerIds={cardData.peer_ids} />;
  }

  const hasMedia = Boolean(message.mediaUrl) || message.mediaType === 'contact';
  const isCallLog = message.mediaType === 'voice_call' || message.mediaType === 'video_call';
  const emojiOnly = !hasMedia && !isCallLog && Boolean(message.text && isEmojiOnly(message.text));

  if (isCallLog) {
    const isVideo = message.mediaType === 'video_call';
    const isMissed =
      message.callStatus === 'missed' ||
      message.callStatus === 'declined' ||
      (!message.callDuration && message.callStatus !== 'completed');
    const callIcon = isVideo ? 'videocam-outline' : 'call-outline';
    const durationLabel =
      message.callDuration && message.callDuration > 0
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
    const isAudio =
      message.mediaType === 'audio' ||
      (Boolean(message.mediaUrl) && /\.(mp3|m4a|wav|aac|ogg)(\?.*)?$/i.test(message.mediaUrl!));
    const isVideo =
      !isAudio &&
      (message.mediaType === 'video' ||
        (Boolean(message.mediaUrl) && /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(message.mediaUrl!)));
    const isDoc =
      message.mediaType === 'document' ||
      (Boolean(message.mediaUrl) && /\.(pdf|doc|docx|txt|xls|xlsx|zip)(\?.*)?$/i.test(message.mediaUrl!));
    const isContact = message.mediaType === 'contact' || Boolean(message.mediaUrl?.startsWith('contact:'));
    const canLoadVideo = mine || (autoDownloadMedia && mediaLoadingPolicy.videos);
    const canLoadPhoto = mine || (autoDownloadMedia && mediaLoadingPolicy.photos);
    const sharedContact = isContact ? getSharedContact(message.text) : null;
    const docName = isContact
      ? sharedContact?.name || 'Shared Contact'
      : parsedMediaEph.cleanText || message.mediaUrl?.split('/').pop() || 'Document';
    const rawMediaUri = message.mediaUrl || '';
    const resolvedUri =
      normalizeServerMediaUrl(rawMediaUri) ||
      (message.sender === 'me' && /^(file|content|ph|blob):/i.test(rawMediaUri) ? rawMediaUri : undefined);

    const isLightTextMediaBubble =
      mine &&
      (chatBubbleStyle === 'bubble' ||
        chatBubbleStyle === 'gradient' ||
        chatBubbleStyle === 'leaf' ||
        chatBubbleStyle === 'neo');
    const mediaTimeLabel = `${formatMessageTime(message.createdAt)}${message.isEdited && !message.isDeleted ? ' · edited' : ''}`;
    const mediaCorners = getMediaCornerRadii(chatBubbleStyle, mine);
    const mediaTailCorner = getMediaTailCorner(chatBubbleStyle, mine);
    const hasVisualMediaOnly =
      !isDoc && !isContact && !isAudio && !message.text && !message.replyTo && !conversationIsTeam;

    if (parsedMediaEph.maxViews && !message.isDeleted) {
      return (
        <View
          style={[
            styles.bubbleRow,
            compactActionLayout && styles.compactBubbleRow,
            mine ? styles.bubbleRowMine : styles.bubbleRowThem,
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
                conversationId={conversationId}
                maxViews={parsedMediaEph.maxViews}
                serverViewsUsed={message.ephemeralViewsUsed}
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

    if (hasVisualMediaOnly && chatBubbleStyle !== 'line') {
      const isRightTail = mediaTailCorner === 'bottom-right' || mediaTailCorner === 'top-right';
      const videoTailFallback = mine ? activeColor : colors.scheme === 'dark' ? '#232A34' : '#FFFFFF';
      return (
        <View
          style={[
            styles.bubbleRow,
            compactActionLayout && styles.compactBubbleRow,
            mine ? styles.bubbleRowMine : styles.bubbleRowThem,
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
                  tickStyle: chatTickStyle,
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
        ]}
      >
        <StyledBubbleFrame
          bubbleStyle={chatBubbleStyle}
          mine={mine}
          accentColor={activeColor}
          padding={chatBubbleStyle === 'line' ? 0 : isDoc || isContact || isAudio ? 6 : 3}
          maxWidth={compactActionLayout ? '100%' : '84%'}
        >
          <View
            style={
              chatBubbleStyle === 'line'
                ? [styles.mediaContainer, mine && { alignItems: 'flex-end' }]
                : { width: isDoc || isContact || isAudio ? undefined : 256 }
            }
          >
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
                        tickStyle: chatTickStyle,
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
                <DocumentPreviewCard uri={resolvedUri} fileName={docName} mine={mine} />
              ) : (
                <View style={[styles.docBubbleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={[styles.docIconWrap, { backgroundColor: activeColor + '20' }]}>
                    <Ionicons name="document-text" size={22} color={activeColor} />
                  </View>
                  <View style={styles.docMetaWrap}>
                    <Text style={[styles.docTitleText, { color: colors.foreground }]} numberOfLines={1}>
                      {docName}
                    </Text>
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
                        tickStyle: chatTickStyle,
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
              {formatMessageTime(message.createdAt)}
              {message.isEdited && !message.isDeleted ? ' · edited' : ''}
            </Text>
            {mine && (
              <MessageTick
                status={message.status}
                tickStyle={chatTickStyle}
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
      mine &&
      (chatBubbleStyle === 'bubble' ||
        chatBubbleStyle === 'gradient' ||
        chatBubbleStyle === 'leaf' ||
        chatBubbleStyle === 'neo');
    const firstUrl =
      systemPrefs.linkPreviews !== false && !message.isDeleted && !parsedEph.maxViews
        ? extractFirstUrl(parsedEph.cleanText)
        : null;
    const effectiveFontSize =
      colors.compactBubbles || colors.compactUi ? Math.max(11, chatFontSize - 1) : chatFontSize;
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
              conversationId={conversationId}
              maxViews={parsedEph.maxViews}
              serverViewsUsed={message.ephemeralViewsUsed}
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
      ]}
    >
      <View
        style={[
          styles.textMessageContainer,
          compactActionLayout && { maxWidth: '100%' },
          mine ? styles.textMessageContainerMine : styles.textMessageContainerThem,
        ]}
      >
        {!mine && <View style={[styles.indicatorLine, { backgroundColor: colors.foreground }]} />}
        <View
          style={[
            styles.textContentWrap,
            (colors.compactBubbles || colors.compactUi) && { gap: 1 },
            mine && { alignItems: 'flex-end' },
          ]}
        >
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
                  conversationId={conversationId}
                  maxViews={parsedEph.maxViews}
                  serverViewsUsed={message.ephemeralViewsUsed}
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
            const lineFontSize =
              colors.compactBubbles || colors.compactUi ? Math.max(11, chatFontSize - 1) : chatFontSize;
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
              {formatMessageTime(message.createdAt)}
              {message.isEdited && !message.isDeleted ? ' · edited' : ''}
            </Text>
            {mine && (
              <MessageTick
                status={message.status}
                tickStyle={chatTickStyle}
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
