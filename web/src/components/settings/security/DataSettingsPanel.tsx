import { useEffect, useState, type FormEvent } from 'react';
import {
  Clock,
  CloudDownload,
  Download,
  FileText,
  Film,
  Gauge,
  Image,
  Leaf,
  Mic,
  PlayCircle,
  ShieldAlert,
  TimerReset,
  Trash2,
  Video,
} from 'lucide-react';
import { LoadingBlock } from '../../common/EmptyState';
import { useToast } from '../../common/Toast';
import { useAsyncData } from '../../../hooks/useAsyncData';
import { useAuth } from '../../../lib/context';
import type { DataSettings } from '../../../lib/types';
import {
  clearCache,
  deleteAccount,
  exportPersonalData,
  fetchDataSettings,
  fetchPrivacy,
  updateDataSettings,
  updatePrivacy,
} from '../../../services/profile';
import {
  clearWebLocalCache,
  formatByteSize,
  getWebLocalCacheBytes,
  mergeWebLocalCacheIntoSettings,
  saveCachedWebDataSettings,
} from '../../../services/dataSettings';
import { clearWebDownloadedMedia } from '../../../services/downloadServices';
import { SelectRow, SettingsGroup, SettingsRow, ToggleRow } from '../SettingsControls';
import { StorageHeroCard } from './StorageHeroCard';
import { DataExportModal, DeleteAccountModal, type DataExportSummary } from './DataSettingsModals';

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
  const [exportSummary, setExportSummary] = useState<DataExportSummary | null>(null);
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
      <StorageHeroCard settings={settings} saving={saving} onClearCache={() => void clear()} />

      <SettingsGroup title="Network & Upload">
        <ToggleRow
          icon={<Leaf size={16} />}
          title="Low Data Mode"
          hint="Stop automatic media downloads and video or GIF autoplay; compress photo uploads more"
          checked={settings.low_data_mode}
          disabled={saving}
          onChange={(value) => void update({ low_data_mode: value })}
        />
        <SelectRow
          icon={<Gauge size={16} />}
          title="Photo Upload Quality"
          value={settings.media_upload_quality}
          options={['Standard', 'High', 'Best Quality']}
          disabled={saving}
          onChange={(value) => void update({ media_upload_quality: value })}
        />
        <ToggleRow
          icon={<Image size={16} />}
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
          icon={<Image size={16} />}
          title="Photos"
          value={settings.auto_download_photos}
          options={['Wi-Fi & Cellular', 'Wi-Fi Only', 'Never']}
          disabled={saving}
          onChange={(value) => void update({ auto_download_photos: value })}
        />
        <SelectRow
          icon={<Video size={16} />}
          title="Videos"
          value={settings.auto_download_videos}
          options={['Wi-Fi & Cellular', 'Wi-Fi Only', 'Never']}
          disabled={saving}
          onChange={(value) => void update({ auto_download_videos: value })}
        />
        <SelectRow
          icon={<FileText size={16} />}
          title="Files & Documents"
          value={settings.auto_download_documents}
          options={['Wi-Fi & Cellular', 'Wi-Fi Only', 'Never']}
          disabled={saving}
          onChange={(value) => void update({ auto_download_documents: value })}
        />
        <SelectRow
          icon={<Mic size={16} />}
          title="Voice Messages"
          value={settings.auto_download_voice}
          options={['Wi-Fi & Cellular', 'Wi-Fi Only', 'Never']}
          disabled={saving}
          onChange={(value) => void update({ auto_download_voice: value })}
        />
      </SettingsGroup>

      <SettingsGroup title="Streaming & Autoplay">
        <SelectRow
          icon={<PlayCircle size={16} />}
          title="Autoplay Videos"
          value={settings.auto_play_videos}
          options={['Always', 'Wi-Fi Only', 'Never']}
          disabled={saving}
          onChange={(value) => void update({ auto_play_videos: value })}
        />
        <ToggleRow
          icon={<Film size={16} />}
          title="Autoplay GIFs & Animations"
          checked={settings.auto_play_gifs}
          disabled={saving}
          onChange={(value) => void update({ auto_play_gifs: value })}
        />
      </SettingsGroup>

      <SettingsGroup title="Data Export & Backup">
        <SettingsRow
          icon={<CloudDownload size={16} />}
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
          icon={<Clock size={16} />}
          title="Media Retention Period"
          value={settings.keep_media_period}
          options={['3 days', '1 week', '1 month', 'Keep Forever']}
          disabled={saving}
          onChange={(value) => void update({ keep_media_period: value })}
        />
      </SettingsGroup>

      <SettingsGroup title="Account Deletion & Retention">
        <SelectRow
          icon={<TimerReset size={16} />}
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

      <DataExportModal
        exportJson={exportJson}
        exportSummary={exportSummary}
        onClose={() => {
          setExportJson(null);
          setExportSummary(null);
        }}
        onCopyJson={() => {
          if (exportJson) {
            void navigator.clipboard.writeText(exportJson);
            notify('JSON copied to clipboard');
          }
        }}
        onDownloadJson={handleDownloadJson}
      />

      <DeleteAccountModal
        open={deleteOpen}
        requiresTwoStep={Boolean(user?.two_step_verification)}
        deletePin={deletePin}
        deleteReason={deleteReason}
        saving={saving}
        onChangePin={setDeletePin}
        onChangeReason={setDeleteReason}
        onClose={() => setDeleteOpen(false)}
        onSubmit={handleDeleteAccount}
      />
    </div>
  );
}
