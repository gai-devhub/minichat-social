import { Text } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import type { OfflineQuotaState } from '@/services/offlineMessagingService';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface OfflineModeFloatingBadgeProps {
  visible: boolean;
  quota: OfflineQuotaState;
  accentColor: string;
  onGoOnline: () => void;
}

const BUTTON_SIZE = 42;
const EDGE_MARGIN = 12;
const POS_STORAGE_KEY = '@minichat/offline-badge-pos-v1';

type SavedBadgePos = { x: number; y: number; dockSide: 'left' | 'right' };
let sharedBadgePos: SavedBadgePos | null = null;
const posListeners = new Set<(next: SavedBadgePos) => void>();

function broadcastSavedPos(next: SavedBadgePos) {
  sharedBadgePos = next;
  posListeners.forEach((fn) => fn(next));
  AsyncStorage.setItem(POS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
}

export function OfflineModeFloatingBadge({
  visible,
  quota,
  accentColor,
  onGoOnline,
}: OfflineModeFloatingBadgeProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [expanded, setExpanded] = useState(false);

  const { width: screenW, height: screenH } = Dimensions.get('window');
  const minY = Math.max(insets.top + 68, 84);
  const maxY = Math.max(minY + 40, screenH - insets.bottom - 128);
  const defaultX = screenW - BUTTON_SIZE - EDGE_MARGIN;
  const defaultY = Math.min(maxY, Math.max(minY, Math.round(screenH * 0.44)));

  const initialX = sharedBadgePos ? sharedBadgePos.x : defaultX;
  const initialY = sharedBadgePos
    ? Math.max(minY, Math.min(maxY, sharedBadgePos.y))
    : defaultY;

  const [dockSide, setDockSide] = useState<'left' | 'right'>(
    sharedBadgePos?.dockSide ?? 'right',
  );

  const pos = useRef(new Animated.ValueXY({ x: initialX, y: initialY })).current;
  const currentPosRef = useRef({ x: initialX, y: initialY });
  const dragStartRef = useRef({ x: initialX, y: initialY });
  const movedRef = useRef(false);

  useEffect(() => {
    let active = true;
    const applyPos = (saved: SavedBadgePos) => {
      if (!active) return;
      const clampedX = saved.dockSide === 'left' ? EDGE_MARGIN : screenW - BUTTON_SIZE - EDGE_MARGIN;
      const clampedY = Math.max(minY, Math.min(maxY, saved.y));
      currentPosRef.current = { x: clampedX, y: clampedY };
      setDockSide(saved.dockSide);
      pos.setValue({ x: clampedX, y: clampedY });
    };

    posListeners.add(applyPos);

    if (sharedBadgePos) {
      applyPos(sharedBadgePos);
    } else {
      void AsyncStorage.getItem(POS_STORAGE_KEY)
        .then((raw) => {
          if (!raw || !active) return;
          const parsed = JSON.parse(raw) as SavedBadgePos;
          if (typeof parsed?.y === 'number' && (parsed.dockSide === 'left' || parsed.dockSide === 'right')) {
            sharedBadgePos = parsed;
            applyPos(parsed);
          }
        })
        .catch(() => {});
    }

    return () => {
      active = false;
      posListeners.delete(applyPos);
    };
  }, [screenW, minY, maxY, pos]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4,
        onPanResponderGrant: () => {
          dragStartRef.current = { ...currentPosRef.current };
          movedRef.current = false;
        },
        onPanResponderMove: (_, gesture) => {
          if (Math.abs(gesture.dx) > 5 || Math.abs(gesture.dy) > 5) {
            movedRef.current = true;
          }
          const nextX = Math.max(
            EDGE_MARGIN,
            Math.min(screenW - BUTTON_SIZE - EDGE_MARGIN, dragStartRef.current.x + gesture.dx),
          );
          const nextY = Math.max(
            minY,
            Math.min(maxY, dragStartRef.current.y + gesture.dy),
          );
          currentPosRef.current = { x: nextX, y: nextY };
          pos.setValue({ x: nextX, y: nextY });
        },
        onPanResponderRelease: () => {
          if (!movedRef.current) {
            Haptics.selectionAsync();
            setExpanded((prev) => !prev);
            return;
          }
          const snapRight = currentPosRef.current.x + BUTTON_SIZE / 2 >= screenW / 2;
          const nextDockSide: 'left' | 'right' = snapRight ? 'right' : 'left';
          const targetX = snapRight ? screenW - BUTTON_SIZE - EDGE_MARGIN : EDGE_MARGIN;
          const targetY = Math.max(minY, Math.min(maxY, currentPosRef.current.y));
          setDockSide(nextDockSide);
          currentPosRef.current = { x: targetX, y: targetY };
          broadcastSavedPos({ x: targetX, y: targetY, dockSide: nextDockSide });
          Animated.spring(pos, {
            toValue: { x: targetX, y: targetY },
            useNativeDriver: false,
            friction: 7,
            tension: 75,
          }).start();
        },
      }),
    [screenW, minY, maxY, pos],
  );

  if (!visible) return null;

  const limit = Math.max(1, quota.limit || 250);
  const used = Math.max(0, quota.used || 0);
  const remaining = Math.max(0, quota.remaining ?? limit - used);
  const usedPct = Math.min(100, Math.round((used / limit) * 100));

  const isDark = colors.scheme === 'dark';
  const surfaceBg = isDark ? 'rgba(24, 28, 34, 0.96)' : 'rgba(255, 255, 255, 0.97)';

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {expanded && (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => setExpanded(false)}
          accessibilityLabel="Close offline mode details"
        />
      )}

      <Animated.View
        style={[
          styles.anchor,
          {
            transform: [{ translateX: pos.x }, { translateY: pos.y }],
          },
        ]}
      >
        {/* Expandable quota popover */}
        {expanded && (
          <View
            style={[
              styles.popover,
              dockSide === 'right' ? styles.popoverLeftOfBtn : styles.popoverRightOfBtn,
              {
                backgroundColor: surfaceBg,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.popoverHeader}>
              <View style={styles.popoverTitleRow}>
                <Ionicons name="cloud-offline-outline" size={14} color={accentColor} />
                <Text style={[styles.popoverTitle, { color: colors.foreground }]}>
                  Offline Mode
                </Text>
              </View>
              <Pressable
                onPress={() => setExpanded(false)}
                hitSlop={8}
                accessibilityLabel="Dismiss"
              >
                <Ionicons name="close" size={15} color={colors.mutedForeground} />
              </Pressable>
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statCol}>
                <Text style={[styles.statValue, { color: colors.foreground }]}>{used}</Text>
                <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Spent</Text>
              </View>
              <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
              <View style={styles.statCol}>
                <Text style={[styles.statValue, { color: colors.foreground }]}>{remaining}</Text>
                <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Left</Text>
              </View>
            </View>

            <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${usedPct}%`, backgroundColor: accentColor },
                ]}
              />
            </View>

            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setExpanded(false);
                onGoOnline();
              }}
              style={({ pressed }) => [
                styles.goOnlineBtn,
                { borderTopColor: colors.border, opacity: pressed ? 0.65 : 1 },
              ]}
            >
              <Text style={[styles.goOnlineText, { color: accentColor }]}>Go Online</Text>
            </Pressable>
          </View>
        )}

        {/* Draggable Icon-Only Floating Button */}
        <View
          {...panResponder.panHandlers}
          style={[
            styles.fab,
            {
              backgroundColor: surfaceBg,
              borderColor: expanded ? accentColor : `${accentColor}55`,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Offline mode status"
        >
          <Ionicons name="cloud-offline-outline" size={19} color={accentColor} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 40,
  },
  fab: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 8,
  },
  popover: {
    position: 'absolute',
    top: -54,
    width: 176,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 10,
  },
  popoverLeftOfBtn: {
    right: BUTTON_SIZE + 8,
  },
  popoverRightOfBtn: {
    left: BUTTON_SIZE + 8,
  },
  popoverHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  popoverTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  popoverTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginBottom: 8,
  },
  statCol: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
  },
  statLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10.5,
    marginTop: 1,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 22,
  },
  progressTrack: {
    height: 3.5,
    borderRadius: 999,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  goOnlineBtn: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 7,
    paddingBottom: 3,
    alignItems: 'center',
  },
  goOnlineText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
});
