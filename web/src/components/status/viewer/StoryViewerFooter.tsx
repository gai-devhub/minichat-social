import type { FormEvent } from 'react';
import { Eye, Heart, Loader2, MessageCircle, Send, Smile } from 'lucide-react';
import { resolveStatusFontCss } from '../../../hooks/useFonts';
import type { StatusStory } from '../../../lib/types';
import { QUICK_EMOJIS, type StoryDrawerMode } from './constants';
import { StoryProgressRing } from './StoryProgressRing';

export function StoryViewerFooter({
  activeStory,
  stories,
  storyIndex,
  progress,
  isMine,
  replyText,
  sendingReply,
  emojiOpen,
  onToggleDrawer,
  onToggleLike,
  onReplyTextChange,
  onReplyFocusChange,
  onToggleEmoji,
  onPickEmoji,
  onSubmitReply,
}: {
  activeStory: StatusStory;
  stories: StatusStory[];
  storyIndex: number;
  progress: number;
  isMine: boolean;
  replyText: string;
  sendingReply: boolean;
  emojiOpen: boolean;
  onToggleDrawer: (target: Exclude<StoryDrawerMode, null>) => void;
  onToggleLike: () => void;
  onReplyTextChange: (value: string) => void;
  onReplyFocusChange: (focused: boolean) => void;
  onToggleEmoji: () => void;
  onPickEmoji: (emoji: string) => void;
  onSubmitReply: (e: FormEvent) => Promise<void>;
}) {
  return (
    <footer className="story-viewer__foot">
      {activeStory.text && (activeStory.image_url || activeStory.video_url || activeStory.audio_url) && (
        <p
          className="story-viewer__caption"
          style={{ fontFamily: resolveStatusFontCss(activeStory.font_family) }}
        >
          {activeStory.text}
        </p>
      )}
      <div className="story-viewer__stats">
        {isMine && (
          <button
            type="button"
            className="story-viewer__stat-btn"
            onClick={() => onToggleDrawer('viewers')}
          >
            <Eye size={15} />
            <span>{activeStory.views_count} views</span>
          </button>
        )}

        <button
          type="button"
          className={`story-viewer__stat-btn${(isMine ? activeStory.likes_count > 0 : activeStory.is_liked) ? ' is-liked' : ''}`}
          onClick={() => {
            if (isMine) {
              onToggleDrawer('likes');
            } else {
              onToggleLike();
            }
          }}
        >
          <Heart
            size={15}
            fill={(isMine ? activeStory.likes_count > 0 : activeStory.is_liked) ? 'currentColor' : 'none'}
          />
          <span>{activeStory.likes_count}</span>
        </button>

        <button
          type="button"
          className="story-viewer__stat-btn"
          onClick={() => onToggleDrawer('comments')}
        >
          <MessageCircle size={15} />
          <span>{activeStory.comments.length}</span>
        </button>

        <StoryProgressRing stories={stories} storyIndex={storyIndex} progress={progress} />
      </div>

      {!isMine && activeStory.allow_comments && (
        <form className="story-viewer__reply" onSubmit={(e) => void onSubmitReply(e)}>
          <div className="story-viewer__reply-box">
            <input
              type="text"
              className="story-viewer__reply-input"
              placeholder="Write a reply..."
              value={replyText}
              onFocus={() => onReplyFocusChange(true)}
              onBlur={() => onReplyFocusChange(false)}
              onChange={(e) => onReplyTextChange(e.target.value)}
            />
            <div className="composer__emoji-wrap">
              {emojiOpen && (
                <div className="composer__emoji-popover" role="dialog" aria-label="Emoji picker">
                  {QUICK_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      className="composer__emoji-option"
                      onClick={() => onPickEmoji(emoji)}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                className="media-modal__caption-emoji"
                onClick={onToggleEmoji}
                aria-label="Emoji"
              >
                <Smile size={17} />
              </button>
            </div>
          </div>
          <button
            type="submit"
            className={`story-viewer__send${sendingReply ? ' is-loading' : ''}`}
            disabled={!replyText.trim() || sendingReply}
            aria-label="Send reply"
          >
            {sendingReply ? <Loader2 size={16} className="btn-spin" /> : <Send size={16} />}
          </button>
        </form>
      )}
    </footer>
  );
}
