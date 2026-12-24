import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Check,
  ChevronLeft,
  Loader2,
  MessageCircle,
  Music,
  Palette,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Send,
  Smile,
  Trash2,
  X,
} from 'lucide-react';

import { EmptyState, LoadingBlock } from '../components/common/EmptyState';
import { useToast } from '../components/common/Toast';
import { CustomVideoPlayer } from '../components/chat/CustomVideoPlayer';
import { VoiceMessagePlayer } from '../components/chat/VoiceMessagePlayer';
import { StatusColorPicker } from '../components/status/StatusColorPicker';
import { StoryViewerModal } from '../components/status/StoryViewerModal';
import { useAsyncData } from '../hooks/useAsyncData';
import { useAuth } from '../lib/context';
import { relativeTime } from '../lib/format';
import { Link } from '../lib/router';
import type { StatusStory } from '../lib/types';
import { commentOnStory, deleteStory, fetchStories, markStoryViewed, toggleStoryLike, updateStory } from '../services/status';
import { preloadStoryMedia } from '../services/mediaPreload';
import { resolveMediaUrl, uploadFile } from '../services/upload';
import {
  PRIMARY_STATUS_COLORS,
  STATUS_FONTS,
  ensureStatusFontsLoaded,
  resolveStatusFontCss,
} from '../hooks/useFonts';

const MIN_LEFT_PANE_WIDTH = 370;
const MIN_RIGHT_PANE_WIDTH = 320;
const DIVIDER_WIDTH = 12;
const QUICK_EMOJIS = ['😀', '😂', '❤️', '🔥', '👏', '🙌', '😍', '🎉', '✨', '👍'];

export default function StatusManagementPage() {
  const { user } = useAuth();
  const stories = useAsyncData(fetchStories);
  const { notify, notifyError } = useToast();

  const [editing, setEditing] = useState<StatusStory>();
  const [viewingIndex, setViewingIndex] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [background, setBackground] = useState(PRIMARY_STATUS_COLORS[0]);
  const [fontFamily, setFontFamily] = useState(STATUS_FONTS[0].family);
  const [fontPickerOpen, setFontPickerOpen] = useState(false);
  const [captionEmojiOpen, setCaptionEmojiOpen] = useState(false);
  const [fontSearch, setFontSearch] = useState('');
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replacePreviewUrl, setReplacePreviewUrl] = useState<string | null>(null);
  const [replaceType, setReplaceType] = useState<'image' | 'video' | null>(null);
  const [saving, setSaving] = useState(false);
  const [leftPaneWidth, setLeftPaneWidth] = useState<number | null>(null);
  const [isDraggingDivider, setIsDraggingDivider] = useState(false);

  const shellRef = useRef<HTMLDivElement>(null);
  const leftPaneRef = useRef<HTMLDivElement>(null);

  const ownStories = stories.data?.filter((story) =>
    !story.user_id ||
    story.user_id.toLowerCase() === 'you' ||
    story.user_name === 'You' ||
    Boolean(user?.id && story.user_id.toLowerCase() === String(user.id).toLowerCase()),
  ) ?? [];

  useEffect(() => {
    ensureStatusFontsLoaded();
  }, []);

  useEffect(() => {
    if (stories.data?.length) {
      preloadStoryMedia(stories.data);
    }
  }, [stories.data]);

  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) closeEditor();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing, saving]);

  useEffect(() => () => {
    if (replacePreviewUrl) URL.revokeObjectURL(replacePreviewUrl);
  }, [replacePreviewUrl]);

  const closeEditor = () => {
    if (replacePreviewUrl) URL.revokeObjectURL(replacePreviewUrl);
    setReplaceFile(null);
    setReplacePreviewUrl(null);
    setReplaceType(null);
    setFontPickerOpen(false);
    setColorPickerOpen(false);
    setFontSearch('');
    setEditing(undefined);
  };

  const openEditor = (story: StatusStory) => {
    if (replacePreviewUrl) URL.revokeObjectURL(replacePreviewUrl);
    setReplaceFile(null);
    setReplacePreviewUrl(null);
    setReplaceType(null);
    setFontPickerOpen(false);
    setColorPickerOpen(false);
    setFontSearch('');
    setEditing(story);
    setText(story.text ?? '');
    setBackground(story.bg_color || PRIMARY_STATUS_COLORS[0]);
    setFontFamily(resolveStatusFontCss(story.font_family));
  };

  const handleSelectReplace = (file?: File) => {
    if (!file) return;
    if (replacePreviewUrl) URL.revokeObjectURL(replacePreviewUrl);
    setReplaceFile(file);
    setReplacePreviewUrl(URL.createObjectURL(file));
    setReplaceType(file.type.startsWith('video/') ? 'video' : 'image');
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing || saving) return;
    setSaving(true);
    try {
      const selectedFontOption = STATUS_FONTS.find((f) => f.family === fontFamily);
      const patch: Record<string, unknown> = {
        text: text.trim(),
        bg_color: background,
        font_family: selectedFontOption?.mobileId || fontFamily,
      };

      if (replaceFile) {
        const uploaded = await uploadFile(replaceFile);
        if (uploaded.media_type === 'video') {
          patch.video_url = uploaded.url;
          patch.image_url = '';
          patch.media_type = 'video';
        } else {
          patch.image_url = uploaded.url;
          patch.video_url = '';
          patch.media_type = 'image';
        }
      }

      await updateStory(editing.id, patch);
      closeEditor();
      stories.reload();
      notify('Status updated');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not update status');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (story: StatusStory) => {
    if (!window.confirm('Delete this status?')) return;
    try {
      await deleteStory(story.id);
      stories.setData((stories.data ?? []).filter((item) => item.id !== story.id));
      if (editing?.id === story.id) closeEditor();
      notify('Status deleted');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not delete status');
    }
  };

  const editingIsMedia = Boolean(editing?.image_url || editing?.video_url || replacePreviewUrl);
  const editingIsAudio = Boolean(editing?.audio_url && !editingIsMedia);
  const activeMediaUrl = replacePreviewUrl || (editing?.video_url ? resolveMediaUrl(editing.video_url) : editing?.image_url ? resolveMediaUrl(editing.image_url) : '');
  const activeMediaIsVideo = replaceType ? replaceType === 'video' : Boolean(editing?.video_url);

  const clampLeftWidth = (width: number) => {
    const shellWidth = shellRef.current?.getBoundingClientRect().width ?? 0;
    const maxWidth = shellWidth > 0 ? Math.max(MIN_LEFT_PANE_WIDTH, shellWidth - MIN_RIGHT_PANE_WIDTH - DIVIDER_WIDTH) : 640;
    return Math.min(Math.max(width, MIN_LEFT_PANE_WIDTH), maxWidth);
  };

  const startDividerDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !leftPaneRef.current) return;
    e.preventDefault();

    const startX = e.clientX;
    const startWidth = leftPaneRef.current.getBoundingClientRect().width;
    setIsDraggingDivider(true);

    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onPointerMove = (moveEvent: PointerEvent) => {
      const nextWidth = clampLeftWidth(startWidth + (moveEvent.clientX - startX));
      setLeftPaneWidth(Math.round(nextWidth));
    };

    const stopDrag = () => {
      setIsDraggingDivider(false);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', stopDrag);
      window.removeEventListener('pointercancel', stopDrag);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);
  };

  const onDividerKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const currentWidth = leftPaneWidth ?? leftPaneRef.current?.getBoundingClientRect().width ?? 360;
    const delta = e.key === 'ArrowRight' ? 24 : -24;
    setLeftPaneWidth(Math.round(clampLeftWidth(currentWidth + delta)));
  };

  return (
    <div
      ref={shellRef}
      className={`my-status-shell${editing ? ' is-editing' : ''}`}
      style={leftPaneWidth !== null ? ({ '--my-status-left': `${leftPaneWidth}px` } as CSSProperties) : undefined}
    >
      <div ref={leftPaneRef} className="page">
        <header className="my-status-head">
          <Link className="my-status-back" to="/status" aria-label="Back to status" title="Back to status">
            <ChevronLeft size={18} />
          </Link>
          <div>
            <h1 className="my-status-head__title">My Status</h1>
            <p className="my-status-head__sub">Edit or remove your current status posts</p>
          </div>
        </header>

        {stories.error && <div className="error-banner" role="alert">{stories.error}</div>}
        {stories.isLoading ? <LoadingBlock height={220} /> : ownStories.length ? (
          <div className="my-status-list">
            {ownStories.map((story, idx) => {
              const isVideo = Boolean(story.video_url);
              const isImage = Boolean(story.image_url);
              const isAudio = Boolean(story.audio_url);
              const title = story.text || (isAudio ? (story.audio_title || 'Audio status') : 'Media status');

              return (
                <article
                  className={`my-status-row${editing?.id === story.id ? ' is-editing' : ''}`}
                  key={story.id}
                  onClick={() => setViewingIndex(idx)}
                >
                  <div
                    className="my-status-row__thumb"
                    style={!isImage && !isVideo ? { backgroundColor: 'var(--card)' } : undefined}
                  >
                    {isImage ? (
                      <img src={resolveMediaUrl(story.image_url!)} alt="" />
                    ) : isVideo ? (
                      <>
                        <video src={`${resolveMediaUrl(story.video_url!)}#t=0.1`} muted preload="metadata" playsInline />
                        <span className="my-status-row__play" aria-hidden="true">
                          <Play size={12} fill="currentColor" />
                        </span>
                      </>
                    ) : isAudio ? (
                      <Music size={20} color="var(--fg)" />
                    ) : (
                      <MessageCircle size={20} color="var(--fg)" fill="var(--fg)" />
                    )}
                  </div>

                  <div className="my-status-row__body">
                    <strong>{title}</strong>
                    <span>{story.time_ago || relativeTime(story.created_at)}</span>
                  </div>

                  <div className="my-status-row__actions">
                    <button
                      type="button"
                      className="my-status-row__btn is-edit"
                      title="Edit status"
                      aria-label="Edit status"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditor(story);
                      }}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      className="my-status-row__btn is-delete"
                      title="Delete status"
                      aria-label="Delete status"
                      onClick={(e) => {
                        e.stopPropagation();
                        void remove(story);
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <section className="card">
            <EmptyState
              title="No active statuses"
              body="Create a status update and you can manage it here."
              action={<Link className="btn btn-primary" to="/status">Create a status</Link>}
            />
          </section>
        )}
      </div>

      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="Resize status list and editor"
        className={`my-status-divider${isDraggingDivider ? ' is-dragging' : ''}`}
        onPointerDown={startDividerDrag}
        onDoubleClick={() => setLeftPaneWidth(null)}
        onKeyDown={onDividerKeyDown}
      />

      <aside className={`edit-status-pane${editingIsMedia ? ' edit-status-pane--media' : ''}`}>
        {editing ? (
          <form className={`edit-status-drawer${editingIsMedia ? ' edit-status-drawer--media' : ''}`} onSubmit={(e) => void save(e)}>
            {!editingIsMedia && (
              <div className="edit-status-mobile-bar">
                <button
                  type="button"
                  className="my-status-back"
                  onClick={closeEditor}
                  aria-label="Back to status list"
                  title="Back to status list"
                >
                  <ChevronLeft size={18} />
                </button>
                <span className="edit-status-mobile-bar__title">Edit Status</span>
              </div>
            )}
            {!editingIsMedia && !editingIsAudio && (
              <div className="edit-status-text-card" style={{ backgroundColor: background }}>
                <div className="edit-status-text-card__tools">
                  <div className="edit-status-picker-wrap">
                    <button
                      type="button"
                      className={`edit-status-tool-btn${fontPickerOpen ? ' is-active' : ''}`}
                      onClick={() => {
                        setFontPickerOpen((o) => !o);
                        setColorPickerOpen(false);
                      }}
                      title="Choose font"
                    >
                      Aa
                    </button>
                    {fontPickerOpen && (
                      <div className="edit-status-popover" role="dialog" aria-label="Font picker">
                        <div className="edit-status-popover__search-wrap">
                          <Search size={14} />
                          <input
                            type="text"
                            className="edit-status-popover__search"
                            placeholder="Search fonts..."
                            value={fontSearch}
                            onChange={(e) => setFontSearch(e.target.value)}
                          />
                        </div>
                        <div className="edit-status-popover__list">
                          {STATUS_FONTS.filter((f) => f.label.toLowerCase().includes(fontSearch.trim().toLowerCase())).map((font) => (
                            <button
                              key={font.id}
                              type="button"
                              className={`edit-status-font-item${fontFamily === font.family ? ' is-active' : ''}`}
                              style={{ fontFamily: font.family }}
                              onClick={() => {
                                setFontFamily(font.family);
                                setFontPickerOpen(false);
                              }}
                            >
                              <span>{font.label}</span>
                              {fontFamily === font.family && <Check size={15} />}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="edit-status-picker-wrap">
                    <button
                      type="button"
                      className={`edit-status-tool-btn${colorPickerOpen ? ' is-active' : ''}`}
                      onClick={() => {
                        setColorPickerOpen((o) => !o);
                        setFontPickerOpen(false);
                      }}
                      title="Choose background color"
                      aria-label="Choose background color"
                    >
                      <Palette size={17} />
                    </button>
                    {colorPickerOpen && (
                      <div className="edit-status-color-popover">
                        <StatusColorPicker
                          value={background}
                          onChange={setBackground}
                          onClose={() => setColorPickerOpen(false)}
                        />
                      </div>
                    )}
                  </div>
                </div>

                <textarea
                  className="edit-status-text-card__input"
                  style={{ fontFamily }}
                  rows={4}
                  maxLength={500}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Write your status..."
                />
                <button type="submit" className={`edit-status-send-fab${saving ? ' is-loading' : ''}`} disabled={saving || !text.trim()} aria-label="Save status">
                  {saving ? <Loader2 size={17} className="btn-spin" /> : <Send size={17} />}
                </button>
              </div>
            )}

            {editingIsAudio && (
              <div className="edit-status-text-card" style={{ backgroundColor: background }}>
                <VoiceMessagePlayer src={resolveMediaUrl(editing.audio_url!)} />
                <input
                  type="text"
                  className="input"
                  style={{ marginTop: 14 }}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Edit caption..."
                />
                <button type="submit" className={`edit-status-send-fab${saving ? ' is-loading' : ''}`} disabled={saving} aria-label="Save status">
                  {saving ? <Loader2 size={17} className="btn-spin" /> : <Check size={17} />}
                </button>
              </div>
            )}

            {editingIsMedia && (
              <div className="edit-status-media-modal">
                {activeMediaIsVideo ? (
                  <video src={`${activeMediaUrl}#t=0.1`} muted preload="auto" playsInline aria-hidden="true" className="media-modal__ambient-bg" />
                ) : (
                  <img src={activeMediaUrl} alt="" aria-hidden="true" className="media-modal__ambient-bg" />
                )}

                <div className="media-modal media-modal--fullscreen">
                  <header className="media-modal__head">
                    <button
                      type="button"
                      className="media-modal__icon-btn"
                      onClick={closeEditor}
                      disabled={saving}
                      aria-label="Close editor"
                    >
                      <X size={18} />
                    </button>
                    <button
                      type="button"
                      className="media-modal__icon-btn is-danger"
                      onClick={() => void remove(editing)}
                      disabled={saving}
                      aria-label="Delete status"
                      title="Delete status"
                    >
                      <Trash2 size={17} />
                    </button>
                  </header>

                  <div className="media-modal__stage">
                    {activeMediaIsVideo ? (
                      <CustomVideoPlayer src={activeMediaUrl} className="media-modal__media" autoPlay showProgress={false} />
                    ) : (
                      <img src={activeMediaUrl} alt="Status media" className="media-modal__media" />
                    )}
                  </div>

                  <footer className="media-modal__foot">
                    <div className="media-modal__composer">
                      <label className="media-modal__icon-btn" title="Replace media" aria-label="Replace media">
                        <RefreshCw size={17} />
                        <input
                          type="file"
                          accept="image/*,video/*"
                          hidden
                          disabled={saving}
                          onChange={(e) => {
                            handleSelectReplace(e.target.files?.[0]);
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                      <div className="media-modal__caption-box">
                        <textarea
                          className="media-modal__caption"
                          rows={1}
                          placeholder="Edit caption..."
                          value={text}
                          disabled={saving}
                          onChange={(e) => {
                            setText(e.target.value);
                            e.currentTarget.style.height = 'auto';
                            e.currentTarget.style.height = `${Math.min(110, e.currentTarget.scrollHeight)}px`;
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              e.currentTarget.form?.requestSubmit();
                            }
                          }}
                        />
                        <div className="composer__emoji-wrap">
                          {captionEmojiOpen && (
                            <div className="composer__emoji-popover" role="dialog" aria-label="Emoji picker">
                              {QUICK_EMOJIS.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  className="composer__emoji-option"
                                  onClick={() => {
                                    setText((prev) => `${prev}${emoji}`);
                                    setCaptionEmojiOpen(false);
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
                            onClick={() => setCaptionEmojiOpen((prev) => !prev)}
                            disabled={saving}
                            aria-label="Add emoji"
                            title="Add emoji"
                          >
                            <Smile size={18} />
                          </button>
                        </div>
                      </div>
                      <button type="submit" className={`media-modal__send${saving ? ' is-loading' : ''}`} disabled={saving} aria-label="Save status">
                        {saving ? <Loader2 size={17} className="btn-spin" /> : <Check size={17} />}
                      </button>
                    </div>
                  </footer>
                </div>
              </div>
            )}
          </form>
        ) : (
          <div className="edit-status-empty">
            <EmptyState
              icon={<Pencil size={20} />}
              title="Select a status to edit"
              body="Choose any status on the left to update its text, media, or background."
            />
          </div>
        )}
      </aside>

      <StoryViewerModal
        open={viewingIndex !== null && ownStories.length > 0}
        groups={[
          {
            userId: user?.id || 'you',
            userName: user?.full_name || 'You',
            userAvatar: user?.avatar_url,
            hasUnviewed: ownStories.some((s) => !s.viewed),
            stories: ownStories,
          },
        ]}
        initialGroupIndex={0}
        initialStoryIndex={viewingIndex ?? 0}
        currentUserId={user?.id}
        onClose={() => setViewingIndex(null)}
        onStoryViewed={(story) => {
          void markStoryViewed(story.id).catch(() => undefined);
        }}
        onToggleLike={async (story) => {
          try {
            const res = await toggleStoryLike(story.id);
            stories.setData((stories.data ?? []).map((item) => (
              item.id === story.id
                ? { ...item, is_liked: res.is_liked, likes_count: res.likes_count, likers: res.likers }
                : item
            )));
          } catch (error) {
            notifyError(error instanceof Error ? error.message : 'Could not update like');
          }
        }}
        onSendComment={async (story, body) => {
          try {
            const comment = await commentOnStory(story.id, body);
            stories.setData((stories.data ?? []).map((item) =>
              item.id === story.id
                ? { ...item, comments: [...item.comments, comment] }
                : item,
            ));
          } catch (error) {
            notifyError(error instanceof Error ? error.message : 'Could not send reply');
          }
        }}
        onDeleteStory={async (story) => {
          await remove(story);
          setViewingIndex(null);
        }}
      />
    </div>
  );
}
