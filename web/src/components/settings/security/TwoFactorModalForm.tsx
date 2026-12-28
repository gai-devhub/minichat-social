import type { FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { SettingsGroup, SettingsSaveFab } from '../SettingsControls';

export type TwoFactorModalMode = 'setup' | 'change' | 'disable';

export function TwoFactorModalForm({
  modalMode,
  password,
  confirmPassword,
  currentPwd,
  recoveryEmail,
  showPwd,
  saving,
  onPasswordChange,
  onConfirmPasswordChange,
  onCurrentPwdChange,
  onRecoveryEmailChange,
  onToggleShowPwd,
  onCancel,
  onSubmit,
}: {
  modalMode: TwoFactorModalMode;
  password: string;
  confirmPassword: string;
  currentPwd: string;
  recoveryEmail: string;
  showPwd: boolean;
  saving: boolean;
  onPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
  onCurrentPwdChange: (value: string) => void;
  onRecoveryEmailChange: (value: string) => void;
  onToggleShowPwd: () => void;
  onCancel: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
}) {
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
        <form
          className="stack settings-form twofactor-modal-form"
          autoComplete="off"
          onSubmit={(event) => void onSubmit(event)}
        >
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
                  onChange={(event) => onCurrentPwdChange(event.target.value)}
                  placeholder="Enter current password"
                  required
                />
                <button
                  type="button"
                  className="twofactor-input-wrap__eye"
                  onClick={onToggleShowPwd}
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
                onChange={(event) => onPasswordChange(event.target.value)}
                placeholder={modalMode === 'disable' ? 'Enter verification password' : 'At least 6 characters'}
                required
              />
              <button
                type="button"
                className="twofactor-input-wrap__eye"
                onClick={onToggleShowPwd}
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
                  onChange={(event) => onConfirmPasswordChange(event.target.value)}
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
                onChange={(event) => onRecoveryEmailChange(event.target.value)}
                placeholder="you@example.com"
              />
            </label>
          )}

          <div className="row">
            <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={saving}>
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
