import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';

import { useColors } from '@/hooks/useColors';

export const DOODLE_PRESET_DEFAULT = 'preset:doodle';
export const DOODLE_PRESET_ACCENT = 'preset:doodle-accent';

export function isDoodlePreset(value?: string | null): boolean {
  return value === DOODLE_PRESET_DEFAULT || value === DOODLE_PRESET_ACCENT;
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
  opacity?: number;
  transparent?: boolean;
}

/**
 * Pure-code Telegram / WhatsApp-style dense doodle wallpaper (zero raster images).
 * Uses the exact same flat absolute-positioned View pattern as SeasonalAmbientOverlay
 * so it renders reliably on iOS Fabric, Android, and Web.
 */
export function ChatDoodleBackground({
  variant = 'default',
  opacity,
  transparent = false,
}: ChatDoodleBackgroundProps) {
  const colors = useColors();
  const { width, height } = Dimensions.get('window');
  const isDark = colors.scheme === 'dark';

  const glyphColor =
    variant === 'accent'
      ? colors.primary
      : isDark
        ? '#7ca3b5'
        : '#6e6256';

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
    const w = Math.max(width, 390);
    const h = Math.max(height, 844);
    const cols = Math.ceil(w / CELL_W) + 1;
    const rows = Math.ceil(h / CELL_H) + 1;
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
      {items.map((item) => (
        <React.Fragment key={item.key}>
          <View
            pointerEvents="none"
            style={[
              styles.glyph,
              {
                left: item.left,
                top: item.top,
                opacity: effectiveOpacity,
                transform: [{ rotate: item.rotate }],
              },
            ]}
          >
            <Ionicons name={item.icon} size={item.size} color={glyphColor} />
          </View>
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
                opacity: effectiveOpacity,
              },
            ]}
          />
        </React.Fragment>
      ))}
    </View>
  );
}

/**
 * Global single-call doodle wallpaper for EVERY page in the app.
 * Mount once in app/_layout.tsx alongside SeasonalAmbientOverlay.
 */
export function GlobalDoodleBackground() {
  const colors = useColors();
  const bg = colors.chatBackground;

  // Hide only if the user explicitly removed it ('none') or picked a custom photo URL
  if (bg === 'none') return null;
  if (bg && !isDoodlePreset(bg) && /^(https?|file|ph|content|assets-library|data):/i.test(bg)) {
    return null;
  }

  return (
    <ChatDoodleBackground
      transparent
      variant={bg === DOODLE_PRESET_ACCENT ? 'accent' : 'default'}
    />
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
