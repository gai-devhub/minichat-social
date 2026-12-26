import { useEffect, useState, type FormEvent } from 'react';
import {
  Calendar,
  Camera,
  ExternalLink,
  Globe,
  GraduationCap,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Share2,
  Users,
  X,
} from 'lucide-react';

import { Avatar } from '../components/common/Avatar';
import { QrCodeBox } from '../components/auth/QrCodeBox';
import { useToast } from '../components/common/Toast';
import { openEditProfileDrawer } from '../components/profile/EditProfileDrawer';
import { useAuth } from '../lib/context';
import { shareProfileCard } from '../lib/shareProfile';
import { useWorkspace } from '../lib/socialStore';
import { regenerateQrCode, updateMe } from '../services/profile';
import { resolveMediaUrl, uploadFile } from '../services/upload';
import { Link } from '../lib/router';

function formatJoinedDate(raw?: string | null): string {
  if (!raw) return 'Recently';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

const AVAILABILITY_OPTIONS = [
  'Show Active',
  'Do Not Disturb',
  'Away',
  'Busy',
  'Appear Offline',
] as const;

const SUGGESTED_INTERESTS = [
  'Music',
  'Technology',
  'Travel',
  'Sports',
  'Gaming',
  'Art & Design',
  'Food',
  'Movies',
];

function normalizeAvailability(raw?: string | null): string {
  if (!raw || raw === 'Available') return 'Show Active';
  return raw;
}

export default function ProfilePage({ embedded = false, showQr = false }: { embedded?: boolean; showQr?: boolean }) {
  const { user, refreshUser } = useAuth();
  const { conversations } = useWorkspace();
  const { notify, notifyError } = useToast();
  const [regeneratingQr, setRegeneratingQr] = useState(false);
  const [savingAvailability, setSavingAvailability] = useState(false);
  const [interestDraft, setInterestDraft] = useState('');
  const [savingInterests, setSavingInterests] = useState(false);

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

  const handleAvailabilityChange = async (nextStatus: string) => {
    if (!user || savingAvailability) return;
    setSavingAvailability(true);
    try {
      await updateMe({ availability_status: nextStatus });
      await refreshUser();
      notify(`Availability set to ${nextStatus}`);
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not update availability');
    } finally {
      setSavingAvailability(false);
    }
  };

  const currentInterests = Array.isArray(user?.interests) ? user.interests : [];

  const handleAddInterest = async (rawValue?: string, event?: FormEvent) => {
    event?.preventDefault();
    if (!user || savingInterests) return;
    const cleaned = (rawValue ?? interestDraft).trim();
    if (!cleaned) return;
    if (currentInterests.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
      setInterestDraft('');
      return;
    }
    setSavingInterests(true);
    try {
      await updateMe({ interests: [...currentInterests, cleaned] });
      await refreshUser();
      if (rawValue === undefined) setInterestDraft('');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not save interest');
    } finally {
      setSavingInterests(false);
    }
  };

  const handleRemoveInterest = async (topic: string) => {
    if (!user || savingInterests) return;
    setSavingInterests(true);
    try {
      await updateMe({ interests: currentInterests.filter((item) => item !== topic) });
      await refreshUser();
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not remove interest');
    } finally {
      setSavingInterests(false);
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
        <div
          className="profile-hero__cover"
          style={
            user.cover_url
              ? {
                  backgroundImage: `linear-gradient(180deg, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0.42) 100%), url("${resolveMediaUrl(user.cover_url)}")`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }
              : undefined
          }
        />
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
              <select
                className="input"
                aria-label="Availability"
                value={normalizeAvailability(user.availability_status)}
                disabled={savingAvailability}
                onChange={(e) => void handleAvailabilityChange(e.target.value)}
                style={{ width: 'auto', padding: '4px 10px', fontSize: 12.5, minHeight: 0 }}
              >
                {AVAILABILITY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div className="row row--wrap profile-hero__meta">
              <span><MapPin size={14} /> {user.location || 'Location not set'}</span>
              {user.website && <span><Globe size={14} /> {user.website}</span>}
              <span><Calendar size={14} /> Joined {joinedLabel}</span>
            </div>
          </div>
          {stats}
        </div>
      </section>

      <div className="profile-sections">
        <section className="profile-section">
          <h3 className="profile-section__title" style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
            BIO
          </h3>
          <p className="profile-section__bio">{user.bio || 'Hey there! I am using MiniChat.'}</p>
        </section>

        {Array.isArray((user as any).education) && (user as any).education.length > 0 && (
          <section className="profile-section">
            <h3 className="profile-section__title" style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
              EDUCATION
            </h3>
            <div className="profile-modal__details">
              {(user as any).education.map((edu: any, idx: number) => {
                const school = edu.school || edu.institution || 'School';
                const sub = [edu.degree, edu.year].filter(Boolean).join(' · ');
                return (
                  <div key={`${school}-${idx}`} className="profile-modal__row">
                    <GraduationCap size={15} />
                    <div>
                      <strong>{school}</strong>
                      {sub && <span>{sub}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {Array.isArray((user as any).social_links) && (user as any).social_links.length > 0 && (
          <section className="profile-section">
            <h3 className="profile-section__title" style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
              SOCIALS
            </h3>
            <div className="interests-chips">
              {(user as any).social_links.map((item: any, idx: number) => {
                const rawUrl = String(item.url || '').trim();
                const href = rawUrl ? (/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`) : '';
                const label = item.platform || item.handle || rawUrl || 'Link';
                if (!href) return null;
                return (
                  <a
                    key={`${label}-${idx}`}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="interests-chip is-selected"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
                  >
                    <span>{label}</span>
                    <ExternalLink size={12} />
                  </a>
                );
              })}
            </div>
          </section>
        )}

        <section className="profile-section">
          <h3 className="profile-section__title" style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
            TOPICS &amp; INTERESTS
          </h3>
          {currentInterests.length > 0 && (
            <div className="interests-chips" style={{ marginBottom: 10 }}>
              {currentInterests.map((topic) => (
                <span key={topic} className="interests-chip is-selected" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {topic}
                  <button
                    type="button"
                    aria-label={`Remove ${topic}`}
                    disabled={savingInterests}
                    onClick={() => void handleRemoveInterest(topic)}
                    style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit', display: 'inline-flex' }}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <form className="row" style={{ gap: 8, marginBottom: 10 }} onSubmit={(e) => void handleAddInterest(undefined, e)}>
            <input
              className="input"
              value={interestDraft}
              onChange={(e) => setInterestDraft(e.target.value)}
              placeholder="Add an interest or topic..."
              disabled={savingInterests}
            />
            <button type="submit" className="btn btn-secondary btn-sm" disabled={savingInterests || !interestDraft.trim()}>
              <Plus size={14} />
              <span>Add</span>
            </button>
          </form>
          <div className="interests-chips">
            {SUGGESTED_INTERESTS.filter(
              (topic) => !currentInterests.some((item) => item.toLowerCase() === topic.toLowerCase()),
            ).map((topic) => (
              <button
                key={topic}
                type="button"
                className="interests-chip"
                disabled={savingInterests}
                onClick={() => void handleAddInterest(topic)}
              >
                + {topic}
              </button>
            ))}
          </div>
        </section>

        <section className="profile-section">
          <h3 className="profile-section__title" style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
            PERSONAL INFO
          </h3>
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
