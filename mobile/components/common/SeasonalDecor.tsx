import React, { useEffect, useMemo } from 'react';
import { Dimensions, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSegments } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { useThemePreference } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import { resolveActiveOccasion, type OccasionId } from '@/utils/occasions';
import { MiniChatAppIcon } from '@/components/common/AppIcons';
import { useBottomOverlayClip } from '@/components/common/ChatDoodleBackground';

export function useActiveOccasion() {
  const { systemPrefs } = useThemePreference();
  return useMemo(
    () =>
      resolveActiveOccasion(
        systemPrefs.seasonalAnimations ?? true,
        systemPrefs.seasonalOverride ?? 'auto',
      ),
    [systemPrefs.seasonalAnimations, systemPrefs.seasonalOverride],
  );
}

export function SeasonalHatSvg({
  occasion,
  size = 24,
}: {
  occasion: OccasionId;
  size?: number;
}) {
  return <MiniChatAppIcon iconId={occasion} size={size} />;
}

/** Animated seasonal 3D occasion icon badge (uses the real generated PNG icon). */
export function SeasonalLogoAccessory({
  size = 26,
  style,
}: {
  size?: number;
  style?: ViewStyle;
}) {
  const { systemPrefs } = useThemePreference();
  const occasion = useActiveOccasion();
  const sway = useSharedValue(0);

  useEffect(() => {
    if (!occasion || systemPrefs.reduceMotion) {
      sway.value = 0;
      return;
    }
    sway.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1800, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
  }, [occasion, systemPrefs.reduceMotion, sway]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -1.5 * sway.value },
      { scale: 1 + 0.04 * sway.value },
    ],
  }));

  if (!occasion) return null;

  return (
    <Animated.View pointerEvents="none" style={[styles.accessoryBase, style, animStyle]}>
      <MiniChatAppIcon iconId={occasion.id} size={size} />
    </Animated.View>
  );
}

function ParticleGlyph({
  occasion,
  color,
  size,
}: {
  occasion: OccasionId;
  color: string;
  size: number;
}) {
  switch (occasion) {
    case 'christmas':
      return (
        <Svg width={size} height={size} viewBox="0 0 16 16" fill="none">
          <Path d="M8 1V15M1 8H15M3 3L13 13M13 3L3 13" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
          <Circle cx={8} cy={8} r={2} fill={color} />
        </Svg>
      );
    case 'halloween':
      return (
        <Svg width={size * 1.4} height={size} viewBox="0 0 24 14" fill="none">
          <Path d="M12 9C10 6 6 5 2 7C4 3 8 2 10.5 5.5L12 3.5L13.5 5.5C16 2 20 3 22 7C18 5 14 6 12 9Z" fill={color} />
        </Svg>
      );
    case 'valentine':
      return (
        <Svg width={size} height={size} viewBox="0 0 16 16" fill="none">
          <Path d="M8 14C8 14 2 10 2 5.8C2 3.7 3.6 2.2 5.4 2.2C6.6 2.2 7.5 2.9 8 3.8C8.5 2.9 9.4 2.2 10.6 2.2C12.4 2.2 14 3.7 14 5.8C14 10 8 14 8 14Z" fill={color} />
        </Svg>
      );
    case 'eid_al_fitr':
    case 'eid_al_adha':
      return (
        <Svg width={size} height={size} viewBox="0 0 16 16" fill="none">
          <Path d="M8 1L9.6 6.4L15 8L9.6 9.6L8 15L6.4 9.6L1 8L6.4 6.4L8 1Z" fill={color} />
        </Svg>
      );
    case 'easter':
      return (
        <Svg width={size} height={size * 1.2} viewBox="0 0 14 17" fill="none">
          <Ellipse cx={7} cy={9} rx={5.5} ry={7} fill={color} />
          <Path d="M2.2 8.5H11.8" stroke="#FFFFFF" strokeWidth={1.4} opacity={0.7} />
        </Svg>
      );
    case 'diwali':
      return (
        <Svg width={size} height={size} viewBox="0 0 16 16" fill="none">
          <Circle cx={8} cy={8} r={4} fill={color} />
          <Circle cx={8} cy={8} r={7} fill={color} opacity={0.28} />
        </Svg>
      );
    case 'new_year':
    default:
      return (
        <Svg width={size} height={size} viewBox="0 0 12 12" fill="none">
          <Rect x={2} y={2} width={8} height={4.5} rx={1.5} fill={color} />
        </Svg>
      );
  }
}

interface MobileParticleSpec {
  id: number;
  x: number;
  y: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
  color: string;
  opacity: number;
}

function AnimatedParticle({
  spec,
  occasion,
  motion,
  screenHeight,
}: {
  spec: MobileParticleSpec;
  occasion: OccasionId;
  motion: 'fall' | 'rise' | 'twinkle';
  screenHeight: number;
}) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = 0;
    if (motion === 'twinkle') {
      progress.value = withDelay(
        spec.delay,
        withRepeat(
          withSequence(
            withTiming(1, { duration: spec.duration / 2, easing: Easing.inOut(Easing.sin) }),
            withTiming(0, { duration: spec.duration / 2, easing: Easing.inOut(Easing.sin) }),
          ),
          -1,
          false,
        ),
      );
    } else {
      progress.value = withDelay(
        spec.delay,
        withRepeat(
          withTiming(1, { duration: spec.duration, easing: Easing.linear }),
          -1,
          false,
        ),
      );
    }
  }, [motion, progress, spec.delay, spec.duration]);

  const animatedStyle = useAnimatedStyle(() => {
    if (motion === 'twinkle') {
      return {
        opacity: 0.08 + progress.value * spec.opacity,
        transform: [
          { scale: 0.7 + progress.value * 0.45 },
          { rotate: `${progress.value * 24}deg` },
        ],
      };
    }

    const travelY =
      motion === 'fall'
        ? -24 + progress.value * (screenHeight + 48)
        : screenHeight + 24 - progress.value * (screenHeight + 48);

    const driftX = Math.sin(progress.value * Math.PI * 2) * spec.drift;
    const fade =
      progress.value < 0.1
        ? progress.value / 0.1
        : progress.value > 0.85
          ? (1 - progress.value) / 0.15
          : 1;

    return {
      opacity: fade * spec.opacity,
      transform: [
        { translateX: driftX },
        { translateY: travelY },
        { rotate: `${progress.value * 240}deg` },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.particle,
        {
          left: spec.x,
          top: motion === 'twinkle' ? spec.y : 0,
        },
        animatedStyle,
      ]}
    >
      <ParticleGlyph occasion={occasion} color={spec.color} size={spec.size} />
    </Animated.View>
  );
}

/** Global non-intrusive seasonal particle overlay for mobile. */
export function SeasonalAmbientOverlay() {
  const { systemPrefs } = useThemePreference();
  const colors = useColors();
  const segments = useSegments();
  const clipStyle = useBottomOverlayClip();
  const isLight = colors.scheme === 'light';
  const occasion = useActiveOccasion();
  const { width, height } = Dimensions.get('window');

  const particles = useMemo<MobileParticleSpec[]>(() => {
    if (!occasion) return [];
    const palette =
      isLight && occasion.lightParticleColors?.length
        ? occasion.lightParticleColors
        : occasion.particleColors;
    const count = 12;
    return Array.from({ length: count }, (_, idx) => {
      const seed = (idx * 7919 + 104729) % 1000;
      return {
        id: idx,
        x: Math.round(((idx + 0.4) / count) * (width - 24)),
        y: Math.round(48 + ((seed * 7) % Math.max(200, height - 140))),
        size: 10 + (seed % 6),
        duration: 7500 + (seed % 6500),
        delay: (idx * 650) % 5000,
        drift: (seed % 2 === 0 ? 1 : -1) * (10 + (seed % 18)),
        color: palette[idx % palette.length],
        opacity: (isLight ? 0.32 : 0.25) + ((seed % 22) / 100),
      };
    });
  }, [occasion, isLight, width, height]);

  if (!occasion || systemPrefs.reduceMotion) return null;
  const isHiddenOnRoute =
    segments[0] === 'reels' ||
    (segments[0] === 'settings' && (segments[1] === 'chat-style' || segments[1] === 'app-icon'));

  return (
    <View
      pointerEvents="none"
      style={[
        clipStyle ?? StyleSheet.absoluteFill,
        isHiddenOnRoute ? { display: 'none' } : undefined,
      ]}
    >
      {particles.map((spec) => (
        <AnimatedParticle
          key={`${occasion.id}-${spec.id}`}
          spec={spec}
          occasion={occasion.id}
          motion={occasion.particleMotion}
          screenHeight={height}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  accessoryBase: {
    zIndex: 10,
  },
  particle: {
    position: 'absolute',
  },
});
