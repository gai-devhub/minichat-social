import { Trash2, X } from 'lucide-react';
import { Modal } from '../../common/Modal';
import type { Message } from '../../../lib/types';

export interface DeleteMessageModalProps {
  message: Message | null;
  onClose: () => void;
  onDelete: (scope: 'me' | 'everyone') => void;
}

export function DeleteMessageModal({ message, onClose, onDelete }: DeleteMessageModalProps) {
  return (
    <Modal
      open={Boolean(message)}
      title="Delete message"
      subtitle="Choose how you want to delete this message."
      onClose={onClose}
    >
      <div className="delete-choice-actions">
        {(message?.is_me ?? message?.sender === 'me') && (
          <button
            type="button"
            className="delete-choice-btn is-danger"
            onClick={() => onDelete('everyone')}
          >
            <Trash2 size={16} />
            <span>Delete for everyone</span>
          </button>
        )}
        <button
          type="button"
          className="delete-choice-btn"
          onClick={() => onDelete('me')}
        >
          <Trash2 size={16} />
          <span>Delete for me</span>
        </button>
        <button type="button" className="delete-choice-btn" onClick={onClose}>
          <X size={16} />
          <span>Cancel</span>
        </button>
      </div>
    </Modal>
  );
}
