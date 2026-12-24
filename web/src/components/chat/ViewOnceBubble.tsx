import { useState } from 'react';
import { Eye, EyeOff, Flame, X } from 'lucide-react';
import {
  getEphemeralViewCount,
  incrementEphemeralViewCount,
  type EphemeralViewLimit,
} from '../../lib/chatEnhancements';

export function ViewOnceBubble({
  messageId,
  maxViews,
  cleanText,
  mediaUrl,
  mediaType,
  mine,
}: {
  messageId: string;
  maxViews: EphemeralViewLimit;
  cleanText: string;
  mediaUrl?: string | null;
  mediaType?: string | null;
  mine: boolean;
}) {
  const [viewsUsed, setViewsUsed] = useState<number>(() => getEphemeralViewCount(messageId));
  const [viewerOpen, setViewerOpen] = useState(false);

  const remaining = Math.max(0, maxViews - viewsUsed);
  const isExhausted = remaining <= 0;
  const kindLabel =
    mediaType === 'image'
      ? 'Photo'
      : mediaType === 'video'
        ? 'Video'
        : mediaType === 'document'
          ? 'File'
          : 'Secret message';

  const handleOpen = () => {
    if (isExhausted) return;
    const next = incrementEphemeralViewCount(messageId);
    setViewsUsed(next);
    setViewerOpen(true);
  };

  return (
    <>
      <button
        type="button"
        className={`view-once-pill${isExhausted ? ' is-opened' : ''}${mine ? ' is-mine' : ''}`}
        onClick={handleOpen}
        disabled={isExhausted}
      >
        <span className="view-once-pill__ring">
          {isExhausted ? <EyeOff size={13} /> : <span>{remaining}</span>}
        </span>
        <span className="view-once-pill__text">
          <strong>
            {isExhausted
              ? 'Opened'
              : maxViews === 1
                ? `View Once ${kindLabel}`
                : `View Twice ${kindLabel}`}
          </strong>
          {!isExhausted && (
            <small>
              {remaining === 1 ? '1 view left · Tap to reveal' : `${remaining} views left · Tap to reveal`}
            </small>
          )}
        </span>
        {!isExhausted && <Eye size={14} className="view-once-pill__eye" />}
      </button>

      {viewerOpen && (
        <div
          className="view-once-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setViewerOpen(false)}
        >
          <div className="view-once-modal" onClick={(e) => e.stopPropagation()}>
            <header className="view-once-modal__head">
              <span className="view-once-modal__badge">
                <Flame size={14} />
                {remaining === 0
                  ? 'Final view — closes permanently'
                  : `${remaining} view${remaining === 1 ? '' : 's'} remaining after this`}
              </span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setViewerOpen(false)}
                aria-label="Close ephemeral view"
              >
                <X size={18} />
              </button>
            </header>

            <div className="view-once-modal__content">
              {mediaUrl && mediaType === 'image' && (
                <img src={mediaUrl} alt="View once media" className="view-once-modal__img" />
              )}
              {mediaUrl && mediaType === 'video' && (
                <video src={mediaUrl} controls autoPlay className="view-once-modal__img" />
              )}
              {cleanText && <p className="view-once-modal__text">{cleanText}</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
