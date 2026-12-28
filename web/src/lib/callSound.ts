export type CallSoundKind = 'incoming' | 'ringing';

const SOUND_URLS: Record<CallSoundKind, string> = {
  incoming: '/audio/call-incoming.wav',
  ringing: '/audio/call-ringing.wav',
};

let activeAudio: HTMLAudioElement | null = null;
let activeKind: CallSoundKind | null = null;
let pendingUnlockCleanup: (() => void) | null = null;

function clearPendingUnlock() {
  if (pendingUnlockCleanup) {
    pendingUnlockCleanup();
    pendingUnlockCleanup = null;
  }
}

export function stopCallSound(kind?: CallSoundKind): void {
  if (kind && activeKind && activeKind !== kind) {
    return;
  }
  clearPendingUnlock();
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // Ignore cleanup errors
    }
    activeAudio = null;
  }
  activeKind = null;
}

export function playCallSound(kind: CallSoundKind): void {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    return;
  }
  if (activeKind === kind && activeAudio) {
    return;
  }

  stopCallSound();
  activeKind = kind;

  const audio = new Audio(SOUND_URLS[kind]);
  audio.loop = true;
  audio.preload = 'auto';
  audio.volume = kind === 'incoming' ? 0.92 : 0.72;
  activeAudio = audio;

  const tryPlay = () => {
    if (activeAudio !== audio || activeKind !== kind) return;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // If browser autoplay policy blocks playback until user interaction, retry on first gesture
        if (activeAudio !== audio || activeKind !== kind) return;
        clearPendingUnlock();
        const unlock = () => {
          clearPendingUnlock();
          if (activeAudio === audio && activeKind === kind) {
            void audio.play().catch(() => undefined);
          }
        };
        window.addEventListener('pointerdown', unlock, { once: true });
        window.addEventListener('keydown', unlock, { once: true });
        pendingUnlockCleanup = () => {
          window.removeEventListener('pointerdown', unlock);
          window.removeEventListener('keydown', unlock);
        };
      });
    }
  };

  tryPlay();
}
