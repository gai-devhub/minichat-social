import { useEffect, useState } from 'react';
import { initials } from '../../lib/format';
import { isImagePreloaded, markImageLoaded } from '../../services/mediaPreload';
import { resolveMediaUrl } from '../../services/upload';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type AvatarTone = 'coral' | 'mint' | 'gold' | 'blue' | 'purple';

const TONES: AvatarTone[] = ['coral', 'mint', 'gold', 'blue', 'purple'];

/** Deterministic tone so a person keeps the same colour everywhere. */
export function toneFor(seed: string | undefined | null): AvatarTone {
  if (!seed) return 'coral';
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) % 9973;
  }
  return TONES[hash % TONES.length];
}

interface AvatarProps {
  name: string | undefined | null;
  src?: string | null;
  size?: AvatarSize;
  tone?: AvatarTone;
  online?: boolean;
  availabilityStatus?: string | null;
  showPresence?: boolean;
}

export function Avatar({
  name,
  src,
  size = 'md',
  tone,
  online = false,
  availabilityStatus,
  showPresence = false,
}: AvatarProps) {
  const resolvedSrc = resolveMediaUrl(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(() =>
    resolvedSrc && isImagePreloaded(resolvedSrc) ? resolvedSrc : null,
  );

  useEffect(() => {
    if (resolvedSrc && isImagePreloaded(resolvedSrc)) {
      setLoadedSrc(resolvedSrc);
    }
  }, [resolvedSrc]);

  const showImage = Boolean(resolvedSrc && failedSrc !== resolvedSrc);
  const isLoaded = showImage && (loadedSrc === resolvedSrc || isImagePreloaded(resolvedSrc));
  const sizeClass = size === 'md' ? '' : ` avatar--${size}`;
  const toneClass = showImage ? ' avatar--has-media' : ` avatar--${tone ?? toneFor(name ?? '')}`;

  return (
    <span className={`avatar${sizeClass}${toneClass}`} aria-hidden={!name}>
      <span className="avatar__media">
        {showImage ? (
          <img
            src={resolvedSrc}
            alt={name ?? 'Member'}
            decoding="async"
            className={isLoaded ? 'is-loaded' : 'is-loading'}
            onLoad={() => {
              markImageLoaded(resolvedSrc);
              setLoadedSrc(resolvedSrc);
            }}
            onError={() => setFailedSrc(resolvedSrc)}
          />
        ) : (
          initials(name)
        )}
      </span>
      {showPresence && (() => {
        const avail = (availabilityStatus || '').trim().toLowerCase();
        if (avail === 'appear offline') return null;
        const statusMod = !online
          ? ' is-offline'
          : avail === 'do not disturb'
            ? ' is-dnd'
            : avail === 'away'
              ? ' is-away'
              : avail === 'busy'
                ? ' is-busy'
                : '';
        return <span className={`avatar__presence${statusMod}`} />;
      })()}
    </span>
  );
}
