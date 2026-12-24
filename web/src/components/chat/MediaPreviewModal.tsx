import { useEffect, useState } from 'react';
import { FileText, Loader2, Music, Play, Plus, Send, Trash2, X } from 'lucide-react';
import { VoiceMessagePlayer } from './VoiceMessagePlayer';
import { CustomVideoPlayer } from './CustomVideoPlayer';

export interface SelectedMediaItem {
  id: string;
  file: File;
  previewUrl: string;
  type: 'image' | 'video' | 'audio' | 'document';
  name: string;
  caption: string;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function detectMediaType(file: File): SelectedMediaItem['type'] {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('audio/')) return 'audio';
  return 'document';
}

export function MediaPreviewModal({
  open,
  items,
  sending,
  contained = false,
  onClose,
  onRemove,
  onCaptionChange,
  onAddMore,
  onSend,
}: {
  open: boolean;
  items: SelectedMediaItem[];
  sending: boolean;
  contained?: boolean;
  onClose: () => void;
  onRemove: (id: string) => void;
  onCaptionChange: (id: string, caption: string) => void;
  onAddMore: (files: FileList) => void;
  onSend: () => void;
}) {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) {
      setActiveIndex(0);
      return;
    }
    if (activeIndex >= items.length && items.length > 0) {
      setActiveIndex(items.length - 1);
    }
  }, [open, items.length, activeIndex]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !sending) {
        onClose();
      } else if (event.key === 'ArrowLeft' && items.length > 1) {
        setActiveIndex((idx) => (idx > 0 ? idx - 1 : items.length - 1));
      } else if (event.key === 'ArrowRight' && items.length > 1) {
        setActiveIndex((idx) => (idx < items.length - 1 ? idx + 1 : 0));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, sending, items.length, onClose]);

  if (!open || items.length === 0) return null;

  const current = items[activeIndex] ?? items[0];

  return (
    <div
      className={`media-modal-backdrop${contained ? ' media-modal-backdrop--contained' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Media preview"
    >
      {current.type === 'image' && (
        <img
          src={current.previewUrl}
          alt=""
          aria-hidden="true"
          className="media-modal__ambient-bg"
        />
      )}
      {current.type === 'video' && (
        <video
          src={`${current.previewUrl}#t=0.1`}
          muted
          preload="metadata"
          playsInline
          aria-hidden="true"
          className="media-modal__ambient-bg"
        />
      )}
      <div className="media-modal media-modal--fullscreen">
        <header className="media-modal__head media-modal__head--right">
          <button type="button" className="media-modal__icon-btn" onClick={onClose} disabled={sending} aria-label="Close preview" title="Close">
            <X size={18} />
          </button>
          <button
            type="button"
            className="media-modal__icon-btn is-danger"
            onClick={() => onRemove(current.id)}
            disabled={sending}
            aria-label="Remove item"
            title="Remove item"
          >
            <Trash2 size={17} />
          </button>
        </header>

        <div className="media-modal__stage">
          {current.type === 'image' && (
            <img src={current.previewUrl} alt={current.name} className="media-modal__media" />
          )}
          {current.type === 'video' && (
            <CustomVideoPlayer src={current.previewUrl} className="media-modal__media" autoPlay />
          )}
          {current.type === 'audio' && (
            <div className="media-modal__doc-card">
              <VoiceMessagePlayer src={current.previewUrl} />
              <div className="media-modal__doc-name">{current.name}</div>
            </div>
          )}
          {current.type === 'document' && (
            <div className="media-modal__doc-card">
              <span className="doc-card__icon" aria-hidden="true">
                <FileText size={24} />
              </span>
              <div className="media-modal__doc-name">{current.name}</div>
              <div className="media-modal__doc-size">{formatBytes(current.file.size)}</div>
            </div>
          )}
        </div>

        <footer className="media-modal__foot">
          {items.length > 1 && (
            <div className="media-modal__thumbs">
              {items.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  className={`media-modal__thumb${idx === activeIndex ? ' is-active' : ''}`}
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Select ${item.name}`}
                >
                  {item.type === 'image' ? (
                    <img src={item.previewUrl} alt={item.name} />
                  ) : item.type === 'video' ? (
                    <>
                      <video src={`${item.previewUrl}#t=0.1`} muted preload="metadata" playsInline />
                      <span className="media-modal__thumb-play" aria-hidden="true">
                        <Play size={10} fill="currentColor" />
                      </span>
                    </>
                  ) : item.type === 'audio' ? (
                    <Music size={16} />
                  ) : (
                    <FileText size={16} />
                  )}
                </button>
              ))}
              <label className="media-modal__thumb media-modal__thumb--add" title="Add more files" aria-label="Add more files">
                <Plus size={16} />
                <input
                  type="file"
                  multiple
                  hidden
                  disabled={sending}
                  onChange={(event) => {
                    if (event.target.files?.length) {
                      onAddMore(event.target.files);
                      event.currentTarget.value = '';
                    }
                  }}
                />
              </label>
            </div>
          )}

          <form
            className="media-modal__composer"
            onSubmit={(event) => {
              event.preventDefault();
              if (!sending) onSend();
            }}
          >
            {items.length === 1 && (
              <label className="media-modal__icon-btn" title="Add more files" aria-label="Add more files">
                <Plus size={18} />
                <input
                  type="file"
                  multiple
                  hidden
                  disabled={sending}
                  onChange={(event) => {
                    if (event.target.files?.length) {
                      onAddMore(event.target.files);
                      event.currentTarget.value = '';
                    }
                  }}
                />
              </label>
            )}
            <input
              type="text"
              className="media-modal__caption"
              placeholder={current.type === 'document' ? 'Add a note (optional)...' : 'Add a caption...'}
              value={current.caption}
              disabled={sending}
              onChange={(event) => onCaptionChange(current.id, event.target.value)}
            />
            <button type="submit" className={`media-modal__send${sending ? ' is-loading' : ''}`} disabled={sending} aria-label="Send">
              {sending ? <Loader2 size={17} className="btn-spin" /> : <Send size={17} />}
            </button>
          </form>
        </footer>
      </div>
    </div>
  );
}
