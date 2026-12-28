import { ChevronDown, Copy, Pencil, Phone, Pin, Reply, Smile, Trash2, Video } from 'lucide-react';
import { VoiceMessagePlayer, formatAudioTime } from '../VoiceMessagePlayer';
import { ChatMediaTile } from '../ChatMediaTile';
import { LinkifiedMessageText, LinkPreviewCard, extractFirstUrl } from '../LinkPreviewCard';
import { DocumentPreviewCard } from '../DocumentPreviewCard';
import { ViewOnceBubble } from '../ViewOnceBubble';
import { MessageTick } from '../MessageTick';
import { parseEphemeralText } from '../../../lib/chatEnhancements';
import { useTheme } from '../../../lib/ThemeContext';
import { clockTime } from '../../../lib/format';
import type { Conversation, Message } from '../../../lib/types';
import type { WebMediaLoadingPolicy } from '../../../services/dataSettings';
import { resolveMediaUrl } from '../../../services/upload';
import { QUICK_REACTIONS, formatReplyPreviewText } from './replyUtils';

export interface MessageBubbleProps {
  message: Message;
  conversation: Conversation;
  mediaPolicy: WebMediaLoadingPolicy;
  replySenderLabel?: string;
  highlighted?: boolean;
  isSelecting?: boolean;
  isSelected?: boolean;
  menuKind?: 'menu' | 'emoji' | null;
  onToggleMenu: (kind: 'menu' | 'emoji') => void;
  onCloseMenu: () => void;
  onToggleSelect: () => void;
  onOpenMedia: (messageId: string) => void;
  onReply: (message: Message) => void;
  onEdit: (message: Message) => void;
  onPin: (message: Message) => void;
  onReact: (message: Message, emoji: string) => void;
  onCopy: (text: string) => void;
  onDelete: (message: Message) => void;
  onJumpToMessage: (messageId: string) => void;
  isThrowing?: boolean;
}

export function MessageBubble({
  message,
  conversation,
  mediaPolicy,
  replySenderLabel,
  highlighted = false,
  isSelecting = false,
  isSelected = false,
  menuKind = null,
  onToggleMenu,
  onCloseMenu,
  onToggleSelect,
  onOpenMedia,
  onReply,
  onEdit,
  onPin,
  onReact,
  onCopy,
  onDelete,
  onJumpToMessage,
  isThrowing = false,
}: MessageBubbleProps) {
  const mine = message.is_me ?? message.sender === 'me';
  const { systemPrefs } = useTheme();
  const parsedEphemeral = parseEphemeralText(message.text);
  const resolvedMedia = message.media_url ? resolveMediaUrl(message.media_url) : '';
  const isDoc = message.media_type === 'document';
  const isAudio = message.media_type === 'audio';
  const isCall =
    message.media_type === 'voice_call' ||
    message.media_type === 'video_call' ||
    Boolean(message.call_status);
  const docName =
    parsedEphemeral.cleanText.trim() ||
    (resolvedMedia ? decodeURIComponent(resolvedMedia.split('/').pop() || 'Attachment') : 'Attachment');
  const isImageOrVideo = Boolean(
    resolvedMedia && (message.media_type === 'image' || message.media_type === 'video'),
  );
  const showText = Boolean(
    parsedEphemeral.cleanText &&
      !isDoc &&
      !(isAudio && parsedEphemeral.cleanText === 'Voice message'),
  );
  const firstUrl =
    (systemPrefs.linkPreviews ?? true) && showText
      ? extractFirstUrl(parsedEphemeral.cleanText)
      : null;
  const overlayTimestampOnMedia =
    isImageOrVideo && !parsedEphemeral.maxViews && !message.is_deleted && !showText && !message.is_pinned;

  if (isCall) {
    const isVideoCall = message.media_type === 'video_call';
    const durationText =
      message.call_duration && message.call_duration > 0
        ? formatAudioTime(message.call_duration)
        : message.call_status === 'missed'
          ? 'Missed'
          : '';
    return (
      <div
        className={`bubble-row bubble-row--center${isSelecting ? ' is-selecting' : ''}${isSelected ? ' is-selected' : ''}`}
        data-message-id={message.id}
        onClick={isSelecting ? onToggleSelect : undefined}
      >
        <div className="call-log-pill">
          {isVideoCall ? <Video size={14} /> : <Phone size={14} />}
          <span>{message.text || (isVideoCall ? 'Video call' : 'Voice call')}</span>
          {durationText && !message.text?.includes('·') && <span>· {durationText}</span>}
          <span className="call-log-pill__time">{clockTime(message.created_at)}</span>
        </div>
      </div>
    );
  }

  const sideMenu =
    !message.is_deleted && !isSelecting ? (
      <div className="bubble-side-actions">
        <div
          className={`bubble-menu-wrap${menuKind === 'emoji' ? ' is-open' : ''}`}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="bubble-menu-trigger"
            aria-label="React with emoji"
            aria-expanded={menuKind === 'emoji'}
            onClick={() => onToggleMenu('emoji')}
          >
            <Smile size={13} />
          </button>
          {menuKind === 'emoji' && (
            <div className="bubble-emoji-popover" role="menu" aria-label="Emoji reactions">
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="bubble-clean__act-btn bubble-clean__act-emoji"
                  onClick={() => {
                    onReact(message, emoji);
                    onCloseMenu();
                  }}
                  title={`React ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>
        <div
          className={`bubble-menu-wrap${menuKind === 'menu' ? ' is-open' : ''}`}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="bubble-menu-trigger"
            aria-label="Message options"
            aria-expanded={menuKind === 'menu'}
            onClick={() => onToggleMenu('menu')}
          >
            <ChevronDown size={13} />
          </button>
          {menuKind === 'menu' && (
            <div className="bubble-menu-popover" role="menu">
              <button
                type="button"
                className="bubble-menu-item"
                onClick={() => {
                  onReply(message);
                  onCloseMenu();
                }}
              >
                <Reply size={13} />
                <span>Reply</span>
              </button>
              {mine && message.text && !message.media_url && (
                <button
                  type="button"
                  className="bubble-menu-item"
                  onClick={() => {
                    onEdit(message);
                    onCloseMenu();
                  }}
                >
                  <Pencil size={13} />
                  <span>Edit</span>
                </button>
              )}
              <button
                type="button"
                className="bubble-menu-item"
                onClick={() => {
                  onPin(message);
                  onCloseMenu();
                }}
              >
                <Pin size={13} />
                <span>{message.is_pinned ? 'Unpin' : 'Pin'}</span>
              </button>
              {message.text && (
                <button
                  type="button"
                  className="bubble-menu-item"
                  onClick={() => {
                    onCopy(message.text!);
                    onCloseMenu();
                  }}
                >
                  <Copy size={13} />
                  <span>Copy</span>
                </button>
              )}
              <div className="bubble-menu-divider" />
              <button
                type="button"
                className="bubble-menu-item is-danger"
                onClick={() => {
                  onDelete(message);
                  onCloseMenu();
                }}
              >
                <Trash2 size={13} />
                <span>Delete</span>
              </button>
            </div>
          )}
        </div>
      </div>
    ) : null;

  return (
    <div
      className={`bubble-row${mine ? ' is-me' : ''}${highlighted ? ' is-highlighted' : ''}${isSelecting ? ' is-selecting' : ''}${isSelected ? ' is-selected' : ''}${isThrowing ? ' is-throwing-hidden' : ''}`}
      data-message-id={message.id}
      onClick={isSelecting && !message.is_deleted ? onToggleSelect : undefined}
    >
      <article className={`bubble-clean${mine ? ' is-me' : ''}`}>
        {!mine && <span className="bubble-clean__indicator" aria-hidden="true" />}
        <div className="bubble-clean__body">
          {conversation.is_team && (mine || message.sender_username) && (
            <span className="bubble-clean__sender">{mine ? '@you' : message.sender_username}</span>
          )}
          {message.is_deleted ? (
            <span className="bubble__deleted">This message was deleted</span>
          ) : (
            <>
              {(message.reply_target_snapshot?.text || message.reply_target_snapshot?.mediaUrl) &&
                (() => {
                  const snap = message.reply_target_snapshot!;
                  const replyMediaType = snap.mediaType ? String(snap.mediaType).toLowerCase() : '';
                  const replyMediaUrl = snap.mediaUrl ? resolveMediaUrl(String(snap.mediaUrl)) : '';
                  const showThumb = Boolean(
                    replyMediaUrl && (replyMediaType === 'image' || replyMediaType === 'video'),
                  );
                  const previewText = formatReplyPreviewText(
                    snap.text ? String(snap.text) : '',
                    replyMediaType,
                    replyMediaUrl,
                  );
                  return (
                    <button
                      type="button"
                      className="bubble-clean__quote"
                      onClick={() => message.reply_to_id && onJumpToMessage(message.reply_to_id)}
                    >
                      <span className="bubble-clean__quote-body">
                        {(replySenderLabel || snap.senderName) && (
                          <strong>{replySenderLabel || String(snap.senderName)}</strong>
                        )}
                        <span>{previewText}</span>
                      </span>
                      {showThumb && (
                        <span className="bubble-clean__quote-thumb" aria-hidden="true">
                          {replyMediaType === 'video' ? (
                            <>
                              <video src={replyMediaUrl} muted preload="metadata" />
                              <span className="bubble-clean__quote-play">▶</span>
                            </>
                          ) : (
                            <img src={replyMediaUrl} alt="" decoding="async" />
                          )}
                        </span>
                      )}
                    </button>
                  );
                })()}
              {parsedEphemeral.maxViews ? (
                <ViewOnceBubble
                  messageId={message.id}
                  conversationId={conversation.id}
                  maxViews={parsedEphemeral.maxViews}
                  serverViewsUsed={message.ephemeral_views_used}
                  cleanText={parsedEphemeral.cleanText}
                  mediaUrl={resolvedMedia || null}
                  mediaType={message.media_type}
                  mine={mine}
                  status={message.status}
                />
              ) : (
                <>
                  {resolvedMedia && (message.media_type === 'image' || message.media_type === 'video') && (
                    <ChatMediaTile
                      src={resolvedMedia}
                      isVideo={message.media_type === 'video'}
                      autoDownload={
                        message.media_type === 'video' ? mediaPolicy.videos : mediaPolicy.photos
                      }
                      className="bubble__media-frame"
                      timestampOverlay={
                        overlayTimestampOnMedia
                          ? {
                              text: `${clockTime(message.created_at)}${message.is_edited && !message.is_deleted ? ' · edited' : ''}`,
                              mine,
                              status: message.status,
                              tickStyle: systemPrefs.chatTickStyle ?? 'classic',
                            }
                          : undefined
                      }
                      onOpen={() => onOpenMedia(message.id)}
                    />
                  )}
                  {resolvedMedia && isAudio && (
                    <VoiceMessagePlayer
                      src={resolvedMedia}
                      audioWaveform={message.audio_waveform}
                      initialDuration={message.audio_duration}
                    />
                  )}
                  {resolvedMedia && isDoc && (
                    <DocumentPreviewCard url={resolvedMedia} fileName={docName} mine={mine} />
                  )}
                  {showText && (
                    <>
                      {firstUrl && <LinkPreviewCard url={firstUrl} mine={mine} />}
                      <div className="bubble-clean__text">
                        <LinkifiedMessageText text={parsedEphemeral.cleanText} />
                      </div>
                    </>
                  )}
                </>
              )}

              {Boolean(message.reactions?.length) && (
                <div className="bubble-clean__reactions">
                  {message.reactions!.map((item) => (
                    <button
                      key={item.reaction}
                      type="button"
                      className={`reaction-pill${item.reacted_by_me ? ' is-reacted' : ''}`}
                      onClick={() => onReact(message, item.reaction)}
                    >
                      <span>{item.reaction}</span>
                      <span>{item.count}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {!overlayTimestampOnMedia && (
            <span className="bubble-clean__meta">
              <span>
                {clockTime(message.created_at)}
                {message.is_edited && !message.is_deleted ? ' · edited' : ''}
              </span>
              {mine && (
                <span
                  className="bubble-clean__status"
                  aria-label={message.status === 'read' ? 'Read' : 'Sent'}
                >
                  <MessageTick
                    status={message.status}
                    tickStyle={systemPrefs.chatTickStyle ?? 'classic'}
                    size={13}
                  />
                </span>
              )}
            </span>
          )}
        </div>
        {mine && <span className="bubble-clean__indicator" aria-hidden="true" />}
      </article>
      {sideMenu}
    </div>
  );
}
