import { useState, type FormEvent } from 'react';
import { Check, Eye, EyeOff, KeyRound, RotateCcw, Send } from 'lucide-react';

import { useToast } from '../common/Toast';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/context';
import { SettingsGroup, SettingsRow, SettingsSaveFab, ToggleRow } from './SettingsControls';

const NOTIF_KEY = '@minichat_web_notification_preferences';
const NOTIF_DETAILS_KEY = '@minichat_web_notification_details';
const LANG_KEY = '@minichat_web_language';
const CONNECTED_KEY = '@minichat_web_connected_accounts';

const DEFAULT_NOTIF_DETAILS = {
  privateChats: true,
  groups: true,
  channels: true,
  inAppSounds: true,
  inAppVibrate: true,
  inAppPreview: true,
  includeMutedChats: false,
  countUnreadMessages: true,
  contactJoined: true,
  pinnedMessages: true,
};

const LANGUAGES = [
  { code: 'en', label: 'English (US)', native: 'English' },
  { code: 'en-gb', label: 'English (UK)', native: 'English' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'de', label: 'German', native: 'Deutsch' },
  { code: 'it', label: 'Italian', native: 'Italiano' },
  { code: 'pt', label: 'Portuguese', native: 'Português' },
  { code: 'ru', label: 'Russian', native: 'Русский' },
  { code: 'ja', label: 'Japanese', native: '日本語' },
  { code: 'ko', label: 'Korean', native: '한국어' },
  { code: 'zh', label: 'Chinese', native: '中文' },
  { code: 'ar', label: 'Arabic', native: 'العربية' },
];

export function NotificationsPanel() {
  const { notify, notifyError } = useToast();
  const [permission, setPermission] = useState(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );
  const [desktopEnabled, setDesktopEnabled] = useState(
    () =>
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted' &&
      localStorage.getItem(NOTIF_KEY) === 'true',
  );
  const [details, setDetails] = useState(() => {
    try {
      const raw = localStorage.getItem(NOTIF_DETAILS_KEY);
      return raw ? { ...DEFAULT_NOTIF_DETAILS, ...JSON.parse(raw) } : DEFAULT_NOTIF_DETAILS;
    } catch {
      return DEFAULT_NOTIF_DETAILS;
    }
  });

  const updateDetail = (patch: Partial<typeof DEFAULT_NOTIF_DETAILS>) => {
    const next = { ...details, ...patch };
    setDetails(next);
    localStorage.setItem(NOTIF_DETAILS_KEY, JSON.stringify(next));
  };

  const setDesktopNotifications = async (nextEnabled: boolean) => {
    if (!nextEnabled) {
      localStorage.setItem(NOTIF_KEY, 'false');
      setDesktopEnabled(false);
      return;
    }
    if (typeof Notification === 'undefined') {
      notifyError('Desktop notifications are not supported by this browser');
      return;
    }
    try {
      const nextPermission =
        permission === 'granted' ? permission : await Notification.requestPermission();
      setPermission(nextPermission);
      if (nextPermission !== 'granted') {
        notifyError('Allow notifications in your browser to enable desktop alerts');
        return;
      }
      localStorage.setItem(NOTIF_KEY, 'true');
      setDesktopEnabled(true);
      notify('Desktop notifications enabled');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not enable desktop notifications');
    }
  };

  return (
    <div className="stack">
      <SettingsGroup
        title="Desktop Alerts"
        description={`Browser permission: ${permission}.`}
      >
        <ToggleRow
          title="Show Desktop Notifications"
          hint="Show alerts for new messages while MiniChat is in the background."
          checked={desktopEnabled}
          onChange={(value) => void setDesktopNotifications(value)}
        />
      </SettingsGroup>

      <SettingsGroup title="Message Notifications">
        <ToggleRow
          title="Private Chats"
          checked={details.privateChats}
          onChange={(v) => updateDetail({ privateChats: v })}
        />
        <ToggleRow
          title="Groups"
          checked={details.groups}
          onChange={(v) => updateDetail({ groups: v })}
        />
        <ToggleRow
          title="Channels"
          checked={details.channels}
          onChange={(v) => updateDetail({ channels: v })}
        />
      </SettingsGroup>

      <SettingsGroup title="In-App Notifications">
        <ToggleRow
          title="In-App Sounds"
          checked={details.inAppSounds}
          onChange={(v) => updateDetail({ inAppSounds: v })}
        />
        <ToggleRow
          title="In-App Alerts"
          checked={details.inAppVibrate}
          onChange={(v) => updateDetail({ inAppVibrate: v })}
        />
        <ToggleRow
          title="In-App Preview"
          checked={details.inAppPreview}
          onChange={(v) => updateDetail({ inAppPreview: v })}
        />
      </SettingsGroup>

      <SettingsGroup title="Badge Counter & Events">
        <ToggleRow
          title="Include Muted Chats"
          checked={details.includeMutedChats}
          onChange={(v) => updateDetail({ includeMutedChats: v })}
        />
        <ToggleRow
          title="Count Unread Messages"
          checked={details.countUnreadMessages}
          onChange={(v) => updateDetail({ countUnreadMessages: v })}
        />
        <ToggleRow
          title="Contact Joined"
          checked={details.contactJoined}
          onChange={(v) => updateDetail({ contactJoined: v })}
        />
        <ToggleRow
          title="Pinned Messages"
          checked={details.pinnedMessages}
          onChange={(v) => updateDetail({ pinnedMessages: v })}
        />
      </SettingsGroup>

      <div>
        <button
          type="button"
          className="btn btn-danger btn-sm"
          onClick={() => {
            setDetails(DEFAULT_NOTIF_DETAILS);
            localStorage.setItem(NOTIF_DETAILS_KEY, JSON.stringify(DEFAULT_NOTIF_DETAILS));
            notify('Notification preferences reset');
          }}
        >
          <RotateCcw size={14} /> Reset All Notifications
        </button>
      </div>
    </div>
  );
}

export function LanguagePanel() {
  const { notify } = useToast();
  const [selected, setSelected] = useState(() => localStorage.getItem(LANG_KEY) || 'en');

  const choose = (code: string, label: string) => {
    setSelected(code);
    localStorage.setItem(LANG_KEY, code);
    notify(`Language set to ${label}`);
  };

  return (
    <SettingsGroup
      title="Display Language"
      description="Choose your preferred language for MiniChat."
    >
      <div className="language-list">
        {LANGUAGES.map((lang) => {
          const active = selected === lang.code;
          return (
            <button
              key={lang.code}
              type="button"
              className={`language-row${active ? ' is-active' : ''}`}
              onClick={() => choose(lang.code, lang.label)}
            >
              <div>
                <strong>{lang.label}</strong>
                <span>{lang.native}</span>
              </div>
              {active && <Check size={16} color="var(--primary)" />}
            </button>
          );
        })}
      </div>
    </SettingsGroup>
  );
}

export function ConnectedAccountsPanel() {
  const { user } = useAuth();
  const { notify } = useToast();
  const [connected, setConnected] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(CONNECTED_KEY);
      return raw ? JSON.parse(raw) : { google: true, apple: false, linkedin: false, github: false };
    } catch {
      return { google: true, apple: false, linkedin: false, github: false };
    }
  });

  const providers = [
    { id: 'google', name: 'Google', detail: connected.google ? user?.email || 'Connected' : 'Not connected' },
    { id: 'apple', name: 'Apple', detail: connected.apple ? 'Connected' : 'Not connected' },
    { id: 'linkedin', name: 'LinkedIn', detail: connected.linkedin ? 'Connected' : 'Not connected' },
    { id: 'github', name: 'GitHub', detail: connected.github ? 'Connected' : 'Not connected' },
  ];

  const toggle = (id: string, name: string) => {
    const next = { ...connected, [id]: !connected[id] };
    setConnected(next);
    localStorage.setItem(CONNECTED_KEY, JSON.stringify(next));
    notify(next[id] ? `${name} connected` : `${name} disconnected`);
  };

  return (
    <SettingsGroup
      title="Connected Providers"
      description="Link external accounts for quicker sign-in and profile verification."
    >
      {providers.map((provider) => {
        const isConnected = Boolean(connected[provider.id]);
        return (
          <SettingsRow
            key={provider.id}
            icon={<KeyRound size={16} />}
            title={provider.name}
            hint={provider.detail}
            control={
              <button
                type="button"
                className={`btn btn-sm ${isConnected ? 'btn-secondary' : 'btn-primary'}`}
                onClick={() => toggle(provider.id, provider.name)}
              >
                {isConnected ? 'Disconnect' : 'Connect'}
              </button>
            }
          />
        );
      })}
    </SettingsGroup>
  );
}

export function ChangePasswordPanel() {
  const { user } = useAuth();
  const { notify, notifyError } = useToast();
  const [step, setStep] = useState<'email' | 'code' | 'password'>('email');
  const [email, setEmail] = useState(user?.email ?? '');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const sendCode = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      notifyError('Enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: cleaned }),
      });
      setEmail(cleaned);
      setStep('code');
      notify(`Verification code sent to ${cleaned}`);
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not send verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const verifyCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanedCode = code.trim();
    if (cleanedCode.length !== 6) {
      notifyError('Enter the 6-digit verification code.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/auth/verify-reset-code', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase(), code: cleanedCode }),
      });
      setCode(cleanedCode);
      setStep('password');
      notify('Email verified. Choose your new password.');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Invalid or expired verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (newPassword.length < 6) {
      notifyError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      notifyError('New passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          code: code.trim(),
          new_password: newPassword,
        }),
      });
      notify('Password updated successfully.');
      setStep('email');
      setCode('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not update password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="stack">
      <SettingsGroup
        title="Update Password"
        description={
          step === 'email'
            ? 'Enter your email address to receive a 6-digit verification code.'
            : step === 'code'
              ? `Enter the 6-digit verification code sent to ${email}.`
              : 'Email verified. Enter and confirm your new password.'
        }
      >
        {step === 'email' && (
          <form className="stack settings-form" onSubmit={(event) => void sendCode(event)}>
            <label className="field">
              <span className="field__label">Email Address</span>
              <input
                type="email"
                className="input"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@company.com"
                required
              />
            </label>
            <SettingsSaveFab
              saving={submitting}
              label="Send verification code"
              icon={<Send size={18} />}
            />
          </form>
        )}

        {step === 'code' && (
          <form className="stack settings-form" onSubmit={(event) => void verifyCode(event)}>
            <div className="field">
              <span className="field__label">6-Digit Verification Code</span>
              <div className="otp-container">
                <div className="otp-row" aria-hidden="true">
                  {[0, 1, 2, 3, 4, 5].map((idx) => {
                    const char = code[idx] || '';
                    const isActive = idx === Math.min(code.length, 5);
                    return (
                      <div
                        key={idx}
                        className={`otp-box${char || isActive ? ' is-active' : ''}`}
                      >
                        <span className={char ? 'otp-digit' : 'otp-digit is-empty'}>
                          {char || '•'}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <input
                  className="otp-hidden-input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  aria-label="6-Digit Verification Code"
                  autoFocus
                  required
                />
              </div>
            </div>
            <div className="row" style={{ marginTop: 14 }}>
              <button type="button" className="btn btn-secondary" disabled={submitting} onClick={() => void sendCode()}>
                Resend code
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={submitting}
                onClick={() => {
                  setCode('');
                  setStep('email');
                }}
              >
                Change email
              </button>
            </div>
            <SettingsSaveFab saving={submitting} label="Verify code" />
          </form>
        )}

        {step === 'password' && (
          <form className="stack settings-form" onSubmit={(event) => void submitPassword(event)}>
            <PasswordField
              label="New Password"
              value={newPassword}
              shown={showNew}
              onToggle={() => setShowNew((v) => !v)}
              onChange={setNewPassword}
            />
            <PasswordField
              label="Confirm New Password"
              value={confirmPassword}
              shown={showConfirm}
              onToggle={() => setShowConfirm((v) => !v)}
              onChange={setConfirmPassword}
            />
            <div className="row">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={submitting}
                onClick={() => {
                  setNewPassword('');
                  setConfirmPassword('');
                  setStep('email');
                }}
              >
                Start over
              </button>
            </div>
            <SettingsSaveFab saving={submitting} label="Update password" />
          </form>
        )}
      </SettingsGroup>
    </div>
  );
}

function PasswordField({
  label,
  value,
  shown,
  onToggle,
  onChange,
}: {
  label: string;
  value: string;
  shown: boolean;
  onToggle: () => void;
  onChange: (value: string) => void;
}) {
  return (
    <label className="field">
      <span className="field__label">{label}</span>
      <div className="password-field-wrap">
        <input
          className="input"
          type={shown ? 'text' : 'password'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required
        />
        <button
          type="button"
          className="password-field-wrap__toggle"
          onClick={onToggle}
          aria-label={shown ? 'Hide password' : 'Show password'}
        >
          {shown ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>
    </label>
  );
}
