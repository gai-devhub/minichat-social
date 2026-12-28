import { Ionicons } from '@expo/vector-icons';
import { useSegments } from 'expo-router';
import React, { useMemo, useSyncExternalStore } from 'react';
import { Dimensions, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors } from '@/hooks/useColors';

let _bottomClipDisabled = false;
const _bottomClipListeners = new Set<() => void>();

export function setBottomOverlayClipDisabled(disabled: boolean) {
  if (_bottomClipDisabled === disabled) return;
  _bottomClipDisabled = disabled;
  _bottomClipListeners.forEach((fn) => fn());
}

function subscribeBottomClip(listener: () => void) {
  _bottomClipListeners.add(listener);
  return () => {
    _bottomClipListeners.delete(listener);
  };
}

function getBottomClipDisabled() {
  return _bottomClipDisabled;
}

/**
 * Returns the clip style that keeps global background effects (doodles &
 * occasional animations) strictly inside the curved page area, never
 * drawing over solid bottom navigation bars or chat composer trays.
 */
export function useBottomOverlayClip(): ViewStyle | null {
  const colors = useColors();
  const segments = useSegments();
  const insets = useSafeAreaInsets();
  const bottomClipDisabled = useSyncExternalStore(
    subscribeBottomClip,
    getBottomClipDisabled,
    getBottomClipDisabled,
  );
  const root = segments[0];

  if (root === '(tabs)') {
    return {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: colors.compactUi ? 74 : 82,
      borderBottomLeftRadius: 24,
      borderBottomRightRadius: 24,
      overflow: 'hidden',
    };
  }

  if (root === 'chat' || root === 'ai-chat') {
    if (bottomClipDisabled) return null;
    return {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: Math.max(insets.bottom, 14) + 68,
      borderBottomLeftRadius: 24,
      borderBottomRightRadius: 24,
      overflow: 'hidden',
    };
  }

  return null;
}

export const DOODLE_PRESET_DEFAULT = 'preset:doodle';
export const DOODLE_PRESET_ACCENT = 'preset:doodle-accent';
export const DOODLE_PRESET_SUNSET = 'preset:doodle-sunset';
export const DOODLE_PRESET_OCEAN = 'preset:doodle-ocean';
export const DOODLE_PRESET_FOREST = 'preset:doodle-forest';

export const WALLPAPER_TINTS: Record<string, { lightBg: string; darkBg: string; glyph: string }> = {
  [DOODLE_PRESET_SUNSET]: { lightBg: '#FDF3EE', darkBg: '#1C1210', glyph: '#E07A5F' },
  [DOODLE_PRESET_OCEAN]: { lightBg: '#EEF5FB', darkBg: '#0E1722', glyph: '#3B82F6' },
  [DOODLE_PRESET_FOREST]: { lightBg: '#EEF6F1', darkBg: '#0F1A14', glyph: '#10B981' },
};

export function isDoodlePreset(value?: string | null): boolean {
  return (
    value === DOODLE_PRESET_DEFAULT ||
    value === DOODLE_PRESET_ACCENT ||
    value === DOODLE_PRESET_SUNSET ||
    value === DOODLE_PRESET_OCEAN ||
    value === DOODLE_PRESET_FOREST
  );
}

type DoodleGlyphName = keyof typeof Ionicons.glyphMap;

const DOODLE_ICONS: DoodleGlyphName[] = [
  'chatbubble-ellipses-outline',
  'paper-plane-outline',
  'cafe-outline',
  'star-outline',
  'headset-outline',
  'heart-outline',
  'camera-outline',
  'mic-outline',
  'musical-notes-outline',
  'phone-portrait-outline',
  'happy-outline',
  'cloud-outline',
  'sparkles-outline',
  'lock-closed-outline',
  'location-outline',
  'checkmark-done-outline',
  'notifications-outline',
  'flash-outline',
  'videocam-outline',
  'planet-outline',
  'compass-outline',
  'book-outline',
  'gift-outline',
  'rocket-outline',
  'bicycle-outline',
  'paw-outline',
  'game-controller-outline',
  'pizza-outline',
];

const ROTATIONS = ['-26deg', '16deg', '-11deg', '24deg', '-18deg', '10deg', '-28deg', '19deg', '6deg', '-14deg'];
const CELL_W = 40;
const CELL_H = 40;

interface ChatDoodleBackgroundProps {
  variant?: 'default' | 'accent';
  tintColor?: string;
  opacity?: number;
  transparent?: boolean;
}

/**
 * Pure-code dense doodle wallpaper (zero raster images).
 * Uses the exact same flat absolute-positioned View pattern as SeasonalAmbientOverlay
 * so it renders reliably on iOS Fabric, Android, and Web.
 */
export const ChatDoodleBackground = React.memo(function ChatDoodleBackground({
  variant = 'default',
  tintColor,
  opacity,
  transparent = false,
}: ChatDoodleBackgroundProps) {
  const colors = useColors();
  const { width, height } = Dimensions.get('window');
  const isDark = colors.scheme === 'dark';

  const glyphColor =
    tintColor ||
    (variant === 'accent'
      ? colors.primary
      : isDark
        ? '#7ca3b5'
        : '#6e6256');

  const effectiveOpacity =
    opacity ??
    (variant === 'accent'
      ? isDark
        ? 0.16
        : 0.13
      : isDark
        ? 0.14
        : 0.11);

  const items = useMemo(() => {
    const screenH = Dimensions.get('screen').height;
    const w = Math.max(width, 390);
    const h = Math.max(height, screenH, 960);
    const cols = Math.ceil(w / CELL_W) + 1;
    const rows = Math.ceil(h / CELL_H) + 2;
    const result: Array<{
      key: string;
      icon: DoodleGlyphName;
      left: number;
      top: number;
      size: number;
      rotate: string;
      dotLeft: number;
      dotTop: number;
      dotSize: number;
    }> = [];

    let idx = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const seed = (r * 37 + c * 23 + idx * 11) % 100;
        const staggerX = r % 2 === 1 ? CELL_W * 0.5 : 0;
        const jitterX = ((seed * 13) % 12) - 6;
        const jitterY = ((seed * 19) % 12) - 6;
        const left = Math.round(c * CELL_W + staggerX + jitterX - 4);
        const top = Math.round(r * CELL_H + jitterY + 2);
        // Mix small (14-18), medium (20-24), and occasional randomly BIG hero doodles (29-36)
        const size =
          seed >= 84
            ? 29 + (seed % 8) // ~16% big hero doodles (29..36px)
            : seed >= 45
              ? 20 + (seed % 5) // ~39% medium (20..24px)
              : 14 + (seed % 5); // ~45% small (14..18px)
        const icon = DOODLE_ICONS[(r * 7 + c * 3 + (seed % 5)) % DOODLE_ICONS.length];
        const rotate = ROTATIONS[(r * 3 + c + (seed % 4)) % ROTATIONS.length];

        result.push({
          key: `${r}-${c}`,
          icon,
          left,
          top,
          size,
          rotate,
          dotLeft: left + Math.round(size * 0.85) + (seed % 5),
          dotTop: top + Math.round(size * 0.72) + ((seed * 3) % 5),
          dotSize: seed % 3 === 0 ? 4.5 : 3,
        });
        idx++;
      }
    }
    return result;
  }, [width, height]);

  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        !transparent && { backgroundColor: colors.background },
      ]}
    >
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { opacity: effectiveOpacity }]}
      >
        {items.map((item) => (
          <React.Fragment key={item.key}>
            <Ionicons
              name={item.icon}
              size={item.size}
              color={glyphColor}
              style={[
                styles.glyph,
                {
                  left: item.left,
                  top: item.top,
                  transform: [{ rotate: item.rotate }],
                },
              ]}
            />
            <View
              pointerEvents="none"
              style={[
                styles.dot,
                {
                  left: item.dotLeft,
                  top: item.dotTop,
                  width: item.dotSize,
                  height: item.dotSize,
                  borderRadius: item.dotSize / 2,
                  borderColor: glyphColor,
                },
              ]}
            />
          </React.Fragment>
        ))}
      </View>
    </View>
  );
});

/**
 * Global single-call doodle wallpaper for EVERY page in the app.
 * Mount once in app/_layout.tsx alongside SeasonalAmbientOverlay.
 */
export function GlobalDoodleBackground() {
  const colors = useColors();
  const segments = useSegments();
  const clipStyle = useBottomOverlayClip();
  const bg = colors.chatBackground;

  // Hide only if the user explicitly removed it ('none') or picked a custom photo URL
  if (bg === 'none') return null;
  if (bg && !isDoodlePreset(bg) && /^(https?|file|ph|content|assets-library|data):/i.test(bg)) {
    return null;
  }

  const root = segments[0];
  const sub = (segments as string[])[1];
  const isHiddenOnRoute =
    root === 'reels' ||
    root === 'chat' ||
    (root === 'settings' && (sub === 'chat-style' || sub === 'app-icon'));

  const isDark = colors.scheme === 'dark';
  const isAccent = bg === DOODLE_PRESET_ACCENT;

  // Keep doodles crisp on auth & chat screens, and extra subtle/dim on main tabs, settings & profile
  const isContentHeavyPage =
    root === '(tabs)' ||
    root === 'settings' ||
    root === 'account' ||
    root === 'calls' ||
    root === 'notifications' ||
    root === 'following' ||
    root === 'followers';

  const pageOpacity = isContentHeavyPage
    ? isAccent
      ? isDark
        ? 0.055
        : 0.05
      : isDark
        ? 0.048
        : 0.042
    : isAccent
      ? isDark
        ? 0.11
        : 0.09
      : isDark
        ? 0.095
        : 0.08;

  const presetTintGlyph = bg ? WALLPAPER_TINTS[bg]?.glyph : undefined;

  // Keep a single stable wrapper mounted and toggle display:'none' on hidden routes so
  // switching tabs or opening/closing chats never destroys & recreates hundreds of native views.
  return (
    <View
      pointerEvents="none"
      style={[
        clipStyle ?? StyleSheet.absoluteFill,
        isHiddenOnRoute ? { display: 'none' } : undefined,
      ]}
    >
      <ChatDoodleBackground
        transparent
        opacity={pageOpacity}
        variant={isAccent ? 'accent' : 'default'}
        tintColor={presetTintGlyph}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  glyph: {
    position: 'absolute',
  },
  dot: {
    position: 'absolute',
    borderWidth: 1,
  },
});
