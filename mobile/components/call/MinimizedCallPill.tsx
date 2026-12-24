import React, { useEffect, useRef } from 'react';
import { Text } from '@/context/theme-context';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useCall } from '@/context/call-context';
import { useColors } from '@/hooks/useColors';

function formatTimer(totalSeconds: number) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function MinimizedCallPill({ children }: { children?: React.ReactNode } = {}) {
  const { call, isMinimized, expandCall, endCall } = useCall();
  const colors = useColors();

  // Pulse animation for active call indicator
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!call || !isMinimized) return;

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.2,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();

    return () => pulseLoop.stop();
  }, [call, isMinimized, pulseAnim]);

  if (!call || !isMinimized) return children ? <>{children}</> : null;

  const isConnected = call.status === 'connected';

  return (
    <View style={styles.centerWrapper}>
      <Pressable
        testID="minimized-call-pill"
        accessibilityLabel={`Active call with ${call.callerName}. Tap to expand.`}
        onPress={() => {
          Haptics.selectionAsync();
          expandCall();
        }}
        style={({ pressed }) => [
          styles.pillContainer,
          {
            backgroundColor: colors.background,
            borderColor: colors.border,
            opacity: pressed ? 0.85 : 1,
            transform: [{ scale: pressed ? 0.97 : 1 }],
          },
        ]}
      >
        {/* Pulsing Call Icon Badge (Green for active connected call) */}
        <View style={styles.iconPulseWrapper}>
          <Animated.View
            style={[
              styles.pulseHalo,
              {
                backgroundColor: isConnected ? 'rgba(45, 212, 191, 0.35)' : 'rgba(255, 107, 85, 0.35)',
                transform: [{ scale: pulseAnim }],
              },
            ]}
          />
          <View
            style={[
              styles.iconBadge,
              { backgroundColor: isConnected ? '#2DD4BF' : '#FF6B55' },
            ]}
          >
            <Ionicons
              name={call.type === 'video' ? 'videocam' : 'call'}
              size={12}
              color="#0B131B"
            />
          </View>
        </View>

        {/* Caller name & live duration timer */}
        <View style={styles.textColumn}>
          <Text style={[styles.callerNameText, { color: colors.foreground }]} numberOfLines={1}>
            {call.callerName}
          </Text>
          <Text
            style={[styles.timerText, { color: isConnected ? '#0D9488' : colors.mutedForeground }]}
            numberOfLines={1}
          >
            {isConnected ? formatTimer(call.durationSeconds) : 'Connecting...'}
          </Text>
        </View>

        {/* 1-Tap End Call Button */}
        <Pressable
          testID="minimized-end-call-button"
          accessibilityLabel="End call"
          onPress={(e) => {
            e.stopPropagation();
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            endCall();
          }}
          style={({ pressed }) => [
            styles.endCallBtn,
            { opacity: pressed ? 0.75 : 1 },
          ]}
          hitSlop={6}
        >
          <Ionicons name="call" size={11} color="#FFFFFF" style={{ transform: [{ rotate: '135deg' }] }} />
        </Pressable>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  centerWrapper: {
    flexShrink: 1,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  pillContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 22,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 8,
    maxWidth: 190,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  iconPulseWrapper: {
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  pulseHalo: {
    position: 'absolute',
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  iconBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textColumn: {
    flexShrink: 1,
    gap: 1,
  },
  callerNameText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    lineHeight: 14,
  },
  timerText: {
    fontFamily: 'RobotoMono_600SemiBold',
    fontSize: 10.5,
    lineHeight: 12,
  },
  endCallBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#EF4444',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
