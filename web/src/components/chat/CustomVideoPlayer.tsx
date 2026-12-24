import { useEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { useTheme } from '../../lib/ThemeContext';

export function CustomVideoPlayer({
  src,
  className = 'media-modal__media',
  autoPlay = false,
  showProgress = true,
  preload = 'auto',
  paused,
  onReady,
  onProgress,
  onEnded,
}: {
  src: string;
  className?: string;
  autoPlay?: boolean;
  showProgress?: boolean;
  preload?: 'auto' | 'metadata' | 'none';
  paused?: boolean;
  onReady?: () => void;
  onProgress?: (percent: number) => void;
  onEnded?: () => void;
}) {
  const { systemPrefs } = useTheme();
  const shouldAutoPlay = autoPlay && systemPrefs.autoPlayMedia;
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [hasFrame, setHasFrame] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    setPlaying(false);
    setBuffering(true);
    setHasFrame(false);
    setCurrentTime(0);
    setDuration(0);
  }, [src]);

  useEffect(() => {
    if (paused === undefined) return;
    const video = videoRef.current;
    if (!video) return;
    if (paused) {
      if (!video.paused) video.pause();
    } else if (shouldAutoPlay && video.paused && !video.ended) {
      void video.play().catch(() => undefined);
    }
  }, [paused, shouldAutoPlay]);

  useEffect(() => {
    if (!playing || !onProgress) return;
    let rafId = 0;
    const tick = () => {
      const video = videoRef.current;
      if (video && Number.isFinite(video.duration) && video.duration > 0) {
        onProgress(Math.min(100, (video.currentTime / video.duration) * 100));
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing, onProgress]);

  const togglePlay = async () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      try {
        await video.play();
      } catch {
        // Autoplay or play rejected by browser policy
      }
    } else {
      video.pause();
    }
  };

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const radius = 15.5;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress / 100);
  const remainingSec = duration > 0 ? Math.max(0, Math.ceil(duration - currentTime)) : null;

  return (
    <div className="custom-video" onClick={() => void togglePlay()}>
      <video
        ref={videoRef}
        src={src}
        className={`${className}${hasFrame ? ' is-loaded' : ' is-loading'}`}
        playsInline
        autoPlay={shouldAutoPlay}
        preload={preload}
        onLoadedMetadata={(event) => {
          const d = event.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onLoadedData={() => {
          setHasFrame(true);
          setBuffering(false);
          onReady?.();
        }}
        onCanPlay={() => {
          setHasFrame(true);
          setBuffering(false);
          onReady?.();
        }}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => {
          setHasFrame(true);
          setBuffering(false);
          setPlaying(true);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          onProgress?.(100);
          onEnded?.();
        }}
        onTimeUpdate={(event) => {
          const video = event.currentTarget;
          setCurrentTime(video.currentTime);
          if (Number.isFinite(video.duration) && video.duration > 0) {
            onProgress?.(Math.min(100, (video.currentTime / video.duration) * 100));
          }
        }}
      />

      {!playing && hasFrame && (!shouldAutoPlay || !buffering) && (
        <span className="custom-video__play-badge" aria-hidden="true">
          <Play size={22} fill="currentColor" style={{ marginLeft: 2 }} />
        </span>
      )}

      {showProgress && (
        <div
          className={`custom-video__ring${buffering ? ' is-buffering' : ''}`}
          role="progressbar"
          aria-label="Video progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          onClick={(event) => {
            event.stopPropagation();
            void togglePlay();
          }}
        >
          <svg viewBox="0 0 38 38" className="custom-video__ring-svg" aria-hidden="true">
            <circle
              cx="19"
              cy="19"
              r={radius}
              fill="none"
              stroke="rgba(255, 255, 255, 0.26)"
              strokeWidth="2.6"
            />
            <circle
              cx="19"
              cy="19"
              r={radius}
              fill="none"
              stroke="#ffffff"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeDasharray={buffering ? `${circumference * 0.28} ${circumference}` : `${circumference}`}
              strokeDashoffset={buffering ? 0 : dashOffset}
              transform="rotate(-90 19 19)"
              className="custom-video__ring-arc"
            />
          </svg>
          {remainingSec !== null && !buffering && (
            <span className="custom-video__ring-label">{remainingSec}s</span>
          )}
        </div>
      )}
    </div>
  );
}
