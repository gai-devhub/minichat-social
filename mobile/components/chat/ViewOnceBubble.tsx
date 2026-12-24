import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { Text } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import {
  getEphemeralViewCountSync,
  hydrateEphemeralViewCounts,
  incrementEphemeralViewCount,
  type EphemeralViewLimit,
} from '@/utils/chatEnhancements';

export function ViewOnceBubble({
  messageId,
  maxViews,
  cleanText,
  mediaUrl,
  mediaType,
  mine,
}: {
  messageId: string;
  maxViews: EphemeralViewLimit;
  cleanText: string;
  mediaUrl?: string;
  mediaType?: string;
  mine: boolean;
}) {
  const colors = useColors();
  const [viewsUsed, setViewsUsed] = useState(() => getEphemeralViewCountSync(messageId));
  const [viewerOpen, setViewerOpen] = useState(false);

  useEffect(() => {
    void hydrateEphemeralViewCounts().then(() => {
      setViewsUsed(getEphemeralViewCountSync(messageId));
    });
  }, [messageId]);

  const remaining = Math.max(0, maxViews - viewsUsed);
  const isExhausted = remaining <= 0;
  const kindLabel =
    mediaType === 'image'
      ? 'Photo'
      : mediaType === 'video'
        ? 'Video'
        : mediaType === 'document'
          ? 'File'
          : 'Secret message';

  const handleOpen = async () => {
    if (isExhausted) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const next = await incrementEphemeralViewCount(messageId);
    setViewsUsed(next);
    setViewerOpen(true);
  };

  return (
    <>
      <Pressable
        onPress={handleOpen}
        disabled={isExhausted}
        style={({ pressed }) => [
          styles.pill,
          {
            backgroundColor: mine ? 'rgba(0,0,0,0.18)' : colors.muted,
            opacity: isExhausted ? 0.58 : pressed ? 0.8 : 1,
          },
        ]}
      >
        <View
          style={[
            styles.ring,
            {
              borderColor: mine ? '#FFFFFF' : colors.primary,
              borderStyle: isExhausted ? 'solid' : 'dashed',
            },
          ]}
        >
          {isExhausted ? (
            <Ionicons name="eye-off-outline" size={12} color={mine ? '#FFFFFF' : colors.mutedForeground} />
          ) : (
            <Text style={[styles.ringNum, { color: mine ? '#FFFFFF' : colors.primary }]}>
              {remaining}
            </Text>
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: mine ? '#FFFFFF' : colors.foreground }]}>
            {isExhausted
              ? 'Opened'
              : maxViews === 1
                ? `View Once ${kindLabel}`
                : `View Twice ${kindLabel}`}
          </Text>
          {!isExhausted && (
            <Text style={[styles.sub, { color: mine ? 'rgba(255,255,255,0.75)' : colors.mutedForeground }]}>
              {remaining === 1 ? '1 view left · Tap to reveal' : `${remaining} views left · Tap to reveal`}
            </Text>
          )}
        </View>
        {!isExhausted && (
          <Ionicons name="eye-outline" size={16} color={mine ? '#FFFFFF' : colors.primary} />
        )}
      </Pressable>

      <Modal
        visible={viewerOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setViewerOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalHeader}>
            <View style={styles.badge}>
              <Ionicons name="flame" size={14} color="#F97316" />
              <Text style={styles.badgeText}>
                {remaining === 0
                  ? 'Final view — closes permanently'
                  : `${remaining} view${remaining === 1 ? '' : 's'} remaining after this`}
              </Text>
            </View>
            <Pressable onPress={() => setViewerOpen(false)} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={styles.modalBody}>
            {Boolean(mediaUrl) && mediaType === 'image' && (
              <Image source={{ uri: mediaUrl }} style={styles.previewImg} contentFit="contain" />
            )}
            {Boolean(cleanText) && (
              <Text style={styles.secretText}>{cleanText}</Text>
            )}
          </View>
        </View>
      </Modal>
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
    minWidth: 195,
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
  sub: {
    fontSize: 11,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 10, 18, 0.96)',
    justifyContent: 'space-between',
    paddingTop: 56,
    paddingBottom: 42,
    paddingHorizontal: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  previewImg: {
    width: '100%',
    height: '75%',
  },
  secretText: {
    color: '#FFFFFF',
    fontSize: 18,
    lineHeight: 26,
    textAlign: 'center',
    fontWeight: '600',
  },
});
