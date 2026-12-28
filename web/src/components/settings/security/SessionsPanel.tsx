import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { EmptyState, LoadingBlock } from '../../common/EmptyState';
import { useToast } from '../../common/Toast';
import { useAsyncData } from '../../../hooks/useAsyncData';
import type { ActiveSession } from '../../../lib/types';
import { fetchSessions, revokeSession } from '../../../services/profile';
import { ErrorState, SettingsGroup, SettingsRow } from '../SettingsControls';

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
