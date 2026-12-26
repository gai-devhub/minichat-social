import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Check, Copy, Loader2, Plus, QrCode, RefreshCw, Share2, Trash2, Users } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { QrCodeBox } from '../auth/QrCodeBox';
import { useToast } from '../common/Toast';
import { useAuth } from '../../lib/context';
import type { Conversation, DirectoryEmployee } from '../../lib/types';
import {
  addTeamMember,
  generateCommunityInviteLink,
  removeTeamMember,
  updateTeamPolicies,
} from '../../services/chats';
import { discoverPeople as fetchDirectory } from '../../services/contacts';
import { resolveMediaUrl } from '../../services/upload';

export function GroupProfileModal({
  open,
  conversation,
  onClose,
  onRefresh,
}: {
  open: boolean;
  conversation: Conversation | null;
  onClose: () => void;
  onRefresh?: () => Promise<void> | void;
}) {
  const { user } = useAuth();
  const { notify, notifyError } = useToast();
  const [addingOpen, setAddingOpen] = useState(false);
  const [directory, setDirectory] = useState<DirectoryEmployee[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState<string | null | undefined>(conversation?.invite_code);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showQr, setShowQr] = useState(false);

  useEffect(() => {
    setInviteCode(conversation?.invite_code);
    setShowQr(false);
  }, [conversation?.invite_code, conversation?.id]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open || !conversation) return null;

  const members = conversation.members ?? [];
  const isCurrentUserAdmin = members.some(
    (m) => m.user_id === user?.id && (m.role === 'owner' || m.role === 'admin'),
  );
  const createdText = conversation.created_at
    ? new Date(conversation.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : 'Recently';

  const openAddMember = async () => {
    setAddingOpen((prev) => !prev);
    if (directory.length === 0) {
      try {
        setDirectory(await fetchDirectory());
      } catch (error) {
        notifyError(error instanceof Error ? error.message : 'Could not load directory');
      }
    }
  };

  const handleAddMember = async (person: DirectoryEmployee) => {
    setBusyId(person.id);
    try {
      await addTeamMember(conversation.id, person.id, 'member');
      await onRefresh?.();
      notify(`Added ${person.full_name}`);
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not add member');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveMember = async (memberId: string, name: string) => {
    setBusyId(memberId);
    try {
      await removeTeamMember(conversation.id, memberId);
      await onRefresh?.();
      notify(`Removed ${name}`);
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not remove member');
    } finally {
      setBusyId(null);
    }
  };

  const isChannel = conversation.conversation_type === 'channel';
  const kindLabel = isChannel ? 'Channel' : 'Group';
  const inviteUrl = inviteCode ? `https://minichat.app/join/${inviteCode}` : '';
  const coverSrc = conversation.cover_url ? resolveMediaUrl(conversation.cover_url) : '';

  const handleGenerateLink = async () => {
    setGeneratingLink(true);
    try {
      const res = await generateCommunityInviteLink(conversation.id);
      setInviteCode(res.invite_code);
      await onRefresh?.();
      notify('Invite link updated');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not generate invite link');
    } finally {
      setGeneratingLink(false);
    }
  };

  const handleCopyLink = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      notifyError('Could not copy link');
    }
  };

  const handleTogglePolicy = async (
    key: 'membersCanMessage' | 'mediaSharing' | 'requireAdminApproval',
    val: boolean,
  ) => {
    if (!isCurrentUserAdmin) return;
    try {
      await updateTeamPolicies(conversation.id, {
        membersCanMessage: key === 'membersCanMessage' ? val : (conversation.members_can_message ?? !isChannel),
        mediaSharing: key === 'mediaSharing' ? val : (conversation.media_sharing ?? true),
        requireAdminApproval: key === 'requireAdminApproval' ? val : Boolean(conversation.require_admin_approval),
      });
      await onRefresh?.();
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not update permissions');
    }
  };

  const existingIds = new Set(members.map((m) => m.user_id));
  const addable = directory.filter((p) => !existingIds.has(p.id));

  const drawer = (
    <div
      className="profile-drawer-backdrop notifications-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${kindLabel} info`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="profile-drawer">
        <div className="profile-drawer__body">
          <div
            className="profile-modal__hero"
            style={
              coverSrc
                ? {
                    backgroundImage: `linear-gradient(180deg, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0.58) 100%), url("${coverSrc}")`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    color: '#FFFFFF',
                  }
                : undefined
            }
          >
            <div className="profile-modal__hero-inner">
              <Avatar name={conversation.name} src={conversation.avatar_url} size="xl" />
              <div className="profile-modal__hero-text">
                <h3>{conversation.name}</h3>
                <span className="profile-modal__role">
                  <Users size={13} style={{ marginRight: 4, verticalAlign: '-2px' }} />
                  {members.length} {isChannel ? (members.length === 1 ? 'subscriber' : 'subscribers') : (members.length === 1 ? 'member' : 'members')}
                </span>
                <span className="profile-modal__role">
                  <Calendar size={13} style={{ marginRight: 4, verticalAlign: '-2px' }} />
                  Created {createdText}
                </span>
              </div>
            </div>
          </div>

          <section className="profile-drawer__block">
            <h4>About</h4>
            <p className="profile-modal__about">
              {conversation.team_about || conversation.description || `No ${kindLabel.toLowerCase()} description provided.`}
            </p>
          </section>

          <section className="profile-drawer__block">
            <div className="profile-modal__section-head">
              <h4>Invite Link</h4>
              {isCurrentUserAdmin && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={generatingLink}
                  onClick={() => void handleGenerateLink()}
                >
                  <RefreshCw size={13} className={generatingLink ? 'btn-spin' : undefined} />
                  <span>{inviteUrl ? 'Regenerate' : 'Generate'}</span>
                </button>
              )}
            </div>
            {inviteUrl ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <span
                    style={{
                      flex: 1,
                      fontSize: 13.5,
                      color: 'var(--primary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    title={inviteUrl}
                  >
                    {inviteUrl}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      title="Copy invite link"
                      aria-label="Copy invite link"
                      onClick={() => void handleCopyLink()}
                      style={{ padding: 6 }}
                    >
                      {copiedLink ? <Check size={16} color="#10B981" /> : <Copy size={16} />}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      title="Share invite link"
                      aria-label="Share invite link"
                      onClick={() => {
                        if (navigator.share) {
                          void navigator.share({
                            title: conversation.name,
                            text: `Join ${conversation.name} on MiniChat: ${inviteUrl}`,
                            url: inviteUrl,
                          }).catch(() => {});
                        } else {
                          void handleCopyLink();
                        }
                      }}
                      style={{ padding: 6 }}
                    >
                      <Share2 size={16} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      title="Show QR code"
                      aria-label="Show invite QR code"
                      onClick={() => setShowQr((prev) => !prev)}
                      style={{ padding: 6, color: showQr ? 'var(--primary)' : undefined }}
                    >
                      <QrCode size={16} />
                    </button>
                  </div>
                </div>
                {showQr && (
                  <div
                    className="card card--pad linked-qr-card"
                    style={{ alignItems: 'center', textAlign: 'center', gap: 8 }}
                  >
                    <QrCodeBox value={inviteUrl} size={172} />
                    <span className="card__hint">
                      Scan with MiniChat to join this {kindLabel.toLowerCase()}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className="profile-modal__about">
                {isCurrentUserAdmin
                  ? `Click Generate to create a working invite link for this ${kindLabel.toLowerCase()}.`
                  : 'No invite link has been generated yet.'}
              </p>
            )}
          </section>

          <section className="profile-drawer__block">
            <h4>Permissions</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {!isChannel && (
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Members can send messages</span>
                  <input
                    type="checkbox"
                    disabled={!isCurrentUserAdmin}
                    checked={conversation.members_can_message !== false}
                    onChange={(e) => void handleTogglePolicy('membersCanMessage', e.target.checked)}
                  />
                </label>
              )}
              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                <span>Allow media &amp; file sharing</span>
                <input
                  type="checkbox"
                  disabled={!isCurrentUserAdmin}
                  checked={conversation.media_sharing !== false}
                  onChange={(e) => void handleTogglePolicy('mediaSharing', e.target.checked)}
                />
              </label>
              {!isChannel && (
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Require admin approval to join</span>
                  <input
                    type="checkbox"
                    disabled={!isCurrentUserAdmin}
                    checked={Boolean(conversation.require_admin_approval)}
                    onChange={(e) => void handleTogglePolicy('requireAdminApproval', e.target.checked)}
                  />
                </label>
              )}
            </div>
          </section>

          <section className="profile-drawer__block">
            <div className="profile-modal__section-head">
              <h4>Members ({members.length})</h4>
              {isCurrentUserAdmin && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void openAddMember()}>
                  <Plus size={14} /> Add member
                </button>
              )}
            </div>

            {addingOpen && isCurrentUserAdmin && (
              <div className="profile-modal__add-list">
                {addable.length ? addable.map((person) => (
                    <button
                    key={person.id}
                    type="button"
                    className={`profile-modal__member-row is-clickable${busyId === person.id ? ' is-loading' : ''}`}
                    disabled={busyId === person.id}
                    onClick={() => void handleAddMember(person)}
                  >
                    <Avatar name={person.full_name} src={person.avatar_url} size="sm" />
                    <div className="profile-modal__member-info">
                      <strong>{person.full_name}</strong>
                      <span>@{person.username}{person.bio ? ` · ${person.bio}` : ''}</span>
                    </div>
                    {busyId === person.id ? <Loader2 size={15} className="btn-spin" /> : <Plus size={15} />}
                  </button>
                )) : (
                  <p className="profile-modal__about">Everyone you can add is already here.</p>
                )}
              </div>
            )}

            <div className="profile-modal__members">
              {members.map((member) => {
                const memberName = member.user?.full_name || member.user?.username || 'Member';
                const isSelf = member.user_id === user?.id;
                return (
                  <div key={member.id} className="profile-modal__member-row">
                    <Avatar name={memberName} src={member.user?.avatar_url} size="sm" />
                    <div className="profile-modal__member-info">
                      <strong>{memberName}{isSelf ? ' (You)' : ''}</strong>
                      <span>
                        {member.role === 'owner'
                          ? 'Owner'
                          : member.role === 'admin'
                            ? 'Admin'
                            : member.role === 'subscriber'
                              ? 'Subscriber'
                              : 'Member'}
                      </span>
                    </div>
                    {isCurrentUserAdmin && !isSelf && (
                      <button
                        type="button"
                        className={`profile-modal__remove-btn${busyId === member.user_id ? ' is-loading' : ''}`}
                        disabled={busyId === member.user_id}
                        onClick={() => void handleRemoveMember(member.user_id, memberName)}
                        title={`Remove ${memberName}`}
                        aria-label={`Remove ${memberName}`}
                      >
                        {busyId === member.user_id ? <Loader2 size={14} className="btn-spin" /> : <Trash2 size={14} />}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </aside>
    </div>
  );

  const host = typeof document !== 'undefined' ? document.querySelector('.shell__main') ?? document.body : null;
  return host ? createPortal(drawer, host) : drawer;
}
