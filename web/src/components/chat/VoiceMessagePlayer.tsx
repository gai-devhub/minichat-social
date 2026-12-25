import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, Loader2, Pause, Play } from 'lucide-react';

const downloadedWebAudio = new Map<string, string>();

export function formatAudioTime(seconds: number, round = false): string {
  const safeSeconds = Math.max(0, round ? Math.round(seconds) : Math.floor(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
}

export function getWaveformBarLevels(samples: number[], barCount: number): number[] {
  if (!samples.length) return Array.from({ length: barCount }, () => 0);
  const peak = Math.max(0, ...samples);
  if (peak === 0) return Array.from({ length: barCount }, () => 0);
  return Array.from({ length: barCount }, (_, index) => {
    const start = Math.floor((index / barCount) * samples.length);
    const end = Math.max(start + 1, Math.floor(((index + 1) / barCount) * samples.length));
    const localPeak = Math.max(...samples.slice(start, end));
    return Math.max(0, localPeak / peak);
  });
}

function fallbackWaveform(seed: string, barCount: number): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Array.from({ length: barCount }, (_, idx) => {
    const x = Math.sin((idx + 1) * 0.7 + (hash % 100)) * 0.5 + 0.5;
    return 0.18 + x * 0.65;
  });
}

export function VoiceMessagePlayer({
  src,
  audioWaveform,
  initialDuration,
}: {
  src: string;
  audioWaveform?: number[] | null;
  initialDuration?: number | null;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const isLocal = src.startsWith('blob:') || src.startsWith('data:');
  const [downloadedSrc, setDownloadedSrc] = useState<string | null>(() =>
    isLocal ? src : (downloadedWebAudio.get(src) ?? null),
  );
  const [downloading, setDownloading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(Math.max(0, initialDuration || 0));
  const [error, setError] = useState(false);

  useEffect(() => {
    setDownloadedSrc(isLocal ? src : (downloadedWebAudio.get(src) ?? null));
    setDownloading(false);
    setPlaying(false);
    setCurrentTime(0);
    setDuration(Math.max(0, initialDuration || 0));
    setError(false);
  }, [src, initialDuration, isLocal]);

  const bars = useMemo(() => {
    const levels = audioWaveform?.length
      ? getWaveformBarLevels(audioWaveform, 32)
      : fallbackWaveform(src, 32);
    return levels.map((level) => Math.max(3, Math.round(3 + level * 12)));
  }, [audioWaveform, src]);

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    setError(false);
    try {
      const res = await fetch(src);
      if (!res.ok) throw new Error('Audio download failed');
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      downloadedWebAudio.set(src, objectUrl);
      setDownloadedSrc(objectUrl);
    } catch {
      setError(true);
    } finally {
      setDownloading(false);
    }
  };

  const togglePlayback = async () => {
    if (!downloadedSrc) {
      await handleDownload();
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      return;
    }
    try {
      if (duration > 0 && audio.currentTime >= duration - 0.12) {
        audio.currentTime = 0;
      }
      await audio.play();
    } catch {
      setError(true);
    }
  };

  const seekToRatio = (ratio: number) => {
    if (!downloadedSrc) return;
    const audio = audioRef.current;
    if (!audio || !duration) return;
    audio.currentTime = Math.max(0, Math.min(1, ratio)) * duration;
    setCurrentTime(audio.currentTime);
  };

  const progress = duration > 0 && downloadedSrc ? Math.min(1, currentTime / duration) : 0;

  return (
    <div className="voice-card">
      {downloadedSrc && (
        <audio
          ref={audioRef}
          src={downloadedSrc}
          preload="metadata"
          onLoadedMetadata={(event) => {
            const nextDuration = event.currentTarget.duration;
            if (Number.isFinite(nextDuration) && nextDuration > 0) {
              setDuration(nextDuration);
            }
          }}
          onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setCurrentTime(0);
          }}
          onError={() => setError(true)}
        />
      )}
      <button
        type="button"
        className="voice-card__play"
        onClick={() => void togglePlayback()}
        aria-label={!downloadedSrc ? 'Download voice message' : playing ? 'Pause voice message' : 'Play voice message'}
      >
        {downloading ? (
          <Loader2 size={16} className="btn-spin" />
        ) : !downloadedSrc ? (
          <ArrowDown size={16} />
        ) : playing ? (
          <Pause size={16} />
        ) : (
          <Play size={16} style={{ marginLeft: 2 }} />
        )}
      </button>
      <div className="voice-card__body">
        <div
          className="voice-card__waveform"
          role="slider"
          aria-label="Audio progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            seekToRatio((event.clientX - rect.left) / rect.width);
          }}
        >
          {bars.map((height, index) => (
            <span
              key={index}
              className={`voice-card__bar${index / bars.length <= progress ? ' is-active' : ''}`}
              style={{ height: `${height}px` }}
            />
          ))}
        </div>
        <div className="voice-card__times">
          <span>{error ? 'Playback failed' : formatAudioTime(currentTime)}</span>
          <span>{duration > 0 ? formatAudioTime(duration) : '—:—'}</span>
        </div>
      </div>
    </div>
  );
}
