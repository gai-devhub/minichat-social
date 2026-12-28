import { createAudioPlayer } from 'expo-audio';
import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';

export const bundledChatTones = [
  'Default',
  'Aurora',
  'Bell',
  'Breeze',
  'Chime',
  'Crystal',
  'Digital',
  'Droplet',
  'Echo',
  'Feather',
  'Glow',
  'Harmony',
  'Kalimba',
  'Marimba',
  'Pop',
  'Pulse',
  'Ripple',
  'Sparkle',
] as const;

export type ChatTone = (typeof bundledChatTones)[number];
export type ChatToneSelection =
  | ChatTone
  | { kind: 'system'; uri: string; label: string };

export const chatSettingsStorageKey = (conversationId: string) =>
  `@minichat_chat_device_settings:${conversationId}`;

const toneAssets: Record<ChatTone, number> = {
  Default: require('../assets/audio/default.wav'),
  Aurora: require('../assets/audio/aurora.wav'),
  Bell: require('../assets/audio/bell.wav'),
  Breeze: require('../assets/audio/breeze.wav'),
  Chime: require('../assets/audio/chime.wav'),
  Crystal: require('../assets/audio/crystal.wav'),
  Digital: require('../assets/audio/digital.wav'),
  Droplet: require('../assets/audio/droplet.wav'),
  Echo: require('../assets/audio/echo.wav'),
  Feather: require('../assets/audio/feather.wav'),
  Glow: require('../assets/audio/glow.wav'),
  Harmony: require('../assets/audio/harmony.wav'),
  Kalimba: require('../assets/audio/kalimba.wav'),
  Marimba: require('../assets/audio/marimba.wav'),
  Pop: require('../assets/audio/pop.wav'),
  Pulse: require('../assets/audio/pulse.wav'),
  Ripple: require('../assets/audio/ripple.wav'),
  Sparkle: require('../assets/audio/sparkle.wav'),
};

let activePlayer: ReturnType<typeof createAudioPlayer> | null = null;

function isChatTone(value: unknown): value is ChatTone {
  return typeof value === 'string' && (bundledChatTones as readonly string[]).includes(value);
}

export function parseChatToneSelection(value: unknown): ChatToneSelection | undefined {
  if (isChatTone(value)) return value;
  if (
    typeof value === 'object' &&
    value !== null &&
    'kind' in value &&
    value.kind === 'system' &&
    'uri' in value &&
    typeof value.uri === 'string' &&
    value.uri.length > 0
  ) {
    return {
      kind: 'system',
      uri: value.uri,
      label: 'label' in value && typeof value.label === 'string' ? value.label : 'Device sound',
    };
  }
  return undefined;
}

export function getChatToneLabel(tone: ChatToneSelection): string {
  return typeof tone === 'string' ? tone : tone.label;
}

export function getDefaultChatTone(
  type: 'notification' | 'ringtone',
): ChatToneSelection {
  if (Platform.OS !== 'android') return 'Default';
  return {
    kind: 'system',
    uri: type === 'ringtone'
      ? 'content://settings/system/ringtone'
      : 'content://settings/system/notification_sound',
    label: 'Device default',
  };
}

export function getStoredChatToneSelection(
  value: unknown,
  type: 'notification' | 'ringtone',
): ChatToneSelection | undefined {
  const tone = parseChatToneSelection(value);
  if (Platform.OS === 'android' && typeof tone === 'string') {
    return getDefaultChatTone(type);
  }
  return tone;
}

export async function pickAndroidSystemTone(
  type: 'notification' | 'ringtone',
): Promise<ChatToneSelection | null> {
  if (Platform.OS !== 'android') {
    throw new Error('System tones can only be selected on Android.');
  }

  const result = await IntentLauncher.startActivityAsync(
    'android.intent.action.RINGTONE_PICKER',
    {
      extra: {
        'android.intent.extra.ringtone.TYPE': type === 'ringtone' ? 1 : 2,
        'android.intent.extra.ringtone.TITLE':
          type === 'ringtone' ? 'Choose a ringtone' : 'Choose a notification tone',
        'android.intent.extra.ringtone.SHOW_DEFAULT': true,
        'android.intent.extra.ringtone.SHOW_SILENT': false,
      },
    },
  );
  if (result.resultCode !== IntentLauncher.ResultCode.Success) return null;

  const extras =
    typeof result.extra === 'object' && result.extra !== null
      ? result.extra as Record<string, unknown>
      : undefined;
  const uri = extras?.['android.intent.extra.ringtone.PICKED_URI'];
  if (typeof uri !== 'string' || uri.length === 0) {
    throw new Error('Android did not return the selected system tone.');
  }

  return { kind: 'system', uri, label: 'Device sound' };
}

export function stopChatTone() {
  activePlayer?.pause();
  activePlayer?.remove();
  activePlayer = null;
}

export function playChatTone(tone: ChatToneSelection, loop = false) {
  stopChatTone();
  activePlayer = createAudioPlayer(
    typeof tone === 'string' ? toneAssets[tone] : { uri: tone.uri },
  );
  activePlayer.loop = loop;
  activePlayer.play();
}
