import { useMemo, type ReactNode } from 'react';
import { useTheme } from '../../lib/ThemeContext';
import { resolveActiveOccasion, type OccasionId } from '../../lib/occasions';
import { MiniChatAppIcon } from './AppIcons';

export function useActiveOccasion() {
  const { systemPrefs } = useTheme();
  return useMemo(
    () =>
      resolveActiveOccasion(
        systemPrefs.seasonalAnimations ?? true,
        systemPrefs.seasonalOverride ?? 'auto',
      ),
    [systemPrefs.seasonalAnimations, systemPrefs.seasonalOverride],
  );
}

/** Renders the real generated 3D PNG occasion icon for chips & badges. */
export function SeasonalHatSvg({
  occasion,
  size = 24,
}: {
  occasion: OccasionId;
  size?: number;
}) {
  return <MiniChatAppIcon iconId={occasion} size={size} />;
}

/** Wraps the app logo cleanly without stacking a flat SVG hat on top of the 3D PNG icon. */
export function SeasonalBrandBadge({
  children,
  className = '',
}: {
  children: ReactNode;
  hatSize?: number;
  className?: string;
}) {
  const occasion = useActiveOccasion();

  return (
    <span
      className={`seasonal-brand-wrap${occasion ? ` seasonal-brand-wrap--${occasion.id}` : ''}${className ? ` ${className}` : ''}`}
      title={occasion ? `MiniChat · ${occasion.greeting}` : undefined}
    >
      {children}
    </span>
  );
}

interface ParticleSpec {
  id: number;
  leftPct: number;
  size: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
  color: string;
  opacity: number;
  topPct: number;
}

function ParticleGlyph({ occasion, color, size }: { occasion: OccasionId; color: string; size: number }) {
  switch (occasion) {
    case 'christmas':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
          <path
            d="M8 1V15M1 8H15M3 3L13 13M13 3L3 13"
            stroke={color}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="8" cy="8" r="2" fill={color} />
        </svg>
      );
    case 'halloween':
      return (
        <svg width={size * 1.4} height={size} viewBox="0 0 24 14" fill="none">
          <path
            d="M12 9C10 6 6 5 2 7C4 3 8 2 10.5 5.5L12 3.5L13.5 5.5C16 2 20 3 22 7C18 5 14 6 12 9Z"
            fill={color}
          />
        </svg>
      );
    case 'valentine':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
          <path
            d="M8 14C8 14 2 10 2 5.8C2 3.7 3.6 2.2 5.4 2.2C6.6 2.2 7.5 2.9 8 3.8C8.5 2.9 9.4 2.2 10.6 2.2C12.4 2.2 14 3.7 14 5.8C14 10 8 14 8 14Z"
            fill={color}
          />
        </svg>
      );
    case 'eid_al_fitr':
    case 'eid_al_adha':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
          <path
            d="M8 1L9.6 6.4L15 8L9.6 9.6L8 15L6.4 9.6L1 8L6.4 6.4L8 1Z"
            fill={color}
          />
        </svg>
      );
    case 'easter':
      return (
        <svg width={size} height={size * 1.2} viewBox="0 0 14 17" fill="none">
          <ellipse cx="7" cy="9" rx="5.5" ry="7" fill={color} />
          <path d="M2.2 8.5H11.8" stroke="#FFFFFF" strokeWidth="1.4" opacity="0.7" />
        </svg>
      );
    case 'diwali':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
          <circle cx="8" cy="8" r="4" fill={color} />
          <circle cx="8" cy="8" r="7" fill={color} opacity="0.28" />
        </svg>
      );
    case 'new_year':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 12 12" fill="none">
          <rect x="2" y="2" width="8" height="4.5" rx="1.5" fill={color} />
        </svg>
      );
  }
}

/** Subtle non-intrusive ambient seasonal particles across the viewport. */
export function SeasonalAmbientOverlay() {
  const { systemPrefs, resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';
  const occasion = useActiveOccasion();

  const particles = useMemo<ParticleSpec[]>(() => {
    if (!occasion) return [];
    const palette =
      isLight && occasion.lightParticleColors?.length
        ? occasion.lightParticleColors
        : occasion.particleColors;
    const count = 16;
    return Array.from({ length: count }, (_, idx) => {
      // Deterministic pseudo-random spread so re-renders never jump
      const seed = (idx * 7919 + 104729) % 1000;
      const leftPct = 4 + ((idx * 6.1 + (seed % 5)) % 92);
      const topPct = 6 + ((seed * 3) % 86);
      const size = 9 + (seed % 7);
      const durationSec = 9 + (seed % 9);
      const delaySec = -((idx * 1.37) % durationSec);
      const driftPx = ((seed % 2 === 0 ? 1 : -1) * (14 + (seed % 24)));
      const color = palette[idx % palette.length];
      const opacity = (isLight ? 0.36 : 0.24) + ((seed % 24) / 100);
      return {
        id: idx,
        leftPct,
        topPct,
        size,
        durationSec,
        delaySec,
        driftPx,
        color,
        opacity,
      };
    });
  }, [occasion, isLight]);

  if (!occasion || systemPrefs.reduceMotion) return null;

  return (
    <div
      className={`seasonal-ambient seasonal-ambient--${occasion.particleMotion}`}
      aria-hidden="true"
    >
      {particles.map((p) => (
        <span
          key={`${occasion.id}-${p.id}`}
          className="seasonal-particle"
          style={
            {
              left: `${p.leftPct}%`,
              top: occasion.particleMotion === 'twinkle' ? `${p.topPct}%` : undefined,
              animationDuration: `${p.durationSec}s`,
              animationDelay: `${p.delaySec}s`,
              opacity: p.opacity,
              '--seasonal-drift': `${p.driftPx}px`,
            } as React.CSSProperties
          }
        >
          <ParticleGlyph occasion={occasion.id} color={p.color} size={p.size} />
        </span>
      ))}
    </div>
  );
}
