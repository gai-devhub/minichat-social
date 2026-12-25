import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { MediaViewerModal } from '@/components/chat/MediaViewerModal';
import { MessageTick } from '@/components/chat/MessageTick';
import { StyledBubbleFrame } from '@/components/chat/StyledMessageBubble';
import { Text, type ChatBubbleStyle, type ChatTickStyle } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import {
  getEphemeralViewCountSync,
  hydrateEphemeralViewCounts,
  incrementEphemeralViewCount,
  type EphemeralViewLimit,
} from '@/utils/chatEnhancements';

export interface ViewOnceTimestampOverlay {
  text: string;
  mine: boolean;
  status?: 'sent' | 'read' | 'blocked';
  tickStyle?: ChatTickStyle;
}

interface ViewOnceBubbleProps {
  messageId: string;
  maxViews: EphemeralViewLimit;
  mine: boolean;
  cleanText: string;
  mediaUrl?: string;
  mediaType?: string;
  lightText?: boolean;
  accentColor?: string;
  bubbleStyle?: ChatBubbleStyle;
  timestampOverlay?: ViewOnceTimestampOverlay;
  onReplySubmit?: (replyText: string) => Promise<void> | void;
}

/**
 * Compact View Once / View Twice pill that opens inside the shared MediaViewerModal
 * in protected ephemeral mode (no Save/Share, screenshot protection, bottom reply bar).
 */
export function ViewOnceBubble({
  messageId,
  maxViews,
  mine,
  cleanText,
  mediaUrl,
  mediaType,
  lightText,
  accentColor,
  bubbleStyle,
  timestampOverlay,
  onReplySubmit,
}: ViewOnceBubbleProps) {
  const colors = useColors();
  const [viewsUsed, setViewsUsed] = useState<number>(() => getEphemeralViewCountSync(messageId));
  const [viewerOpen, setViewerOpen] = useState(false);

  useEffect(() => {
    void hydrateEphemeralViewCounts().then(() => {
      setViewsUsed(getEphemeralViewCountSync(messageId));
    });
  }, [messageId]);

  const safeMax = Math.min(2, Math.max(1, Number.isFinite(Number(maxViews)) ? Number(maxViews) : 1));
  const remaining = Math.max(0, safeMax - viewsUsed);
  // Sender cannot open their own View Once/Twice media; they only see feedback once opened/read.
  const isOpenedByRecipient = mine && timestampOverlay?.status === 'read';
  const isExhausted = mine ? isOpenedByRecipient : remaining <= 0;
  const canOpen = !mine && !isExhausted;
  const activeAccent = accentColor || colors.primary;

  const isFilledBubble =
    mine &&
    (bubbleStyle === 'bubble' ||
      bubbleStyle === 'gradient' ||
      bubbleStyle === 'leaf' ||
      bubbleStyle === 'neo');
  const useLightText = Boolean(lightText ?? isFilledBubble);

  const handleOpen = async () => {
    if (!canOpen) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    const currentUsed = Math.max(viewsUsed, getEphemeralViewCountSync(messageId));
    if (currentUsed >= safeMax) {
      setViewsUsed(currentUsed);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const next = await incrementEphemeralViewCount(messageId);
    setViewsUsed(next);
    setViewerOpen(true);
  };

  const kindLabel =
    mediaType === 'image'
      ? 'Photo'
      : mediaType === 'video'
        ? 'Video'
        : mediaType === 'document'
          ? 'File'
          : 'Message';

  const pillContent = (
    <Pressable
      onPress={() => void handleOpen()}
      disabled={!canOpen}
      style={({ pressed }) => [
        styles.pill,
        {
          backgroundColor: bubbleStyle
            ? 'transparent'
            : isExhausted
              ? colors.scheme === 'dark'
                ? 'rgba(255,255,255,0.04)'
                : 'rgba(15,23,42,0.04)'
              : `${activeAccent}15`,
          borderWidth: bubbleStyle ? 0 : StyleSheet.hairlineWidth,
          borderColor: isExhausted ? colors.border : `${activeAccent}50`,
          opacity: isExhausted ? 0.65 : canOpen && pressed ? 0.78 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.ring,
          {
            borderColor: useLightText ? '#FFFFFF' : isExhausted ? colors.mutedForeground : activeAccent,
            borderStyle: isExhausted ? 'solid' : 'dashed',
          },
        ]}
      >
        {isExhausted ? (
          <Ionicons
            name="eye-off-outline"
            size={12}
            color={useLightText ? '#FFFFFF' : colors.mutedForeground}
          />
        ) : (
          <Text style={[styles.ringNum, { color: useLightText ? '#FFFFFF' : activeAccent }]}>
            {mine ? safeMax : remaining}
          </Text>
        )}
      </View>
      <Text style={[styles.title, { flex: 1, color: useLightText ? '#FFFFFF' : colors.foreground }]} numberOfLines={1}>
        {isExhausted ? 'Opened' : kindLabel}
      </Text>
      {timestampOverlay ? (
        <View style={styles.pillMeta}>
          <Text
            style={[
              styles.pillTimeText,
              { color: useLightText ? 'rgba(255,255,255,0.82)' : colors.mutedForeground },
            ]}
          >
            {timestampOverlay.text}
          </Text>
          {timestampOverlay.mine && (
            <MessageTick
              status={timestampOverlay.status ?? 'sent'}
              tickStyle={timestampOverlay.tickStyle ?? 'classic'}
              accentColor={useLightText ? '#FFFFFF' : activeAccent}
              mutedColor={useLightText ? 'rgba(255,255,255,0.8)' : colors.mutedForeground}
              size={12}
            />
          )}
        </View>
      ) : !isExhausted ? (
        <Ionicons name="eye-outline" size={16} color={useLightText ? '#FFFFFF' : activeAccent} />
      ) : null}
    </Pressable>
  );

  return (
    <>
      {bubbleStyle ? (
        <StyledBubbleFrame
          bubbleStyle={bubbleStyle}
          mine={mine}
          accentColor={activeAccent}
          padding={bubbleStyle === 'line' ? 0 : 4}
        >
          {pillContent}
        </StyledBubbleFrame>
      ) : (
        pillContent
      )}

      {!mine && Boolean(mediaUrl) && (
        <MediaViewerModal
          visible={viewerOpen}
          onClose={() => setViewerOpen(false)}
          mediaUrl={mediaUrl}
          mediaType={mediaType}
          caption={cleanText}
          ephemeral={{
            badgeText:
              remaining === 0
                ? 'Final view · Protected'
                : `${remaining} view${remaining === 1 ? '' : 's'} left · Protected`,
            activeAccent,
            onReplySubmit,
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 12,
    minWidth: 190,
  },
  ring: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringNum: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  title: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  pillMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    alignSelf: 'flex-end',
    marginLeft: 4,
  },
  pillTimeText: {
    fontSize: 10.5,
    fontWeight: '500',
  },
});
