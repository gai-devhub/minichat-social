let sharedAudioContext: AudioContext | null = null;
let activePreviewAudio: HTMLAudioElement | null = null;

export const COFFEE_RINGTONES = [
  { id: 'bell', label: 'Classic Bell' },
  { id: 'chime', label: 'Chime' },
  { id: 'marimba', label: 'Marimba' },
  { id: 'sparkle', label: 'Sparkle' },
  { id: 'glow', label: 'Glow' },
  { id: 'breeze', label: 'Breeze' },
  { id: 'ripple', label: 'Ripple' },
  { id: 'echo', label: 'Echo' },
  { id: 'pop', label: 'Pop' },
  { id: 'digital', label: 'Digital' },
  { id: 'default', label: 'Default' },
] as const;

export const COFFEE_ALERT_PATTERNS = [
  'Heartbeat',
  'Gentle Pulse',
  'Double Tap',
  'Silent',
] as const;

export function getSavedCoffeeRingtone(): string {
  try {
    const raw = localStorage.getItem('@minichat_web_coffee_prefs');
    if (!raw) return 'bell';
    const parsed = JSON.parse(raw) as { ringtone?: string };
    return COFFEE_RINGTONES.some((item) => item.id === parsed.ringtone)
      ? (parsed.ringtone as string)
      : 'bell';
  } catch {
    return 'bell';
  }
}

export function playCoffeeRingtone(ringtoneId?: string): void {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
  const id = ringtoneId ?? getSavedCoffeeRingtone();
  try {
    if (activePreviewAudio) {
      activePreviewAudio.pause();
      activePreviewAudio.currentTime = 0;
    }
    const audio = new Audio(`./audio/${id}.wav`);
    audio.volume = 0.6;
    activePreviewAudio = audio;
    void audio.play().catch(() => {});
  } catch {
    // Ignore audio playback errors
  }
}

function isAudioFeedbackEnabled(): boolean {
  try {
    const raw = localStorage.getItem('@minichat_web_system_prefs');
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { audioFeedback?: boolean };
    return Boolean(parsed.audioFeedback);
  } catch {
    return false;
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedAudioContext) return sharedAudioContext;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  sharedAudioContext = new AudioCtx();
  return sharedAudioContext;
}

/**
 * Play a subtle synthesized audio cue for sent or received messages when enabled.
 */
export function playMessageCue(kind: 'sent' | 'received'): void {
  if (!isAudioFeedbackEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';

    if (kind === 'sent') {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.065);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.04, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    } else {
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.setValueAtTime(880, now + 0.045);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.125);
    }
  } catch {
    // Ignore audio synthesis errors (e.g. autoplay policy before user gesture)
  }
}
