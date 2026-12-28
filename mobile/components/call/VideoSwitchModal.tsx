import React, { useEffect, useRef } from 'react';
import { Text } from '@/context/theme-context';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useColors } from '@/hooks/useColors';

const SURFACE_ZERO = 'rgba(24, 28, 34, 0)';
const SURFACE_MID = 'rgba(24, 28, 34, 0.52)';
const SURFACE_CENTER = 'rgba(24, 28, 34, 0.80)';

interface CallFeatheredBannerProps {
  visible: boolean;
  iconName: keyof typeof Ionicons.glyphMap;
  accentColor: string;
  title: string;
  subtitle: string;
  onBodyPress?: () => void;
  rightContent?: React.ReactNode;
}

function CallFeatheredBanner({
  visible,
  iconName,
  accentColor,
  title,
  subtitle,
  onBodyPress,
  rightContent,
}: CallFeatheredBannerProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const slideAnim = useRef(new Animated.Value(-16)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          useNativeDriver: true,
          bounciness: 4,
          speed: 18,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 160,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      slideAnim.setValue(-16);
      opacityAnim.setValue(0);
    }
  }, [visible, slideAnim, opacityAnim]);

  if (!visible) return null;

  const body = (
    <>
      <Ionicons name={iconName} size={compact ? 14 : 15} color={accentColor} />
      <View style={styles.textCol}>
        <Text
          style={[
            styles.title,
            compact && styles.titleCompact,
            { color: accentColor, fontFamily: colors.systemFontFamilyBold },
          ]}
          numberOfLines={1}
        >
          {title}
        </Text>
        <Text
          style={[
            styles.subtitle,
            compact && styles.subtitleCompact,
            { fontFamily: colors.systemFontFamily },
          ]}
          numberOfLines={1}
        >
          {subtitle}
        </Text>
      </View>
    </>
  );

  return (
    <View pointerEvents="box-none" style={styles.anchorWrap}>
      <Animated.View
        pointerEvents="box-none"
        style={[
          styles.outerWrap,
          {
            opacity: opacityAnim,
            transform: [{ translateY: slideAnim }],
          },
        ]}
      >
        <View style={[styles.container, compact && styles.containerCompact]}>
          <LinearGradient
            colors={[
              SURFACE_ZERO,
              SURFACE_MID,
              SURFACE_CENTER,
              SURFACE_CENTER,
              SURFACE_MID,
              SURFACE_ZERO,
            ]}
            locations={[0, 0.06, 0.14, 0.86, 0.94, 1]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />

          {onBodyPress ? (
            <Pressable
              onPress={onBodyPress}
              style={({ pressed }) => [styles.bodyBtn, { opacity: pressed ? 0.72 : 1 }]}
            >
              {body}
            </Pressable>
          ) : (
            <View style={styles.bodyBtn}>{body}</View>
          )}

          {rightContent ? <View style={styles.actionsRow}>{rightContent}</View> : null}
        </View>
      </Animated.View>
    </View>
  );
}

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
  onAccept,
  onDecline,
}: VideoSwitchModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;

  const handleAccept = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onAccept();
  };

  const handleDecline = () => {
    Haptics.selectionAsync();
    onDecline();
  };

  return (
    <CallFeatheredBanner
      visible={visible}
      iconName="videocam"
      accentColor="#34D399"
      title="Video switch request"
      subtitle={`${requesterName} wants to switch to video`}
      rightContent={
        <>
          <Pressable
            onPress={handleAccept}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Accept video switch"
            style={({ pressed }) => [
              styles.acceptBtn,
              compact && styles.acceptBtnCompact,
              pressed && { opacity: 0.8, transform: [{ scale: 0.92 }] },
            ]}
          >
            <Ionicons name="videocam" size={compact ? 12 : 14} color="#FFFFFF" />
          </Pressable>
          <Pressable
            onPress={handleDecline}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Decline video switch"
            style={({ pressed }) => [styles.closeBtn, { opacity: pressed ? 0.55 : 1 }]}
          >
            <Ionicons name="close" size={compact ? 15 : 16} color="rgba(255, 255, 255, 0.72)" />
          </Pressable>
        </>
      }
    />
  );
}

export interface VideoSwitchDeclinedBarProps {
  visible: boolean;
  message: string;
  onDismiss?: () => void;
}

export function VideoSwitchDeclinedBar({
  visible,
  message,
  onDismiss,
}: VideoSwitchDeclinedBarProps) {
  const colors = useColors();
  const compact = colors.compactUi;

  const handleDismiss = () => {
    Haptics.selectionAsync();
    onDismiss?.();
  };

  return (
    <CallFeatheredBanner
      visible={visible}
      iconName="videocam-off"
      accentColor="#F87171"
      title="Video switch declined"
      subtitle={message}
      onBodyPress={onDismiss ? handleDismiss : undefined}
      rightContent={
        <Pressable
          onPress={handleDismiss}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Dismiss notice"
          style={({ pressed }) => [styles.closeBtn, { opacity: pressed ? 0.55 : 1 }]}
        >
          <Ionicons name="close" size={compact ? 15 : 16} color="rgba(255, 255, 255, 0.72)" />
        </Pressable>
      }
    />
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
  containerCompact: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    gap: 8,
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
    fontSize: 12,
  },
  titleCompact: {
    fontSize: 11.5,
  },
  subtitle: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.78)',
  },
  subtitleCompact: {
    fontSize: 11,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  acceptBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptBtnCompact: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  closeBtn: {
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
