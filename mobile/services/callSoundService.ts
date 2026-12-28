import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

export type CallSoundKind = 'incoming' | 'ringing';

const callSoundAssets: Record<CallSoundKind, number> = {
  incoming: require('../assets/audio/call-incoming.wav'),
  ringing: require('../assets/audio/call-ringing.wav'),
};

let activePlayer: ReturnType<typeof createAudioPlayer> | null = null;
let activeKind: CallSoundKind | null = null;

export function stopCallSound(kind?: CallSoundKind) {
  if (kind && activeKind && activeKind !== kind) {
    return;
  }
  try {
    activePlayer?.pause();
    activePlayer?.remove();
  } catch {
    // Ignore cleanup errors if player was already released
  }
  activePlayer = null;
  activeKind = null;
}

export async function playCallSound(kind: CallSoundKind) {
  if (activeKind === kind && activePlayer) {
    return;
  }

  stopCallSound();
  activeKind = kind;

  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: false,
      interruptionMode: 'doNotMix',
    });
  } catch {
    // Audio mode setup is best-effort on simulators / web
  }

  // If stopCallSound() or another playCallSound() happened while awaiting audio mode, bail out
  if (activeKind !== kind) {
    return;
  }

  try {
    const player = createAudioPlayer(callSoundAssets[kind]);
    player.loop = true;
    activePlayer = player;
    player.play();
  } catch (err) {
    console.warn(`Could not play ${kind} call tone:`, err);
    activePlayer = null;
    activeKind = null;
  }
}
