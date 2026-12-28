import { useEffect, useRef, useState } from 'react';
import { Mic, Music, Square, Trash2 } from 'lucide-react';
import { useToast } from '../../common/Toast';
import { VoiceMessagePlayer, formatAudioTime, getWaveformBarLevels } from '../../chat/VoiceMessagePlayer';

export function AudioComposerStage({
  audioPreviewUrl,
  audioCaption,
  recording,
  onRecordingChange,
  onSelectAudio,
  onRemoveAudio,
  onChangeCaption,
}: {
  audioPreviewUrl: string | null;
  audioCaption: string;
  recording: boolean;
  onRecordingChange: (recording: boolean) => void;
  onSelectAudio: (file?: File) => void;
  onRemoveAudio: () => void;
  onChangeCaption: (caption: string) => void;
}) {
  const { notifyError } = useToast();
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [liveWaveform, setLiveWaveform] = useState<number[]>(() => Array.from({ length: 24 }, () => 0));

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterRef = useRef<number | null>(null);
  const samplesRef = useRef<number[]>([]);

  const stopRecordingTracks = () => {
    if (meterRef.current !== null) {
      window.clearInterval(meterRef.current);
      meterRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    if (!recording) {
      setRecordingSeconds(0);
      return;
    }
    const timer = window.setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  useEffect(() => () => {
    stopRecordingTracks();
  }, []);

  const startRecording = async () => {
    if (recording) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      notifyError('Audio recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      samplesRef.current = [];
      setLiveWaveform(Array.from({ length: 24 }, () => 0));

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        meterRef.current = window.setInterval(() => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) {
            const norm = (data[i] - 128) / 128;
            sum += norm * norm;
          }
          const level = Math.min(1, Math.sqrt(sum / data.length) * 3.2);
          samplesRef.current = [...samplesRef.current, level].slice(-800);
          setLiveWaveform(getWaveformBarLevels(samplesRef.current, 24));
        }, 100);
      }

      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stopRecordingTracks();
        onRecordingChange(false);
        const chunks = chunksRef.current;
        chunksRef.current = [];
        if (!chunks.length) return;
        const mime = recorder.mimeType || 'audio/webm';
        const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
        const recordedFile = new File(chunks, `status-audio.${ext}`, { type: mime });
        onSelectAudio(recordedFile);
      };
      recorder.start();
      onRecordingChange(true);
    } catch (error) {
      stopRecordingTracks();
      notifyError(error instanceof Error ? error.message : 'Microphone access denied');
    }
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
  };

  return (
    <div className="status-creator__audio-wrap">
      <div className="status-audio-box status-creator__audio-box">
        {audioPreviewUrl ? (
          <div className="status-audio-box__player">
            <VoiceMessagePlayer src={audioPreviewUrl} />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onRemoveAudio}
            >
              <Trash2 size={14} /> Remove
            </button>
          </div>
        ) : recording ? (
          <div className="status-audio-box__rec">
            <span className="composer__rec-dot" />
            <span className="composer__rec-time">{formatAudioTime(recordingSeconds)}</span>
            <div className="composer__rec-waveform" aria-hidden="true">
              {liveWaveform.map((level, i) => (
                <span key={i} className="composer__rec-bar" style={{ height: `${3 + level * 22}px` }} />
              ))}
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={stopRecording}>
              <Square size={13} /> Stop
            </button>
          </div>
        ) : (
          <div className="status-audio-box__idle">
            <button type="button" className="btn btn-primary" onClick={() => void startRecording()}>
              <Mic size={16} /> Record voice status
            </button>
            <label className="btn btn-secondary">
              <Music size={15} /> Pick audio file
              <input
                type="file"
                accept="audio/*"
                hidden
                onChange={(e) => {
                  onSelectAudio(e.target.files?.[0]);
                  e.currentTarget.value = '';
                }}
              />
            </label>
          </div>
        )}
      </div>
      <input
        type="text"
        className="status-creator__caption"
        placeholder="Add a caption (optional)..."
        value={audioCaption}
        onChange={(e) => onChangeCaption(e.target.value)}
      />
    </div>
  );
}
