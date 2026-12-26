import React, { useEffect, useRef, useState } from 'react';
import { Text } from '@/context/theme-context';
import { Animated, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UserAvatar } from '@/components/common/UserAvatar';
import { useColors } from '@/hooks/useColors';

interface IncomingCallModalProps {
  visible: boolean;
  callerName: string;
  callerHandle?: string;
  callerAvatarUrl?: string;
  teamName?: string;
  teamUsername?: string;
  teamAvatarUrl?: string;
  callType: 'voice' | 'video';
  onAccept: () => void;
  onDecline: () => void;
}

export function IncomingCallModal({
  visible,
  callerName,
  callerHandle,
  callerAvatarUrl,
  teamName,
  teamUsername,
  teamAvatarUrl,
  callType,
  onAccept,
  onDecline,
}: IncomingCallModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const insets = useSafeAreaInsets();
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const [dots, setDots] = useState<string>('.');

  useEffect(() => {
    if (!visible) return;

    // Cycling 3-dots animation: . -> .. -> ... -> .
    const dotInterval = setInterval(() => {
      setDots((prev: string) => {
        if (prev === '') return '.';
        if (prev === '.') return '..';
        if (prev === '..') return '...';
        return '.';
      });
    }, 450);

    // Ringing shake wobble animation on accept icon
    const shakeSequence = Animated.loop(
      Animated.sequence([
        Animated.timing(shakeAnim, { toValue: 1, duration: 65, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: -1, duration: 65, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: 1, duration: 65, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: -1, duration: 65, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: 0.7, duration: 65, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: -0.7, duration: 65, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: 0, duration: 65, useNativeDriver: true }),
        Animated.delay(1000), // Pause between ringing bursts
      ])
    );

    shakeSequence.start();

    const hapticInterval = setInterval(() => {
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      } catch { }
    }, 1800);

    return () => {
      clearInterval(dotInterval);
      shakeSequence.stop();
      clearInterval(hapticInterval);
    };
  }, [visible]);

  const shakeRotate = shakeAnim.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-18deg', '0deg', '18deg'],
  });

  if (!visible) return null;

  const handleAcceptPress = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onAccept();
  };

  const handleDeclinePress = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    onDecline();
  };

  const isDark = colors.scheme === 'dark';
  const canvasBg = colors.canvasBackground || (isDark ? '#0D161C' : '#E6E1D7');

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={handleDeclinePress}
    >
      <View style={[styles.container, { backgroundColor: canvasBg }]}>
        <View style={[styles.curvedMainScreen, compact && styles.curvedMainScreenCompact]}>
          {/* Ambient Avatar Background (Water-like effect) */}
          {callerAvatarUrl ? (
            <Image
              source={{ uri: callerAvatarUrl }}
              style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.25 }] }]}
              contentFit="cover"
              blurRadius={80}
            />
          ) : null}

          {/* Clean Overlay */}
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: isDark ? 'rgba(11, 15, 20, 0.78)' : 'rgba(248, 246, 242, 0.85)',
              },
            ]}
          />

          {/* Top Header Section */}
          <View style={[styles.topHeader, compact && styles.topHeaderCompact, { paddingTop: Math.max(insets.top, compact ? 36 : 44) + (compact ? 6 : 12) }]}>
            <View style={styles.encryptionRow}>
              <Ionicons name="lock-closed" size={compact ? 10 : 11} color="#2DD4BF" />
              <Text
                style={[
                  styles.encryptionText,
                  compact && styles.encryptionTextCompact,
                  { fontFamily: colors.systemFontFamily },
                ]}
              >
                End-to-end encrypted
              </Text>
            </View>

            <View
              style={[
                styles.typeBadge,
                compact && styles.typeBadgeCompact,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
                },
              ]}
            >
              <Ionicons
                name={callType === 'video' ? 'videocam' : 'call'}
                size={compact ? 12 : 14}
                color={colors.primary}
                style={{ marginRight: compact ? 4 : 6 }}
              />
              <Text
                style={[
                  styles.typeBadgeText,
                  compact && styles.typeBadgeTextCompact,
                  {
                    color: colors.foreground,
                    fontFamily: colors.systemFontFamilyBold,
                  },
                ]}
              >
                Incoming {callType === 'video' ? 'Video' : 'Voice'} Call{dots}
              </Text>
            </View>
          </View>

          {/* Centered Caller Profile */}
          <View style={[styles.callerCenterWrap, compact && styles.callerCenterWrapCompact]}>
            <View style={[styles.avatarWrap, compact && styles.avatarWrapCompact]}>
              <UserAvatar
                url={callerAvatarUrl}
                name={callerName}
                showStatusDot={false}
                size={compact ? 88 : 110}
                shape="squircle"
              />
            </View>

            <Text
              style={[
                styles.callerName,
                compact && styles.callerNameCompact,
                {
                  color: colors.foreground,
                  fontFamily: colors.systemFontFamilyBold,
                },
              ]}
              numberOfLines={1}
            >
              {callerName}
            </Text>

            {Boolean(callerHandle) && (
              <Text
                style={[
                  styles.callerHandle,
                  compact && styles.callerHandleCompact,
                  teamName && { marginBottom: compact ? 4 : 6 },
                  {
                    color: colors.primary,
                    fontFamily: colors.systemFontFamilyBold,
                  },
                ]}
              >
                {callerHandle?.startsWith('@') ? callerHandle : `@${callerHandle}`}
              </Text>
            )}

            {Boolean(teamName) && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: compact ? 6 : 8, marginBottom: compact ? 10 : 14, paddingHorizontal: compact ? 10 : 12, paddingVertical: compact ? 4 : 6, borderRadius: compact ? 14 : 18, backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)' }}>
                <UserAvatar url={teamAvatarUrl} name={teamName || 'Team'} showStatusDot={false} size={compact ? 20 : 24} shape="squircle" />
                <View style={{ alignItems: 'flex-start' }}>
                  <Text style={{ color: colors.mutedForeground, fontSize: compact ? 9 : 10, fontFamily: colors.systemFontFamily }}>Calling from</Text>
                  <Text style={{ color: colors.foreground, fontSize: compact ? 11 : 12, fontFamily: colors.systemFontFamilyBold }} numberOfLines={1}>
                    {teamName}{teamUsername ? ` · ${teamUsername.startsWith('@') ? teamUsername : `@${teamUsername}`}` : ''}
                  </Text>
                </View>
              </View>
            )}
          </View>
        </View>

        {/* Bottom Control Bar */}
        <View
          style={[
            styles.bottomControlsWrap,
            compact && styles.bottomControlsWrapCompact,
            {
              paddingBottom: Math.max(insets.bottom, compact ? 6 : 8) + 2,
              paddingTop: compact ? 6 : 8,
              backgroundColor: canvasBg,
              borderBottomLeftRadius: compact ? 28 : 36,
              borderBottomRightRadius: compact ? 28 : 36,
              overflow: 'hidden',
            },
          ]}
        >
          <View style={[styles.controlBar, compact && styles.controlBarCompact]}>
            {/* Decline Button */}
            <Pressable
              testID="incoming-call-decline-button"
              accessibilityLabel="Decline incoming call"
              onPress={handleDeclinePress}
              style={({ pressed }) => [
                styles.actionBtn,
                compact && styles.actionBtnCompact,
                pressed && { opacity: 0.8 },
              ]}
            >
              <View
                style={[
                  styles.callButtonCircle,
                  compact && styles.callButtonCircleCompact,
                  { backgroundColor: colors.destructive },
                ]}
              >
                <Ionicons name="call" size={compact ? 17 : 20} color="#FFFFFF" style={styles.endCallIcon} />
              </View>
              <Text
                style={[
                  styles.actionBtnLabel,
                  compact && styles.actionBtnLabelCompact,
                  {
                    color: colors.mutedForeground,
                    fontFamily: colors.systemFontFamily,
                  },
                ]}
              >
                Decline
              </Text>
            </Pressable>

            {/* Accept Button */}
            <Pressable
              testID="incoming-call-accept-button"
              accessibilityLabel="Accept incoming call"
              onPress={handleAcceptPress}
              style={({ pressed }) => [
                styles.actionBtn,
                compact && styles.actionBtnCompact,
                pressed && { opacity: 0.8 },
              ]}
            >
              <View
                style={[
                  styles.callButtonCircle,
                  compact && styles.callButtonCircleCompact,
                  { backgroundColor: '#10B981' },
                ]}
              >
                <Animated.View style={{ transform: [{ rotate: shakeRotate }] }}>
                  <Ionicons
                    name={callType === 'video' ? 'videocam' : 'call'}
                    size={compact ? 17 : 20}
                    color="#FFFFFF"
                  />
                </Animated.View>
              </View>
              <Text
                style={[
                  styles.actionBtnLabel,
                  compact && styles.actionBtnLabelCompact,
                  {
                    color: '#10B981',
                    fontFamily: colors.systemFontFamilyBold,
                  },
                ]}
              >
                Accept
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
  },
  curvedMainScreen: {
    flex: 1,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: 'hidden',
    position: 'relative',
  },
  topHeader: {
    alignItems: 'center',
    paddingHorizontal: 20,
    zIndex: 10,
    gap: 6,
  },
  encryptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  encryptionText: {
    color: '#2DD4BF',
    fontSize: 11,
    letterSpacing: 0.2,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    marginTop: 2,
  },
  typeBadgeText: {
    fontSize: 13,
    letterSpacing: 0.2,
  },
  callerCenterWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
  },
  avatarWrap: {
    width: 110,
    height: 110,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  callerName: {
    fontSize: 26,
    letterSpacing: -0.5,
    textAlign: 'center',
    marginBottom: 4,
  },
  callerHandle: {
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 14,
  },
  statusPill: {
    paddingHorizontal: 16,
    paddingVertical: 5,
    borderRadius: 18,
  },
  statusPillText: {
    fontSize: 13,
    letterSpacing: 0.2,
  },
  bottomControlsWrap: {
    paddingHorizontal: 16,
  },
  controlBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 32,
    paddingVertical: 2,
  },
  actionBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    gap: 3,
  },
  callButtonCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 5,
  },
  endCallIcon: {
    transform: [{ rotate: '135deg' }],
  },
  actionBtnLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.2,
    marginTop: 1,
  },
  curvedMainScreenCompact: {
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  topHeaderCompact: {
    paddingHorizontal: 14,
    gap: 4,
  },
  encryptionTextCompact: {
    fontSize: 10,
  },
  typeBadgeCompact: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 16,
  },
  typeBadgeTextCompact: {
    fontSize: 11.5,
  },
  callerCenterWrapCompact: {
    paddingHorizontal: 20,
  },
  avatarWrapCompact: {
    width: 88,
    height: 88,
    borderRadius: 18,
    marginBottom: 14,
  },
  callerNameCompact: {
    fontSize: 22,
    marginBottom: 2,
  },
  callerHandleCompact: {
    fontSize: 13.5,
    marginBottom: 10,
  },
  bottomControlsWrapCompact: {
    paddingHorizontal: 12,
  },
  controlBarCompact: {
    paddingHorizontal: 24,
    paddingVertical: 0,
  },
  actionBtnCompact: {
    padding: 2,
    gap: 2,
  },
  callButtonCircleCompact: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  actionBtnLabelCompact: {
    fontSize: 9.5,
  },
});
