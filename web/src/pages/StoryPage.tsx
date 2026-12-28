import { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, Camera, ChevronRight, Film, Heart, Mic, Plus, Repeat2, Send, Type, X } from 'lucide-react';

import { Avatar } from '../components/common/Avatar';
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
import {
  addReelComment,
  createReel,
  fetchReels,
  toggleReelLike,
  toggleReelRepost,
  toggleReelSave,
  type ReelItem,
} from '../services/reels';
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
  const [activeTab, setActiveTab] = useState<'stories' | 'reels'>('stories');
  const [reels, setReels] = useState<ReelItem[]>([]);
  const [reelsLoading, setReelsLoading] = useState(false);
  const [reelModalOpen, setReelModalOpen] = useState(false);
  const [reelFile, setReelFile] = useState<File | null>(null);
  const [reelCaption, setReelCaption] = useState('');
  const [reelTags, setReelTags] = useState<string[]>([]);
  const [reelCustomTopic, setReelCustomTopic] = useState('');
  const [reelPublishing, setReelPublishing] = useState(false);
  const [reelCommentDrafts, setReelCommentDrafts] = useState<Record<string, string>>({});
  const reelFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (activeTab !== 'reels') return;
    setReelsLoading(true);
    void fetchReels()
      .then((list) => setReels(list))
      .catch(() => setReels([]))
      .finally(() => setReelsLoading(false));
  }, [activeTab]);

  const handlePublishReel = async () => {
    if (!reelFile && !reelCaption.trim()) {
      notifyError('Pick a video/photo or write a caption');
      return;
    }
    setReelPublishing(true);
    try {
      const created = await createReel({
        file: reelFile,
        caption: reelCaption,
        tags: reelTags.length > 0 ? reelTags : undefined,
      });
      setReels((prev) => [created, ...prev]);
      setReelFile(null);
      setReelCaption('');
      setReelTags([]);
      setReelCustomTopic('');
      setReelModalOpen(false);
      notify('Reel published to S3 & database');
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Could not publish reel');
    } finally {
      setReelPublishing(false);
    }
  };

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
          <div className="page__eyebrow">Discover &amp; Moments</div>
          <h1 className="page__title">{activeTab === 'reels' ? 'Reels' : 'Stories'}</h1>
        </div>
        <div className="page__actions" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ display: 'inline-flex', borderRadius: 999, padding: 3, background: 'var(--bg-elevated, rgba(255,255,255,0.06))', border: '1px solid var(--border)' }}>
            <button
              type="button"
              onClick={() => setActiveTab('stories')}
              style={{
                border: 'none',
                borderRadius: 999,
                padding: '6px 14px',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                background: activeTab === 'stories' ? 'var(--accent, #FF6B55)' : 'transparent',
                color: activeTab === 'stories' ? '#fff' : 'var(--text-muted)',
              }}
            >
              Stories
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reels')}
              style={{
                border: 'none',
                borderRadius: 999,
                padding: '6px 14px',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                background: activeTab === 'reels' ? 'var(--accent, #FF6B55)' : 'transparent',
                color: activeTab === 'reels' ? '#fff' : 'var(--text-muted)',
              }}
            >
              Reels
            </button>
          </div>

          {activeTab === 'reels' ? (
            <button
              type="button"
              className="status-header-btn is-primary"
              onClick={() => setReelModalOpen(true)}
              title="Create Reel"
              aria-label="Create Reel"
            >
              <Film size={17} />
            </button>
          ) : (
            <div className="dropdown">
              <button
                type="button"
                className="status-header-btn is-primary"
                onClick={() => setShowComposerMenu(!showComposerMenu)}
                title="Add story"
                aria-label="Add story"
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
          )}
        </div>
      </header>

      {activeTab === 'reels' ? (
        <section style={{ marginTop: 12 }}>
          {reelsLoading ? (
            <LoadingBlock />
          ) : reels.length === 0 ? (
            <div style={{ minHeight: '42vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
              <EmptyState title="No Reels yet" body="Post a Reel with a topic tag like #food or #music to start your For You feed." />
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
              {reels.map((reel) => {
                const mediaSrc = resolveMediaUrl(reel.media_url);
                return (
                  <article
                    key={reel.id}
                    style={{
                      borderRadius: 18,
                      overflow: 'hidden',
                      border: '1px solid var(--border)',
                      background: 'var(--bg-card)',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    <div style={{ position: 'relative', aspectRatio: '9 / 12', background: reel.bg_color || '#0F172A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {reel.media_type === 'video' && mediaSrc ? (
                        <video src={mediaSrc} controls playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : reel.media_type === 'image' && mediaSrc ? (
                        <img src={mediaSrc} alt={reel.caption || 'Reel'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <div style={{ padding: 20, color: '#fff', fontSize: 18, fontWeight: 700, textAlign: 'center' }}>
                          {reel.caption || 'Reel'}
                        </div>
                      )}
                    </div>
                    <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Avatar name={reel.user_name} src={reel.user_avatar || undefined} size="sm" />
                          <div>
                            <div style={{ fontSize: 13.5, fontWeight: 700 }}>{reel.user_name}</div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{reel.time_ago}</div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => {
                              void toggleReelLike(reel.id).then((res) => {
                                setReels((prev) => prev.map((r) => (r.id === reel.id ? { ...r, is_liked: res.is_liked, likes_count: res.likes_count } : r)));
                              });
                            }}
                            title="Like"
                          >
                            <Heart size={16} color={reel.is_liked ? '#FF3B5C' : undefined} fill={reel.is_liked ? '#FF3B5C' : 'none'} />
                            <span style={{ fontSize: 12, marginLeft: 4 }}>{reel.likes_count}</span>
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => {
                              void toggleReelRepost(reel.id).then((res) => {
                                setReels((prev) => prev.map((r) => (r.id === reel.id ? { ...r, is_reposted: res.is_reposted, reposts_count: res.reposts_count } : r)));
                              });
                            }}
                            title="Repost"
                          >
                            <Repeat2 size={16} color={reel.is_reposted ? '#22C55E' : undefined} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => {
                              void toggleReelSave(reel.id).then((res) => {
                                setReels((prev) => prev.map((r) => (r.id === reel.id ? { ...r, is_saved: res.is_saved, saves_count: res.saves_count } : r)));
                              });
                            }}
                            title="Save"
                          >
                            <Bookmark size={16} color={reel.is_saved ? '#FBBF24' : undefined} fill={reel.is_saved ? '#FBBF24' : 'none'} />
                          </button>
                        </div>
                      </div>
                      {reel.caption && <p style={{ margin: 0, fontSize: 13 }}>{reel.caption}</p>}
                      {reel.allow_comments && (
                        <form
                          style={{ display: 'flex', gap: 6, marginTop: 4 }}
                          onSubmit={(e) => {
                            e.preventDefault();
                            const text = (reelCommentDrafts[reel.id] || '').trim();
                            if (!text) return;
                            void addReelComment(reel.id, text).then((saved) => {
                              setReels((prev) => prev.map((r) => (r.id === reel.id ? { ...r, comments: [...r.comments, saved] } : r)));
                              setReelCommentDrafts((prev) => ({ ...prev, [reel.id]: '' }));
                            });
                          }}
                        >
                          <input
                            className="input"
                            placeholder={`Comment (${reel.comments.length})...`}
                            value={reelCommentDrafts[reel.id] || ''}
                            onChange={(e) => setReelCommentDrafts((prev) => ({ ...prev, [reel.id]: e.target.value }))}
                            style={{ flex: 1, height: 34, fontSize: 12.5 }}
                          />
                          <button type="submit" className="icon-btn" aria-label="Send comment">
                            <Send size={15} />
                          </button>
                        </form>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {reelModalOpen && (
            <div className="view-once-modal-backdrop" role="dialog" aria-modal="true" onClick={() => !reelPublishing && setReelModalOpen(false)}>
              <div className="view-once-modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
                <header className="view-once-modal__head">
                  <span className="view-once-modal__badge"><Film size={14} /> Create Reel</span>
                  <button type="button" className="icon-btn" onClick={() => !reelPublishing && setReelModalOpen(false)} aria-label="Close">
                    <X size={18} />
                  </button>
                </header>
                <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <input
                    ref={reelFileInputRef}
                    type="file"
                    accept="video/*,image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => setReelFile(e.target.files?.[0] || null)}
                  />
                  <button type="button" className="btn" onClick={() => reelFileInputRef.current?.click()}>
                    <Camera size={15} /> {reelFile ? reelFile.name : 'Choose Video or Photo'}
                  </button>
                  <textarea
                    className="input"
                    rows={2}
                    placeholder="Write a caption... (e.g. #food #music)"
                    value={reelCaption}
                    onChange={(e) => setReelCaption(e.target.value)}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      borderBottom: '1px solid var(--border)',
                      borderRadius: 0,
                      padding: '10px 0',
                      resize: 'none',
                    }}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', color: 'var(--text-muted)' }}>
                      TOPICS
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {['food', 'music', 'travel', 'comedy', 'sports', 'fitness', 'tech', 'fashion', 'gaming', 'art', 'movies', 'vibes'].map((topic) => {
                        const active = reelTags.includes(topic);
                        return (
                          <button
                            key={topic}
                            type="button"
                            onClick={() =>
                              setReelTags((prev) =>
                                prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic].slice(0, 6),
                              )
                            }
                            style={{
                              padding: '4px 10px',
                              borderRadius: 8,
                              fontSize: 12,
                              fontWeight: 600,
                              border: `1px solid ${active ? 'var(--accent, #FF6B55)' : 'var(--border)'}`,
                              background: active ? 'var(--accent, #FF6B55)' : 'transparent',
                              color: active ? '#fff' : 'inherit',
                              cursor: 'pointer',
                              textTransform: 'capitalize',
                            }}
                          >
                            {topic}
                          </button>
                        );
                      })}
                      {reelTags
                        .filter(
                          (tag) =>
                            !['food', 'music', 'travel', 'comedy', 'sports', 'fitness', 'tech', 'fashion', 'gaming', 'art', 'movies', 'vibes'].includes(tag),
                        )
                        .map((tag) => (
                          <button
                            key={`custom-${tag}`}
                            type="button"
                            onClick={() => setReelTags((prev) => prev.filter((t) => t !== tag))}
                            style={{
                              padding: '4px 10px',
                              borderRadius: 8,
                              fontSize: 12,
                              fontWeight: 600,
                              border: '1px solid var(--accent, #FF6B55)',
                              background: 'var(--accent, #FF6B55)',
                              color: '#fff',
                              cursor: 'pointer',
                            }}
                          >
                            #{tag} ×
                          </button>
                        ))}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid var(--border)' }}>
                      <input
                        type="text"
                        placeholder="Add a custom topic... (e.g. afrobeats)"
                        value={reelCustomTopic}
                        maxLength={32}
                        onChange={(e) => setReelCustomTopic(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const clean = reelCustomTopic.trim().replace(/^#+/, '').replace(/\s+/g, ' ').toLowerCase();
                            if (!clean) return;
                            setReelTags((prev) => (prev.includes(clean) ? prev : [...prev, clean].slice(0, 6)));
                            setReelCustomTopic('');
                          }
                        }}
                        style={{
                          flex: 1,
                          background: 'transparent',
                          border: 'none',
                          outline: 'none',
                          padding: '8px 0',
                          fontSize: 13,
                          color: 'inherit',
                        }}
                      />
                      <button
                        type="button"
                        className="icon-btn"
                        disabled={!reelCustomTopic.trim()}
                        aria-label="Add topic"
                        onClick={() => {
                          const clean = reelCustomTopic.trim().replace(/^#+/, '').replace(/\s+/g, ' ').toLowerCase();
                          if (!clean) return;
                          setReelTags((prev) => (prev.includes(clean) ? prev : [...prev, clean].slice(0, 6)));
                          setReelCustomTopic('');
                        }}
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn--primary"
                    disabled={reelPublishing || (!reelFile && !reelCaption.trim())}
                    onClick={() => void handlePublishReel()}
                  >
                    {reelPublishing ? 'Uploading Reel...' : 'Post Reel'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      ) : (
      <>

      <div
        className="my-status-banner"
        role="button"
        tabIndex={0}
        onClick={() => {
          if (mineGroup?.stories.length) navigate('/manage-stories');
          else openComposer('text');
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (mineGroup?.stories.length) navigate('/manage-stories');
            else openComposer('text');
          }
        }}
      >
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
            <EmptyState title="Nothing new yet" body="When people post a story, you'll find it here." />
          </div>
        ) : null}
      </section>
      </>
      )}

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
