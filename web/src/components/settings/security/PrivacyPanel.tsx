import { useState } from 'react';
import { LoadingBlock } from '../../common/EmptyState';
import { useToast } from '../../common/Toast';
import { useAsyncData } from '../../../hooks/useAsyncData';
import type { PrivacySettings } from '../../../lib/types';
import { fetchPrivacy, updatePrivacy } from '../../../services/profile';
import { ErrorState, SelectRow, SettingsGroup, SettingsRow } from '../SettingsControls';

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
