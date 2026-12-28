import type { FormEvent } from 'react';
import { CheckCheck, Eye, EyeOff, Heart, HeartOff, Loader2, MessageCircle, Send, Smile } from 'lucide-react';
import { Avatar } from '../../common/Avatar';
import type { StatusStory } from '../../../lib/types';
import { QUICK_EMOJIS, type StoryDrawerMode } from './constants';

export function StoryActivityDrawer({
  drawer,
  activeStory,
  commentText,
  sendingComment,
  commentEmojiOpen,
  onClose,
  onCommentTextChange,
  onToggleCommentEmoji,
  onPickCommentEmoji,
  onSubmitComment,
}: {
  drawer: Exclude<StoryDrawerMode, null>;
  activeStory: StatusStory;
  commentText: string;
  sendingComment: boolean;
  commentEmojiOpen: boolean;
  onClose: () => void;
  onCommentTextChange: (value: string) => void;
  onToggleCommentEmoji: () => void;
  onPickCommentEmoji: (emoji: string) => void;
  onSubmitComment: (e: FormEvent) => Promise<void>;
}) {
  return (
    <div
      className="profile-drawer-backdrop notifications-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={drawer}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="profile-drawer notifications-drawer">
        <div className="notifications-drawer__header">
          <div className="story-viewer__drawer-title">
            {drawer === 'likes' && (
              <span className="story-viewer__drawer-badge is-likes">
                <Heart size={14} fill="currentColor" />
              </span>
            )}
            {drawer === 'viewers' && (
              <span className="story-viewer__drawer-badge is-views">
                <Eye size={14} />
              </span>
            )}
            <div>
              <h2>
                {drawer === 'viewers'
                  ? `Viewed by (${activeStory.viewers.length})`
                  : drawer === 'likes'
                    ? `Liked by (${activeStory.likers.length})`
                    : `Comments (${activeStory.comments.length})`}
              </h2>
              {drawer === 'likes' && (
                <span className="story-viewer__drawer-sub">
                  Only you can see reactions on your status updates.
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="notifications-drawer__body story-drawer__body">
          <div className="story-viewer__drawer-list">
            {drawer === 'viewers' && (
              activeStory.viewers.length ? activeStory.viewers.map((v) => (
                <div key={v.id} className="story-viewer__drawer-row">
                  <Avatar name={v.name} src={v.avatar} size="xs" />
                  <div className="story-viewer__drawer-info">
                    <strong>{v.name}</strong>
                    <span>{v.time}</span>
                  </div>
                  <span className="story-viewer__drawer-check" aria-hidden="true">
                    <CheckCheck size={14} />
                  </span>
                </div>
              )) : (
                <div className="story-viewer__drawer-empty-state">
                  <EyeOff size={28} />
                  <p>No views yet on this status.</p>
                </div>
              )
            )}
            {drawer === 'likes' && (
              activeStory.likers.length ? activeStory.likers.map((l) => (
                <div key={l.id} className="story-viewer__drawer-row">
                  <Avatar name={l.name} src={l.avatar} size="xs" />
                  <div className="story-viewer__drawer-info">
                    <strong>{l.name}</strong>
                    <span>{l.time}</span>
                  </div>
                </div>
              )) : (
                <div className="story-viewer__drawer-empty-state">
                  <HeartOff size={28} />
                  <p>No likes yet on this status.</p>
                </div>
              )
            )}
            {drawer === 'comments' && (
              activeStory.comments.length ? activeStory.comments.map((c) => (
                <div key={c.id} className="story-viewer__drawer-row">
                  <Avatar name={c.author} src={c.avatar} size="xs" />
                  <div className="story-viewer__drawer-info">
                    <strong>{c.author}</strong>
                    <span>{c.text}</span>
                  </div>
                </div>
              )) : (
                <div className="story-viewer__drawer-empty-state">
                  <MessageCircle size={28} />
                  <p>No comments yet. Be the first to comment!</p>
                </div>
              )
            )}
          </div>

          {drawer === 'comments' && activeStory.allow_comments && (
            <form className="story-viewer__reply" onSubmit={(e) => void onSubmitComment(e)}>
              <div className="story-viewer__reply-box">
                <input
                  type="text"
                  className="story-viewer__reply-input"
                  placeholder="Add a comment..."
                  value={commentText}
                  onChange={(e) => onCommentTextChange(e.target.value)}
                />
                <div className="composer__emoji-wrap">
                  {commentEmojiOpen && (
                    <div className="composer__emoji-popover" role="dialog" aria-label="Emoji picker">
                      {QUICK_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          className="composer__emoji-option"
                          onClick={() => onPickCommentEmoji(emoji)}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    className="media-modal__caption-emoji"
                    onClick={onToggleCommentEmoji}
                    aria-label="Emoji"
                  >
                    <Smile size={17} />
                  </button>
                </div>
              </div>
              <button
                type="submit"
                className={`story-viewer__send${sendingComment ? ' is-loading' : ''}`}
                disabled={!commentText.trim() || sendingComment}
                aria-label="Send comment"
              >
                {sendingComment ? <Loader2 size={16} className="btn-spin" /> : <Send size={16} />}
              </button>
            </form>
          )}
        </div>
      </aside>
    </div>
  );
}
