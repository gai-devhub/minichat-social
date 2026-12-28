let activePreviewAudio: HTMLAudioElement | null = null;

export const COFFEE_RINGTONES = [
  { id: 'default', label: 'Default' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'bell', label: 'Bell' },
  { id: 'breeze', label: 'Breeze' },
  { id: 'chime', label: 'Chime' },
  { id: 'crystal', label: 'Crystal' },
  { id: 'digital', label: 'Digital' },
  { id: 'droplet', label: 'Droplet' },
  { id: 'echo', label: 'Echo' },
  { id: 'feather', label: 'Feather' },
  { id: 'glow', label: 'Glow' },
  { id: 'harmony', label: 'Harmony' },
  { id: 'kalimba', label: 'Kalimba' },
  { id: 'marimba', label: 'Marimba' },
  { id: 'pop', label: 'Pop' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'ripple', label: 'Ripple' },
  { id: 'sparkle', label: 'Sparkle' },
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
    const audio = new Audio(`/audio/${id}.wav`);
    audio.volume = 0.65;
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

let activeCueAudio: HTMLAudioElement | null = null;

/**
 * Play a subtle system audio cue for sent or received messages when enabled.
 */
export function playMessageCue(kind: 'sent' | 'received'): void {
  if (!isAudioFeedbackEnabled()) return;
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return;

  try {
    if (activeCueAudio) {
      activeCueAudio.pause();
      activeCueAudio.currentTime = 0;
    }
    const audio = new Audio(kind === 'sent' ? '/audio/pop.wav' : '/audio/default.wav');
    audio.volume = kind === 'sent' ? 0.36 : 0.52;
    activeCueAudio = audio;
    void audio.play().catch(() => {
      // Ignore autoplay errors before first user gesture
    });
  } catch {
    // Ignore audio playback errors
  }
}
