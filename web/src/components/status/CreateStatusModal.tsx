import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, Send } from 'lucide-react';
import { useToast } from '../common/Toast';
import type { StatusStory } from '../../lib/types';
import { ensureStatusFontsLoaded, STATUS_FONTS } from '../../hooks/useFonts';
import { createStory, fetchStatusSettings } from '../../services/status';
import { uploadFile } from '../../services/upload';
import { STATUS_COLORS, type StatusMediaItem } from './creator/constants';
import { CameraCaptureView } from './creator/CameraCaptureView';
import { MediaComposerView } from './creator/MediaComposerView';
import { CreatorTopBar } from './creator/CreatorTopBar';
import { TextComposerStage } from './creator/TextComposerStage';
import { AudioComposerStage } from './creator/AudioComposerStage';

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
  const [posting, setPosting] = useState(false);

  // Media state
  const [mediaItems, setMediaItems] = useState<StatusMediaItem[]>([]);
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const activeMedia = mediaItems[activeMediaIndex] ?? null;

  // Audio state
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [audioCaption, setAudioCaption] = useState('');
  const [recording, setRecording] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setFontPickerOpen(false);
      setColorPickerOpen(false);
      ensureStatusFontsLoaded();
    }
  }, [open, initialMode]);

  useEffect(() => () => {
    mediaItems.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
  }, []);

  const resetAndClose = () => {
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
    const added: StatusMediaItem[] = list.map((file) => ({
      id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      kind: file.type.startsWith('video/') ? 'video' : 'image',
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

  if (mode === 'media') {
    if (!activeMedia) {
      return <CameraCaptureView onClose={resetAndClose} onSelectMedia={handleSelectMedia} />;
    }

    return (
      <MediaComposerView
        mediaItems={mediaItems}
        activeMediaIndex={activeMediaIndex}
        activeMedia={activeMedia}
        posting={posting}
        canSubmit={canSubmit}
        onClose={resetAndClose}
        onRemoveActive={() => {
          URL.revokeObjectURL(activeMedia.previewUrl);
          setMediaItems((prev) => {
            const next = prev.filter((_, idx) => idx !== activeMediaIndex);
            setActiveMediaIndex((idx) => Math.max(0, Math.min(idx, next.length - 1)));
            return next;
          });
        }}
        onChangeActiveIndex={setActiveMediaIndex}
        onSelectMedia={handleSelectMedia}
        onUpdateCaption={(caption) => {
          setMediaItems((prev) =>
            prev.map((item, idx) => (idx === activeMediaIndex ? { ...item, caption } : item)),
          );
        }}
        onSubmit={handleSubmit}
      />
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
      <CreatorTopBar
        mode={mode}
        bgColor={bgColor}
        onChangeBgColor={setBgColor}
        fontCss={fontCss}
        onChangeFontCss={setFontCss}
        colorPickerOpen={colorPickerOpen}
        setColorPickerOpen={setColorPickerOpen}
        fontPickerOpen={fontPickerOpen}
        setFontPickerOpen={setFontPickerOpen}
        onClose={resetAndClose}
      />

      <div
        className="status-creator__stage"
        onClick={() => {
          if (fontPickerOpen) setFontPickerOpen(false);
          if (colorPickerOpen) setColorPickerOpen(false);
        }}
      >
        {mode === 'text' && (
          <TextComposerStage text={text} fontCss={fontCss} onChangeText={setText} />
        )}

        {mode === 'audio' && (
          <AudioComposerStage
            audioPreviewUrl={audioPreviewUrl}
            audioCaption={audioCaption}
            recording={recording}
            onRecordingChange={setRecording}
            onSelectAudio={handleSelectAudio}
            onRemoveAudio={() => {
              if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
              setAudioFile(null);
              setAudioPreviewUrl(null);
            }}
            onChangeCaption={setAudioCaption}
          />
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
