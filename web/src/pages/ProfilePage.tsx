import { useEffect, useState } from 'react';
import {
  Calendar,
  Camera,
  Globe,
  Mail,
  MapPin,
  Pencil,
  Phone,
  RefreshCw,
  Share2,
  Users,
} from 'lucide-react';

import { Avatar } from '../components/common/Avatar';
import { CurvedCardBackground } from '../components/common/CurvedCardBackground';
import { QrCodeBox } from '../components/auth/QrCodeBox';
import { useToast } from '../components/common/Toast';
import { openEditProfileDrawer } from '../components/profile/EditProfileDrawer';
import { useAuth } from '../lib/context';
import { shareProfileCard } from '../lib/shareProfile';
import { useWorkspace } from '../lib/socialStore';
import { regenerateQrCode, updateMe } from '../services/profile';
import { uploadFile } from '../services/upload';
import { Link } from '../lib/router';

function formatJoinedDate(raw?: string | null): string {
  if (!raw) return 'Recently';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export default function ProfilePage({ embedded = false, showQr = false }: { embedded?: boolean; showQr?: boolean }) {
  const { user, refreshUser } = useAuth();
  const { conversations } = useWorkspace();
  const { notify, notifyError } = useToast();
  const [regeneratingQr, setRegeneratingQr] = useState(false);

  useEffect(() => {
    void refreshUser().catch(() => {});
  }, [refreshUser]);

  const uploadAvatar = async (file?: File) => {
    if (!file) return;
    try {
      const uploaded = await uploadFile(file);
      await updateMe({ avatar_url: uploaded.url });
      await refreshUser();
      notify('Profile photo updated');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not update your photo');
    }
  };

  const regenerateProfileQr = async () => {
    setRegeneratingQr(true);
    try {
      await regenerateQrCode();
      await refreshUser();
      notify('Profile QR code regenerated');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not regenerate QR code');
    } finally {
      setRegeneratingQr(false);
    }
  };

  const handleShareProfile = async () => {
    if (!user) return;
    try {
      const outcome = await shareProfileCard(user);
      if (outcome === 'copied') notify('Profile card copied to clipboard');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not share profile');
    }
  };

  if (!user) return null;

  const myQrValue = user.qr_code
    ? user.qr_code
    : user.username
      ? `minichat:user:${user.username}`
      : '';

  const joinedLabel = formatJoinedDate(user.created_at);

  const stats = (
    <div className="profile-hero__stats">
      <div><strong>{user.messages_sent_count ?? 0}</strong><span>Messages</span></div>
      <div><strong>{user.people_connected_count ?? 0}</strong><span>Contacts</span></div>
      <div><strong>{conversations.length}</strong><span>Chats</span></div>
    </div>
  );

  return (
    <div className={embedded ? 'profile-panel' : 'page'}>
      {!embedded && (
        <header className="page__header">
          <div>
            <div className="page__eyebrow">MiniChat</div>
            <h1 className="page__title">My profile</h1>
            <p className="page__subtitle">Share your @username or QR code so friends can connect with you.</p>
          </div>
          <div className="page__actions">
            <Link className="btn btn-secondary" to="/settings/appearance">Settings</Link>
            <button type="button" className="btn btn-secondary" onClick={() => void handleShareProfile()}><Share2 size={15} /> Share</button>
            <button type="button" className="btn btn-primary" onClick={openEditProfileDrawer}><Pencil size={15} /> Edit profile</button>
          </div>
        </header>
      )}

      {showQr && myQrValue && (
        <section className="linked-qr-card" style={{ marginBottom: 16 }}>
          <QrCodeBox value={myQrValue} size={184} />
          <span className="card__hint">@{user.username} · Scan to view profile &amp; connect</span>
          <div className="row row--wrap" style={{ gap: 8, justifyContent: 'center' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleShareProfile()}>
              <Share2 size={13} />
              <span>Share Profile</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={regeneratingQr} onClick={() => void regenerateProfileQr()}>
              <RefreshCw size={13} className={regeneratingQr ? 'btn-spin' : undefined} />
              <span>Reset QR</span>
            </button>
          </div>
        </section>
      )}

      <section className="profile-hero card">
        <CurvedCardBackground borderRadius={20} />
        <div className="profile-hero__cover" />
        <div className="profile-hero__content">
          <div className="profile-hero__avatar">
            <Avatar name={user.full_name} src={user.avatar_url} size="xl" online showPresence />
            <label className="profile-hero__camera" title="Upload photo">
              <Camera size={15} />
              <input type="file" accept="image/*" hidden onChange={(e) => void uploadAvatar(e.target.files?.[0])} />
            </label>
          </div>
          <div className="profile-hero__info">
            <h2>{user.full_name}</h2>
            <div className="profile-hero__handle">
              <span>@{user.username}</span>
              {user.availability_status && <span>{user.availability_status}</span>}
            </div>
            <div className="row row--wrap profile-hero__meta">
              {user.location && <span><MapPin size={14} /> {user.location}</span>}
              {user.website && <span><Globe size={14} /> {user.website}</span>}
              <span><Calendar size={14} /> Joined {joinedLabel}</span>
            </div>
          </div>
          {stats}
        </div>
      </section>

      <div className="profile-sections">
        <section className="profile-section">
          <h3 className="profile-section__title">About</h3>
          <p className="profile-section__bio">{user.bio || 'Hey there! I am using MiniChat.'}</p>
        </section>

        <section className="profile-section">
          <h3 className="profile-section__title">Account Details</h3>
          <div className="profile-modal__details">
            <div className="profile-modal__row">
              <Mail size={15} />
              <div><span>Email</span><strong>{user.email}</strong></div>
            </div>
            {user.phone && (
              <div className="profile-modal__row">
                <Phone size={15} />
                <div><span>Phone</span><strong>{user.phone}</strong></div>
              </div>
            )}
            <div className="profile-modal__row">
              <Users size={15} />
              <div><span>Contacts</span><strong>{user.people_connected_count ?? 0}</strong></div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
