import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  CloudDownload,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Film,
  Gauge,
  Image,
  KeyRound,
  Laptop,
  Leaf,
  Loader2,
  Lock,
  Mail,
  Mic,
  PlayCircle,
  RefreshCw,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  TimerReset,
  Trash2,
  Video,
  XCircle,
} from 'lucide-react';

import { EmptyState, LoadingBlock } from '../common/EmptyState';
import { QrCodeBox } from '../auth/QrCodeBox';
import { Modal } from '../common/Modal';
import { useToast } from '../common/Toast';
import { useAsyncData } from '../../hooks/useAsyncData';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/context';
import { shareProfileCard } from '../../lib/shareProfile';
import type { ActiveSession, DataSettings, PrivacySettings, StatusSettings } from '../../lib/types';
import {
  changeTwoStepPassword,
  clearCache,
  deleteAccount,
  disableTwoStep,
  exportPersonalData,
  fetchDataSettings,
  fetchLinkedDevices,
  fetchPrivacy,
  fetchSessions,
  revokeSession,
  setupTwoStep,
  unlinkLinkedDevice,
  updateDataSettings,
  updatePrivacy,
} from '../../services/profile';
import { fetchStatusSettings, updateStatusSettings } from '../../services/status';
import {
  clearWebLocalCache,
  formatByteSize,
  getWebLocalCacheBytes,
  mergeWebLocalCacheIntoSettings,
  saveCachedWebDataSettings,
} from '../../services/dataSettings';
import { clearWebDownloadedMedia } from '../../services/downloadServices';
import { ErrorState, SelectRow, SettingsGroup, SettingsRow, SettingsSaveFab, ToggleRow } from './SettingsControls';

export function LinkedDevicesPanel({ showMyQr = false }: { showMyQr?: boolean }) {
  const { user, refreshUser } = useAuth();
  const linked = useAsyncData(fetchLinkedDevices);
  const { notify, notifyError } = useToast();
  const [regeneratingQr, setRegeneratingQr] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const regenerateMyQr = async () => {
    setRegeneratingQr(true);
    try {
      await apiFetch('/auth/qr/regenerate', { method: 'POST' });
      await refreshUser();
      notify('QR code regenerated');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not regenerate QR code');
    } finally {
      setRegeneratingQr(false);
    }
  };

  const handleUnlink = async (deviceId: string, deviceName: string) => {
    setRevokingId(deviceId);
    try {
      await unlinkLinkedDevice(deviceId);
      notify(`Unlinked ${deviceName}`);
      linked.reload();
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not unlink device');
    } finally {
      setRevokingId(null);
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

  const myQrValue = user?.qr_code
    ? user.qr_code
    : user?.username
      ? `minichat:user:${user.username}`
      : '';
  const devices = linked.data ?? [];

  return (
    <div className="stack">
      {showMyQr && myQrValue && (
        <SettingsGroup
          title="My QR Code"
          description="Share this personal QR code so teammates can connect with you."
        >
          <div className="linked-qr-card">
            <QrCodeBox value={myQrValue} size={188} />
            <span className="card__hint">@{user?.username} · {user?.qr_code}</span>
            <div className="row row--wrap" style={{ gap: 8, justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void handleShareProfile()}
              >
                <Share2 size={13} />
                <span>Share Profile</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={regeneratingQr}
                onClick={() => void regenerateMyQr()}
              >
                <RefreshCw size={13} />
                <span>{regeneratingQr ? 'Regenerating…' : 'Regenerate QR'}</span>
              </button>
            </div>
          </div>
        </SettingsGroup>
      )}

      <SettingsGroup
        title="Linked Devices"
        description="Devices linked to your account via QR code."
      >
        {linked.isLoading ? (
          <LoadingBlock height={140} />
        ) : linked.error ? (
          <ErrorState message={linked.error} onRetry={linked.reload} />
        ) : devices.length > 0 ? (
          devices.map((device) => (
            <SettingsRow
              key={device.id}
              icon={<Laptop size={16} />}
              title={device.device_name}
              hint={
                device.linked_at
                  ? `Linked ${new Date(device.linked_at).toLocaleDateString()}`
                  : 'Linked via QR'
              }
              control={
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={revokingId === device.id}
                  onClick={() => void handleUnlink(device.id, device.device_name)}
                >
                  {revokingId === device.id ? 'Unlinking…' : 'Unlink'}
                </button>
              }
            />
          ))
        ) : (
          <p className="card__hint">No linked devices yet.</p>
        )}
      </SettingsGroup>
    </div>
  );
}

export function PrivacyPanel() {
  const privacy = useAsyncData(fetchPrivacy);
  const { notify, notifyError } = useToast();
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useState<PrivacySettings>();
  const data = values ?? privacy.data;

  const save = async (patch: Partial<PrivacySettings>) => {
    if (!data) return;
    const next = { ...data, ...patch };
    setValues(next);
    setSaving(true);
    try {
      setValues(await updatePrivacy(patch));
      notify('Privacy settings saved');
    } catch (error) {
      setValues(data);
      notifyError(error instanceof Error ? error.message : 'Could not save privacy settings');
    } finally {
      setSaving(false);
    }
  };

  if (privacy.isLoading) return <LoadingBlock height={220} />;
  if (privacy.error) return <ErrorState message={privacy.error} onRetry={privacy.reload} />;
  if (!data) return null;

  return (
    <div className="stack">
      <SettingsGroup title="Privacy" description="Control who can see your profile details.">
        <SelectRow
          title="Phone Number"
          value={data.phone_privacy}
          options={['Everybody', 'My Contacts', 'Nobody']}
          disabled={saving}
          onChange={(value) => void save({ phone_privacy: value })}
        />
        <SelectRow
          title="Last Seen & Online"
          value={data.last_seen_privacy}
          options={['Everybody', 'My Contacts', 'Nobody']}
          disabled={saving}
          onChange={(value) => void save({ last_seen_privacy: value })}
        />
        <SelectRow
          title="Profile Photo"
          value={data.profile_photo_privacy}
          options={['Everybody', 'My Contacts', 'Nobody']}
          disabled={saving}
          onChange={(value) => void save({ profile_photo_privacy: value })}
        />
      </SettingsGroup>

      <SettingsGroup title="Security">
        <SettingsRow
          title="Two-Step Verification"
          hint="Add an extra verification password at sign-in."
          to="/settings/two-factor"
        />
        <SettingsRow
          title="Active Sessions"
          hint="Review and sign out signed-in devices."
          to="/settings/active-sessions"
        />
      </SettingsGroup>

      <SettingsGroup title="Advanced">
        <SelectRow
          title="Delete Account If Away For"
          value={data.delete_account_away_for}
          options={['1 month', '6 months', '1 year']}
          disabled={saving}
          onChange={(value) => void save({ delete_account_away_for: value })}
        />
        <SettingsRow
          title="Data & Storage Settings"
          hint="Export your personal data or delete your account."
          to="/settings/data-settings"
        />
      </SettingsGroup>
    </div>
  );
}

export function TwoFactorPanel() {
  const { user, refreshUser } = useAuth();
  const { notify, notifyError } = useToast();
  const [modalMode, setModalMode] = useState<'setup' | 'change' | 'disable' | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPwd, setCurrentPwd] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState(user?.recovery_email ?? '');
  const [editingEmail, setEditingEmail] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [saving, setSaving] = useState(false);
  const enabled = Boolean(user?.two_step_verification);

  const closeModal = () => {
    setModalMode(null);
    setPassword('');
    setConfirmPassword('');
    setCurrentPwd('');
    setShowPwd(false);
  };

  const submitModal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || !modalMode) return;
    if ((modalMode === 'setup' || modalMode === 'change') && password.length < 6) {
      notifyError('Verification password must be at least 6 characters.');
      return;
    }
    if ((modalMode === 'setup' || modalMode === 'change') && password !== confirmPassword) {
      notifyError('Passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      if (modalMode === 'disable') {
        await disableTwoStep(password);
        notify('Two-step verification disabled');
      } else if (modalMode === 'change') {
        await changeTwoStepPassword(currentPwd, password);
        notify('Verification password updated');
      } else {
        await setupTwoStep(password, recoveryEmail.trim() || undefined);
        notify('Two-step verification enabled');
      }
      await refreshUser();
      closeModal();
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not update two-step verification');
    } finally {
      setSaving(false);
    }
  };

  const toggleEditEmail = async () => {
    if (!editingEmail) {
      setEditingEmail(true);
      return;
    }
    setSaving(true);
    try {
      await updatePrivacy({ recovery_email: recoveryEmail.trim() || null });
      await refreshUser();
      setEditingEmail(false);
      notify('Recovery email updated');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not update recovery email');
    } finally {
      setSaving(false);
    }
  };

  if (modalMode !== null) {
    return (
      <div className="stack twofactor-panel">
        <SettingsGroup
          title={
            modalMode === 'disable'
              ? 'Turn Off Verification'
              : modalMode === 'change'
                ? 'Change Verification Password'
                : 'Set Up Two-Step Verification'
          }
          description={
            modalMode === 'disable'
              ? 'Enter your current verification password to turn off two-step verification.'
              : modalMode === 'change'
                ? 'Enter your current verification password and choose a new one (at least 6 characters).'
                : 'Create an extra verification password (at least 6 characters) required when signing in on new devices.'
          }
        >
          <form className="stack settings-form twofactor-modal-form" autoComplete="off" onSubmit={(event) => void submitModal(event)}>
            {modalMode === 'change' && (
              <label className="field">
                <span className="field__label">Current verification password</span>
                <div className="twofactor-input-wrap">
                  <input
                    className="input"
                    type={showPwd ? 'text' : 'password'}
                    name="two_step_current"
                    autoComplete="off"
                    value={currentPwd}
                    onChange={(event) => setCurrentPwd(event.target.value)}
                    placeholder="Enter current password"
                    required
                  />
                  <button
                    type="button"
                    className="twofactor-input-wrap__eye"
                    onClick={() => setShowPwd((v) => !v)}
                    aria-label={showPwd ? 'Hide password' : 'Show password'}
                  >
                    {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
            )}

            <label className="field">
              <span className="field__label">
                {modalMode === 'disable' ? 'Verification password' : 'New verification password'}
              </span>
              <div className="twofactor-input-wrap">
                <input
                  className="input"
                  type={showPwd ? 'text' : 'password'}
                  name="two_step_secret"
                  autoComplete="new-password"
                  minLength={modalMode === 'disable' ? 1 : 6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={modalMode === 'disable' ? 'Enter verification password' : 'At least 6 characters'}
                  required
                />
                <button
                  type="button"
                  className="twofactor-input-wrap__eye"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label={showPwd ? 'Hide password' : 'Show password'}
                >
                  {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            {(modalMode === 'setup' || modalMode === 'change') && (
              <label className="field">
                <span className="field__label">Confirm verification password</span>
                <div className="twofactor-input-wrap">
                  <input
                    className="input"
                    type={showPwd ? 'text' : 'password'}
                    name="two_step_confirm"
                    autoComplete="new-password"
                    minLength={6}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="Re-enter verification password"
                    required
                  />
                </div>
                {confirmPassword.length > 0 && password !== confirmPassword && (
                  <span className="twofactor-field-error">Passwords do not match</span>
                )}
              </label>
            )}

            {modalMode === 'setup' && (
              <label className="field">
                <span className="field__label">
                  Recovery email <span className="card__hint">(optional)</span>
                </span>
                <input
                  className="input"
                  type="email"
                  name="two_step_recovery"
                  autoComplete="off"
                  value={recoveryEmail}
                  onChange={(event) => setRecoveryEmail(event.target.value)}
                  placeholder="you@example.com"
                />
              </label>
            )}

            <div className="row">
              <button type="button" className="btn btn-secondary" onClick={closeModal} disabled={saving}>
                Cancel
              </button>
            </div>
            <SettingsSaveFab
              saving={saving}
              label={
                modalMode === 'disable'
                  ? 'Turn Off Verification'
                  : modalMode === 'change'
                    ? 'Update Password'
                    : 'Enable Two-Step'
              }
            />
          </form>
        </SettingsGroup>
      </div>
    );
  }

  return (
    <div className="stack twofactor-panel">
      <div className="twofactor-hero">
        <div className="twofactor-hero__circle">
          {enabled ? <ShieldCheck size={34} /> : <Shield size={34} />}
        </div>
        <h3 className="twofactor-hero__title">Two-Step Verification</h3>
        <p className="twofactor-hero__sub">
          {enabled
            ? 'Your account has an extra layer of protection. A password will be required on each new login.'
            : 'Add an extra password that will be required every time you sign in on a new device.'}
        </p>
      </div>

      <div className={`twofactor-status${enabled ? ' is-on' : ''}`}>
        {enabled ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
        <span>{enabled ? 'Two-Step Verification is ON' : 'Two-Step Verification is OFF'}</span>
      </div>

      <SettingsGroup
        title="Verification"
        description={
          enabled
            ? 'You can change your password or disable two-step verification. Note: disabling it will reduce your account security.'
            : 'Once set, you will need to enter this password each time you log into MiniChat on a new device.'
        }
      >
        {enabled ? (
          <>
            <button type="button" className="settings-row settings-row--action" onClick={() => setModalMode('change')}>
              <div className="settings-row__lead">
                <span className="settings-row__icon"><KeyRound size={16} /></span>
                <div className="settings-row__body">
                  <div className="settings-row__title">Change Password</div>
                </div>
              </div>
              <div className="settings-row__control">
                <ChevronRight size={16} className="settings-row__chevron" />
              </div>
            </button>
            <button type="button" className="settings-row settings-row--action is-danger" onClick={() => setModalMode('disable')}>
              <div className="settings-row__lead">
                <span className="settings-row__icon"><Shield size={16} /></span>
                <div className="settings-row__body">
                  <div className="settings-row__title">Turn Off Verification</div>
                </div>
              </div>
              <div className="settings-row__control">
                <ChevronRight size={16} className="settings-row__chevron" />
              </div>
            </button>
          </>
        ) : (
          <button type="button" className="settings-row settings-row--action is-primary" onClick={() => setModalMode('setup')}>
            <div className="settings-row__lead">
              <span className="settings-row__icon"><ShieldCheck size={16} /></span>
              <div className="settings-row__body">
                <div className="settings-row__title">Set Up Verification</div>
              </div>
            </div>
            <div className="settings-row__control">
              <ChevronRight size={16} className="settings-row__chevron" />
            </div>
          </button>
        )}
      </SettingsGroup>

      {enabled && (
        <SettingsGroup
          title="Recovery"
          description="If you forget your two-step password, MiniChat will send a reset link to this address."
        >
          <div className="settings-row">
            <div className="settings-row__lead">
              <span className="settings-row__icon"><Mail size={16} /></span>
              <div className="settings-row__body">
                <div className="settings-row__title">Recovery Email</div>
                {editingEmail ? (
                  <input
                    className="input"
                    type="email"
                    value={recoveryEmail}
                    onChange={(event) => setRecoveryEmail(event.target.value)}
                    placeholder="you@example.com"
                  />
                ) : (
                  <div className="settings-row__hint">{recoveryEmail || 'None configured'}</div>
                )}
              </div>
            </div>
            <div className="settings-row__control">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={saving}
                onClick={() => void toggleEditEmail()}
              >
                {editingEmail ? 'Done' : 'Edit'}
              </button>
            </div>
          </div>
        </SettingsGroup>
      )}

      <SettingsGroup title="How It Works">
        <div className="twofactor-steps">
          {[
            { icon: <Smartphone size={15} />, text: 'You log in with your email and password as usual.' },
            { icon: <Lock size={15} />, text: 'MiniChat then asks for your second verification password.' },
            { icon: <ShieldCheck size={15} />, text: 'Only you know this password — even MiniChat cannot see it.' },
          ].map((item, idx) => (
            <div key={idx} className="twofactor-step">
              <span className="twofactor-step__num">{idx + 1}</span>
              <span className="twofactor-step__icon">{item.icon}</span>
              <span className="twofactor-step__text">{item.text}</span>
            </div>
          ))}
        </div>
      </SettingsGroup>
    </div>
  );
}

export function SessionsPanel() {
  const sessions = useAsyncData(fetchSessions);
  const { notify, notifyError } = useToast();
  const [saving, setSaving] = useState(false);

  const revoke = async (session: ActiveSession) => {
    setSaving(true);
    try {
      await revokeSession(session.id);
      sessions.setData((sessions.data ?? []).filter((item) => item.id !== session.id));
      notify('Session signed out');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not sign out this session');
    } finally {
      setSaving(false);
    }
  };

  if (sessions.isLoading) return <LoadingBlock height={220} />;
  if (sessions.error) return <ErrorState message={sessions.error} onRetry={sessions.reload} />;

  const currentSessions = (sessions.data ?? []).filter((s) => s.is_current);
  const otherSessions = (sessions.data ?? []).filter((s) => !s.is_current);

  return (
    <div className="stack">
      <div className="row row--between">
        <span className="field__hint">{sessions.data?.length ?? 0} active session(s)</span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={sessions.reload}>
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {currentSessions.length > 0 && (
        <SettingsGroup title="This Device">
          {currentSessions.map((session) => (
            <SettingsRow
              key={session.id}
              title={session.device_name}
              hint={`${session.location || session.device_type} · Last active ${session.last_active || 'recently'}`}
              control={<span className="tag tag--mint">Current</span>}
            />
          ))}
        </SettingsGroup>
      )}

      <SettingsGroup title="Other Devices">
        {otherSessions.length ? (
          otherSessions.map((session) => (
            <SettingsRow
              key={session.id}
              title={session.device_name}
              hint={`${session.location || session.device_type} · Last active ${session.last_active || 'recently'}`}
              control={
                <button
                  className="btn btn-secondary btn-sm"
                  type="button"
                  disabled={saving}
                  onClick={() => void revoke(session)}
                >
                  Sign out
                </button>
              }
            />
          ))
        ) : (
          <EmptyState title="No other devices" body="Only this device is currently signed in." />
        )}
      </SettingsGroup>
    </div>
  );
}

const DATA_CACHE_KEY = '@minichat_web_data_settings';

const DEFAULT_DATA_SETTINGS: DataSettings = {
  auto_download_photos: 'Wi-Fi & Cellular',
  auto_download_videos: 'Wi-Fi Only',
  auto_download_documents: 'Wi-Fi Only',
  auto_download_voice: 'Wi-Fi & Cellular',
  auto_play_videos: 'Always',
  auto_play_gifs: true,
  low_data_mode: false,
  media_upload_quality: 'High',
  save_to_photos: false,
  max_cache_size_mb: 2048,
  keep_media_period: 'Keep Forever',
  total_used_bytes: 0,
  formatted_total_used: '0 B',
  cache_bytes: 0,
  formatted_cache_size: '0 B',
  breakdown: [],
  top_chats: [],
};

function readCachedDataSettings(): DataSettings {
  try {
    const raw = localStorage.getItem(DATA_CACHE_KEY);
    return raw ? { ...DEFAULT_DATA_SETTINGS, ...JSON.parse(raw) } : DEFAULT_DATA_SETTINGS;
  } catch {
    return DEFAULT_DATA_SETTINGS;
  }
}

export function DataSettingsPanel() {
  const { user, signOut } = useAuth();
  const data = useAsyncData(async () => {
    try {
      const remote = await fetchDataSettings();
      saveCachedWebDataSettings(remote);
      return remote;
    } catch {
      return readCachedDataSettings();
    }
  });
  const privacy = useAsyncData(fetchPrivacy);
  const { notify, notifyError } = useToast();
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useState<DataSettings>();
  const [awayPeriod, setAwayPeriod] = useState<string>();
  const [exportJson, setExportJson] = useState<string | null>(null);
  const [exportSummary, setExportSummary] = useState<{
    conversations: number;
    messages: number;
    stories: number;
    agenda: number;
    devices: number;
    formattedSize: string;
  } | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePin, setDeletePin] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [localCacheBytes, setLocalCacheBytes] = useState(0);

  const rawSettings = values ?? data.data ?? readCachedDataSettings();
  const settings = mergeWebLocalCacheIntoSettings(rawSettings, localCacheBytes);
  const deleteIfAwayFor = awayPeriod ?? privacy.data?.delete_account_away_for ?? '6 months';

  useEffect(() => {
    let cancelled = false;
    void getWebLocalCacheBytes().then((bytes) => {
      if (!cancelled) setLocalCacheBytes(bytes);
    });
    return () => {
      cancelled = true;
    };
  }, [data.data]);

  const update = async (patch: Partial<DataSettings>) => {
    const previous = settings;
    const optimistic = { ...settings, ...patch };
    setValues(optimistic);
    saveCachedWebDataSettings(optimistic);
    setSaving(true);
    try {
      const updated = await updateDataSettings(patch);
      setValues(updated);
      saveCachedWebDataSettings(updated);
      notify('Data settings saved');
    } catch (error) {
      setValues(previous);
      saveCachedWebDataSettings(previous);
      notifyError(error instanceof Error ? error.message : 'Could not save data settings');
    } finally {
      setSaving(false);
    }
  };

  const updateAwayPeriod = async (value: string) => {
    setAwayPeriod(value);
    setSaving(true);
    try {
      await updatePrivacy({ delete_account_away_for: value });
      notify('Inactivity period saved');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not update inactivity period');
    } finally {
      setSaving(false);
    }
  };

  const clear = async () => {
    setSaving(true);
    try {
      const [result, clearedLocalBytes] = await Promise.all([
        clearCache(),
        clearWebLocalCache(),
      ]);
      clearWebDownloadedMedia();
      const remainingBytes = await getWebLocalCacheBytes();
      setLocalCacheBytes(remainingBytes);
      const clearedTotal = Math.max(clearedLocalBytes, result.cleared_bytes ?? 0);
      notify(`Cache cleared · ${formatByteSize(clearedTotal)}`);
      data.reload();
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not clear cache');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    setSaving(true);
    try {
      const payload = await exportPersonalData();
      const archive = (
        payload && typeof payload === 'object' && 'data' in payload
          ? (payload as { data?: Record<string, unknown> }).data
          : payload
      ) ?? {};
      const formatted = JSON.stringify(archive, null, 2);
      const bytes = new Blob([formatted]).size;
      const units = ['B', 'KB', 'MB', 'GB'];
      const unitIndex = bytes > 0 ? Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1) : 0;
      const formattedSize = bytes > 0
        ? `${(bytes / 1024 ** unitIndex).toFixed(unitIndex > 0 ? 1 : 0)} ${units[unitIndex]}`
        : '0 B';
      setExportSummary({
        conversations: Array.isArray(archive.conversations) ? archive.conversations.length : 0,
        messages: Array.isArray(archive.sent_messages_sample) ? archive.sent_messages_sample.length : 0,
        stories: Array.isArray(archive.status_stories) ? archive.status_stories.length : 0,
        agenda: Array.isArray(archive.agenda_items) ? archive.agenda_items.length : 0,
        devices: Array.isArray(archive.active_devices) ? archive.active_devices.length : 0,
        formattedSize,
      });
      setExportJson(formatted);
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not export personal data');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadJson = () => {
    if (!exportJson) return;
    const blob = new Blob([exportJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `minichat-data-export-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    notify('Personal data archive downloaded');
  };

  const handleDeleteAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    try {
      await deleteAccount(deletePin.trim() || undefined, deleteReason.trim() || undefined);
      notify('Your account has been deleted');
      setDeleteOpen(false);
      signOut();
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not delete account');
    } finally {
      setSaving(false);
    }
  };

  if (data.isLoading && !values) return <LoadingBlock height={230} />;

  return (
    <div className="stack">
      {/* Storage Hero Card matching mobile */}
      <div className="storage-hero">
        <div className="storage-hero__top">
          <div>
            <div className="storage-hero__eyebrow">Estimated Storage Used</div>
            <strong className="storage-hero__total">{settings.formatted_total_used}</strong>
          </div>
          <button
            type="button"
            className="storage-hero__clear"
            disabled={saving}
            onClick={() => void clear()}
          >
            <span>Clear Cache</span>
          </button>
        </div>

        <div className="storage-hero__bar" aria-label="Storage breakdown">
          {settings.breakdown && settings.breakdown.length > 0 && settings.total_used_bytes > 0 ? (
            settings.breakdown.map((item) => {
              const total = Math.max(settings.total_used_bytes, 1);
              const pct = item.size_bytes > 0
                ? Math.max(Math.min((item.size_bytes / total) * 100, 100), 4)
                : 0;
              if (pct === 0) return null;
              return (
                <div
                  key={item.category}
                  className="storage-hero__segment"
                  title={
                    item.category === 'Local App File Cache'
                      ? `${item.category}: ${item.formatted_size}`
                      : `${item.category}: ${item.formatted_size} (${item.count})`
                  }
                  style={{ width: `${pct}%`, backgroundColor: item.color }}
                />
              );
            })
          ) : (
            <div className="storage-hero__fill" />
          )}
        </div>

        {settings.breakdown && settings.breakdown.length > 0 && (
          <div className="storage-hero__legend">
            {settings.breakdown.map((item) => (
              <div key={item.category} className="storage-hero__legend-item">
                <span className="storage-hero__dot" style={{ backgroundColor: item.color }} aria-hidden="true" />
                <div className="storage-hero__legend-copy">
                  <span className="storage-hero__legend-label">{item.category}</span>
                  <span className="storage-hero__legend-value">
                    {item.category === 'Local App File Cache'
                      ? item.formatted_size
                      : `${item.formatted_size} (${item.count})`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <SettingsGroup title="Network & Upload">
        <ToggleRow
          icon={<Leaf size={16} color="#38BDF8" />}
          title="Low Data Mode"
          hint="Stop automatic media downloads and video or GIF autoplay; compress photo uploads more"
          checked={settings.low_data_mode}
          disabled={saving}
          onChange={(value) => void update({ low_data_mode: value })}
        />
        <SelectRow
          icon={<Gauge size={16} color="#F59E0B" />}
          title="Photo Upload Quality"
          value={settings.media_upload_quality}
          options={['Standard', 'High', 'Best Quality']}
          disabled={saving}
          onChange={(value) => void update({ media_upload_quality: value })}
        />
        <ToggleRow
          icon={<Image size={16} color="#10B981" />}
          title="Save to Camera Roll"
          hint="Automatically save downloaded photos and videos to device gallery"
          checked={settings.save_to_photos}
          disabled={saving}
          onChange={(value) => void update({ save_to_photos: value })}
        />
      </SettingsGroup>

      <SettingsGroup
        title="Automatic Media Download"
        description="Choose whether media files are automatically fetched over cellular data or only on Wi-Fi."
      >
        <SelectRow
          icon={<Image size={16} color="var(--primary)" />}
          title="Photos"
          value={settings.auto_download_photos}
          options={['Wi-Fi & Cellular', 'Wi-Fi Only', 'Never']}
          disabled={saving}
          onChange={(value) => void update({ auto_download_photos: value })}
        />
        <SelectRow
          icon={<Video size={16} color="#3B82F6" />}
          title="Videos"
          value={settings.auto_download_videos}
          options={['Wi-Fi & Cellular', 'Wi-Fi Only', 'Never']}
          disabled={saving}
          onChange={(value) => void update({ auto_download_videos: value })}
        />
        <SelectRow
          icon={<FileText size={16} color="#F59E0B" />}
          title="Files & Documents"
          value={settings.auto_download_documents}
          options={['Wi-Fi & Cellular', 'Wi-Fi Only', 'Never']}
          disabled={saving}
          onChange={(value) => void update({ auto_download_documents: value })}
        />
        <SelectRow
          icon={<Mic size={16} color="#10B981" />}
          title="Voice Messages"
          value={settings.auto_download_voice}
          options={['Wi-Fi & Cellular', 'Wi-Fi Only', 'Never']}
          disabled={saving}
          onChange={(value) => void update({ auto_download_voice: value })}
        />
      </SettingsGroup>

      <SettingsGroup title="Streaming & Autoplay">
        <SelectRow
          icon={<PlayCircle size={16} color="#8B5CF6" />}
          title="Autoplay Videos"
          value={settings.auto_play_videos}
          options={['Always', 'Wi-Fi Only', 'Never']}
          disabled={saving}
          onChange={(value) => void update({ auto_play_videos: value })}
        />
        <ToggleRow
          icon={<Film size={16} color="#EC4899" />}
          title="Autoplay GIFs & Animations"
          checked={settings.auto_play_gifs}
          disabled={saving}
          onChange={(value) => void update({ auto_play_gifs: value })}
        />
      </SettingsGroup>

      <SettingsGroup title="Data Export & Backup">
        <SettingsRow
          icon={<CloudDownload size={16} color="#10B981" />}
          title="Export Personal Data Archive"
          hint="Download a comprehensive JSON package of your profile, chats, and logs"
          control={
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={saving}
              onClick={() => void handleExport()}
            >
              <Download size={14} /> Export
            </button>
          }
        />
        <SelectRow
          icon={<Clock size={16} color="#3B82F6" />}
          title="Media Retention Period"
          value={settings.keep_media_period}
          options={['3 days', '1 week', '1 month', 'Keep Forever']}
          disabled={saving}
          onChange={(value) => void update({ keep_media_period: value })}
        />
      </SettingsGroup>

      <SettingsGroup title="Account Deletion & Retention">
        <SelectRow
          icon={<TimerReset size={16} color="#F87171" />}
          title="Delete If Away For"
          hint="Automated background purge if inactive"
          value={deleteIfAwayFor}
          options={['1 month', '6 months', '1 year']}
          disabled={saving}
          onChange={(value) => void updateAwayPeriod(value)}
        />
        <SettingsRow
          icon={<Trash2 size={16} color="#EF4444" />}
          title="Delete Account Immediately"
          hint="Permanently delete profile, messages, active sessions, and data"
          control={
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={saving}
              onClick={() => setDeleteOpen(true)}
            >
              <ShieldAlert size={14} /> Delete
            </button>
          }
        />
      </SettingsGroup>

      <Modal
        open={exportJson !== null}
        title="Personal Data Archive"
        subtitle={
          exportSummary
            ? `Your exported MiniChat account data · ${exportSummary.formattedSize}`
            : 'Your exported MiniChat account data'
        }
        onClose={() => {
          setExportJson(null);
          setExportSummary(null);
        }}
        footer={
          <div className="row">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                if (exportJson) {
                  void navigator.clipboard.writeText(exportJson);
                  notify('JSON copied to clipboard');
                }
              }}
            >
              <Copy size={14} /> Copy JSON
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleDownloadJson}>
              <Download size={14} /> Download .json
            </button>
          </div>
        }
      >
        {exportSummary && (
          <div className="settings-export-summary">
            <span><strong>{exportSummary.conversations}</strong> Chats</span>
            <span><strong>{exportSummary.messages}</strong> Messages</span>
            <span><strong>{exportSummary.stories}</strong> Stories</span>
            <span><strong>{exportSummary.agenda}</strong> Agenda</span>
            <span><strong>{exportSummary.devices}</strong> Devices</span>
          </div>
        )}
        <pre className="settings-export-pre">{exportJson}</pre>
      </Modal>

      <Modal
        open={deleteOpen}
        title="Delete Account Permanently"
        subtitle="This action cannot be undone."
        onClose={() => setDeleteOpen(false)}
      >
        <form className="stack" onSubmit={(event) => void handleDeleteAccount(event)}>
          {user?.two_step_verification && (
            <label className="field">
              <span className="field__label">Two-Step Verification Password</span>
              <input
                className="input"
                type="password"
                value={deletePin}
                onChange={(event) => setDeletePin(event.target.value)}
                required
              />
            </label>
          )}
          <label className="field">
            <span className="field__label">Reason (optional)</span>
            <textarea
              className="input"
              rows={3}
              value={deleteReason}
              onChange={(event) => setDeleteReason(event.target.value)}
              placeholder="Tell us why you're leaving..."
            />
          </label>
          <div className="row row--between">
            <button type="button" className="btn btn-secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </button>
            <button type="submit" className={`btn btn-danger${saving ? ' is-loading' : ''}`} disabled={saving}>
              {saving && <Loader2 size={15} className="btn-spin" />}
              {saving ? 'Deleting…' : 'Confirm Delete Account'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function StatusSettingsPanel() {
  const status = useAsyncData(fetchStatusSettings);
  const { notify, notifyError } = useToast();
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useState<StatusSettings>();
  const [localPrefs, setLocalPrefs] = useState({
    mediaQuality: 'HD Quality',
    autoDownload: 'Wi-Fi & Cellular',
    saveToGallery: false,
    autoCleanCache: true,
    shareFacebook: false,
    shareInstagram: false,
  });

  const settings = values ?? status.data;

  const update = async (patch: Partial<StatusSettings>) => {
    if (!settings) return;
    const previous = settings;
    setValues({ ...settings, ...patch });
    setSaving(true);
    try {
      setValues(await updateStatusSettings({ ...settings, ...patch }));
      notify('Status settings saved');
    } catch (error) {
      setValues(previous);
      notifyError(error instanceof Error ? error.message : 'Could not save status settings');
    } finally {
      setSaving(false);
    }
  };

  if (status.isLoading) return <LoadingBlock height={220} />;
  if (status.error) return <ErrorState message={status.error} onRetry={status.reload} />;
  if (!settings) return null;

  return (
    <div className="stack">
      <SettingsGroup title="Status Privacy">
        <SelectRow
          title="Status Lifetime"
          value={String(settings.default_duration_hours)}
          options={['24', '12', '6', '3', '1']}
          suffix="hours"
          disabled={saving}
          onChange={(value) => void update({ default_duration_hours: Number(value) })}
        />
        <SelectRow
          title="Who Can See My Status"
          value={settings.privacy_audience}
          options={['My Contacts', 'My Contacts Except...', 'Only Share With...', 'Nobody']}
          disabled={saving}
          onChange={(value) => void update({ privacy_audience: value })}
        />
      </SettingsGroup>

      <SettingsGroup title="Interactions & Receipts">
        <ToggleRow
          title="Status View Receipts"
          checked={settings.read_receipts_enabled}
          disabled={saving}
          onChange={(value) => void update({ read_receipts_enabled: value })}
        />
        <ToggleRow
          title="Quick Emoji Reactions"
          checked={settings.allow_quick_reactions}
          disabled={saving}
          onChange={(value) => void update({ allow_quick_reactions: value })}
        />
        <ToggleRow
          title="Allow Comments"
          checked={settings.allow_comments}
          disabled={saving}
          onChange={(value) => void update({ allow_comments: value })}
        />
        <ToggleRow
          title="Allow Story Forwarding"
          checked={settings.allow_forwarding}
          disabled={saving}
          onChange={(value) => void update({ allow_forwarding: value })}
        />
      </SettingsGroup>

      <SettingsGroup title="Media & Storage">
        <SelectRow
          title="Media Upload Quality"
          value={localPrefs.mediaQuality}
          options={['HD Quality', 'Standard', 'Data Saver']}
          onChange={(value) => setLocalPrefs((p) => ({ ...p, mediaQuality: value }))}
        />
        <SelectRow
          title="Auto-Download Media"
          value={localPrefs.autoDownload}
          options={['Wi-Fi & Cellular', 'Wi-Fi Only', 'Never']}
          onChange={(value) => setLocalPrefs((p) => ({ ...p, autoDownload: value }))}
        />
        <ToggleRow
          title="Auto-Clean Expired Cache"
          checked={localPrefs.autoCleanCache}
          onChange={(value) => setLocalPrefs((p) => ({ ...p, autoCleanCache: value }))}
        />
      </SettingsGroup>

      <SettingsGroup title="Cross-Platform Sharing">
        <ToggleRow
          title="Facebook Story"
          checked={localPrefs.shareFacebook}
          onChange={(value) => setLocalPrefs((p) => ({ ...p, shareFacebook: value }))}
        />
        <ToggleRow
          title="Instagram Story"
          checked={localPrefs.shareInstagram}
          onChange={(value) => setLocalPrefs((p) => ({ ...p, shareInstagram: value }))}
        />
      </SettingsGroup>

      <SettingsGroup title="Muted Statuses">
        <SettingsRow
          title="Muted Contacts"
          hint="Contacts whose status updates are hidden."
          control={<span className="settings-row__hint">{settings.muted_user_ids?.length ?? 0} muted</span>}
        />
      </SettingsGroup>
    </div>
  );
}
