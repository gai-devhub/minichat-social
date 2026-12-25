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
  status,
}: {
  messageId: string;
  maxViews: EphemeralViewLimit;
  cleanText: string;
  mediaUrl?: string | null;
  mediaType?: string | null;
  mine: boolean;
  status?: string;
}) {
  const [viewsUsed, setViewsUsed] = useState<number>(() => getEphemeralViewCount(messageId));
  const [viewerOpen, setViewerOpen] = useState(false);

  const safeMax = Math.min(2, Math.max(1, Number.isFinite(Number(maxViews)) ? Number(maxViews) : 1));
  const remaining = Math.max(0, safeMax - viewsUsed);
  // Sender cannot open their own View Once/Twice media; only sees feedback once opened/read.
  const isOpenedByRecipient = mine && status === 'read';
  const isExhausted = mine ? isOpenedByRecipient : remaining <= 0;
  const canOpen = !mine && !isExhausted;

  const kindLabel =
    mediaType === 'image'
      ? 'Photo'
      : mediaType === 'video'
        ? 'Video'
        : mediaType === 'document'
          ? 'File'
          : 'Message';

  const handleOpen = () => {
    if (!canOpen) return;
    const currentUsed = Math.max(viewsUsed, getEphemeralViewCount(messageId));
    if (currentUsed >= safeMax) {
      setViewsUsed(currentUsed);
      return;
    }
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
        disabled={!canOpen}
      >
        <span className="view-once-pill__ring">
          {isExhausted ? <EyeOff size={13} /> : <span>{mine ? safeMax : remaining}</span>}
        </span>
        <span className="view-once-pill__text">
          <strong>{isExhausted ? 'Opened' : kindLabel}</strong>
        </span>
        {canOpen && <Eye size={14} className="view-once-pill__eye" />}
      </button>

      {!mine && viewerOpen && (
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
                  ? 'Final view · Protected'
                  : `${remaining} view${remaining === 1 ? '' : 's'} left · Protected`}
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
