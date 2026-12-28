import { useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Plus, Send, Smile, Trash2, X } from 'lucide-react';
import { CustomVideoPlayer } from '../../chat/CustomVideoPlayer';
import { STATUS_QUICK_EMOJIS, type StatusMediaItem } from './constants';

export function MediaComposerView({
  mediaItems,
  activeMediaIndex,
  activeMedia,
  posting,
  canSubmit,
  onClose,
  onRemoveActive,
  onChangeActiveIndex,
  onSelectMedia,
  onUpdateCaption,
  onSubmit,
}: {
  mediaItems: StatusMediaItem[];
  activeMediaIndex: number;
  activeMedia: StatusMediaItem;
  posting: boolean;
  canSubmit: boolean;
  onClose: () => void;
  onRemoveActive: () => void;
  onChangeActiveIndex: (nextIndex: number) => void;
  onSelectMedia: (files?: FileList | File | null) => void;
  onUpdateCaption: (caption: string) => void;
  onSubmit: (event: FormEvent) => Promise<void>;
}) {
  const [captionEmojiOpen, setCaptionEmojiOpen] = useState(false);

  return (
    <form
      id="create-status-form"
      className="status-creator status-creator--media"
      role="dialog"
      aria-modal="true"
      aria-label="Create media status"
      onSubmit={(e) => void onSubmit(e)}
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
            onClick={onClose}
            disabled={posting}
            aria-label="Close status creator"
            title="Close"
          >
            <X size={18} />
          </button>
          <button
            type="button"
            className="media-modal__icon-btn is-danger"
            onClick={onRemoveActive}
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
              onClick={() => onChangeActiveIndex(Math.max(0, activeMediaIndex - 1))}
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
              onClick={() => onChangeActiveIndex(Math.min(mediaItems.length - 1, activeMediaIndex + 1))}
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
                  onSelectMedia(e.target.files);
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
                  onUpdateCaption(e.target.value);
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
                          onUpdateCaption(`${activeMedia.caption}${emoji}`);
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
            <button
              type="submit"
              className={`media-modal__send${posting ? ' is-loading' : ''}`}
              disabled={!canSubmit || posting}
              aria-label="Share status"
            >
              {posting ? <Loader2 size={17} className="btn-spin" /> : <Send size={17} />}
            </button>
          </div>
        </footer>
      </div>
    </form>
  );
}
