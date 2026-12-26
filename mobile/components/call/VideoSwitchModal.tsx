import React, { useEffect, useRef } from 'react';
import { Text } from '@/context/theme-context';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UserAvatar } from '@/components/common/UserAvatar';
import { useColors } from '@/hooks/useColors';

export interface VideoSwitchModalProps {
  visible: boolean;
  requesterName: string;
  requesterHandle?: string;
  requesterAvatarUrl?: string;
  onAccept: () => void;
  onDecline: () => void;
}

export function VideoSwitchModal({
  visible,
  requesterName,
  requesterHandle,
  requesterAvatarUrl,
  onAccept,
  onDecline,
}: VideoSwitchModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const insets = useSafeAreaInsets();
  const slideAnim = useRef(new Animated.Value(-60)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          useNativeDriver: true,
          bounciness: 6,
          speed: 14,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -60,
          duration: 150,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

  if (!visible) return null;

  const handleAccept = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onAccept();
  };

  const handleDecline = () => {
    Haptics.selectionAsync();
    onDecline();
  };

  const isDark = colors.scheme === 'dark';

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.container,
        compact && styles.containerCompact,
        {
          top: Math.max(insets.top, compact ? 36 : 44) + (compact ? 4 : 6),
          opacity: opacityAnim,
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <View
        style={[
          styles.bannerCard,
          compact && styles.bannerCardCompact,
          {
            backgroundColor: isDark ? 'rgba(24, 34, 44, 0.95)' : 'rgba(255, 255, 255, 0.96)',
            borderColor: isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(0, 0, 0, 0.1)',
          },
        ]}
      >
        {/* Left: Requester Avatar */}
        <View style={styles.avatarContainer}>
          <UserAvatar
            url={requesterAvatarUrl}
            name={requesterName}
            showStatusDot={false}
            size={compact ? 28 : 34}
            shape="squircle"
          />
          <View style={[styles.videoBadge, compact && styles.videoBadgeCompact]}>
            <Ionicons name="videocam" size={compact ? 7 : 8.5} color="#FFFFFF" />
          </View>
        </View>

        {/* Middle: Name & Subtitle */}
        <View style={styles.infoContainer}>
          <Text
            style={[
              styles.titleText,
              compact && styles.titleTextCompact,
              { color: isDark ? '#FFFFFF' : colors.foreground, fontFamily: colors.systemFontFamilyBold },
            ]}
            numberOfLines={1}
          >
            {requesterName}
          </Text>
          <Text
            style={[
              styles.subtitleText,
              compact && styles.subtitleTextCompact,
              { color: isDark ? '#94A3B8' : colors.mutedForeground, fontFamily: colors.systemFontFamily },
            ]}
            numberOfLines={1}
          >
            Wants to switch to video
          </Text>
        </View>

        {/* Right: Quick Action Buttons */}
        <View style={[styles.actionsRow, compact && styles.actionsRowCompact]}>
          {/* Decline Button */}
          <Pressable
            onPress={handleDecline}
            hitSlop={8}
            style={({ pressed }) => [
              styles.declineBtn,
              compact && styles.declineBtnCompact,
              { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)' },
              pressed && { opacity: 0.6, transform: [{ scale: 0.92 }] },
            ]}
          >
            <Ionicons name="close" size={compact ? 13 : 16} color={isDark ? '#CBD5E1' : colors.mutedForeground} />
          </Pressable>

          {/* Accept Button */}
          <Pressable
            onPress={handleAccept}
            hitSlop={8}
            style={({ pressed }) => [
              styles.acceptBtn,
              compact && styles.acceptBtnCompact,
              pressed && { opacity: 0.85, transform: [{ scale: 0.92 }] },
            ]}
          >
            <Ionicons name="videocam" size={compact ? 12 : 15} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    right: 12,
    left: 12,
    zIndex: 9999,
    alignItems: 'flex-end',
  },
  bannerCard: {
    maxWidth: 320,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 10,
    gap: 8,
  },
  avatarContainer: {
    position: 'relative',
  },
  videoBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#10B981',
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#18222C',
  },
  infoContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  titleText: {
    fontSize: 13,
    letterSpacing: -0.2,
  },
  subtitleText: {
    fontSize: 10.5,
    marginTop: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  declineBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 4,
  },
  containerCompact: {
    right: 10,
    left: 10,
  },
  bannerCardCompact: {
    maxWidth: 290,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 16,
    gap: 6,
  },
  videoBadgeCompact: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  titleTextCompact: {
    fontSize: 12,
  },
  subtitleTextCompact: {
    fontSize: 9.5,
  },
  actionsRowCompact: {
    gap: 5,
  },
  declineBtnCompact: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  acceptBtnCompact: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
});
