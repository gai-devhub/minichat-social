import { useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Check, Loader2, X } from 'lucide-react';

import { useAuth } from '../../lib/context';
import { updateMe } from '../../services/profile';
import { uploadFile } from '../../services/upload';
import { Avatar } from '../common/Avatar';
import { useToast } from '../common/Toast';

export const OPEN_EDIT_PROFILE_EVENT = 'minichat:open-edit-profile';

export function openEditProfileDrawer() {
  window.dispatchEvent(new CustomEvent(OPEN_EDIT_PROFILE_EVENT));
}

interface EditProfileDrawerProps {
  open: boolean;
  onClose: () => void;
}

const AVAILABILITY_OPTIONS = [
  'Show Active',
  'Do Not Disturb',
  'Away',
  'Busy',
  'Appear Offline',
] as const;

export function EditProfileDrawer({ open, onClose }: EditProfileDrawerProps) {
  const { user, refreshUser } = useAuth();
  const { notify, notifyError } = useToast();
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url ?? '');
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [username, setUsername] = useState(user?.username ? `@${user.username.replace(/^@/, '')}` : '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [location, setLocation] = useState(user?.location ?? '');
  const [website, setWebsite] = useState(user?.website ?? '');
  const [availabilityStatus, setAvailabilityStatus] = useState(
    !user?.availability_status || user.availability_status === 'Available'
      ? 'Show Active'
      : user.availability_status,
  );
  const [interests, setInterests] = useState<string[]>(Array.isArray(user?.interests) ? user.interests : []);
  const [interestInput, setInterestInput] = useState('');

  useEffect(() => {
    if (!open || !user) return;
    setAvatarUrl(user.avatar_url ?? '');
    setFullName(user.full_name ?? '');
    setUsername(user.username ? `@${user.username.replace(/^@/, '')}` : '');
    setBio(user.bio ?? '');
    setLocation(user.location ?? '');
    setWebsite(user.website ?? '');
    setAvailabilityStatus(
      !user.availability_status || user.availability_status === 'Available'
        ? 'Show Active'
        : user.availability_status,
    );
    setInterests(Array.isArray(user.interests) ? user.interests : []);
    setInterestInput('');
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && !saving && !uploadingAvatar) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, uploadingAvatar, onClose]);

  if (!open || !user) return null;

  const busy = saving || uploadingAvatar;

  const handlePickAvatar = async (file?: File) => {
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const uploaded = await uploadFile(file);
      setAvatarUrl(uploaded.url);
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not upload photo');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !fullName.trim()) return;
    setSaving(true);
    try {
      const cleanUsername = username.trim().replace(/^@/, '');
      await updateMe({
        full_name: fullName.trim(),
        ...(cleanUsername ? { username: cleanUsername } : {}),
        bio: bio.trim() || null,
        avatar_url: avatarUrl || null,
        location: location.trim() || null,
        website: website.trim() || null,
        availability_status: availabilityStatus,
        interests,
      });
      await refreshUser();
      onClose();
      notify('Profile updated');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not update your profile');
    } finally {
      setSaving(false);
    }
  };

  const drawer = (
    <div
      className="profile-drawer-backdrop notifications-drawer-backdrop"
      role="presentation"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <aside
        className="profile-drawer notifications-drawer event-drawer edit-profile-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Edit Profile"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="notifications-drawer__header">
          <div>
            <h2>Edit Profile</h2>
            <p className="calls-drawer__sub">Customize how friends see you on MiniChat.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} disabled={busy} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form className="notifications-drawer__body stack" onSubmit={(e) => void saveProfile(e)}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <Avatar name={fullName || user.username} src={avatarUrl} size="lg" />
            <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
              {uploadingAvatar ? <Loader2 size={14} className="btn-spin" /> : <Camera size={14} />}
              <span>{uploadingAvatar ? 'Uploading…' : 'Change photo'}</span>
              <input
                type="file"
                accept="image/*"
                hidden
                disabled={busy}
                onChange={(e) => void handlePickAvatar(e.target.files?.[0])}
              />
            </label>
          </div>

          <label className="field">
            <span className="field__label">Display name</span>
            <input className="input" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </label>

          <label className="field">
            <span className="field__label">Username</span>
            <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="@username" />
          </label>

          <label className="field">
            <span className="field__label">Bio</span>
            <textarea
              className="input"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Hey there! I am using MiniChat."
            />
          </label>

          <label className="field">
            <span className="field__label">Location</span>
            <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City, Country" />
          </label>

          <label className="field">
            <span className="field__label">Website</span>
            <input className="input" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://example.com" />
          </label>

          <label className="field">
            <span className="field__label">Availability</span>
            <select
              className="input"
              value={availabilityStatus}
              onChange={(e) => setAvailabilityStatus(e.target.value)}
            >
              {AVAILABILITY_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>

          <div className="field">
            <span className="field__label">Interests &amp; Topics</span>
            {interests.length > 0 && (
              <div className="interests-chips" style={{ marginBottom: 6 }}>
                {interests.map((topic) => (
                  <span key={topic} className="interests-chip is-selected" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {topic}
                    <button
                      type="button"
                      onClick={() => setInterests((prev) => prev.filter((item) => item !== topic))}
                      style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit', display: 'inline-flex' }}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="row" style={{ gap: 6 }}>
              <input
                className="input"
                value={interestInput}
                onChange={(e) => setInterestInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const cleaned = interestInput.trim();
                    if (cleaned && !interests.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
                      setInterests((prev) => [...prev, cleaned]);
                    }
                    setInterestInput('');
                  }
                }}
                placeholder="Add an interest and press Enter"
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  const cleaned = interestInput.trim();
                  if (cleaned && !interests.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
                    setInterests((prev) => [...prev, cleaned]);
                  }
                  setInterestInput('');
                }}
              >
                Add
              </button>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={busy || !fullName.trim()}>
            {saving ? <Loader2 size={15} className="btn-spin" /> : <Check size={15} />}
            <span>{saving ? 'Saving…' : 'Save profile'}</span>
          </button>
        </form>
      </aside>
    </div>
  );

  const host = typeof document !== 'undefined' ? document.querySelector('.shell__main') ?? document.body : null;
  return host ? createPortal(drawer, host) : drawer;
}
