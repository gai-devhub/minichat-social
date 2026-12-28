import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Heart,
  HeartOff,
  Loader2,
  MessageCircle,
  Pause,
  Play,
  Send,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { useToast } from '../common/Toast';
import { VoiceMessagePlayer } from '../chat/VoiceMessagePlayer';
import { CustomVideoPlayer } from '../chat/CustomVideoPlayer';
import { relativeTime } from '../../lib/format';
import { ensureStatusFontsLoaded, resolveStatusFontCss } from '../../hooks/useFonts';
import type { StatusStory } from '../../lib/types';
import { replyToStory } from '../../services/status';
import { isImagePreloaded, markImageLoaded, preloadImage, preloadVideo } from '../../services/mediaPreload';
import { resolveMediaUrl } from '../../services/upload';

export interface StoryUserGroup {
  userId: string;
  userName: string;
  userAvatar?: string | null;
  stories: StatusStory[];
  hasUnviewed: boolean;
}

const STORY_DURATION_MS = 6000;
const QUICK_EMOJIS = ['😀', '😂', '❤️', '🔥', '👏', '🙌', '😍', '🎉', '✨', '👍'];

export function StoryViewerModal({
  open,
  groups,
  initialGroupIndex,
  initialStoryIndex,
  currentUserId,
  onClose,
  onStoryViewed,
  onToggleLike,
  onSendComment,
  onDeleteStory,
}: {
  open: boolean;
  groups: StoryUserGroup[];
  initialGroupIndex: number;
  initialStoryIndex?: number;
  currentUserId?: string;
  onClose: () => void;
  onStoryViewed: (story: StatusStory) => void;
  onToggleLike: (story: StatusStory) => Promise<void>;
  onSendComment: (story: StatusStory, text: string) => Promise<void>;
  onDeleteStory: (story: StatusStory) => Promise<void>;
}) {
  const { notify, notifyError } = useToast();
  const [groupIndex, setGroupIndex] = useState(initialGroupIndex);
  const [storyIndex, setStoryIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [drawer, setDrawer] = useState<'viewers' | 'likes' | 'comments' | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyFocused, setReplyFocused] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);
  const [commentEmojiOpen, setCommentEmojiOpen] = useState(false);
  const [loadedMediaKey, setLoadedMediaKey] = useState<string | null>(null);
  const viewedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (open) {
      ensureStatusFontsLoaded();
      const safeGroup = Math.max(0, Math.min(initialGroupIndex, groups.length - 1));
      setGroupIndex(safeGroup);
      const grp = groups[safeGroup];
      if (typeof initialStoryIndex === 'number' && grp?.stories.length) {
        setStoryIndex(Math.max(0, Math.min(initialStoryIndex, grp.stories.length - 1)));
      } else {
        const firstUnviewed = grp ? grp.stories.findIndex((s) => !s.viewed) : 0;
        setStoryIndex(firstUnviewed >= 0 ? firstUnviewed : 0);
      }
      setProgress(0);
      setPaused(false);
      setDrawer(null);
      setEmojiOpen(false);
      setReplyFocused(false);
      setReplyText('');
    }
  }, [open, initialGroupIndex, initialStoryIndex]);

  const activeGroup = groups[groupIndex];
  const activeStory = activeGroup?.stories[storyIndex];
  const activeImageUrl = activeStory?.image_url ? resolveMediaUrl(activeStory.image_url) : '';
  const activeVideoUrl = activeStory?.video_url ? resolveMediaUrl(activeStory.video_url) : '';
  const hasVisualMedia = Boolean(activeImageUrl || activeVideoUrl);
  const activeMediaKey = activeImageUrl || activeVideoUrl;
  const mediaReady = !hasVisualMedia
    || loadedMediaKey === activeMediaKey
    || (Boolean(activeImageUrl) && isImagePreloaded(activeImageUrl));

  useEffect(() => {
    if (!open || !groups.length) return;
    const queue: StatusStory[] = [];
    const currentGroup = groups[groupIndex];
    if (currentGroup) {
      if (currentGroup.stories[storyIndex + 1]) queue.push(currentGroup.stories[storyIndex + 1]);
      if (currentGroup.stories[storyIndex + 2]) queue.push(currentGroup.stories[storyIndex + 2]);
      if (currentGroup.stories[storyIndex - 1]) queue.push(currentGroup.stories[storyIndex - 1]);
    }
    const nextGroup = groups[groupIndex + 1];
    if (nextGroup?.stories[0]) queue.push(nextGroup.stories[0]);
    const prevGroup = groups[groupIndex - 1];
    if (prevGroup?.stories.length) queue.push(prevGroup.stories[prevGroup.stories.length - 1]);

    for (const story of queue) {
      if (story.image_url) void preloadImage(story.image_url);
      if (story.video_url) preloadVideo(story.video_url);
      if (story.user_avatar) void preloadImage(story.user_avatar);
    }
  }, [open, groups, groupIndex, storyIndex]);

  const isStoryMine = (story?: StatusStory) => Boolean(
    story && (
      !story.user_id ||
      story.user_id.toLowerCase() === 'you' ||
      story.user_name === 'You' ||
      (currentUserId && story.user_id.toLowerCase() === String(currentUserId).toLowerCase())
    ),
  );

  useEffect(() => {
    if (!open || !activeStory) return;
    if (!activeStory.viewed && !isStoryMine(activeStory) && !viewedIdsRef.current.has(activeStory.id)) {
      viewedIdsRef.current.add(activeStory.id);
      onStoryViewed(activeStory);
    }
  }, [open, activeStory?.id]);

  const goNext = () => {
    if (!activeGroup) return;
    if (storyIndex < activeGroup.stories.length - 1) {
      setStoryIndex((i) => i + 1);
      setProgress(0);
      setDrawer(null);
    } else if (groupIndex < groups.length - 1) {
      setGroupIndex((g) => g + 1);
      setStoryIndex(0);
      setProgress(0);
      setDrawer(null);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (storyIndex > 0) {
      setStoryIndex((i) => i - 1);
      setProgress(0);
      setDrawer(null);
    } else if (groupIndex > 0) {
      const prevGroup = groups[groupIndex - 1];
      setGroupIndex((g) => g - 1);
      setStoryIndex(Math.max(0, prevGroup.stories.length - 1));
      setProgress(0);
      setDrawer(null);
    }
  };

  const isPlaybackPaused =
    paused ||
    drawer === 'comments' ||
    emojiOpen ||
    commentEmojiOpen ||
    replyFocused ||
    replyText.trim().length > 0 ||
    sendingReply;

  useEffect(() => {
    if (!open || !activeStory || isPlaybackPaused || !mediaReady) return;
    if (activeStory.video_url || activeStory.audio_url) return;

    const tick = 50;
    const step = (tick / STORY_DURATION_MS) * 100;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev + step >= 100) {
          goNext();
          return 0;
        }
        return prev + step;
      });
    }, tick);
    return () => window.clearInterval(timer);
  }, [open, activeStory?.id, isPlaybackPaused, mediaReady, groupIndex, storyIndex]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (drawer) setDrawer(null);
        else onClose();
        return;
      }
      const target = e.target as HTMLElement | null;
      const isTypingTarget = Boolean(
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable),
      );
      if (isTypingTarget || drawer) return;
      if (e.key === 'ArrowRight') {
        goNext();
      } else if (e.key === 'ArrowLeft') {
        goPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, drawer, groupIndex, storyIndex]);

  if (!open || !activeGroup || !activeStory) return null;

  const isMine = isStoryMine(activeStory);

  const submitReply = async (e: FormEvent) => {
    e.preventDefault();
    const body = replyText.trim();
    if (!body || sendingReply || isMine) return;
    setSendingReply(true);
    try {
      await replyToStory(activeStory, body);
      setReplyText('');
      setEmojiOpen(false);
      notify(`Reply sent to ${activeStory.user_name}`);
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not send reply');
    } finally {
      setSendingReply(false);
    }
  };

  const submitComment = async (e: FormEvent) => {
    e.preventDefault();
    const body = commentText.trim();
    if (!body || sendingComment) return;
    setSendingComment(true);
    try {
      await onSendComment(activeStory, body);
      setCommentText('');
      setCommentEmojiOpen(false);
    } finally {
      setSendingComment(false);
    }
  };

  return (
    <div
      className="story-viewer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${activeGroup.userName} status`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {(groups.length > 1 || activeGroup.stories.length > 1) && (
        <button
          type="button"
          className="story-viewer__nav story-viewer__nav--prev"
          onClick={goPrev}
          disabled={groupIndex === 0 && storyIndex === 0}
          aria-label="Previous story"
        >
          <ChevronLeft size={22} />
        </button>
      )}

      <div
        className="story-viewer__card"
        style={{ backgroundColor: hasVisualMedia ? '#0a0f14' : (activeStory.bg_color || '#182830') }}
      >
        {activeImageUrl && (
          <img
            src={activeImageUrl}
            alt=""
            aria-hidden="true"
            className={`media-modal__ambient-bg${mediaReady ? ' is-loaded' : ' is-loading'}`}
          />
        )}
        {!activeImageUrl && activeVideoUrl && (
          <video
            src={`${activeVideoUrl}#t=0.1`}
            muted
            preload="auto"
            playsInline
            aria-hidden="true"
            className={`media-modal__ambient-bg${mediaReady ? ' is-loaded' : ' is-loading'}`}
          />
        )}
        <header className="story-viewer__head">
          <div className="story-viewer__user">
            <Avatar name={activeGroup.userName} src={activeGroup.userAvatar} size="sm" />
            <div>
              <strong>{isMine ? 'Me' : activeGroup.userName}</strong>
              <span>{activeStory.time_ago || relativeTime(activeStory.created_at)}</span>
            </div>
          </div>
          <div className="story-viewer__head-actions">
            <button
              type="button"
              className="story-viewer__icon-btn"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? 'Resume' : 'Pause'}
              title={paused ? 'Resume' : 'Pause'}
            >
              {paused ? <Play size={15} /> : <Pause size={15} />}
            </button>
            {isMine && (
              <button
                type="button"
                className="story-viewer__icon-btn is-danger"
                onClick={() => void onDeleteStory(activeStory)}
                aria-label="Delete status"
                title="Delete status"
              >
                <Trash2 size={15} />
              </button>
            )}
            <button type="button" className="story-viewer__icon-btn" onClick={onClose} aria-label="Close">
              <X size={17} />
            </button>
          </div>
        </header>

        <div className="story-viewer__stage">
          <button type="button" className="story-viewer__tap story-viewer__tap--left" onClick={goPrev} aria-label="Previous" />
          <button type="button" className="story-viewer__tap story-viewer__tap--right" onClick={goNext} aria-label="Next" />

          {activeImageUrl && (
            <img
              key={activeImageUrl}
              src={activeImageUrl}
              alt="Status"
              decoding="async"
              className={`story-viewer__media${mediaReady ? ' is-loaded' : ' is-loading'}`}
              onLoad={() => {
                markImageLoaded(activeImageUrl);
                setLoadedMediaKey(activeImageUrl);
              }}
              onError={() => setLoadedMediaKey(activeImageUrl)}
            />
          )}
          {activeVideoUrl && (
            <CustomVideoPlayer
              key={activeVideoUrl}
              src={activeVideoUrl}
              className="story-viewer__media"
              autoPlay
              showProgress={false}
              preload="auto"
              paused={isPlaybackPaused}
              onReady={() => setLoadedMediaKey(activeVideoUrl)}
              onProgress={setProgress}
              onEnded={goNext}
            />
          )}
          {activeStory.audio_url && (
            <div className="story-viewer__audio-wrap">
              <VoiceMessagePlayer src={resolveMediaUrl(activeStory.audio_url)} />
            </div>
          )}
          {activeStory.text && !activeStory.image_url && !activeStory.video_url && !activeStory.audio_url && (
            <p
              className="story-viewer__text"
              style={{ fontFamily: resolveStatusFontCss(activeStory.font_family) }}
            >
              {activeStory.text}
            </p>
          )}
        </div>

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
              <button type="button" className="story-viewer__stat-btn" onClick={() => setDrawer(drawer === 'viewers' ? null : 'viewers')}>
                <Eye size={15} />
                <span>{activeStory.views_count} views</span>
              </button>
            )}

            <button
              type="button"
              className={`story-viewer__stat-btn${(isMine ? activeStory.likes_count > 0 : activeStory.is_liked) ? ' is-liked' : ''}`}
              onClick={() => {
                if (isMine) {
                  setDrawer(drawer === 'likes' ? null : 'likes');
                } else {
                  void onToggleLike(activeStory);
                }
              }}
            >
              <Heart
                size={15}
                fill={(isMine ? activeStory.likes_count > 0 : activeStory.is_liked) ? 'currentColor' : 'none'}
              />
              <span>{activeStory.likes_count}</span>
            </button>

            <button type="button" className="story-viewer__stat-btn" onClick={() => setDrawer(drawer === 'comments' ? null : 'comments')}>
              <MessageCircle size={15} />
              <span>{activeStory.comments.length}</span>
            </button>

            <div
              className="story-viewer__ring"
              aria-label={`Status ${storyIndex + 1} of ${activeGroup.stories.length}`}
            >
              <svg viewBox="0 0 38 38" className="story-viewer__ring-svg" aria-hidden="true">
                {(() => {
                  const count = activeGroup.stories.length;
                  const radius = 16;
                  const circumference = 2 * Math.PI * radius;
                  const gapLength = count > 1 ? 4.5 : 0;
                  const segmentLength = Math.max(2, (circumference - count * gapLength) / count);
                  const gapDeg = (gapLength / circumference) * 360;

                  return activeGroup.stories.map((story, idx) => {
                    const startAngle = -90 + (idx * 360) / count + gapDeg / 2;
                    const fillRatio =
                      idx < storyIndex ? 1 : idx === storyIndex ? Math.min(1, Math.max(0, progress / 100)) : 0;
                    const fillLength = segmentLength * fillRatio;

                    return (
                      <g key={story.id} transform={`rotate(${startAngle} 19 19)`}>
                        <circle
                          cx="19"
                          cy="19"
                          r={radius}
                          fill="none"
                          stroke="rgba(255, 255, 255, 0.28)"
                          strokeWidth="2.6"
                          strokeLinecap="round"
                          strokeDasharray={`${segmentLength} ${circumference}`}
                        />
                        {fillLength > 0 && (
                          <circle
                            cx="19"
                            cy="19"
                            r={radius}
                            fill="none"
                            stroke="#ffffff"
                            strokeWidth="2.6"
                            strokeLinecap="round"
                            strokeDasharray={`${fillLength} ${circumference}`}
                          />
                        )}
                      </g>
                    );
                  });
                })()}
              </svg>
              <span className="story-viewer__ring-label">
                {activeGroup.stories.length > 1 ? `${storyIndex + 1}/${activeGroup.stories.length}` : '1'}
              </span>
            </div>
          </div>

          {!isMine && activeStory.allow_comments && (
            <form className="story-viewer__reply" onSubmit={(e) => void submitReply(e)}>
              <div className="story-viewer__reply-box">
                <input
                  type="text"
                  className="story-viewer__reply-input"
                  placeholder="Write a reply..."
                  value={replyText}
                  onFocus={() => setReplyFocused(true)}
                  onBlur={() => setReplyFocused(false)}
                  onChange={(e) => setReplyText(e.target.value)}
                />
                <div className="composer__emoji-wrap">
                  {emojiOpen && (
                    <div className="composer__emoji-popover" role="dialog" aria-label="Emoji picker">
                      {QUICK_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          className="composer__emoji-option"
                          onClick={() => {
                            setReplyText((prev) => `${prev}${emoji}`);
                            setEmojiOpen(false);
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
                    onClick={() => setEmojiOpen((o) => !o)}
                    aria-label="Emoji"
                  >
                    <Smile size={17} />
                  </button>
                </div>
              </div>
              <button type="submit" className={`story-viewer__send${sendingReply ? ' is-loading' : ''}`} disabled={!replyText.trim() || sendingReply} aria-label="Send reply">
                {sendingReply ? <Loader2 size={16} className="btn-spin" /> : <Send size={16} />}
              </button>
            </form>
          )}
        </footer>

        {drawer && (
          <div
            className="profile-drawer-backdrop notifications-drawer-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={drawer}
            onClick={(event) => {
              if (event.target === event.currentTarget) setDrawer(null);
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
                  <form className="story-viewer__reply" onSubmit={(e) => void submitComment(e)}>
                    <div className="story-viewer__reply-box">
                      <input
                        type="text"
                        className="story-viewer__reply-input"
                        placeholder="Add a comment..."
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                      />
                      <div className="composer__emoji-wrap">
                        {commentEmojiOpen && (
                          <div className="composer__emoji-popover" role="dialog" aria-label="Emoji picker">
                            {QUICK_EMOJIS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                className="composer__emoji-option"
                                onClick={() => {
                                  setCommentText((prev) => `${prev}${emoji}`);
                                  setCommentEmojiOpen(false);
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
                          onClick={() => setCommentEmojiOpen((o) => !o)}
                          aria-label="Emoji"
                        >
                          <Smile size={17} />
                        </button>
                      </div>
                    </div>
                    <button type="submit" className={`story-viewer__send${sendingComment ? ' is-loading' : ''}`} disabled={!commentText.trim() || sendingComment} aria-label="Send comment">
                      {sendingComment ? <Loader2 size={16} className="btn-spin" /> : <Send size={16} />}
                    </button>
                  </form>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>

      {(groups.length > 1 || activeGroup.stories.length > 1) && (
        <button
          type="button"
          className="story-viewer__nav story-viewer__nav--next"
          onClick={goNext}
          aria-label="Next story"
        >
          <ChevronRight size={22} />
        </button>
      )}
    </div>
  );
}
