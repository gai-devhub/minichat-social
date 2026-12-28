import { useCallback, useEffect, useRef, useState } from 'react';
import { getWaveformBarLevels } from '../../components/chat/VoiceMessagePlayer';

interface UseVoiceRecorderOptions {
  disabled?: boolean;
  onRecorded: (
    file: File,
    extras: { audio_waveform: number[]; audio_duration: number },
  ) => void;
  onError: (message: string) => void;
}

const EMPTY_WAVEFORM = () => Array.from({ length: 28 }, () => 0);

export function useVoiceRecorder({ disabled = false, onRecorded, onError }: UseVoiceRecorderOptions) {
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [liveWaveform, setLiveWaveform] = useState<number[]>(EMPTY_WAVEFORM);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingCancelledRef = useRef(false);
  const recordingSamplesRef = useRef<number[]>([]);
  const recordingDurationRef = useRef(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const meterTimerRef = useRef<number | null>(null);

  const onRecordedRef = useRef(onRecorded);
  onRecordedRef.current = onRecorded;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    if (!recording) {
      setRecordingSeconds(0);
      recordingDurationRef.current = 0;
      return;
    }
    const timer = window.setInterval(() => {
      setRecordingSeconds((prev) => {
        const next = prev + 1;
        recordingDurationRef.current = next;
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  const stopTracks = useCallback(() => {
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
    }
    recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
    recordingStreamRef.current = null;
  }, []);

  useEffect(() => () => {
    stopTracks();
  }, [stopTracks]);

  const startRecording = useCallback(async () => {
    if (disabled || recording) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onErrorRef.current('Audio recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingStreamRef.current = stream;
      recordingCancelledRef.current = false;
      audioChunksRef.current = [];
      recordingSamplesRef.current = [];
      setLiveWaveform(EMPTY_WAVEFORM());

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioContextRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        meterTimerRef.current = window.setInterval(() => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) {
            const norm = (data[i] - 128) / 128;
            sum += norm * norm;
          }
          const rms = Math.sqrt(sum / data.length);
          const level = Math.min(1, rms * 3.2);
          const captured = [...recordingSamplesRef.current, level].slice(-1200);
          recordingSamplesRef.current = captured;
          setLiveWaveform(getWaveformBarLevels(captured, 28));
        }, 100);
      }

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        const samples = [...recordingSamplesRef.current];
        const durationSec = recordingDurationRef.current;
        stopTracks();
        const wasCancelled = recordingCancelledRef.current;
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        recordingSamplesRef.current = [];
        setRecording(false);
        setLiveWaveform(EMPTY_WAVEFORM());
        if (wasCancelled || !chunks.length) return;
        const mimeType = recorder.mimeType || 'audio/webm';
        const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
        const file = new File(chunks, `voice-message.${ext}`, { type: mimeType });
        onRecordedRef.current(file, {
          audio_waveform: getWaveformBarLevels(samples, 36).map((v) => Number(v.toFixed(3))),
          audio_duration: durationSec,
        });
      };

      recorder.start();
      setRecording(true);
    } catch (error) {
      stopTracks();
      onErrorRef.current(error instanceof Error ? error.message : 'Microphone access denied');
    }
  }, [disabled, recording, stopTracks]);

  const stopAndSendRecording = useCallback(() => {
    if (!recording || !mediaRecorderRef.current) return;
    recordingCancelledRef.current = false;
    mediaRecorderRef.current.stop();
  }, [recording]);

  const cancelRecording = useCallback(() => {
    if (!recording || !mediaRecorderRef.current) return;
    recordingCancelledRef.current = true;
    mediaRecorderRef.current.stop();
  }, [recording]);

  return {
    recording,
    recordingSeconds,
    liveWaveform,
    startRecording,
    stopAndSendRecording,
    cancelRecording,
  };
}
