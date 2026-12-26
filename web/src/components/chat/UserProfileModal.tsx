import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AtSign,
  Calendar,
  ExternalLink,
  Globe,
  GraduationCap,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Users,
  Video,
} from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { apiFetch } from '../../lib/api';
import { resolveMediaUrl } from '../../services/upload';
import type { Conversation } from '../../lib/types';

interface DbUserDetails {
  id?: string;
  full_name?: string;
  username?: string;
  email?: string;
  phone?: string;
  location?: string;
  website?: string;
  bio?: string;
  avatar_url?: string;
  cover_url?: string;
  availability_status?: string;
  education?: Array<{ school?: string; institution?: string; degree?: string; year?: string }>;
  social_links?: Array<{ platform?: string; url?: string; handle?: string }>;
  interests?: string[];
  created_at?: string;
  people_connected_count?: number;
}

export function UserProfileModal({
  open,
  conversation,
  onClose,
  onStartCall,
}: {
  open: boolean;
  conversation: Conversation | null;
  onClose: () => void;
  onStartCall?: (type: 'voice' | 'video') => void;
}) {
  const [dbUser, setDbUser] = useState<DbUserDetails | null>(null);

  useEffect(() => {
    if (!open || !conversation) {
      setDbUser(null);
      return;
    }
    const identifier = conversation.username?.replace(/^@/, '') || conversation.peer_user_id || conversation.id;
    if (!identifier) return;

    let active = true;
    apiFetch<DbUserDetails>(`/auth/users/${encodeURIComponent(identifier.trim())}`)
      .then((data) => {
        if (active) setDbUser(data);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [open, conversation]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open || !conversation) return null;

  const fullName = dbUser?.full_name || conversation.name;
  const username = dbUser?.username || conversation.username?.replace(/^@/, '') || '';
  const handle = username ? `@${username}` : '';
  const avatarUrl = dbUser?.avatar_url || conversation.avatar_url;
  const coverSrc = dbUser?.cover_url ? resolveMediaUrl(dbUser.cover_url) : '';
  const aboutText = dbUser?.bio || conversation.profile_role || '';
  const educationList = Array.isArray(dbUser?.education) ? dbUser.education : [];
  const socialLinks = Array.isArray(dbUser?.social_links) ? dbUser.social_links : [];
  const joinedText = dbUser?.created_at
    ? new Date(dbUser.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    : 'Member';

  const drawer = (
    <div
      className="profile-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${fullName} profile`}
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
                    height: 150,
                    backgroundImage: `linear-gradient(180deg, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0.44) 100%), url("${coverSrc}")`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }
                : { height: 120 }
            }
          />
          <div className="profile-drawer__hero" style={{ paddingTop: 0 }}>
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: -38, marginBottom: 10 }}>
              <div
                className="profile-drawer__avatar"
                style={{
                  borderRadius: 18,
                  border: '3.5px solid var(--bg-surface, var(--bg))',
                  overflow: 'hidden',
                  background: 'var(--bg-elevated)',
                }}
              >
                <Avatar name={fullName} src={avatarUrl} size="xl" online={conversation.online} showPresence />
              </div>
              <div className="profile-drawer__actions" style={{ marginTop: 0 }}>
                <button type="button" className="btn btn-secondary btn-sm" title="Message" onClick={onClose}>
                  <MessageCircle size={15} />
                </button>
                {onStartCall && (
                  <>
                    <button type="button" className="btn btn-secondary btn-sm" title="Voice call" onClick={() => { onClose(); onStartCall('voice'); }}>
                      <Phone size={15} />
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" title="Video call" onClick={() => { onClose(); onStartCall('video'); }}>
                      <Video size={15} />
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="profile-drawer__identity">
              <h3>{fullName}</h3>
              {handle && <span className="profile-drawer__handle">{handle}</span>}
            </div>
          </div>

          <section className="profile-drawer__block">
            <h4 style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
              BIO
            </h4>
            <p className="profile-modal__about">{aboutText || 'Hey there! I am using MiniChat.'}</p>
          </section>

          <section className="profile-drawer__block">
            <h4 style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
              PERSONAL INFO
            </h4>
            <div className="profile-modal__details">
              {handle && (
                <div className="profile-modal__row">
                  <AtSign size={15} />
                  <div>
                    <span>Username</span>
                    <strong>{handle}</strong>
                  </div>
                </div>
              )}
              {dbUser?.phone && (
                <div className="profile-modal__row">
                  <Phone size={15} />
                  <div>
                    <span>Phone</span>
                    <strong>{dbUser.phone}</strong>
                  </div>
                </div>
              )}
              {dbUser?.email && (
                <div className="profile-modal__row">
                  <Mail size={15} />
                  <div>
                    <span>Email</span>
                    <strong>{dbUser.email}</strong>
                  </div>
                </div>
              )}
              <div className="profile-modal__row">
                <MapPin size={15} />
                <div>
                  <span>Location</span>
                  <strong>{dbUser?.location || 'Not set'}</strong>
                </div>
              </div>
              {dbUser?.availability_status && (
                <div className="profile-modal__row">
                  <Users size={15} />
                  <div>
                    <span>Availability</span>
                    <strong>{dbUser.availability_status}</strong>
                  </div>
                </div>
              )}
              {dbUser?.website && (
                <div className="profile-modal__row">
                  <Globe size={15} />
                  <div>
                    <span>Website</span>
                    <strong>{dbUser.website}</strong>
                  </div>
                </div>
              )}
              <div className="profile-modal__row">
                <Calendar size={15} />
                <div>
                  <span>Joined</span>
                  <strong>{joinedText}</strong>
                </div>
              </div>
            </div>
          </section>

          {educationList.length > 0 && (
            <section className="profile-drawer__block">
              <h4 style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
                EDUCATION
              </h4>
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
            <section className="profile-drawer__block">
              <h4 style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
                SOCIALS
              </h4>
              <div className="interests-chips">
                {socialLinks.map((item, idx) => {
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

          {Array.isArray(dbUser?.interests) && dbUser.interests.length > 0 && (
            <section className="profile-drawer__block">
              <h4 style={{ color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 11.5 }}>
                TOPICS &amp; INTERESTS
              </h4>
              <div className="interests-chips">
                {dbUser.interests.map((topic) => (
                  <span key={topic} className="interests-chip is-selected">
                    {topic}
                  </span>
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
