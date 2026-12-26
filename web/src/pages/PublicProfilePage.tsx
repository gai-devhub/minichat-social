import { useEffect, useState } from 'react';
import {
  ExternalLink,
  Globe,
  GraduationCap,
  MapPin,
  MessageSquare,
  Share2,
  Users,
} from 'lucide-react';

import { Avatar } from '../components/common/Avatar';
import { QrCodeBox } from '../components/auth/QrCodeBox';
import { useToast } from '../components/common/Toast';
import { apiFetch } from '../lib/api';
import { resolveMediaUrl } from '../services/upload';
import { Link } from '../lib/router';
import { shareProfileCard } from '../lib/shareProfile';
import type { PublicProfile } from '../lib/types';

function normalizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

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
  const coverUrl = profile.cover_url ? resolveMediaUrl(profile.cover_url) : '';
  const educationList = Array.isArray(profile.education) ? profile.education : [];
  const socialLinks = Array.isArray(profile.social_links) ? profile.social_links : [];
  const interests = Array.isArray(profile.interests) ? profile.interests.filter(Boolean) : [];
  const websiteHref = profile.website ? normalizeExternalUrl(profile.website) : '';

  return (
    <main className="page settings-main" style={{ maxWidth: 680, margin: '28px auto' }}>
      <div className="profile-panel">
        <section className="profile-hero card">
          <div
            className="profile-hero__cover"
            style={
              coverUrl
                ? {
                    backgroundImage: `linear-gradient(180deg, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0.44) 100%), url("${coverUrl}")`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }
                : undefined
            }
          />
          <div className="profile-hero__content">
            <div className="profile-hero__avatar">
              <Avatar
                name={profile.full_name || profile.username}
                src={profile.avatar_url}
                size="xl"
                online={profile.is_online}
                showPresence
              />
            </div>
            <div className="profile-hero__info">
              <div className="row row--wrap" style={{ alignItems: 'center', gap: 10 }}>
                <h2 style={{ margin: 0 }}>{profile.full_name || profile.username}</h2>
                {profile.availability_status && (
                  <span
                    className="badge"
                    style={{
                      fontSize: 12,
                      padding: '3px 9px',
                      borderRadius: 999,
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    {profile.availability_status}
                  </span>
                )}
              </div>
              <div className="profile-hero__handle">
                <span>@{profile.username}</span>
              </div>
              <div className="row row--wrap profile-hero__meta">
                {profile.location && <span><MapPin size={14} /> {profile.location}</span>}
                {websiteHref && (
                  <a
                    href={websiteHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--accent)', textDecoration: 'none' }}
                  >
                    <Globe size={14} />
                    <span>{profile.website?.replace(/^https?:\/\//i, '')}</span>
                  </a>
                )}
                <span><Users size={14} /> {profile.people_connected_count ?? 0} contacts</span>
              </div>
            </div>
          </div>
        </section>

        <div className="profile-sections">
          <section className="profile-section">
            <h3 className="profile-section__title" style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
              BIO
            </h3>
            <p className="profile-section__bio">
              {profile.bio || 'Hey there! I am using MiniChat.'}
            </p>
          </section>

          {educationList.length > 0 && (
            <section className="profile-section">
              <h3 className="profile-section__title" style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
                EDUCATION
              </h3>
              <div className="profile-modal__details">
                {educationList.map((edu, idx) => {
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

          {socialLinks.length > 0 && (
            <section className="profile-section">
              <h3 className="profile-section__title" style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
                SOCIALS
              </h3>
              <div className="interests-chips">
                {socialLinks.map((item, idx) => {
                  const href = item.url ? normalizeExternalUrl(item.url) : '';
                  const label = item.platform || item.handle || item.url || 'Link';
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

          {interests.length > 0 && (
            <section className="profile-section">
              <h3 className="profile-section__title" style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
                TOPICS &amp; INTERESTS
              </h3>
              <div className="interests-chips">
                {interests.map((topic) => (
                  <span key={topic} className="interests-chip is-selected">
                    {topic}
                  </span>
                ))}
              </div>
            </section>
          )}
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
