import { useState, type FormEvent } from 'react';

import { useToast } from '../common/Toast';
import { useAuth } from '../../lib/context';
import { updateMe } from '../../services/profile';
import { SettingsGroup, SettingsSaveFab, ToggleRow } from './SettingsControls';

const AVAILABILITY_KEY = '@minichat_web_availability_prefs';
const STATUS_PRESETS = ['Available', 'Busy', 'At school', 'At work', 'In a meeting', 'Battery about to die'];

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export function AvailabilityPanel() {
  const { user, refreshUser } = useAuth();
  const { notify, notifyError } = useToast();
  const [prefs, setPrefs] = useState(() =>
    readJson(AVAILABILITY_KEY, { showActiveStatus: true, doNotDisturb: false }),
  );
  const [statusText, setStatusText] = useState(user?.availability_status ?? 'Available');
  const [saving, setSaving] = useState(false);

  const updateLocal = (patch: Partial<typeof prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    localStorage.setItem(AVAILABILITY_KEY, JSON.stringify(next));
    notify('Availability updated');
  };

  const saveStatus = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || saving) return;
    setSaving(true);
    try {
      await updateMe({ availability_status: statusText.trim() || 'Available' });
      await refreshUser();
      notify('Status updated');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not update status');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="stack">
      <SettingsGroup title="Presence" description="Control how contacts see your live online status.">
        <ToggleRow
          title="Show Active Status"
          hint="Let contacts see when you are online."
          checked={prefs.showActiveStatus}
          onChange={(checked) => updateLocal({ showActiveStatus: checked })}
        />
        <ToggleRow
          title="Do Not Disturb"
          hint="Silence incoming alerts while focusing."
          checked={prefs.doNotDisturb}
          onChange={(checked) => updateLocal({ doNotDisturb: checked })}
        />
      </SettingsGroup>

      <SettingsGroup title="About / Status" description="Choose a quick status or type your own.">
        <form className="stack settings-form" onSubmit={(event) => void saveStatus(event)}>
          <div className="availability-days" style={{ flexWrap: 'wrap' }}>
            {STATUS_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`chip${statusText === preset ? ' is-active' : ''}`}
                onClick={() => setStatusText(preset)}
              >
                {preset}
              </button>
            ))}
          </div>
          <label className="field">
            <span className="field__label">Custom status</span>
            <input
              className="input"
              value={statusText}
              onChange={(event) => setStatusText(event.target.value)}
              placeholder="Available"
            />
          </label>
          <SettingsSaveFab saving={saving} label="Save status" />
        </form>
      </SettingsGroup>
    </div>
  );
}

export function PhoneNumberPanel() {
  const { user, refreshUser } = useAuth();
  const { notify, notifyError } = useToast();
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || saving) return;
    setSaving(true);
    try {
      await updateMe({ phone: phone.trim() || null });
      await refreshUser();
      notify('Phone number updated');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not update phone number');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsGroup title="Mobile Number" description="Let friends find you by phone number (respects your privacy settings).">
      <form className="stack settings-form" onSubmit={(event) => void submit(event)}>
        <div className="phone-input-row">
          <input
            className="input"
            type="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="+1 555 123 4567"
          />
        </div>
        <SettingsSaveFab saving={saving} label="Save phone number" />
      </form>
    </SettingsGroup>
  );
}
