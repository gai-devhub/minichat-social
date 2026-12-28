import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

let ExpoAudio: any = null;
try {
  ExpoAudio = require('expo-audio');
} catch {
  // expo-audio unavailable in current runtime
}

const DEFAULT_BAR_COUNT = 28;
const POLL_INTERVAL_MS = 90;

export interface UseCallAudioMeteringOptions {
  isActive: boolean;
  isMuted: boolean;
  barCount?: number;
}

export function useCallAudioMetering({
  isActive,
  isMuted,
  barCount = DEFAULT_BAR_COUNT,
}: UseCallAudioMeteringOptions): number[] {
  const [audioLevels, setAudioLevels] = useState<number[]>(() => new Array(barCount).fill(0));
  const recorderRef = useRef<any>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const webStreamRef = useRef<any>(null);
  const webAudioCtxRef = useRef<any>(null);
  const animFrameRef = useRef<number | null>(null);

  useEffect(() => {
    let isMounted = true;

    const cleanup = () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      if (webStreamRef.current) {
        try {
          webStreamRef.current.getTracks().forEach((track: any) => track.stop());
        } catch { }
        webStreamRef.current = null;
      }
      if (webAudioCtxRef.current) {
        try {
          webAudioCtxRef.current.close();
        } catch { }
        webAudioCtxRef.current = null;
      }
      if (recorderRef.current) {
        const rec = recorderRef.current;
        recorderRef.current = null;
        try {
          Promise.resolve(rec.stop?.()).catch(() => { });
        } catch { }
      }
    };

    if (!isActive || isMuted) {
      cleanup();
      setAudioLevels(new Array(barCount).fill(0));
      return;
    }

    async function startMetering() {
      try {
        if (Platform.OS === 'web') {
          if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            if (!isMounted) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }
            webStreamRef.current = stream;
            const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
            const audioCtx = new AudioCtx();
            webAudioCtxRef.current = audioCtx;
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.4;
            const source = audioCtx.createMediaStreamSource(stream);
            source.connect(analyser);

            const dataArray = new Uint8Array(analyser.fftSize);
            let lastSampleAt = 0;

            const updateWebMeter = (ts: number) => {
              if (!isMounted) return;
              if (ts - lastSampleAt >= POLL_INTERVAL_MS) {
                lastSampleAt = ts;
                analyser.getByteTimeDomainData(dataArray);
                let sumSq = 0;
                for (let i = 0; i < dataArray.length; i++) {
                  const norm = (dataArray[i] - 128) / 128;
                  sumSq += norm * norm;
                }
                const rms = Math.sqrt(sumSq / dataArray.length);
                const level = rms < 0.012 ? 0 : Math.min(1, Math.pow(rms * 3.8, 0.75));
                setAudioLevels((prev) => [...prev.slice(1), level]);
              }
              animFrameRef.current = requestAnimationFrame(updateWebMeter);
            };

            animFrameRef.current = requestAnimationFrame(updateWebMeter);
          }
        } else if (ExpoAudio?.AudioModule?.AudioRecorder) {
          // Native (iOS/Android) real microphone metering via expo-audio
          const permission = await ExpoAudio.requestRecordingPermissionsAsync?.();
          if (!permission?.granted || !isMounted) return;

          await ExpoAudio.setAudioModeAsync?.({
            allowsRecording: true,
            playsInSilentMode: true,
          });

          const recorder = new ExpoAudio.AudioModule.AudioRecorder({
            ...(ExpoAudio.RecordingPresets?.HIGH_QUALITY || {}),
            isMeteringEnabled: true,
          });
          await recorder.prepareToRecordAsync();
          if (!isMounted) {
            try { await recorder.stop(); } catch { }
            return;
          }
          recorder.record();
          recorderRef.current = recorder;

          pollTimerRef.current = setInterval(() => {
            if (!isMounted || !recorderRef.current) return;
            try {
              const status = recorderRef.current.getStatus?.();
              const db = typeof status?.metering === 'number' ? status.metering : -160;
              const linear = db <= -60 ? 0 : Math.pow(10, db / 20);
              const level = linear <= 0 ? 0 : Math.min(1, Math.pow(linear, 0.55) * 1.45);
              setAudioLevels((prev) => [...prev.slice(1), level]);
            } catch {
              // Recorder may be stopping during unmount/mute
            }
          }, POLL_INTERVAL_MS);
        }
      } catch (err) {
        console.warn('Microphone metering init note:', err);
      }
    }

    startMetering();

    return () => {
      isMounted = false;
      cleanup();
    };
  }, [isActive, isMuted, barCount]);

  return audioLevels;
}

export interface CallAudioWaveformProps {
  isActive: boolean;
  isMuted: boolean;
  color: string;
  compact?: boolean;
  barCount?: number;
}

export function CallAudioWaveform({
  isActive,
  isMuted,
  color,
  compact = false,
  barCount = DEFAULT_BAR_COUNT,
}: CallAudioWaveformProps) {
  const voiceLevels = useCallAudioMetering({ isActive, isMuted, barCount });
  const maxBar = compact ? 22 : 26;
  const minBar = 4;

  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      {voiceLevels.map((level, index) => {
        const activeLevel = isActive && !isMuted ? level : 0;
        const height = minBar + activeLevel * (maxBar - minBar);
        const isSpeaking = activeLevel > 0.02;

        return (
          <View
            key={index}
            style={[
              styles.bar,
              compact && styles.barCompact,
              {
                height,
                backgroundColor: isSpeaking ? color : 'rgba(255, 255, 255, 0.24)',
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    height: 32,
  },
  containerCompact: {
    gap: 2.5,
    height: 26,
  },
  bar: {
    width: 2.5,
    minHeight: 4,
    maxHeight: 28,
    borderRadius: 2,
  },
  barCompact: {
    width: 2,
    minHeight: 4,
    maxHeight: 22,
  },
});
