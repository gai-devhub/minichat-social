import { useEffect, useMemo, useState } from 'react';
import { Camera, ChevronRight, Mic, Plus, Type } from 'lucide-react';

import { Avatar } from '../components/common/Avatar';
import { CurvedCardBackground } from '../components/common/CurvedCardBackground';
import { EmptyState, LoadingBlock } from '../components/common/EmptyState';
import { useToast } from '../components/common/Toast';
import { CreateStatusModal } from '../components/status/CreateStatusModal';
import { StoryViewerModal, type StoryUserGroup } from '../components/status/StoryViewerModal';
import { useAsyncData } from '../hooks/useAsyncData';
import { ensureStatusFontsLoaded, resolveStatusFontCss } from '../hooks/useFonts';
import { useAuth } from '../lib/context';
import { relativeTime } from '../lib/format';
import { navigate } from '../lib/router';
import type { StatusStory } from '../lib/types';
import { commentOnStory, deleteStory, fetchStories, markStoryViewed, toggleStoryLike } from '../services/status';
import { preloadStoryMedia } from '../services/mediaPreload';
import { resolveMediaUrl } from '../services/upload';

export default function StoryPage() {
  const { user } = useAuth();
  const { notify, notifyError } = useToast();
  const stories = useAsyncData(fetchStories);

  useEffect(() => {
    ensureStatusFontsLoaded();
  }, []);

  useEffect(() => {
    if (stories.data?.length) {
      preloadStoryMedia(stories.data);
    }
  }, [stories.data]);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerMode, setComposerMode] = useState<'text' | 'media' | 'audio'>('text');
  const [showComposerMenu, setShowComposerMenu] = useState(false);
  const [viewerGroupIndex, setViewerGroupIndex] = useState<number | null>(null);

  const updateStory = (next: StatusStory) => {
    stories.setData((stories.data ?? []).map((story) => (story.id === next.id ? next : story)));
  };

  const isCurrentUserStory = (story: StatusStory) =>
    !story.user_id ||
    story.user_id.toLowerCase() === 'you' ||
    story.user_name === 'You' ||
    Boolean(user?.id && story.user_id.toLowerCase() === String(user.id).toLowerCase());

  const groups = useMemo<StoryUserGroup[]>(() => {
    const items = stories.data ?? [];
    const byUser = new Map<string, StoryUserGroup>();
    for (const story of items) {
      const mine = isCurrentUserStory(story);
      const key = mine ? '__me__' : story.user_id;
      const existing = byUser.get(key);
      if (!existing) {
        byUser.set(key, {
          userId: key,
          userName: mine ? (user?.full_name || user?.username || 'You') : story.user_name,
          userAvatar: mine ? (user?.avatar_url || story.user_avatar) : story.user_avatar,
          stories: [story],
          hasUnviewed: !story.viewed,
        });
      } else {
        existing.stories.push(story);
        if (!story.viewed) existing.hasUnviewed = true;
      }
    }
    const all = [...byUser.values()];
    const mine = all.filter((g) => g.userId === '__me__');
    const others = all.filter((g) => g.userId !== '__me__');
    return [...mine, ...others];
  }, [stories.data, user?.id, user?.full_name, user?.username, user?.avatar_url]);

  const mineGroup = useMemo(
    () => groups.find((g) => g.userId === '__me__'),
    [groups],
  );
  const otherGroups = useMemo(
    () => groups.filter((g) => g.userId !== '__me__'),
    [groups],
  );
  const latestMine = mineGroup?.stories[mineGroup.stories.length - 1];

  const openComposer = (mode: 'text' | 'media' | 'audio') => {
    setComposerMode(mode);
    setComposerOpen(true);
    setShowComposerMenu(false);
  };

  return (
    <div className="page page--wide">
      <header className="page__header">
        <div>
          <div className="page__eyebrow">Your space</div>
          <h1 className="page__title">Status</h1>
        </div>
        <div className="page__actions">
          <div className="dropdown">
            <button
              type="button"
              className="status-header-btn is-primary"
              onClick={() => setShowComposerMenu(!showComposerMenu)}
              title="Add status"
              aria-label="Add status"
            >
              <Plus size={18} />
            </button>
            {showComposerMenu && (
              <div className="dropdown__menu" role="menu">
                <button role="menuitem" type="button" className="dropdown__item" onClick={() => openComposer('text')}>
                  <Type size={16} /> Text
                </button>
                <button role="menuitem" type="button" className="dropdown__item" onClick={() => openComposer('media')}>
                  <Camera size={16} /> Media
                </button>
                <button role="menuitem" type="button" className="dropdown__item" onClick={() => openComposer('audio')}>
                  <Mic size={16} /> Audio
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div
        className="my-status-banner"
        role="button"
        tabIndex={0}
        onClick={() => {
          if (mineGroup?.stories.length) navigate('/status-management');
          else openComposer('text');
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (mineGroup?.stories.length) navigate('/status-management');
            else openComposer('text');
          }
        }}
      >
        <CurvedCardBackground borderRadius={20} />
        <div className="my-status-banner__inner">
          <div
            className="my-status-banner__avatar"
            onClick={(e) => {
              if (mineGroup?.stories.length) {
                e.stopPropagation();
                setViewerGroupIndex(0);
              }
            }}
          >
            <Avatar name={user?.full_name || user?.username} src={user?.avatar_url} size="lg" />
          </div>
          <div className="my-status-banner__meta">
            <div className="my-status-banner__top">
              <strong>{user?.full_name || user?.username || 'My Status'}</strong>
              {mineGroup?.stories.length ? (
                <span className="my-status-banner__pill">
                  {mineGroup.stories.length}{mineGroup.stories.length === 1 ? '' : 's'}
                </span>
              ) : null}
            </div>
            <span className="my-status-banner__sub">
              {latestMine
                ? `${latestMine.time_ago || relativeTime(latestMine.created_at)} · Click to manage`
                : 'Click to share a status update'}
            </span>
          </div>
          <ChevronRight size={18} className="my-status-banner__chevron" />
        </div>
      </div>

      {stories.error && <div className="error-banner" role="alert">{stories.error}</div>}

      <section>
        <h2 className="section-title">Updates <span className="section-title__hint">{otherGroups.length} people</span></h2>
        {stories.isLoading ? <LoadingBlock height={240} /> : otherGroups.length ? (
          <div className="story-reel-grid">
            {otherGroups.map((group) => {
              const latest = group.stories[group.stories.length - 1];
              const groupIdx = groups.findIndex((g) => g.userId === group.userId);
              return (
                <button
                  key={group.userId}
                  className={`story-reel-card${!group.hasUnviewed ? ' is-viewed' : ''}`}
                  type="button"
                  style={{
                    backgroundColor: latest.image_url || latest.video_url ? '#0a0f14' : (latest.bg_color || '#182830'),
                  }}
                  onMouseEnter={() => preloadStoryMedia(group.stories, { imageLimit: 6, videoLimit: 2 })}
                  onFocus={() => preloadStoryMedia(group.stories, { imageLimit: 6, videoLimit: 2 })}
                  onClick={() => setViewerGroupIndex(groupIdx >= 0 ? groupIdx : 0)}
                >
                  <div className="story-reel-card__bg">
                    {latest.image_url ? (
                      <img src={resolveMediaUrl(latest.image_url)} alt="" decoding="async" />
                    ) : latest.video_url ? (
                      <video src={`${resolveMediaUrl(latest.video_url)}#t=0.1`} muted preload="metadata" playsInline />
                    ) : latest.audio_url ? (
                      <span className="story-reel-card__text"><Mic size={22} /> Audio status</span>
                    ) : (
                      <span className="story-reel-card__text" style={{ fontFamily: resolveStatusFontCss(latest.font_family) }}>
                        {latest.text}
                      </span>
                    )}
                  </div>
                  <div className="story-reel-card__scrim" aria-hidden="true" />
                  <span className="story-reel-card__avatar">
                    <Avatar name={group.userName} src={group.userAvatar} size="sm" />
                  </span>
                  {group.stories.length > 1 && (
                    <span className="story-reel-card__count">{group.stories.length}</span>
                  )}
                  <span className="story-reel-card__name">{group.userName}</span>
                </button>
              );
            })}
          </div>
        ) : !stories.error ? (
          <div style={{ minHeight: '42vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <EmptyState title="Nothing new yet" body="When teammates post a status, you'll find it here." />
          </div>
        ) : null}
      </section>

      <CreateStatusModal
        open={composerOpen}
        initialMode={composerMode}
        onClose={() => setComposerOpen(false)}
        onCreated={(story) => stories.setData([story, ...(stories.data ?? [])])}
      />

      <StoryViewerModal
        open={viewerGroupIndex !== null}
        groups={groups}
        initialGroupIndex={viewerGroupIndex ?? 0}
        currentUserId={user?.id}
        onClose={() => setViewerGroupIndex(null)}
        onStoryViewed={(story) => {
          void markStoryViewed(story.id)
            .then(() => updateStory({ ...story, viewed: true, views_count: story.views_count + 1 }))
            .catch(() => undefined);
        }}
        onToggleLike={async (story) => {
          try {
            const res = await toggleStoryLike(story.id);
            updateStory({
              ...story,
              is_liked: res.is_liked,
              likes_count: res.likes_count,
              likers: res.likers,
            });
          } catch (error) {
            notifyError(error instanceof Error ? error.message : 'Could not update like');
          }
        }}
        onSendComment={async (story, body) => {
          try {
            const nextComment = await commentOnStory(story.id, body);
            updateStory({ ...story, comments: [...story.comments, nextComment] });
          } catch (error) {
            notifyError(error instanceof Error ? error.message : 'Could not send your reply');
          }
        }}
        onDeleteStory={async (story) => {
          try {
            await deleteStory(story.id);
            const remaining = (stories.data ?? []).filter((item) => item.id !== story.id);
            stories.setData(remaining);
            if (!remaining.some((item) => item.user_id === story.user_id)) {
              setViewerGroupIndex(null);
            }
            notify('Status deleted');
          } catch (error) {
            notifyError(error instanceof Error ? error.message : 'Could not delete status');
          }
        }}
      />
    </div>
  );
}
