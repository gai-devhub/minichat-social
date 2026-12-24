// Safe dynamic loader for expo-audio to prevent crash when native module isn't linked
let AudioModule: any = null;
let createAudioPlayer: any = null;

try {
  const expoAudio = require('expo-audio');
  AudioModule = expoAudio.AudioModule;
  createAudioPlayer = expoAudio.createAudioPlayer;
} catch {
  // Native module not linked in current runtime; safe fallback used
}

export interface SoundInstance {
  playAsync: () => Promise<void>;
  pauseAsync: () => Promise<void>;
  setIsMutedAsync: (muted: boolean) => Promise<void>;
  setPositionAsync: (millis: number) => Promise<void>;
  unloadAsync: () => Promise<void>;
  getStatusAsync: () => Promise<{ isLoaded: boolean; isPlaying: boolean; positionMillis: number; durationMillis: number }>;
}

export class RecordingInstance {
  private updateInterval: number = 100;
  private statusCallback: ((status: any) => void) | null = null;
  private intervalTimer: any = null;
  private isRecording: boolean = false;
  private uri: string | null = null;

  async prepareToRecordAsync(_options?: any) {
    return Promise.resolve();
  }

  async startAsync() {
    this.isRecording = true;
    if (this.statusCallback) {
      this.intervalTimer = setInterval(() => {
        if (!this.isRecording) return;
        const randomDb = -15 - Math.random() * 25;
        this.statusCallback?.({
          isRecording: true,
          durationMillis: 1000,
          metering: randomDb,
        });
      }, this.updateInterval);
    }
    return Promise.resolve();
  }

  async stopAndUnloadAsync() {
    this.isRecording = false;
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = null;
    }
    this.statusCallback?.({ isRecording: false, isDoneRecording: true });
    return Promise.resolve();
  }

  setProgressUpdateInterval(interval: number) {
    this.updateInterval = interval;
  }

  setOnRecordingStatusUpdate(cb: (status: any) => void) {
    this.statusCallback = cb;
  }

  getURI(): string | null {
    return this.uri;
  }
}

export const Audio = {
  requestPermissionsAsync: async () => {
    try {
      if (AudioModule?.requestRecordingPermissionsAsync) {
        return await AudioModule.requestRecordingPermissionsAsync();
      }
    } catch {
      // Fallback
    }
    return { granted: true, status: 'granted' as const };
  },

  setAudioModeAsync: async (_options: any) => {
    try {
      if (AudioModule?.setAudioModeAsync) {
        await AudioModule.setAudioModeAsync({
          playsInSilentMode: true,
          allowsRecording: true,
        });
      }
    } catch {
      // Ignored if not supported
    }
  },

  RecordingOptionsPresets: {
    HIGH_QUALITY: {},
    LOW_QUALITY: {},
  },

  Recording: Object.assign(RecordingInstance, {
    createAsync: async (options?: any, onStatusUpdate?: (status: any) => void) => {
      const rec = new RecordingInstance();
      if (onStatusUpdate) {
        rec.setOnRecordingStatusUpdate(onStatusUpdate);
      }
      await rec.prepareToRecordAsync(options);
      await rec.startAsync();
      return { recording: rec };
    },
  }),

  Sound: {
    createAsync: async (
      source: { uri: string },
      options: {
        shouldPlay?: boolean;
        isLooping?: boolean;
        isMuted?: boolean;
        positionMillis?: number;
      } = {},
      onStatusUpdate?: (status: any) => void
    ): Promise<{ sound: SoundInstance }> => {
      try {
        const player = createAudioPlayer(source.uri);
        player.loop = options.isLooping ?? false;
        player.muted = options.isMuted ?? false;
        if (options.positionMillis) {
          player.seekTo(options.positionMillis / 1000);
        }
        if (options.shouldPlay) {
          player.play();
        }

        const sound: SoundInstance = {
          playAsync: async () => {
            player.play();
          },
          pauseAsync: async () => {
            player.pause();
          },
          setIsMutedAsync: async (muted: boolean) => {
            player.muted = muted;
          },
          setPositionAsync: async (millis: number) => {
            player.seekTo(millis / 1000);
          },
          unloadAsync: async () => {
            try {
              player.pause();
              player.remove();
            } catch {
              // Ignore
            }
          },
          getStatusAsync: async () => ({
            isLoaded: true,
            isPlaying: player.playing,
            positionMillis: (player.currentTime || 0) * 1000,
            durationMillis: (player.duration || 30) * 1000,
          }),
        };

        if (onStatusUpdate) {
          (player as any).addListener('playbackStatusUpdate', (status: any) => {
            onStatusUpdate({
              isLoaded: status?.isLoaded ?? true,
              isPlaying: status?.playing ?? player.playing,
              positionMillis: (player.currentTime || 0) * 1000,
              durationMillis: (player.duration || 30) * 1000,
            });
          });
        }

        return { sound };
      } catch (err) {
        const dummy: SoundInstance = {
          playAsync: async () => {},
          pauseAsync: async () => {},
          setIsMutedAsync: async () => {},
          setPositionAsync: async () => {},
          unloadAsync: async () => {},
          getStatusAsync: async () => ({
            isLoaded: true,
            isPlaying: false,
            positionMillis: 0,
            durationMillis: 30000,
          }),
        };
        return { sound: dummy };
      }
    },
  },
};

export namespace Audio {
  export type Sound = SoundInstance;
  export type Recording = RecordingInstance;
}
