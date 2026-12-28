import { useEffect, useState } from 'react';
import { ArrowDown, Film, Loader2, Play } from 'lucide-react';
import { useTheme } from '../../lib/ThemeContext';
import { MessageTick, type ChatTickStyle } from './MessageTick';
import type { WebMediaLoadingPolicy } from '../../services/dataSettings';
import {
  downloadWebMediaItem,
  isWebMediaDownloaded,
  markWebMediaDownloaded,
  subscribeWebDownloadedMedia,
} from '../../services/downloadServices';
import { preloadImage, preloadVideo } from '../../services/mediaPreload';
import { resolveMediaUrl } from '../../services/upload';
import { clockTime } from '../../lib/format';
import type { Message } from '../../lib/types';

export interface WebMediaTimestampOverlay {
  text: string;
  mine?: boolean;
  status?: string;
  tickStyle?: ChatTickStyle;
}

interface ChatMediaTileProps {
  src: string;
  isVideo: boolean;
  autoDownload: boolean;
  compact?: boolean;
  moreCount?: number;
  className?: string;
  timestampOverlay?: WebMediaTimestampOverlay;
  onOpen: () => void;
}

export function ChatMediaTile({
  src,
  isVideo,
  autoDownload,
  compact = false,
  moreCount,
  className,
  timestampOverlay,
  onOpen,
}: ChatMediaTileProps) {
  const { systemPrefs } = useTheme();
  const effectiveTickStyle = timestampOverlay?.tickStyle ?? systemPrefs.chatTickStyle ?? 'classic';
  const [downloadedVersion, setDownloadedVersion] = useState(0);
  const [localDownloaded, setLocalDownloaded] = useState(() => isWebMediaDownloaded(src));
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    return subscribeWebDownloadedMedia(() => {
      setLocalDownloaded(isWebMediaDownloaded(src));
      setDownloadedVersion((v) => v + 1);
    });
  }, [src]);

  useEffect(() => {
    setLocalDownloaded(isWebMediaDownloaded(src));
  }, [src]);

  // Persist auto-downloaded media so disabling auto-download later only affects new files.
  useEffect(() => {
    if (src && autoDownload && !isWebMediaDownloaded(src)) {
      setLocalDownloaded(true);
      markWebMediaDownloaded(src);
    }
  }, [src, autoDownload]);

  void downloadedVersion;
  const isDownloaded = Boolean(timestampOverlay?.mine) || autoDownload || localDownloaded || isWebMediaDownloaded(src);

  const handleClick = () => {
    if (isDownloaded) {
      onOpen();
      return;
    }
    if (downloading) return;
    setDownloading(true);
    void downloadWebMediaItem(src, isVideo)
      .then(() => {
        setLocalDownloaded(true);
      })
      .catch(() => {
        // Error silently handled; user can retry click
      })
      .finally(() => {
        setDownloading(false);
      });
  };

  return (
    <button
      type="button"
      className={`media-tile${compact ? ' is-compact' : ''}${isDownloaded ? ' is-downloaded' : ' is-blurred'}${className ? ` ${className}` : ''}`}
      onMouseEnter={() => {
        if (!isDownloaded) return;
        if (isVideo) {
          preloadVideo(src);
        } else {
          void preloadImage(src);
        }
      }}
      onClick={handleClick}
      aria-label={
        isDownloaded
          ? (isVideo ? 'Play video' : 'View image')
          : (isVideo ? 'Download video' : 'Download image')
      }
    >
      {isVideo ? (
        <video
          className="media-tile__media"
          src={src.includes('#t=') ? src : `${src}#t=0.001`}
          muted
          playsInline
          preload="metadata"
        />
      ) : (
        <img
          className="media-tile__media"
          src={src}
          alt="Shared attachment"
          decoding="async"
        />
      )}

      {!isDownloaded && <span className="media-tile__scrim" aria-hidden="true" />}

      {isVideo && !isDownloaded && (
        <span className="media-tile__video-badge" aria-hidden="true">
          <Film size={compact ? 11 : 13} />
        </span>
      )}

      {!isDownloaded ? (
        <span className="media-tile__center-btn" aria-hidden="true">
          {downloading ? (
            <Loader2 size={compact ? 17 : 21} className="btn-spin" />
          ) : (
            <ArrowDown size={compact ? 17 : 21} strokeWidth={2.2} />
          )}
        </span>
      ) : isVideo ? (
        <span className="media-tile__center-btn media-tile__center-btn--play" aria-hidden="true">
          <Play size={compact ? 15 : 19} fill="currentColor" style={{ marginLeft: 2 }} />
        </span>
      ) : null}

      {Boolean(moreCount && moreCount > 0) && (
        <span className="media-tile__more" aria-hidden="true">
          +{moreCount}
        </span>
      )}

      {timestampOverlay && (
        <span className="media-tile__time-pill" aria-hidden="true">
          <span>{timestampOverlay.text}</span>
          {timestampOverlay.mine && (
            <span className="media-tile__time-check">
              <MessageTick
                status={timestampOverlay.status}
                tickStyle={effectiveTickStyle}
                size={12}
                colorOverride="rgba(255, 255, 255, 0.92)"
              />
            </span>
          )}
        </span>
      )}
    </button>
  );
}

/**
 * Balanced mosaic row counts for bulk media (2..9 visible tiles).
 * Example: 8 items -> [2, 3, 3] matching the reference design.
 */
export function getWebMediaMosaicRows(totalCount: number): number[] {
  const visible = Math.min(totalCount, 9);
  switch (visible) {
    case 2:
      return [2];
    case 3:
      return [1, 2];
    case 4:
      return [2, 2];
    case 5:
      return [2, 3];
    case 6:
      return [3, 3];
    case 7:
      return [2, 2, 3];
    case 8:
      return [2, 3, 3];
    default:
      return [3, 3, 3];
  }
}

export function isGroupableMediaMessage(message: Message): boolean {
  if (message.is_deleted || !message.media_url) return false;
  if (message.reply_to_id || message.reply_target_snapshot?.text || message.reply_target_snapshot?.mediaUrl) {
    return false;
  }
  if (message.media_type === 'image' || message.media_type === 'video') return true;
  return !message.media_type && /\.(jpe?g|png|webp|gif|mp4|mov|webm|m4v)(\?.*)?$/i.test(message.media_url);
}

interface MediaGroupBubbleProps {
  messages: Message[];
  mine: boolean;
  isTeam: boolean;
  mediaPolicy: WebMediaLoadingPolicy;
  onOpenMedia: (messageId: string) => void;
}

export function MediaGroupBubble({
  messages,
  mine,
  isTeam,
  mediaPolicy,
  onOpenMedia,
}: MediaGroupBubbleProps) {
  const { systemPrefs } = useTheme();
  const effectiveTickStyle = systemPrefs.chatTickStyle ?? 'classic';
  const count = messages.length;
  const rowSizes = getWebMediaMosaicRows(count);
  const visibleCount = Math.min(count, 9);
  const extraCount = count > 9 ? count - 9 : 0;
  const lastMsg = messages[messages.length - 1];
  const firstMsg = messages[0];

  const combinedCaptions = messages
    .map((m) => {
      const text = (m.text || '').trim();
      const lower = text.toLowerCase();
      if (
        !text ||
        lower === 'image attachment' ||
        lower === 'video attachment' ||
        lower === '📷 photo' ||
        lower === '🎥 video'
      ) {
        return '';
      }
      return text;
    })
    .filter(Boolean)
    .join('\n');

  const hasCaption = Boolean(combinedCaptions);

  let cursor = 0;
  const rows = rowSizes.map((size) => {
    const slice = messages.slice(cursor, cursor + size).map((msg, offset) => ({
      msg,
      index: cursor + offset,
    }));
    cursor += size;
    return slice;
  });

  return (
    <div className={`bubble-row${mine ? ' is-me' : ''}`}>
      <article className={`bubble-clean${mine ? ' is-me' : ''}`}>
        {!mine && <span className="bubble-clean__indicator" aria-hidden="true" />}
        <div className="bubble-clean__body">
          {isTeam && (mine || firstMsg.sender_username) && (
            <span className="bubble-clean__sender">{mine ? '@you' : firstMsg.sender_username}</span>
          )}
          <div className="media-mosaic">
            {rows.map((row, rowIdx) => (
              <div
                key={`row_${rowIdx}`}
                className={`media-mosaic__row media-mosaic__row--cols-${row.length}${rows.length === 1 ? ' is-single-row' : ''}`}
              >
                {row.map(({ msg, index }) => {
                  const src = resolveMediaUrl(msg.media_url);
                  const isVideo =
                    msg.media_type === 'video' ||
                    /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(msg.media_url || '');
                  const canAutoDownload = isVideo ? mediaPolicy.videos : mediaPolicy.photos;
                  const isLastVisible = index === visibleCount - 1;
                  return (
                    <ChatMediaTile
                      key={msg.id}
                      src={src}
                      isVideo={isVideo}
                      autoDownload={canAutoDownload}
                      compact={row.length >= 3}
                      moreCount={isLastVisible && extraCount > 0 ? extraCount : undefined}
                      timestampOverlay={
                        isLastVisible && !hasCaption
                          ? {
                              text: clockTime(lastMsg.created_at),
                              mine,
                              status: lastMsg.status,
                            }
                          : undefined
                      }
                      onOpen={() => onOpenMedia(msg.id)}
                    />
                  );
                })}
              </div>
            ))}
          </div>

          {hasCaption && <div className="bubble-clean__text">{combinedCaptions}</div>}
          {hasCaption && (
            <span className="bubble-clean__meta">
              <span>{clockTime(lastMsg.created_at)}</span>
              {mine && (
                <span className="bubble-clean__status" aria-label={lastMsg.status === 'read' ? 'Read' : 'Sent'}>
                  <MessageTick status={lastMsg.status} tickStyle={effectiveTickStyle} size={13} />
                </span>
              )}
            </span>
          )}
        </div>
        {mine && <span className="bubble-clean__indicator" aria-hidden="true" />}
      </article>
    </div>
  );
}
