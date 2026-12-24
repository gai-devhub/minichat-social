import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, MessageCircle } from 'lucide-react';

import { Avatar } from '../common/Avatar';
import { EmptyState } from '../common/EmptyState';
import type { DirectoryEmployee } from '../../lib/types';

interface StartConversationDrawerProps {
  open: boolean;
  onClose: () => void;
  people: DirectoryEmployee[];
  peopleLoading: boolean;
  peopleError?: string;
  peopleQuery: string;
  onPeopleQueryChange: (value: string) => void;
  creating: boolean;
  onSelectPerson: (person: DirectoryEmployee) => void;
}

export function StartConversationDrawer({
  open,
  onClose,
  people,
  peopleLoading,
  peopleError,
  peopleQuery,
  onPeopleQueryChange,
  creating,
  onSelectPerson,
}: StartConversationDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const drawer = (
    <div
      className="profile-drawer-backdrop notifications-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Start a conversation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="profile-drawer notifications-drawer">
        <div className="notifications-drawer__header calls-drawer__header">
          <div>
            <h2>Start a chat</h2>
            <p className="calls-drawer__sub">Find someone by name, @username, or phone.</p>
          </div>
        </div>
        <div className="notifications-drawer__body">
          <label className="field">
            <span className="field__label">Find people</span>
            <input
              className="input"
              value={peopleQuery}
              onChange={(event) => onPeopleQueryChange(event.target.value)}
              placeholder="Name, @username, or phone"
            />
          </label>
          {peopleError && <div className="error-banner" role="alert">{peopleError}</div>}
          {peopleLoading ? (
            <div className="notifications-drawer__empty" aria-label="Loading teammates">
              <Loader2 size={24} style={{ color: 'var(--primary)', animation: 'spin 0.8s linear infinite' }} />
            </div>
          ) : people.length ? (
            <div className="list">
              {people.map((person) => (
                <button
                  className={`list__row${creating ? ' is-loading' : ''}`}
                  type="button"
                  key={person.id}
                  disabled={creating}
                  onClick={() => onSelectPerson(person)}
                >
                  <Avatar name={person.full_name} src={person.avatar_url} online={person.is_online} showPresence />
                  <span className="list__body">
                    <span className="list__title">{person.full_name}</span>
                    <span className="list__meta">@{person.username}{person.bio ? ` · ${person.bio}` : ''}</span>
                  </span>
                  {creating ? <Loader2 size={16} className="btn-spin" /> : <MessageCircle size={16} />}
                </button>
              ))}
            </div>
          ) : !peopleError ? (
            <EmptyState title="No people found" body="Try a different name or @username." />
          ) : null}
        </div>
      </aside>
    </div>
  );

  const host = typeof document !== 'undefined' ? document.querySelector('.shell__main') ?? document.body : null;
  return host ? createPortal(drawer, host) : drawer;
}
