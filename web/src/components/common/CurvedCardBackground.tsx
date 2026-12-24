import { useId } from 'react';
import { useTheme } from '../../lib/ThemeContext';

interface CurvedCardBackgroundProps {
  borderRadius?: number;
}

/**
 * Reusable static curved line with subtle ambient blend and theme-aware translucent contour shading.
 */
export function CurvedCardBackground({ borderRadius: _borderRadius }: CurvedCardBackgroundProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9]/g, '');
  const shadeGradId = `curveShade_${safeId}`;
  const strokeGradId = `lineStroke_${safeId}`;

  const ambientGradient = isDark
    ? 'linear-gradient(215deg, rgba(20, 184, 166, 0.15) 0%, rgba(15, 60, 70, 0.08) 48%, transparent 82%)'
    : 'linear-gradient(215deg, rgba(215, 228, 223, 0.45) 0%, rgba(237, 232, 223, 0.2) 48%, transparent 82%)';

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        borderRadius: 'inherit',
        overflow: 'hidden',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: ambientGradient,
        }}
      />

      <svg
        width="100%"
        height="100%"
        viewBox="0 0 400 130"
        preserveAspectRatio="none"
        style={{ position: 'absolute', inset: 0, display: 'block' }}
      >
        <defs>
          <linearGradient id={shadeGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={isDark ? '#0D2C35' : '#d7e4df'} stopOpacity={isDark ? 0.12 : 0.25} />
            <stop offset="60%" stopColor={isDark ? '#113B47' : '#ede8df'} stopOpacity={isDark ? 0.25 : 0.4} />
            <stop offset="100%" stopColor={isDark ? '#164B59' : '#e5ded4'} stopOpacity={isDark ? 0.38 : 0.5} />
          </linearGradient>
          <linearGradient id={strokeGradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={isDark ? '#14B8A6' : '#0D9488'} stopOpacity={isDark ? 0.25 : 0.2} />
            <stop offset="40%" stopColor={isDark ? '#2DD4BF' : '#14B8A6'} stopOpacity={isDark ? 0.4 : 0.35} />
            <stop offset="80%" stopColor={isDark ? '#14B8A6' : '#0D9488'} stopOpacity={isDark ? 0.45 : 0.38} />
            <stop offset="100%" stopColor={isDark ? '#0EA5E9' : '#0284C7'} stopOpacity={isDark ? 0.55 : 0.45} />
          </linearGradient>
        </defs>

        <path
          d="M 0 78 C 50 78, 100 96, 150 102 C 220 110, 270 80, 330 45 C 365 25, 385 18, 400 12 L 400 130 L 0 130 Z"
          fill={`url(#${shadeGradId})`}
        />

        <path
          d="M 0 78 C 50 78, 100 96, 150 102 C 220 110, 270 80, 330 45 C 365 25, 385 18, 400 12"
          stroke={`url(#${strokeGradId})`}
          strokeWidth="1.2"
          fill="none"
        />
      </svg>
    </div>
  );
}
