import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import { isImagePreloaded, markImageLoaded, preloadImage, preloadVideo } from '../../services/mediaPreload';
import { CustomVideoPlayer } from './CustomVideoPlayer';

export interface MediaViewerItem {
  id: string;
  url: string;
  type: 'image' | 'video';
  senderName: string;
  timestamp: string;
  caption?: string | null;
}

export function MediaViewerModal({
  open,
  items,
  initialIndex,
  contained = false,
  onClose,
}: {
  open: boolean;
  items: MediaViewerItem[];
  initialIndex: number;
  contained?: boolean;
  onClose: () => void;
}) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCurrentIndex(Math.max(0, Math.min(initialIndex, items.length - 1)));
    }
  }, [open, initialIndex, items.length]);

  useEffect(() => {
    if (!open || items.length === 0) return;
    const neighborIndices = [
      currentIndex - 1,
      currentIndex + 1,
      currentIndex + 2,
    ].map((idx) => (idx + items.length) % items.length);

    for (const idx of new Set(neighborIndices)) {
      const item = items[idx];
      if (!item) continue;
      if (item.type === 'video') preloadVideo(item.url);
      else void preloadImage(item.url);
    }
  }, [open, currentIndex, items]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowLeft' && items.length > 1) {
        setCurrentIndex((idx) => (idx > 0 ? idx - 1 : items.length - 1));
      } else if (event.key === 'ArrowRight' && items.length > 1) {
        setCurrentIndex((idx) => (idx < items.length - 1 ? idx + 1 : 0));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, items.length, onClose]);

  if (!open || items.length === 0) return null;

  const current = items[currentIndex] ?? items[0];
  const currentReady = current.type === 'video' || loadedUrl === current.url || isImagePreloaded(current.url);

  return (
    <div
      className={`media-modal-backdrop${contained ? ' media-modal-backdrop--contained' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Media viewer"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {current.type === 'image' && (
        <img
          src={current.url}
          alt=""
          aria-hidden="true"
          className={`media-modal__ambient-bg${currentReady ? ' is-loaded' : ' is-loading'}`}
        />
      )}
      {current.type === 'video' && (
        <video
          src={`${current.url}#t=0.1`}
          muted
          preload="auto"
          playsInline
          aria-hidden="true"
          className="media-modal__ambient-bg"
        />
      )}
      <div className="media-modal media-modal--fullscreen">
        <header className="media-modal__head">
          <div className="media-modal__meta">
            <strong>{current.senderName}</strong>
            <span>{current.timestamp}</span>
          </div>
          <div className="media-modal__actions">
            <a
              className="media-modal__icon-btn"
              href={current.url}
              download
              target="_blank"
              rel="noreferrer"
              aria-label="Download media"
              title="Download"
            >
              <Download size={17} />
            </a>
            <button type="button" className="media-modal__icon-btn" onClick={onClose} aria-label="Close viewer">
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="media-modal__stage">
          {items.length > 1 && (
            <button
              type="button"
              className="media-modal__nav media-modal__nav--prev"
              onClick={() => setCurrentIndex((idx) => (idx > 0 ? idx - 1 : items.length - 1))}
              aria-label="Previous media"
            >
              <ChevronLeft size={22} />
            </button>
          )}

          {current.type === 'video' ? (
            <CustomVideoPlayer key={current.url} src={current.url} className="media-modal__media" autoPlay preload="auto" />
          ) : (
            <img
              key={current.url}
              src={current.url}
              alt={current.caption || 'Shared media'}
              decoding="async"
              className={`media-modal__media${currentReady ? ' is-loaded' : ' is-loading'}`}
              onLoad={() => {
                markImageLoaded(current.url);
                setLoadedUrl(current.url);
              }}
              onError={() => setLoadedUrl(current.url)}
            />
          )}

          {items.length > 1 && (
            <button
              type="button"
              className="media-modal__nav media-modal__nav--next"
              onClick={() => setCurrentIndex((idx) => (idx < items.length - 1 ? idx + 1 : 0))}
              aria-label="Next media"
            >
              <ChevronRight size={22} />
            </button>
          )}
        </div>

        {(current.caption || items.length > 1) && (
          <footer className="media-modal__foot">
            {current.caption && <p className="media-modal__caption-text">{current.caption}</p>}
            {items.length > 1 && (
              <div className="media-modal__thumbs">
                {items.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`media-modal__thumb${idx === currentIndex ? ' is-active' : ''}`}
                    onClick={() => setCurrentIndex(idx)}
                    aria-label={`View item ${idx + 1}`}
                  >
                    {item.type === 'video' ? (
                      <video src={`${item.url}#t=0.1`} muted preload="metadata" playsInline />
                    ) : (
                      <img src={item.url} alt="" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </footer>
        )}
      </div>
    </div>
  );
}
