import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { MediaViewerModal } from '@/components/chat/MediaViewerModal';
import { MessageTick } from '@/components/chat/MessageTick';
import { StyledBubbleFrame } from '@/components/chat/StyledMessageBubble';
import { Text, type ChatBubbleStyle, type ChatTickStyle } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import { preloadVideo } from '@/services/mediaPreload';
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
  conversationId?: string;
  maxViews: EphemeralViewLimit;
  serverViewsUsed?: number;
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
  conversationId,
  maxViews,
  serverViewsUsed = 0,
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

  // Preload recipient View Once/Twice videos into local cache so they play instantly on tap.
  useEffect(() => {
    if (!mine && mediaUrl && mediaType === 'video') {
      void preloadVideo(mediaUrl);
    }
  }, [mine, mediaUrl, mediaType]);

  const safeMax = Math.min(2, Math.max(1, Number.isFinite(Number(maxViews)) ? Number(maxViews) : 1));
  const normalizedServerViews = Math.max(0, Number(serverViewsUsed) || 0);
  const syncedViewsRef = useRef(0);

  // If the recipient already viewed this locally (e.g. offline or before server tracking),
  // backfill the open count once so the sender's bubble flips to 'Opened'.
  useEffect(() => {
    if (mine || !conversationId) return;
    if (viewsUsed > normalizedServerViews && viewsUsed > syncedViewsRef.current) {
      syncedViewsRef.current = viewsUsed;
      void (async () => {
        try {
          const token =
            (await AsyncStorage.getItem('@minichat_access_token')) ||
            (await AsyncStorage.getItem('@minichat_jwt_token'));
          const headers: Record<string, string> = {};
          if (token) headers.Authorization = `Bearer ${token}`;
          await fetch(`${getApiBaseUrl()}/chats/${conversationId}/messages/${messageId}/open-ephemeral`, {
            method: 'POST',
            headers,
          });
        } catch {
          // Best-effort sync
        }
      })();
    }
  }, [mine, conversationId, messageId, viewsUsed, normalizedServerViews]);
  // Only count actual opens of the ephemeral media (never chat read/seen status).
  const effectiveViewsUsed = mine ? normalizedServerViews : Math.max(viewsUsed, normalizedServerViews);
  const remaining = Math.max(0, safeMax - effectiveViewsUsed);
  const isExhausted = remaining <= 0;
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
    const currentUsed = Math.max(viewsUsed, getEphemeralViewCountSync(messageId), normalizedServerViews);
    if (currentUsed >= safeMax) {
      setViewsUsed(currentUsed);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const next = await incrementEphemeralViewCount(messageId);
    syncedViewsRef.current = next;
    setViewsUsed(next);
    setViewerOpen(true);

    if (conversationId) {
      void (async () => {
        try {
          const token =
            (await AsyncStorage.getItem('@minichat_access_token')) ||
            (await AsyncStorage.getItem('@minichat_jwt_token'));
          const headers: Record<string, string> = {};
          if (token) headers.Authorization = `Bearer ${token}`;
          await fetch(`${getApiBaseUrl()}/chats/${conversationId}/messages/${messageId}/open-ephemeral`, {
            method: 'POST',
            headers,
          });
        } catch {
          // Best-effort sync
        }
      })();
    }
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
            {remaining}
          </Text>
        )}
      </View>
      <Text style={[styles.title, { flex: 1, color: useLightText ? '#FFFFFF' : colors.foreground }]} numberOfLines={1}>
        {isExhausted ? (mine ? 'Opened' : 'Viewed') : kindLabel}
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
            badgeText: 'Protected',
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
