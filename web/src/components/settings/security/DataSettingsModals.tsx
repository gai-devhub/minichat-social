import type { FormEvent } from 'react';
import { Copy, Download, Loader2 } from 'lucide-react';
import { Modal } from '../../common/Modal';

export interface DataExportSummary {
  conversations: number;
  messages: number;
  stories: number;
  agenda: number;
  devices: number;
  formattedSize: string;
}

export function DataExportModal({
  exportJson,
  exportSummary,
  onClose,
  onCopyJson,
  onDownloadJson,
}: {
  exportJson: string | null;
  exportSummary: DataExportSummary | null;
  onClose: () => void;
  onCopyJson: () => void;
  onDownloadJson: () => void;
}) {
  return (
    <Modal
      open={exportJson !== null}
      title="Personal Data Archive"
      subtitle={
        exportSummary
          ? `Your exported MiniChat account data · ${exportSummary.formattedSize}`
          : 'Your exported MiniChat account data'
      }
      onClose={onClose}
      footer={
        <div className="row">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onCopyJson}
          >
            <Copy size={14} /> Copy JSON
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onDownloadJson}>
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
  );
}

export function DeleteAccountModal({
  open,
  requiresTwoStep,
  deletePin,
  deleteReason,
  saving,
  onChangePin,
  onChangeReason,
  onClose,
  onSubmit,
}: {
  open: boolean;
  requiresTwoStep: boolean;
  deletePin: string;
  deleteReason: string;
  saving: boolean;
  onChangePin: (value: string) => void;
  onChangeReason: (value: string) => void;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
}) {
  return (
    <Modal
      open={open}
      title="Delete Account Permanently"
      subtitle="This action cannot be undone."
      onClose={onClose}
    >
      <form className="stack" onSubmit={(event) => void onSubmit(event)}>
        {requiresTwoStep && (
          <label className="field">
            <span className="field__label">Two-Step Verification Password</span>
            <input
              className="input"
              type="password"
              value={deletePin}
              onChange={(event) => onChangePin(event.target.value)}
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
            onChange={(event) => onChangeReason(event.target.value)}
            placeholder="Tell us why you're leaving..."
          />
        </label>
        <div className="row row--between">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={`btn btn-danger${saving ? ' is-loading' : ''}`} disabled={saving}>
            {saving && <Loader2 size={15} className="btn-spin" />}
            {saving ? 'Deleting…' : 'Confirm Delete Account'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
