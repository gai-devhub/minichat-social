import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useToast } from '../common/Toast';
import { ensureStatusFontsLoaded } from '../../hooks/useFonts';
import type { StatusStory } from '../../lib/types';
import { replyToStory } from '../../services/status';
import { isImagePreloaded, preloadImage, preloadVideo } from '../../services/mediaPreload';
import { resolveMediaUrl } from '../../services/upload';
import { STORY_DURATION_MS, type StoryDrawerMode, type StoryUserGroup } from './viewer/constants';
import { StoryViewerHeader } from './viewer/StoryViewerHeader';
import { StoryAmbientBackground, StoryMediaCanvas } from './viewer/StoryMediaCanvas';
import { StoryViewerFooter } from './viewer/StoryViewerFooter';
import { StoryActivityDrawer } from './viewer/StoryActivityDrawer';

export type { StoryUserGroup };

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
  const [drawer, setDrawer] = useState<StoryDrawerMode>(null);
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
        <StoryAmbientBackground
          activeImageUrl={activeImageUrl}
          activeVideoUrl={activeVideoUrl}
          mediaReady={mediaReady}
        />

        <StoryViewerHeader
          activeGroup={activeGroup}
          activeStory={activeStory}
          isMine={isMine}
          paused={paused}
          onTogglePause={() => setPaused((p) => !p)}
          onDeleteStory={() => void onDeleteStory(activeStory)}
          onClose={onClose}
        />

        <StoryMediaCanvas
          activeStory={activeStory}
          activeImageUrl={activeImageUrl}
          activeVideoUrl={activeVideoUrl}
          mediaReady={mediaReady}
          isPlaybackPaused={isPlaybackPaused}
          onPrev={goPrev}
          onNext={goNext}
          onMediaLoaded={setLoadedMediaKey}
          onProgress={setProgress}
        />

        <StoryViewerFooter
          activeStory={activeStory}
          stories={activeGroup.stories}
          storyIndex={storyIndex}
          progress={progress}
          isMine={isMine}
          replyText={replyText}
          sendingReply={sendingReply}
          emojiOpen={emojiOpen}
          onToggleDrawer={(target) => setDrawer(drawer === target ? null : target)}
          onToggleLike={() => void onToggleLike(activeStory)}
          onReplyTextChange={setReplyText}
          onReplyFocusChange={setReplyFocused}
          onToggleEmoji={() => setEmojiOpen((o) => !o)}
          onPickEmoji={(emoji) => {
            setReplyText((prev) => `${prev}${emoji}`);
            setEmojiOpen(false);
          }}
          onSubmitReply={submitReply}
        />

        {drawer && (
          <StoryActivityDrawer
            drawer={drawer}
            activeStory={activeStory}
            commentText={commentText}
            sendingComment={sendingComment}
            commentEmojiOpen={commentEmojiOpen}
            onClose={() => setDrawer(null)}
            onCommentTextChange={setCommentText}
            onToggleCommentEmoji={() => setCommentEmojiOpen((o) => !o)}
            onPickCommentEmoji={(emoji) => {
              setCommentText((prev) => `${prev}${emoji}`);
              setCommentEmojiOpen(false);
            }}
            onSubmitComment={submitComment}
          />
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
