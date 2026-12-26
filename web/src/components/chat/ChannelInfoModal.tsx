import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  BellOff,
  Check,
  Copy,
  LogOut,
  Megaphone,
  QrCode,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { QrCodeBox } from '../auth/QrCodeBox';
import { useToast } from '../common/Toast';
import { useAuth } from '../../lib/context';
import type { Conversation } from '../../lib/types';
import {
  generateCommunityInviteLink,
  leaveCommunity,
  updateConversationSettings,
  updateTeamPolicies,
} from '../../services/chats';
import { resolveMediaUrl } from '../../services/upload';

export function ChannelInfoModal({
  open,
  conversation,
  onClose,
  onRefresh,
  onLeft,
}: {
  open: boolean;
  conversation: Conversation | null;
  onClose: () => void;
  onRefresh?: () => Promise<void> | void;
  onLeft?: () => void;
}) {
  const { user } = useAuth();
  const { notify, notifyError } = useToast();
  const [inviteCode, setInviteCode] = useState<string | null | undefined>(conversation?.invite_code);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [muted, setMuted] = useState(Boolean(conversation?.is_muted));
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    setInviteCode(conversation?.invite_code);
    setMuted(Boolean(conversation?.is_muted));
    setShowQr(false);
  }, [conversation?.id, conversation?.invite_code, conversation?.is_muted]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const members = useMemo(() => conversation?.members ?? [], [conversation?.members]);
  const admins = useMemo(
    () => members.filter((m) => m.role === 'owner' || m.role === 'admin'),
    [members],
  );
  const isAdmin = useMemo(
    () => admins.some((a) => a.user_id === user?.id),
    [admins, user?.id],
  );

  if (!open || !conversation) return null;

  const isOfficial =
    conversation.handle?.toLowerCase() === 'minichat' ||
    conversation.username?.replace(/^@/, '').toLowerCase() === 'minichat' ||
    conversation.name.trim().toLowerCase() === 'minichat updates';

  const coverSrc = conversation.cover_url ? resolveMediaUrl(conversation.cover_url) : '';
  const publicHandle = conversation.handle
    ? `@${conversation.handle.replace(/^@/, '')}`
    : conversation.username
      ? `@${conversation.username.replace(/^@/, '')}`
      : '';
  const inviteUrl = inviteCode
    ? `https://minichat.app/join/${inviteCode}`
    : publicHandle
      ? `https://minichat.app/${publicHandle.replace(/^@/, '')}`
      : '';
  const subscriberCount = conversation.member_count ?? members.length;

  const handleToggleMute = async () => {
    const next = !muted;
    setMuted(next);
    try {
      await updateConversationSettings(conversation.id, {
        is_muted: next,
        disappearing_seconds: (conversation.disappearing_seconds ?? 0) as 0 | 86400 | 604800,
      });
      await onRefresh?.();
      notify(next ? 'Channel muted' : 'Channel unmuted');
    } catch {
      setMuted(!next);
      notifyError('Could not update mute setting');
    }
  };

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      notify('Invite link copied');
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      notifyError('Could not copy link');
    }
  };

  const handleShareChannel = async () => {
    const link = inviteUrl || publicHandle || conversation.name;
    const text = `Subscribe to ${conversation.name} on MiniChat: ${link}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: conversation.name, text, url: inviteUrl || undefined });
        return;
      } catch {
        // fall through to copy
      }
    }
    await handleCopyInvite();
  };

  const handleGenerateInvite = async () => {
    setGeneratingLink(true);
    try {
      const res = await generateCommunityInviteLink(conversation.id);
      setInviteCode(res.invite_code);
      await onRefresh?.();
      notify('Invite link updated');
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Could not generate invite link');
    } finally {
      setGeneratingLink(false);
    }
  };

  const handleLeave = async () => {
    if (leaving) return;
    setLeaving(true);
    try {
      await leaveCommunity(conversation.id);
      await onRefresh?.();
      onClose();
      onLeft?.();
      notify(`Left ${conversation.name}`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Could not leave channel');
    } finally {
      setLeaving(false);
    }
  };

  const handleToggleMediaSharing = async (val: boolean) => {
    if (!isAdmin) return;
    try {
      await updateTeamPolicies(conversation.id, {
        membersCanMessage: false,
        mediaSharing: val,
        requireAdminApproval: false,
      });
      await onRefresh?.();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Could not update channel settings');
    }
  };

  const drawer = (
    <div
      className="profile-drawer-backdrop notifications-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${conversation.name} channel info`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="profile-drawer">
        <div className="profile-drawer__body">
          <div
            className="profile-hero__cover"
            style={
              coverSrc
                ? {
                    height: 164,
                    backgroundImage: `linear-gradient(180deg, rgba(0,0,0,0.32) 0%, rgba(0,0,0,0.48) 100%), url("${coverSrc}")`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }
                : { height: 140 }
            }
          />

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: -38, padding: '0 20px 16px' }}>
            <div
              style={{
                borderRadius: 20,
                border: '3.5px solid var(--bg-surface, var(--bg))',
                overflow: 'hidden',
                background: 'var(--bg-elevated)',
              }}
            >
              {conversation.avatar_url ? (
                <Avatar name={conversation.name} src={conversation.avatar_url} size="xl" />
              ) : (
                <div style={{ width: 72, height: 72, display: 'grid', placeItems: 'center', color: 'var(--accent)' }}>
                  <Megaphone size={28} />
                </div>
              )}
            </div>
            <h3 style={{ margin: '10px 0 4px', fontSize: 19 }}>{conversation.name}</h3>
            <span className="profile-modal__role" style={{ fontSize: 13 }}>
              {isOfficial ? 'Official Channel' : conversation.is_public ? 'Public Channel' : 'Private Channel'}
              {' · '}
              {subscriberCount} {subscriberCount === 1 ? 'subscriber' : 'subscribers'}
            </span>

            <div style={{ display: 'flex', gap: 8, width: '100%', marginTop: 14 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => void handleToggleMute()}
              >
                {muted ? <BellOff size={15} /> : <Bell size={15} />}
                <span>{muted ? 'Unmute' : 'Mute'}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => void handleShareChannel()}
              >
                <Share2 size={15} />
                <span>Share</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ flex: 1, justifyContent: 'center', color: '#ef4444' }}
                disabled={leaving}
                onClick={() => void handleLeave()}
              >
                <LogOut size={15} />
                <span>Leave</span>
              </button>
            </div>
          </div>

          <section className="profile-drawer__block">
            <h4 style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
              CHANNEL DETAILS
            </h4>
            <p className="profile-modal__about">
              {conversation.team_about || conversation.description || 'Broadcast channel on MiniChat.'}
            </p>
            {publicHandle && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>Public Handle</div>
                <div style={{ fontSize: 14, color: 'var(--accent)', fontWeight: 500 }}>{publicHandle}</div>
              </div>
            )}
          </section>

          <section className="profile-drawer__block">
            <div className="profile-modal__section-head">
              <h4 style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
                INVITE LINK
              </h4>
              {isAdmin && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={generatingLink}
                  onClick={() => void handleGenerateInvite()}
                >
                  <RefreshCw size={13} className={generatingLink ? 'btn-spin' : undefined} />
                  <span>{inviteCode ? 'Regenerate' : 'Generate'}</span>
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
                      color: 'var(--accent)',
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
                      onClick={() => void handleCopyInvite()}
                      style={{ padding: 6 }}
                    >
                      {copiedLink ? <Check size={16} color="#10B981" /> : <Copy size={16} />}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      title="Share invite link"
                      aria-label="Share invite link"
                      onClick={() => void handleShareChannel()}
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
                      style={{ padding: 6, color: showQr ? 'var(--accent)' : undefined }}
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
                    <span className="card__hint">Scan with MiniChat to subscribe to {conversation.name}</span>
                  </div>
                )}
              </div>
            ) : (
              <p className="profile-modal__about">No invite link generated yet.</p>
            )}
          </section>

          {isAdmin && (
            <section className="profile-drawer__block">
              <h4 style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
                PERMISSIONS
              </h4>
              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                <span>Media &amp; file broadcasts</span>
                <input
                  type="checkbox"
                  checked={conversation.media_sharing !== false}
                  onChange={(e) => void handleToggleMediaSharing(e.target.checked)}
                />
              </label>
            </section>
          )}

          {admins.length > 0 && (
            <section className="profile-drawer__block">
              <h4 style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
                ADMINISTRATORS ({admins.length})
              </h4>
              <div className="list">
                {admins.map((admin) => (
                  <div key={admin.user_id} className="list__row">
                    <Avatar name={admin.user?.full_name || admin.user?.username || 'Admin'} src={admin.user?.avatar_url} size="sm" />
                    <div className="list__body">
                      <span className="list__title">{admin.user?.full_name || admin.user?.username || 'Admin'}</span>
                      {admin.user?.username && <span className="list__meta">@{admin.user.username}</span>}
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>
                      {admin.role === 'owner' ? 'Owner' : 'Admin'}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );

  const host = typeof document !== 'undefined' ? document.querySelector('.shell__main') ?? document.body : null;
  return host ? createPortal(drawer, host) : drawer;
}
