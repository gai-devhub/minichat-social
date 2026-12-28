import { useState } from 'react';
import { LoadingBlock } from '../../common/EmptyState';
import { useToast } from '../../common/Toast';
import { useAsyncData } from '../../../hooks/useAsyncData';
import type { StatusSettings } from '../../../lib/types';
import { fetchStatusSettings, updateStatusSettings } from '../../../services/status';
import { ErrorState, SelectRow, SettingsGroup, SettingsRow, ToggleRow } from '../SettingsControls';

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
