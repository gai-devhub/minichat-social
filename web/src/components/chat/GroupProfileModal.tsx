import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Loader2, Plus, Trash2, Users } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { CurvedCardBackground } from '../common/CurvedCardBackground';
import { useToast } from '../common/Toast';
import { useAuth } from '../../lib/context';
import type { Conversation, DirectoryEmployee } from '../../lib/types';
import { addTeamMember, removeTeamMember } from '../../services/chats';
import { discoverPeople as fetchDirectory } from '../../services/contacts';

export function GroupProfileModal({
  open,
  conversation,
  onClose,
  onRefresh,
}: {
  open: boolean;
  conversation: Conversation | null;
  onClose: () => void;
  onRefresh?: () => Promise<void> | void;
}) {
  const { user } = useAuth();
  const { notify, notifyError } = useToast();
  const [addingOpen, setAddingOpen] = useState(false);
  const [directory, setDirectory] = useState<DirectoryEmployee[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open || !conversation) return null;

  const members = conversation.members ?? [];
  const isCurrentUserAdmin = members.some(
    (m) => m.user_id === user?.id && (m.role === 'owner' || m.role === 'admin'),
  );
  const createdText = conversation.created_at
    ? new Date(conversation.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : 'Recently';

  const openAddMember = async () => {
    setAddingOpen((prev) => !prev);
    if (directory.length === 0) {
      try {
        setDirectory(await fetchDirectory());
      } catch (error) {
        notifyError(error instanceof Error ? error.message : 'Could not load directory');
      }
    }
  };

  const handleAddMember = async (person: DirectoryEmployee) => {
    setBusyId(person.id);
    try {
      await addTeamMember(conversation.id, person.id, 'member');
      await onRefresh?.();
      notify(`Added ${person.full_name}`);
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not add member');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveMember = async (memberId: string, name: string) => {
    setBusyId(memberId);
    try {
      await removeTeamMember(conversation.id, memberId);
      await onRefresh?.();
      notify(`Removed ${name}`);
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not remove member');
    } finally {
      setBusyId(null);
    }
  };

  const existingIds = new Set(members.map((m) => m.user_id));
  const addable = directory.filter((p) => !existingIds.has(p.id));

  const drawer = (
    <div
      className="profile-drawer-backdrop notifications-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Team info"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="profile-drawer">
        <div className="profile-drawer__body">
          <div className="profile-modal__hero">
            <CurvedCardBackground borderRadius={18} />
            <div className="profile-modal__hero-inner">
              <Avatar name={conversation.name} src={conversation.avatar_url} size="xl" />
              <div className="profile-modal__hero-text">
                <h3>{conversation.name}</h3>
                <span className="profile-modal__role">
                  <Users size={13} style={{ marginRight: 4, verticalAlign: '-2px' }} />
                  {members.length} member{members.length === 1 ? '' : 's'}
                </span>
                <span className="profile-modal__role">
                  <Calendar size={13} style={{ marginRight: 4, verticalAlign: '-2px' }} />
                  Created {createdText}
                </span>
              </div>
            </div>
          </div>

          <section className="profile-drawer__block">
            <h4>About</h4>
            <p className="profile-modal__about">
              {conversation.team_about || 'No team description provided.'}
            </p>
          </section>

          <section className="profile-drawer__block">
            <div className="profile-modal__section-head">
              <h4>Members ({members.length})</h4>
              {isCurrentUserAdmin && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void openAddMember()}>
                  <Plus size={14} /> Add member
                </button>
              )}
            </div>

            {addingOpen && isCurrentUserAdmin && (
              <div className="profile-modal__add-list">
                {addable.length ? addable.map((person) => (
                    <button
                    key={person.id}
                    type="button"
                    className={`profile-modal__member-row is-clickable${busyId === person.id ? ' is-loading' : ''}`}
                    disabled={busyId === person.id}
                    onClick={() => void handleAddMember(person)}
                  >
                    <Avatar name={person.full_name} src={person.avatar_url} size="sm" />
                    <div className="profile-modal__member-info">
                      <strong>{person.full_name}</strong>
                      <span>@{person.username}{person.bio ? ` · ${person.bio}` : ''}</span>
                    </div>
                    {busyId === person.id ? <Loader2 size={15} className="btn-spin" /> : <Plus size={15} />}
                  </button>
                )) : (
                  <p className="profile-modal__about">Everyone you can add is already here.</p>
                )}
              </div>
            )}

            <div className="profile-modal__members">
              {members.map((member) => {
                const memberName = member.user?.full_name || member.user?.username || 'Member';
                const isSelf = member.user_id === user?.id;
                return (
                  <div key={member.id} className="profile-modal__member-row">
                    <Avatar name={memberName} src={member.user?.avatar_url} size="sm" />
                    <div className="profile-modal__member-info">
                      <strong>{memberName}{isSelf ? ' (You)' : ''}</strong>
                      <span>
                        {member.role === 'owner'
                          ? 'Owner'
                          : member.role === 'admin'
                            ? 'Admin'
                            : member.role === 'subscriber'
                              ? 'Subscriber'
                              : 'Member'}
                      </span>
                    </div>
                    {isCurrentUserAdmin && !isSelf && (
                      <button
                        type="button"
                        className={`profile-modal__remove-btn${busyId === member.user_id ? ' is-loading' : ''}`}
                        disabled={busyId === member.user_id}
                        onClick={() => void handleRemoveMember(member.user_id, memberName)}
                        title={`Remove ${memberName}`}
                        aria-label={`Remove ${memberName}`}
                      >
                        {busyId === member.user_id ? <Loader2 size={14} className="btn-spin" /> : <Trash2 size={14} />}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </aside>
    </div>
  );

  const host = typeof document !== 'undefined' ? document.querySelector('.shell__main') ?? document.body : null;
  return host ? createPortal(drawer, host) : drawer;
}
