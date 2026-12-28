import { useState } from 'react';
import { Laptop, RefreshCw, Share2 } from 'lucide-react';
import { LoadingBlock } from '../../common/EmptyState';
import { QrCodeBox } from '../../auth/QrCodeBox';
import { useToast } from '../../common/Toast';
import { useAsyncData } from '../../../hooks/useAsyncData';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/context';
import { shareProfileCard } from '../../../lib/shareProfile';
import { fetchLinkedDevices, unlinkLinkedDevice } from '../../../services/profile';
import { ErrorState, SettingsGroup, SettingsRow } from '../SettingsControls';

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
