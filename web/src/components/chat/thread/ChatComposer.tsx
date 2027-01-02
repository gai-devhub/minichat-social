import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Loader2, Lock, Mic, Paperclip, Send, Smile, X } from 'lucide-react';
import { Avatar } from '../../common/Avatar';
import { ExpandingMessageInput } from '../../common/ExpandingMessageInput';
import { formatAudioTime } from '../VoiceMessagePlayer';
import type { EphemeralViewLimit } from '../../../lib/chatEnhancements';
import { truncate } from '../../../lib/format';
import type { Conversation, Message } from '../../../lib/types';
import { QUICK_EMOJIS, formatReplyHandle, formatReplyPreviewText } from './replyUtils';

export interface ChatComposerProps {
  conversation: Conversation;
  currentUser: { full_name?: string | null; avatar_url?: string | null } | null | undefined;
  draft: string;
  sending: boolean;
  threadLoading: boolean;
  recording: boolean;
  recordingSeconds: number;
  liveWaveform: number[];
  viewLimit: EphemeralViewLimit | null;
  replyingTo: Message | null;
  editingMessage: Message | null;
  sendWithEnter: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onDraftChange: (value: string) => void;
  onInsertEmoji: (emoji: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onStageFiles: (files: FileList | null) => void;
  onCycleViewLimit: () => void;
  onCancelContext: () => void;
  onStartRecording: () => void;
  onStopAndSendRecording: () => void;
  onCancelRecording: () => void;
}

export function ChatComposer({
  conversation,
  currentUser,
  draft,
  sending,
  threadLoading,
  recording,
  recordingSeconds,
  liveWaveform,
  viewLimit,
  replyingTo,
  editingMessage,
  sendWithEnter,
  inputRef,
  onDraftChange,
  onInsertEmoji,
  onSubmit,
  onStageFiles,
  onCycleViewLimit,
  onCancelContext,
  onStartRecording,
  onStopAndSendRecording,
  onCancelRecording,
}: ChatComposerProps) {
  const [emojiOpen, setEmojiOpen] = useState(false);
  const emojiWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!emojiOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (emojiWrapRef.current && !emojiWrapRef.current.contains(event.target as Node)) {
        setEmojiOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setEmojiOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [emojiOpen]);

  if (conversation.is_blocked) {
    return (
      <div className="composer">
        <div className="composer__box">This conversation is blocked.</div>
      </div>
    );
  }

  const normalizedHandle = (conversation.username || conversation.handle || '').replace(/^@/, '').toLowerCase();
  const isOfficialMiniChatDm =
    !conversation.is_team &&
    conversation.conversation_type !== 'channel' &&
    (conversation.members_can_message === false || normalizedHandle === 'minichat');
  const isReadOnlyForUser =
    isOfficialMiniChatDm ||
    (conversation.members_can_message === false &&
      conversation.my_role !== 'owner' &&
      conversation.my_role !== 'admin');

  if (isReadOnlyForUser) {
    const notice = isOfficialMiniChatDm
      ? 'Only MiniChat can send messages in this conversation.'
      : conversation.conversation_type === 'channel'
        ? 'Only channel admins can post in this channel.'
        : 'Only group admins can send messages in this group.';
    return (
      <div className="composer">
        <div
          className="composer__box"
          style={{
            justifyContent: 'center',
            gap: '8px',
            opacity: 0.8,
            userSelect: 'none',
            cursor: 'default',
          }}
        >
          <Lock size={14} />
          <span>{notice}</span>
        </div>
      </div>
    );
  }

  const contextMessage = editingMessage ?? replyingTo;

  return (
    <form className="composer" onSubmit={onSubmit}>
      {(replyingTo || editingMessage) && (
        <div className="composer__context-bar">
          {replyingTo && (
            <Avatar
              name={
                (replyingTo.is_me ?? replyingTo.sender === 'me')
                  ? currentUser?.full_name || 'You'
                  : conversation.name
              }
              src={
                (replyingTo.is_me ?? replyingTo.sender === 'me')
                  ? currentUser?.avatar_url
                  : conversation.avatar_url
              }
              size="sm"
            />
          )}
          <div className="composer__context-info">
            <strong>
              {editingMessage
                ? 'Editing message'
                : `Replying to ${
                    (replyingTo?.is_me ?? replyingTo?.sender === 'me')
                      ? 'You'
                      : conversation.is_team
                        ? formatReplyHandle(replyingTo?.sender_username) || conversation.name
                        : formatReplyHandle(conversation.username) || conversation.name
                  }`}
            </strong>
            <span>
              {truncate(
                formatReplyPreviewText(
                  contextMessage?.text,
                  contextMessage?.media_type,
                  contextMessage?.media_url,
                ),
                80,
              )}
            </span>
          </div>
          <button
            type="button"
            className="composer__context-close"
            onClick={onCancelContext}
            aria-label="Cancel"
          >
            <X size={15} />
          </button>
        </div>
      )}
      <div className="composer__row">
        <label className="composer__action" title="Attach file" aria-label="Attach file">
          <Paperclip size={18} />
          <input
            type="file"
            multiple
            hidden
            disabled={sending || recording || threadLoading}
            onChange={(event) => {
              onStageFiles(event.target.files);
              event.currentTarget.value = '';
            }}
          />
        </label>
        <button
          type="button"
          className={`composer__action composer__view-limit${viewLimit ? ' is-active' : ''}`}
          title={
            viewLimit === 1
              ? 'View Once (1×) active — click for View Twice (2×)'
              : viewLimit === 2
                ? 'View Twice (2×) active — click to turn off'
                : 'Enable View Once (1×) or View Twice (2×)'
          }
          aria-label="Toggle View Once or View Twice"
          onClick={onCycleViewLimit}
        >
          <span className="view-limit-badge">{viewLimit ? `${viewLimit}×` : '1×'}</span>
        </button>
        <div className="composer__box">
          {recording ? (
            <div
              className="composer__recording"
              aria-label={`Recording audio, ${formatAudioTime(recordingSeconds)}`}
            >
              <span className="composer__rec-dot" />
              <span className="composer__rec-time">{formatAudioTime(recordingSeconds)}</span>
              <div className="composer__rec-waveform" aria-hidden="true">
                {liveWaveform.map((level, index) => (
                  <span
                    key={index}
                    className="composer__rec-bar"
                    style={{ height: `${3 + level * 23}px` }}
                  />
                ))}
              </div>
              <span className="composer__rec-label">REC</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onCancelRecording}>
                Cancel
              </button>
            </div>
          ) : (
            <ExpandingMessageInput
              ref={inputRef}
              value={draft}
              sendWithEnter={sendWithEnter}
              onChange={onDraftChange}
              rightAccessory={
                <div className="composer__emoji-wrap" ref={emojiWrapRef}>
                  {emojiOpen && (
                    <div
                      className="composer__emoji-popover"
                      role="dialog"
                      aria-label="Emoji picker"
                    >
                      {QUICK_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          className="composer__emoji-option"
                          onClick={() => onInsertEmoji(emoji)}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    className={`composer__emoji-btn${emojiOpen ? ' is-active' : ''}`}
                    onClick={() => setEmojiOpen((open) => !open)}
                    aria-label="Insert emoji"
                    title="Insert emoji"
                  >
                    <Smile size={19} />
                  </button>
                </div>
              }
            />
          )}
        </div>
        {recording ? (
          <button
            className="composer__send is-recording"
            type="button"
            onClick={onStopAndSendRecording}
            aria-label="Send voice message"
            title="Send voice message"
          >
            <Send size={17} />
          </button>
        ) : draft.trim() ? (
          <button
            className={`composer__send${sending ? ' is-loading' : ''}`}
            type="submit"
            disabled={sending || threadLoading}
            aria-label="Send message"
          >
            {sending ? <Loader2 size={17} className="btn-spin" /> : <Send size={17} />}
          </button>
        ) : (
          <button
            className="composer__send composer__mic"
            type="button"
            disabled={sending || threadLoading}
            onClick={onStartRecording}
            aria-label="Record voice message"
            title="Record voice message"
          >
            <Mic size={18} />
          </button>
        )}
      </div>
    </form>
  );
}
