import { LinearGradient } from 'expo-linear-gradient';
import React, { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Path, Stop } from 'react-native-svg';
import { useColors } from '@/hooks/useColors';

interface CurvedCardBackgroundProps {
  borderRadius?: number;
}

/**
 * Reusable static curved line with subtle ambient blend and theme-aware translucent contour shading.
 */
export function CurvedCardBackground({ borderRadius = 20 }: CurvedCardBackgroundProps) {
  const colors = useColors();
  const isDark = colors.scheme === 'dark';

  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9]/g, '');
  const shadeGradId = `curveShade_${safeId}`;
  const strokeGradId = `lineStroke_${safeId}`;

  return (
    <View style={[StyleSheet.absoluteFill, { borderRadius, overflow: 'hidden' }]} pointerEvents="none">
      {/* Smooth corner ambient gradient glow (full bleed without fixed width seams) */}
      <LinearGradient
        colors={
          isDark
            ? ['rgba(20, 184, 166, 0.15)', 'rgba(15, 60, 70, 0.08)', 'transparent']
            : ['rgba(215, 228, 223, 0.45)', 'rgba(237, 232, 223, 0.2)', 'transparent']
        }
        start={{ x: 1, y: 0 }}
        end={{ x: 0.3, y: 0.9 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Single static curved line and subtle shade */}
      <Svg width="100%" height="100%" viewBox="0 0 400 130" preserveAspectRatio="none">
        <Defs>
          <SvgLinearGradient id={shadeGradId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor={isDark ? '#0D2C35' : '#d7e4df'} stopOpacity={isDark ? 0.12 : 0.25} />
            <Stop offset="60%" stopColor={isDark ? '#113B47' : '#ede8df'} stopOpacity={isDark ? 0.25 : 0.4} />
            <Stop offset="100%" stopColor={isDark ? '#164B59' : '#e5ded4'} stopOpacity={isDark ? 0.38 : 0.5} />
          </SvgLinearGradient>
          <SvgLinearGradient id={strokeGradId} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0%" stopColor={isDark ? '#14B8A6' : '#0D9488'} stopOpacity={isDark ? 0.25 : 0.2} />
            <Stop offset="40%" stopColor={isDark ? '#2DD4BF' : '#14B8A6'} stopOpacity={isDark ? 0.4 : 0.35} />
            <Stop offset="80%" stopColor={isDark ? '#14B8A6' : '#0D9488'} stopOpacity={isDark ? 0.45 : 0.38} />
            <Stop offset="100%" stopColor={isDark ? '#0EA5E9' : '#0284C7'} stopOpacity={isDark ? 0.55 : 0.45} />
          </SvgLinearGradient>
        </Defs>

        {/* Subtle filled area below the curved line */}
        <Path
          d="M 0 78 C 50 78, 100 96, 150 102 C 220 110, 270 80, 330 45 C 365 25, 385 18, 400 12 L 400 130 L 0 130 Z"
          fill={`url(#${shadeGradId})`}
        />

        {/* Single curved contour line */}
        <Path
          d="M 0 78 C 50 78, 100 96, 150 102 C 220 110, 270 80, 330 45 C 365 25, 385 18, 400 12"
          stroke={`url(#${strokeGradId})`}
          strokeWidth="1.2"
          fill="none"
        />
      </Svg>
    </View>
  );
}
