import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Image as ImageIcon, Loader2, Mic, Music, Palette, Plus, Send, Smile, Square, Trash2, X } from 'lucide-react';
import { useToast } from '../common/Toast';
import { VoiceMessagePlayer, formatAudioTime, getWaveformBarLevels } from '../chat/VoiceMessagePlayer';
import { CustomVideoPlayer } from '../chat/CustomVideoPlayer';
import { StatusColorPicker } from './StatusColorPicker';
import type { StatusStory } from '../../lib/types';
import { ensureStatusFontsLoaded, STATUS_FONTS } from '../../hooks/useFonts';
import { createStory, fetchStatusSettings } from '../../services/status';
import { uploadFile } from '../../services/upload';

const STATUS_QUICK_EMOJIS = ['😀', '😂', '❤️', '🔥', '👏', '🙌', '😍', '🎉', '✨', '👍'];

const STATUS_COLORS = [
  '#0E7490', '#38BDF8', '#4B5563', '#111827',
  '#22C55E', '#E11D48', '#FF6B55', '#F59E0B',
  '#10B981', '#06B6D4', '#6366F1', '#8B5CF6',
  '#D946EF', '#EC4899', '#334155', '#1E3A8A',
];

export function CreateStatusModal({
  open,
  initialMode = 'text',
  onClose,
  onCreated,
}: {
  open: boolean;
  initialMode?: 'text' | 'media' | 'audio';
  onClose: () => void;
  onCreated: (story: StatusStory) => void;
}) {
  const { notify, notifyError } = useToast();
  const [mode, setMode] = useState<'text' | 'media' | 'audio'>(initialMode);
  const [text, setText] = useState('');
  const [bgColor, setBgColor] = useState(STATUS_COLORS[0]);
  const [fontCss, setFontCss] = useState(STATUS_FONTS[0].family);
  const [fontPickerOpen, setFontPickerOpen] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [captionEmojiOpen, setCaptionEmojiOpen] = useState(false);
  const [posting, setPosting] = useState(false);

  // Media state
  const [mediaItems, setMediaItems] = useState<
    { id: string; file: File; previewUrl: string; kind: 'image' | 'video'; caption: string }[]
  >([]);
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const activeMedia = mediaItems[activeMediaIndex] ?? null;
  const [cameraMode, setCameraMode] = useState<'photo' | 'video'>('photo');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [videoRecording, setVideoRecording] = useState(false);

  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraRecorderRef = useRef<MediaRecorder | null>(null);
  const cameraChunksRef = useRef<Blob[]>([]);

  // Audio state
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [audioCaption, setAudioCaption] = useState('');
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [liveWaveform, setLiveWaveform] = useState<number[]>(() => Array.from({ length: 24 }, () => 0));

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterRef = useRef<number | null>(null);
  const samplesRef = useRef<number[]>([]);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setFontPickerOpen(false);
      setColorPickerOpen(false);
      ensureStatusFontsLoaded();
    }
  }, [open, initialMode]);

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

  const stopCameraStream = () => {
    if (cameraRecorderRef.current && cameraRecorderRef.current.state !== 'inactive') {
      try { cameraRecorderRef.current.stop(); } catch { /* ignore */ }
    }
    cameraRecorderRef.current = null;
    cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
    cameraStreamRef.current = null;
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = null;
    }
    setVideoRecording(false);
  };

  useEffect(() => {
    if (!open || mode !== 'media' || mediaItems.length > 0) {
      stopCameraStream();
      return;
    }
    let cancelled = false;
    setCameraError(null);
    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          if (!cancelled) setCameraError('Camera is not supported in this browser. Choose a file from gallery.');
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: cameraMode === 'video',
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        cameraStreamRef.current = stream;
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
          await cameraVideoRef.current.play().catch(() => undefined);
        }
      } catch {
        if (!cancelled) setCameraError('Camera permission denied or unavailable. Choose a file from gallery.');
      }
    };
    void startCamera();
    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [open, mode, mediaItems.length, cameraMode]);

  useEffect(() => () => {
    stopCameraStream();
    stopRecordingTracks();
    mediaItems.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
  }, []);

  const resetAndClose = () => {
    stopCameraStream();
    stopRecordingTracks();
    setRecording(false);
    mediaItems.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    setMediaItems([]);
    setActiveMediaIndex(0);
    setAudioFile(null);
    setAudioPreviewUrl(null);
    setAudioCaption('');
    setText('');
    onClose();
  };

  const handleSelectMedia = (files?: FileList | File | null) => {
    if (!files) return;
    const list = files instanceof File ? [files] : Array.from(files);
    if (!list.length) return;
    const added = list.map((file) => ({
      id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      kind: (file.type.startsWith('video/') ? 'video' : 'image') as 'image' | 'video',
      caption: '',
    }));
    setMediaItems((prev) => {
      const next = [...prev, ...added];
      setActiveMediaIndex(prev.length);
      return next;
    });
  };

  const handleSelectAudio = (file?: File) => {
    if (!file) return;
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    setAudioFile(file);
    setAudioPreviewUrl(URL.createObjectURL(file));
  };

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
        setRecording(false);
        const chunks = chunksRef.current;
        chunksRef.current = [];
        if (!chunks.length) return;
        const mime = recorder.mimeType || 'audio/webm';
        const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
        const recordedFile = new File(chunks, `status-audio.${ext}`, { type: mime });
        handleSelectAudio(recordedFile);
      };
      recorder.start();
      setRecording(true);
    } catch (error) {
      stopRecordingTracks();
      notifyError(error instanceof Error ? error.message : 'Microphone access denied');
    }
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (posting) return;
    setPosting(true);
    try {
      const settings = await fetchStatusSettings().catch(() => null);
      const allowComments = settings?.allow_comments !== false;
      const durationHours = settings?.default_duration_hours ?? 24;

      if (mode === 'text') {
        const body = text.trim();
        if (!body) return;
        const story = await createStory({
          text: body,
          bg_color: bgColor,
          font_family: STATUS_FONTS.find((f) => f.family === fontCss)?.mobileId || fontCss,
          media_type: 'text',
          allow_comments: allowComments,
          duration_hours: durationHours,
        });
        onCreated(story);
      } else if (mode === 'media') {
        if (!mediaItems.length) return;
        for (const item of mediaItems) {
          const uploaded = await uploadFile(item.file);
          const story = await createStory({
            text: item.caption.trim() || undefined,
            [uploaded.media_type === 'video' ? 'video_url' : 'image_url']: uploaded.url,
            media_type: uploaded.media_type,
            bg_color: bgColor,
            allow_comments: allowComments,
            duration_hours: durationHours,
          });
          onCreated(story);
        }
      } else {
        if (!audioFile) return;
        const uploaded = await uploadFile(audioFile);
        const story = await createStory({
          text: audioCaption.trim() || undefined,
          audio_url: uploaded.url,
          audio_title: audioFile.name,
          media_type: 'audio',
          bg_color: bgColor,
          allow_comments: allowComments,
          duration_hours: durationHours,
        });
        onCreated(story);
      }

      notify(mediaItems.length > 1 ? 'Your statuses are live' : 'Your status is live');
      resetAndClose();
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not publish status');
    } finally {
      setPosting(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (fontPickerOpen || colorPickerOpen) {
          setFontPickerOpen(false);
          setColorPickerOpen(false);
        } else {
          resetAndClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, fontPickerOpen, colorPickerOpen]);

  if (!open) return null;

  const canSubmit =
    mode === 'text'
      ? Boolean(text.trim())
      : mode === 'media'
        ? mediaItems.length > 0
        : Boolean(audioFile) && !recording;

  const handleCapturePhoto = () => {
    const video = cameraVideoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `status-${Date.now()}.jpg`, { type: 'image/jpeg' });
        handleSelectMedia(file);
      },
      'image/jpeg',
      0.92,
    );
  };

  const handleToggleVideoCapture = () => {
    const stream = cameraStreamRef.current;
    if (!stream) return;
    if (videoRecording && cameraRecorderRef.current) {
      cameraRecorderRef.current.stop();
      setVideoRecording(false);
      return;
    }
    try {
      cameraChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      cameraRecorderRef.current = recorder;
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) cameraChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const mimeType = recorder.mimeType || 'video/webm';
        const blob = new Blob(cameraChunksRef.current, { type: mimeType });
        if (blob.size > 0) {
          const file = new File([blob], `status-${Date.now()}.webm`, { type: mimeType });
          handleSelectMedia(file);
        }
      };
      recorder.start();
      setVideoRecording(true);
    } catch {
      notifyError('Could not start video recording.');
    }
  };

  if (mode === 'media') {
    if (!activeMedia) {
      return (
        <div
          className="status-creator status-creator--camera"
          role="dialog"
          aria-modal="true"
          aria-label="Camera status"
        >
          <div className="status-camera__top">
            <button
              type="button"
              className="media-modal__icon-btn"
              onClick={resetAndClose}
              aria-label="Close camera"
            >
              <X size={18} />
            </button>
          </div>

          <div className="status-camera__stage">
            {cameraError ? (
              <div className="status-camera__fallback">
                <p>{cameraError}</p>
              </div>
            ) : (
              <video
                ref={cameraVideoRef}
                className="status-camera__video"
                autoPlay
                muted
                playsInline
              />
            )}
          </div>

          <div className="status-camera__bottom">
            <div className="status-camera__controls">
              <label className="status-camera__gallery" title="Choose from gallery" aria-label="Choose from gallery">
                <ImageIcon size={20} />
                <input
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  hidden
                  onChange={(e) => {
                    handleSelectMedia(e.target.files);
                    e.currentTarget.value = '';
                  }}
                />
              </label>

              <button
                type="button"
                className={`status-camera__shutter${videoRecording ? ' is-recording' : ''}`}
                disabled={Boolean(cameraError)}
                onClick={cameraMode === 'photo' ? handleCapturePhoto : handleToggleVideoCapture}
                aria-label={cameraMode === 'photo' ? 'Take photo' : videoRecording ? 'Stop recording' : 'Record video'}
              >
                <span className="status-camera__shutter-inner" />
              </button>

              <span style={{ width: 44 }} />
            </div>

            <div className="status-camera__modes">
              <button
                type="button"
                className={`status-camera__mode${cameraMode === 'video' ? ' is-active' : ''}`}
                onClick={() => setCameraMode('video')}
                disabled={videoRecording}
              >
                VIDEO
              </button>
              <button
                type="button"
                className={`status-camera__mode${cameraMode === 'photo' ? ' is-active' : ''}`}
                onClick={() => setCameraMode('photo')}
                disabled={videoRecording}
              >
                PHOTO
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <form
        id="create-status-form"
        className="status-creator status-creator--media"
        role="dialog"
        aria-modal="true"
        aria-label="Create media status"
        onSubmit={(e) => void handleSubmit(e)}
      >
        {activeMedia.kind === 'image' ? (
          <img src={activeMedia.previewUrl} alt="" aria-hidden="true" className="media-modal__ambient-bg" />
        ) : (
          <video
            src={`${activeMedia.previewUrl}#t=0.1`}
            muted
            preload="metadata"
            playsInline
            aria-hidden="true"
            className="media-modal__ambient-bg"
          />
        )}

        <div className="media-modal media-modal--fullscreen">
          <header className="media-modal__head media-modal__head--right">
            <button
              type="button"
              className="media-modal__icon-btn"
              onClick={resetAndClose}
              disabled={posting}
              aria-label="Close status creator"
              title="Close"
            >
              <X size={18} />
            </button>
            <button
              type="button"
              className="media-modal__icon-btn is-danger"
              onClick={() => {
                URL.revokeObjectURL(activeMedia.previewUrl);
                setMediaItems((prev) => {
                  const next = prev.filter((_, idx) => idx !== activeMediaIndex);
                  setActiveMediaIndex((idx) => Math.max(0, Math.min(idx, next.length - 1)));
                  return next;
                });
              }}
              disabled={posting}
              aria-label="Remove media"
              title="Remove media"
            >
              <Trash2 size={17} />
            </button>
          </header>

          <div className="media-modal__stage">
            {mediaItems.length > 1 && (
              <button
                type="button"
                className="media-modal__nav media-modal__nav--left"
                disabled={activeMediaIndex === 0}
                onClick={() => setActiveMediaIndex((idx) => Math.max(0, idx - 1))}
                aria-label="Previous media"
              >
                <ChevronLeft size={22} />
              </button>
            )}

            {activeMedia.kind === 'video' ? (
              <CustomVideoPlayer src={activeMedia.previewUrl} className="media-modal__media" autoPlay showProgress={false} />
            ) : (
              <img src={activeMedia.previewUrl} alt="Status preview" className="media-modal__media" />
            )}

            {mediaItems.length > 1 && (
              <button
                type="button"
                className="media-modal__nav media-modal__nav--right"
                disabled={activeMediaIndex === mediaItems.length - 1}
                onClick={() => setActiveMediaIndex((idx) => Math.min(mediaItems.length - 1, idx + 1))}
                aria-label="Next media"
              >
                <ChevronRight size={22} />
              </button>
            )}
          </div>

          <footer className="media-modal__foot">
            <div className="media-modal__composer">
              <label className="media-modal__icon-btn" title="Add more files" aria-label="Add more files">
                <Plus size={18} />
                <input
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  hidden
                  disabled={posting}
                  onChange={(e) => {
                    handleSelectMedia(e.target.files);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
              <div className="media-modal__caption-box">
                <textarea
                  className="media-modal__caption"
                  rows={1}
                  placeholder="Add a caption..."
                  value={activeMedia.caption}
                  disabled={posting}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMediaItems((prev) =>
                      prev.map((item, idx) => (idx === activeMediaIndex ? { ...item, caption: val } : item)),
                    );
                    e.currentTarget.style.height = 'auto';
                    e.currentTarget.style.height = `${Math.min(110, e.currentTarget.scrollHeight)}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                />
                <div className="composer__emoji-wrap">
                  {captionEmojiOpen && (
                    <div className="composer__emoji-popover" role="dialog" aria-label="Emoji picker">
                      {STATUS_QUICK_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          className="composer__emoji-option"
                          onClick={() => {
                            setMediaItems((prev) =>
                              prev.map((item, idx) =>
                                idx === activeMediaIndex ? { ...item, caption: `${item.caption}${emoji}` } : item,
                              ),
                            );
                            setCaptionEmojiOpen(false);
                          }}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    className="media-modal__caption-emoji"
                    onClick={() => setCaptionEmojiOpen((prev) => !prev)}
                    disabled={posting}
                    aria-label="Add emoji"
                    title="Add emoji"
                  >
                    <Smile size={18} />
                  </button>
                </div>
              </div>
              <button type="submit" className={`media-modal__send${posting ? ' is-loading' : ''}`} disabled={!canSubmit || posting} aria-label="Share status">
                {posting ? <Loader2 size={17} className="btn-spin" /> : <Send size={17} />}
              </button>
            </div>
          </footer>
        </div>
      </form>
    );
  }

  return (
    <form
      id="create-status-form"
      className="status-creator"
      style={{ backgroundColor: bgColor }}
      role="dialog"
      aria-modal="true"
      aria-label="Create status"
      onSubmit={(e) => void handleSubmit(e)}
    >
      <div className="status-creator__top">
        <div className="status-creator__top-left">
          <div className="status-creator__popover-anchor">
            <button
              type="button"
              className={`status-creator__icon-btn${colorPickerOpen ? ' is-open' : ''}`}
              onClick={() => {
                setFontPickerOpen(false);
                setColorPickerOpen((prev) => !prev);
              }}
              aria-label="Choose background color"
              aria-expanded={colorPickerOpen}
              title="Choose background color"
            >
              <Palette size={18} />
            </button>
            {colorPickerOpen && (
              <div className="status-creator__hsv-wrap" aria-label="Color palette">
                <StatusColorPicker
                  value={bgColor}
                  onChange={setBgColor}
                  onClose={() => setColorPickerOpen(false)}
                />
              </div>
            )}
          </div>

          {mode === 'text' && (
            <div className="status-creator__popover-anchor">
              <button
                type="button"
                className={`status-creator__icon-btn status-creator__font-btn${fontPickerOpen ? ' is-open' : ''}`}
                onClick={() => {
                  setColorPickerOpen(false);
                  setFontPickerOpen((prev) => !prev);
                }}
                aria-label="Choose font"
                aria-expanded={fontPickerOpen}
                title="Choose font"
              >
                Aa
              </button>
              {fontPickerOpen && (
                <div className="status-creator__popover status-creator__popover--left" role="listbox" aria-label="Font list">
                  <div className="status-creator__font-list">
                    {STATUS_FONTS.map((font) => (
                      <button
                        key={font.id}
                        type="button"
                        role="option"
                        aria-selected={fontCss === font.family}
                        className={`status-creator__font-item${fontCss === font.family ? ' is-active' : ''}`}
                        style={{ fontFamily: font.family }}
                        onClick={() => {
                          setFontCss(font.family);
                          setFontPickerOpen(false);
                        }}
                      >
                        {font.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          className="status-creator__icon-btn"
          onClick={resetAndClose}
          aria-label="Close status creator"
          title="Close"
        >
          <X size={18} />
        </button>
      </div>

      <div
        className="status-creator__stage"
        onClick={() => {
          if (fontPickerOpen) setFontPickerOpen(false);
          if (colorPickerOpen) setColorPickerOpen(false);
        }}
      >
        {mode === 'text' && (
          <textarea
            className="status-creator__textarea"
            style={{ fontFamily: fontCss }}
            rows={1}
            autoFocus
            value={text}
            onChange={(e) => {
              const el = e.currentTarget;
              let nextVal = e.target.value;
              const maxLines = 20;
              const maxChars = 700;
              let clamped = false;
              if (nextVal.length > maxChars) {
                nextVal = nextVal.slice(0, maxChars);
                el.value = nextVal;
                clamped = true;
              }
              const lineH = parseFloat(getComputedStyle(el).lineHeight) || 32;
              const maxAllowedHeight = Math.ceil(lineH * maxLines) + 8;
              el.style.height = 'auto';
              if (el.scrollHeight > maxAllowedHeight && nextVal.length > text.length) {
                let lo = Math.min(text.length, nextVal.length);
                let hi = nextVal.length;
                while (lo < hi) {
                  const mid = Math.ceil((lo + hi) / 2);
                  el.value = nextVal.slice(0, mid);
                  el.style.height = 'auto';
                  if (el.scrollHeight <= maxAllowedHeight) {
                    lo = mid;
                  } else {
                    hi = mid - 1;
                  }
                }
                nextVal = nextVal.slice(0, lo);
                el.value = nextVal;
                el.style.height = 'auto';
                clamped = true;
              }
              if (clamped) {
                notifyError(`Status text is limited to ${maxLines} lines / ${maxChars} characters (${nextVal.length} characters kept).`);
              }
              setText(nextVal);
              el.style.height = `${el.scrollHeight}px`;
            }}
            placeholder="Type a status..."
          />
        )}

        {mode === 'audio' && (
          <div className="status-creator__audio-wrap">
            <div className="status-audio-box status-creator__audio-box">
              {audioPreviewUrl ? (
                <div className="status-audio-box__player">
                  <VoiceMessagePlayer src={audioPreviewUrl} />
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
                      setAudioFile(null);
                      setAudioPreviewUrl(null);
                    }}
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
                        handleSelectAudio(e.target.files?.[0]);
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
              onChange={(e) => setAudioCaption(e.target.value)}
            />
          </div>
        )}
      </div>

      <div className="status-creator__bottom">
        <button
          type="submit"
          className={`status-creator__send${posting ? ' is-loading' : ''}`}
          disabled={!canSubmit || posting}
          aria-label="Share status"
          title="Share status"
        >
          {posting ? <Loader2 size={19} className="btn-spin" /> : <Send size={19} />}
        </button>
      </div>
    </form>
  );
}
