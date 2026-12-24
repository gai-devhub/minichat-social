import type { ReactNode } from 'react';
import { Check, ChevronRight, Loader2 } from 'lucide-react';
import { Link } from '../../lib/router';

export function SettingsGroup({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="settings-group">
      <div className="settings-group__head">
        <h3 className="settings-group__title">{title}</h3>
        {description && <p className="settings-group__desc">{description}</p>}
      </div>
      <div className="settings-group__body">{children}</div>
    </div>
  );
}

export function SettingsSaveFab({
  saving = false,
  label = 'Save changes',
  icon,
}: {
  saving?: boolean;
  label?: string;
  icon?: ReactNode;
}) {
  return (
    <button
      type="submit"
      className={`settings-save-fab${saving ? ' is-loading' : ''}`}
      disabled={saving}
      aria-label={saving ? 'Saving…' : label}
      title={saving ? 'Saving…' : label}
    >
      {saving ? (
        <Loader2 size={19} className="settings-save-fab__spin" />
      ) : (
        icon ?? <Check size={20} strokeWidth={2.5} />
      )}
    </button>
  );
}

export function SettingsRow({
  title,
  hint,
  control,
  icon,
  to,
}: {
  title: string;
  hint?: string;
  control?: ReactNode;
  icon?: ReactNode;
  to?: string;
}) {
  const inner = (
    <>
      <div className="settings-row__lead">
        {icon && <span className="settings-row__icon">{icon}</span>}
        <div className="settings-row__body">
          <div className="settings-row__title">{title}</div>
          {hint && <div className="settings-row__hint">{hint}</div>}
        </div>
      </div>
      <div className="settings-row__control">
        {control ?? (to ? <ChevronRight size={16} className="settings-row__chevron" /> : null)}
      </div>
    </>
  );

  if (to) {
    return (
      <Link to={to} className="settings-row settings-row--link">
        {inner}
      </Link>
    );
  }

  return <div className="settings-row">{inner}</div>;
}

export function SelectRow({
  title,
  hint,
  icon,
  value,
  options,
  disabled,
  onChange,
  suffix,
}: {
  title: string;
  hint?: string;
  icon?: ReactNode;
  value: string;
  options: readonly string[];
  disabled?: boolean;
  onChange: (value: string) => void;
  suffix?: string;
}) {
  return (
    <SettingsRow
      title={title}
      hint={hint}
      icon={icon}
      control={
        <span className="row">
          <select
            className="settings-select"
            disabled={disabled}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          >
            {options.map((option) => {
              const formatted = option.replace(/^\w/, (letter) => letter.toUpperCase());
              return (
                <option value={option} key={option}>
                  {suffix ? `${formatted} ${suffix}` : formatted}
                </option>
              );
            })}
          </select>
        </span>
      }
    />
  );
}

export function ToggleRow({
  title,
  hint,
  icon,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  hint?: string;
  icon?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <SettingsRow
      title={title}
      hint={hint}
      icon={icon}
      control={
        <input
          type="checkbox"
          role="switch"
          className="toggle-input"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
      }
    />
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="stack">
      <div className="error-banner" role="alert">
        {message}
      </div>
      <div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          Try again
        </button>
      </div>
    </div>
  );
}
