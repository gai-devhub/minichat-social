import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  KeyRound,
  Lock,
  Mail,
  Shield,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../common/Toast';
import { useAuth } from '../../../lib/context';
import {
  changeTwoStepPassword,
  disableTwoStep,
  setupTwoStep,
  updatePrivacy,
} from '../../../services/profile';
import { SettingsGroup } from '../SettingsControls';
import { TwoFactorModalForm, type TwoFactorModalMode } from './TwoFactorModalForm';

export function TwoFactorPanel() {
  const { user, refreshUser } = useAuth();
  const { notify, notifyError } = useToast();
  const [modalMode, setModalMode] = useState<TwoFactorModalMode | null>(null);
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
      <TwoFactorModalForm
        modalMode={modalMode}
        password={password}
        confirmPassword={confirmPassword}
        currentPwd={currentPwd}
        recoveryEmail={recoveryEmail}
        showPwd={showPwd}
        saving={saving}
        onPasswordChange={setPassword}
        onConfirmPasswordChange={setConfirmPassword}
        onCurrentPwdChange={setCurrentPwd}
        onRecoveryEmailChange={setRecoveryEmail}
        onToggleShowPwd={() => setShowPwd((v) => !v)}
        onCancel={closeModal}
        onSubmit={submitModal}
      />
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
