import { Text } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import type { Message } from '@/context/chat-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

export interface PinnedMessageBarProps {
  pinnedMessages: Message[];
  accentColor: string;
  getPreviewText: (message: Message) => string;
  onJumpToMessage: (messageId: string) => void;
  onUnpin: (message: Message) => void;
}

export function PinnedMessageBar({
  pinnedMessages,
  accentColor,
  getPreviewText,
  onJumpToMessage,
  onUnpin,
}: PinnedMessageBarProps) {
  const colors = useColors();
  const isDark = colors.scheme === 'dark';
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (activeIndex >= pinnedMessages.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, pinnedMessages.length]);

  if (pinnedMessages.length === 0) return null;

  const safeIndex = Math.min(activeIndex, pinnedMessages.length - 1);
  const current = pinnedMessages[safeIndex];
  const count = pinnedMessages.length;

  const surfaceZero = isDark ? 'rgba(24, 28, 34, 0)' : 'rgba(255, 255, 255, 0)';
  const surfaceMid = isDark ? 'rgba(24, 28, 34, 0.52)' : 'rgba(255, 255, 255, 0.54)';
  const surfaceCenter = isDark ? 'rgba(24, 28, 34, 0.80)' : 'rgba(255, 255, 255, 0.82)';

  const handlePress = () => {
    Haptics.selectionAsync();
    onJumpToMessage(current.id);
    if (count > 1) {
      setActiveIndex((prev) => (prev + 1) % count);
    }
  };

  return (
    <View pointerEvents="box-none" style={styles.anchorWrap}>
      <View pointerEvents="box-none" style={styles.outerWrap}>
        <View style={styles.container}>
          <LinearGradient
            colors={[
              surfaceZero,
              surfaceMid,
              surfaceCenter,
              surfaceCenter,
              surfaceMid,
              surfaceZero,
            ]}
            locations={[0, 0.06, 0.14, 0.86, 0.94, 1]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />

          <Pressable
            onPress={handlePress}
            style={({ pressed }) => [styles.bodyBtn, { opacity: pressed ? 0.72 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Jump to pinned message"
          >
            <Ionicons name="pin" size={14} color={accentColor} />
            <View style={styles.textCol}>
              <Text style={[styles.title, { color: accentColor }]} numberOfLines={1}>
                {count > 1 ? `Pinned · ${safeIndex + 1} of ${count}` : 'Pinned message'}
              </Text>
              <Text style={[styles.preview, { color: colors.mutedForeground }]} numberOfLines={1}>
                {getPreviewText(current)}
              </Text>
            </View>
          </Pressable>

          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              onUnpin(current);
            }}
            hitSlop={10}
            accessibilityLabel="Unpin message"
            style={({ pressed }) => [styles.closeBtn, { opacity: pressed ? 0.55 : 1 }]}
          >
            <Ionicons name="close" size={16} color={colors.mutedForeground} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  anchorWrap: {
    position: 'relative',
    zIndex: 24,
  },
  outerWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  container: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  bodyBtn: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  title: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  preview: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
  },
  closeBtn: {
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
