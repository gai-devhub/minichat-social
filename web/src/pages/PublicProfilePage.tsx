import { useEffect, useState } from 'react';
import {
  Globe,
  MapPin,
  MessageSquare,
  Share2,
  Users,
} from 'lucide-react';

import { Avatar } from '../components/common/Avatar';
import { CurvedCardBackground } from '../components/common/CurvedCardBackground';
import { QrCodeBox } from '../components/auth/QrCodeBox';
import { useToast } from '../components/common/Toast';
import { apiFetch } from '../lib/api';
import { Link } from '../lib/router';
import { shareProfileCard } from '../lib/shareProfile';
import type { PublicProfile } from '../lib/types';

export default function PublicProfilePage({ username }: { username: string }) {
  const { notify, notifyError } = useToast();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiFetch<PublicProfile>(`/auth/public/profile/${encodeURIComponent(username)}`)
      .then((data) => {
        if (active) setProfile(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Profile not found');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [username]);

  const handleShare = async () => {
    if (!profile) return;
    try {
      const outcome = await shareProfileCard(profile);
      if (outcome === 'copied') notify('Profile card link copied to clipboard');
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Could not share profile');
    }
  };

  if (loading) {
    return (
      <main className="auth-only-state">
        <div className="auth-spinner" aria-label="Loading profile" />
      </main>
    );
  }

  if (error || !profile) {
    return (
      <main className="page" style={{ maxWidth: 640, margin: '40px auto' }}>
        <section className="card card--pad">
          <h1 className="page__title">Profile not found</h1>
          <p className="page__subtitle">{error || 'This MiniChat profile link is unavailable.'}</p>
          <Link className="btn btn-primary" to="/">Open MiniChat</Link>
        </section>
      </main>
    );
  }

  const qrValue = profile.qr_code || `minichat:user:${profile.username}`;
  return (
    <main className="page settings-main" style={{ maxWidth: 680, margin: '28px auto' }}>
      <div className="profile-panel">
        <section className="profile-hero card">
          <CurvedCardBackground borderRadius={20} />
          <div className="profile-hero__cover" />
          <div className="profile-hero__content">
            <div className="profile-hero__avatar">
              <Avatar name={profile.full_name || profile.username} src={profile.avatar_url} size="xl" online={profile.is_online} showPresence />
            </div>
            <div className="profile-hero__info">
              <h2>{profile.full_name || profile.username}</h2>
              <div className="profile-hero__handle">
                <span>@{profile.username}</span>
              </div>
              <div className="row row--wrap profile-hero__meta">
                {profile.location && <span><MapPin size={14} /> {profile.location}</span>}
                {profile.website && <span><Globe size={14} /> {profile.website}</span>}
                <span><Users size={14} /> {profile.people_connected_count ?? 0} contacts</span>
              </div>
            </div>
          </div>
        </section>

        <div className="profile-sections">
          <section className="profile-section">
            <h3 className="profile-section__title">About</h3>
            <p className="profile-section__bio">
              {profile.bio || 'Hey there! I am using MiniChat.'}
            </p>
          </section>
        </div>

        <section className="card card--pad linked-qr-card" style={{ marginTop: 20 }}>
          <QrCodeBox value={qrValue} size={184} />
          <span className="card__hint">Scan with MiniChat to connect with @{profile.username}</span>
          <div className="row row--wrap" style={{ gap: 10, justifyContent: 'center' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleShare()}>
              <Share2 size={14} />
              <span>Share Profile</span>
            </button>
            <Link className="btn btn-primary btn-sm" to="/messages">
              <MessageSquare size={14} />
              <span>Open MiniChat</span>
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
