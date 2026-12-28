import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Flame, X } from 'lucide-react';
import {
  getEphemeralViewCount,
  incrementEphemeralViewCount,
  type EphemeralViewLimit,
} from '../../lib/chatEnhancements';
import { openEphemeralMessage } from '../../services/chats';

export function ViewOnceBubble({
  messageId,
  conversationId,
  maxViews,
  serverViewsUsed = 0,
  cleanText,
  mediaUrl,
  mediaType,
  mine,
}: {
  messageId: string;
  conversationId?: string;
  maxViews: EphemeralViewLimit;
  serverViewsUsed?: number;
  cleanText: string;
  mediaUrl?: string | null;
  mediaType?: string | null;
  mine: boolean;
  status?: string;
}) {
  const [viewsUsed, setViewsUsed] = useState<number>(() => getEphemeralViewCount(messageId));
  const [viewerOpen, setViewerOpen] = useState(false);

  const safeMax = Math.min(2, Math.max(1, Number.isFinite(Number(maxViews)) ? Number(maxViews) : 1));
  const normalizedServerViews = Math.max(0, Number(serverViewsUsed) || 0);
  const syncedViewsRef = useRef(0);

  // If the recipient already viewed this locally (e.g. offline or before server tracking),
  // backfill the open count once so the sender's bubble flips to 'Opened'.
  useEffect(() => {
    if (mine || !conversationId) return;
    if (viewsUsed > normalizedServerViews && viewsUsed > syncedViewsRef.current) {
      syncedViewsRef.current = viewsUsed;
      void openEphemeralMessage(conversationId, messageId).catch(() => {});
    }
  }, [mine, conversationId, messageId, viewsUsed, normalizedServerViews]);
  // Only count actual opens of the ephemeral media (never chat read/seen status).
  const effectiveViewsUsed = mine ? normalizedServerViews : Math.max(viewsUsed, normalizedServerViews);
  const remaining = Math.max(0, safeMax - effectiveViewsUsed);
  const isExhausted = remaining <= 0;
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
    const currentUsed = Math.max(viewsUsed, getEphemeralViewCount(messageId), normalizedServerViews);
    if (currentUsed >= safeMax) {
      setViewsUsed(currentUsed);
      return;
    }
    const next = incrementEphemeralViewCount(messageId);
    syncedViewsRef.current = next;
    setViewsUsed(next);
    setViewerOpen(true);
    if (conversationId) {
      void openEphemeralMessage(conversationId, messageId).catch(() => {});
    }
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
          {isExhausted ? <EyeOff size={13} /> : <span>{remaining}</span>}
        </span>
        <span className="view-once-pill__text">
          <strong>{isExhausted ? (mine ? 'Opened' : 'Viewed') : kindLabel}</strong>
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
                Protected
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
                <video src={mediaUrl} controls autoPlay playsInline preload="auto" className="view-once-modal__img" />
              )}
              {cleanText && <p className="view-once-modal__text">{cleanText}</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
