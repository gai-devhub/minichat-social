import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Hash, Link2, Loader2, Lock, Plus, Radio, Search, Users } from 'lucide-react';

import { Avatar } from '../common/Avatar';
import { EmptyState } from '../common/EmptyState';
import { useToast } from '../common/Toast';
import { navigate } from '../../lib/router';
import { useWorkspace } from '../../lib/socialStore';
import {
  createChannel,
  createGroup,
  discoverCommunities,
  joinByInviteCode,
  subscribeCommunity,
} from '../../services/chats';
import { discoverPeople } from '../../services/contacts';
import { resolveMediaUrl, uploadFile } from '../../services/upload';
import type { DiscoverCommunity, PublicProfile } from '../../lib/types';

interface CommunitiesDrawerProps {
  open: boolean;
  onClose: () => void;
}

type DrawerTab = 'discover' | 'group' | 'channel' | 'join';

export function CommunitiesDrawer({ open, onClose }: CommunitiesDrawerProps) {
  const { notify, notifyError } = useToast();
  const { refreshConversations } = useWorkspace();
  const [tab, setTab] = useState<DrawerTab>('discover');
  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'channel' | 'group'>('all');
  const [communities, setCommunities] = useState<DiscoverCommunity[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [coverUrl, setCoverUrl] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Create Group / Channel form
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [allowComments, setAllowComments] = useState(true);
  const [people, setPeople] = useState<PublicProfile[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Join by invite code
  const [inviteCode, setInviteCode] = useState('');

  const loadCommunities = useCallback(async () => {
    setLoading(true);
    try {
      const data = await discoverCommunities(query, filterType === 'all' ? undefined : filterType);
      setCommunities(data);
    } catch {
      setCommunities([]);
    } finally {
      setLoading(false);
    }
  }, [query, filterType]);

  useEffect(() => {
    if (!open) return;
    if (tab === 'discover') {
      void loadCommunities();
    } else if (tab === 'group' || tab === 'channel') {
      void discoverPeople('', 30).then(setPeople).catch(() => setPeople([]));
    }
  }, [open, tab, loadCommunities]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const toggleMember = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleSubscribe = async (community: DiscoverCommunity) => {
    setSubmitting(true);
    try {
      const conv = await subscribeCommunity(community.id);
      await refreshConversations();
      notify(community.conversation_type === 'channel' ? `Subscribed to ${community.name}` : `Joined ${community.name}`);
      onClose();
      navigate(`/messages/${conv.id}`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Could not join');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadCommunityImage = async (file: File | undefined, kind: 'avatar' | 'cover') => {
    if (!file) return;
    setUploadingMedia(true);
    try {
      const res = await uploadFile(file, 'avatars');
      if (kind === 'avatar') setAvatarUrl(res.url);
      else setCoverUrl(res.url);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      const conv =
        tab === 'channel'
          ? await createChannel({
              name: name.trim(),
              handle: handle.trim() || undefined,
              description: description.trim() || undefined,
              avatar_url: avatarUrl || undefined,
              cover_url: coverUrl || undefined,
              is_public: isPublic,
              allow_comments: allowComments,
              participant_ids: selectedIds,
            })
          : await createGroup({
              name: name.trim(),
              handle: handle.trim() || undefined,
              description: description.trim() || undefined,
              avatar_url: avatarUrl || undefined,
              cover_url: coverUrl || undefined,
              is_public: isPublic,
              participant_ids: selectedIds,
            });
      await refreshConversations();
      notify(tab === 'channel' ? 'Channel created' : 'Group created');
      setName('');
      setHandle('');
      setDescription('');
      setAvatarUrl('');
      setCoverUrl('');
      setSelectedIds([]);
      onClose();
      navigate(`/messages/${conv.id}`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Could not create');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setSubmitting(true);
    try {
      const conv = await joinByInviteCode(inviteCode.trim());
      await refreshConversations();
      notify(`Joined ${conv.name}`);
      setInviteCode('');
      onClose();
      navigate(`/messages/${conv.id}`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Invalid invite code or handle');
    } finally {
      setSubmitting(false);
    }
  };

  const drawer = (
    <div
      className="profile-drawer-backdrop notifications-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Groups and Channels"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="profile-drawer notifications-drawer">
        <div className="notifications-drawer__header calls-drawer__header">
          <div>
            <h2>Groups &amp; Channels</h2>
            <p className="calls-drawer__sub">Create groups, launch broadcast channels, or join by link.</p>
          </div>
        </div>

        <div className="notifications-drawer__body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className={`btn ${tab === 'discover' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('discover')}>
              <Search size={14} /> Explore
            </button>
            <button type="button" className={`btn ${tab === 'group' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('group')}>
              <Users size={14} /> New Group
            </button>
            <button type="button" className={`btn ${tab === 'channel' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('channel')}>
              <Radio size={14} /> New Channel
            </button>
            <button type="button" className={`btn ${tab === 'join' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('join')}>
              <Link2 size={14} /> Join Link
            </button>
          </div>

          {tab === 'discover' && (
            <>
              <input
                className="input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search public channels & groups by name or @handle"
              />
              <div style={{ display: 'flex', gap: 6 }}>
                {(['all', 'channel', 'group'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`btn ${filterType === t ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: 12, padding: '6px 10px' }}
                    onClick={() => setFilterType(t)}
                  >
                    {t === 'all' ? 'All' : t === 'channel' ? 'Channels' : 'Groups'}
                  </button>
                ))}
              </div>
              {loading ? (
                <div className="notifications-drawer__empty">
                  <Loader2 size={24} style={{ color: 'var(--primary)', animation: 'spin 0.8s linear infinite' }} />
                </div>
              ) : communities.length ? (
                <div className="list">
                  {communities.map((c) => (
                    <div className="list__row" key={c.id} style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <Avatar name={c.name} src={c.avatar_url} />
                        <span className="list__body">
                          <span className="list__title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            {c.conversation_type === 'channel' ? <Radio size={13} /> : <Users size={13} />}
                            {c.name}
                          </span>
                          <span className="list__meta">
                            {c.handle ? `@${c.handle} · ` : ''}
                            {c.member_count} {c.conversation_type === 'channel' ? 'subscribers' : 'members'}
                          </span>
                        </span>
                      </div>
                      <button
                        type="button"
                        className={`btn ${c.is_member ? 'btn-secondary' : 'btn-primary'}`}
                        style={{ fontSize: 12, padding: '6px 12px' }}
                        disabled={submitting}
                        onClick={() => {
                          if (c.is_member) {
                            onClose();
                            navigate(`/messages/${c.id}`);
                          } else {
                            void handleSubscribe(c);
                          }
                        }}
                      >
                        {c.is_member ? 'Open' : c.conversation_type === 'channel' ? 'Subscribe' : 'Join'}
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No public communities yet"
                  body="Create the first public channel or group to get things started."
                />
              )}
            </>
          )}

          {(tab === 'group' || tab === 'channel') && (
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div
                style={{
                  position: 'relative',
                  height: 112,
                  borderRadius: 12,
                  overflow: 'hidden',
                  background: coverUrl
                    ? `linear-gradient(180deg, rgba(0,0,0,0.28), rgba(0,0,0,0.44)), url("${resolveMediaUrl(coverUrl)}") center/cover`
                    : 'linear-gradient(135deg, rgba(240,90,71,0.18), rgba(59,130,246,0.14))',
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  padding: 10,
                }}
              >
                <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                  <span>{uploadingMedia ? 'Uploading…' : avatarUrl ? 'Change photo' : 'Add photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => void handleUploadCommunityImage(e.target.files?.[0], 'avatar')}
                  />
                </label>
                <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                  <span>{coverUrl ? 'Edit cover' : 'Add cover'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => void handleUploadCommunityImage(e.target.files?.[0], 'cover')}
                  />
                </label>
              </div>

              <label className="field">
                <span className="field__label">{tab === 'channel' ? 'Channel name' : 'Group name'}</span>
                <input
                  className="input"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={tab === 'channel' ? 'e.g. Tech News Daily' : 'e.g. Weekend Football'}
                />
              </label>

              <label className="field">
                <span className="field__label">Public @handle (optional)</span>
                <div style={{ position: 'relative' }}>
                  <input
                    className="input"
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    placeholder="e.g. technews"
                  />
                </div>
              </label>

              <label className="field">
                <span className="field__label">Description</span>
                <textarea
                  className="input"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={tab === 'channel' ? 'What will you broadcast to subscribers?' : 'What is this group about?'}
                />
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
                {isPublic ? <Hash size={14} /> : <Lock size={14} />}
                <span>{isPublic ? 'Public (discoverable in Explore)' : 'Private (invite link only)'}</span>
              </label>

              {tab === 'channel' && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <input type="checkbox" checked={allowComments} onChange={(e) => setAllowComments(e.target.checked)} />
                  <span>Allow subscriber reactions &amp; comments</span>
                </label>
              )}

              {people.length > 0 && (
                <div className="field">
                  <span className="field__label">Add initial {tab === 'channel' ? 'subscribers' : 'members'} ({selectedIds.length})</span>
                  <div className="list" style={{ maxHeight: 180, overflowY: 'auto' }}>
                    {people.map((p) => {
                      const active = selectedIds.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className={`list__row${active ? ' is-active' : ''}`}
                          onClick={() => toggleMember(p.id)}
                          style={{ justifyContent: 'space-between' }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Avatar name={p.full_name} src={p.avatar_url} size="sm" />
                            <span>{p.full_name}</span>
                          </span>
                          <span className="list__meta">{active ? 'Added' : `+ @${p.username}`}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button type="submit" className="btn btn-primary" disabled={submitting || !name.trim()}>
                {submitting ? <Loader2 size={16} className="btn-spin" /> : <Plus size={16} />}
                {tab === 'channel' ? 'Create Channel' : 'Create Group'}
              </button>
            </form>
          )}

          {tab === 'join' && (
            <form onSubmit={handleJoinCode} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label className="field">
                <span className="field__label">Invite code or public @handle</span>
                <input
                  className="input"
                  required
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="Paste invite code or @minichat"
                />
              </label>
              <button type="submit" className="btn btn-primary" disabled={submitting || !inviteCode.trim()}>
                {submitting ? <Loader2 size={16} className="btn-spin" /> : <Link2 size={16} />}
                Join Community
              </button>
            </form>
          )}
        </div>
      </aside>
    </div>
  );

  const host = typeof document !== 'undefined' ? document.querySelector('.shell__main') ?? document.body : null;
  return host ? createPortal(drawer, host) : drawer;
}
