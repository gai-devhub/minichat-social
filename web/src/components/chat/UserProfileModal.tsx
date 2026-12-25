import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AtSign,
  Calendar,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Users,
  Video,
} from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { apiFetch } from '../../lib/api';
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
  availability_status?: string;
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
  const aboutText = dbUser?.bio || conversation.profile_role || '';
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
          <div className="profile-drawer__hero">
            <div className="profile-drawer__hero-inner">
              <div className="profile-drawer__avatar">
                <Avatar name={fullName} src={avatarUrl} size="xl" online={conversation.online} showPresence />
              </div>
              <div className="profile-drawer__identity">
                <h3>{fullName}</h3>
                {handle && <span className="profile-drawer__handle">{handle}</span>}
                <div className="profile-drawer__actions">
                  <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
                    <MessageCircle size={14} /> Message
                  </button>
                  {onStartCall && (
                    <>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => { onClose(); onStartCall('voice'); }}>
                        <Phone size={14} /> Voice
                      </button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => { onClose(); onStartCall('video'); }}>
                        <Video size={14} /> Video
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {aboutText && (
            <section className="profile-drawer__block">
              <h4>About</h4>
              <p className="profile-modal__about">{aboutText}</p>
            </section>
          )}

          <section className="profile-drawer__block">
            <h4>Details</h4>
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
                <Users size={15} />
                <div>
                  <span>Contacts</span>
                  <strong>{dbUser?.people_connected_count ?? 0}</strong>
                </div>
              </div>
              <div className="profile-modal__row">
                <Calendar size={15} />
                <div>
                  <span>Joined</span>
                  <strong>{joinedText}</strong>
                </div>
              </div>
            </div>
          </section>

          {Array.isArray(dbUser?.interests) && dbUser.interests.length > 0 && (
            <section className="profile-drawer__block">
              <h4>Interests &amp; Topics</h4>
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
