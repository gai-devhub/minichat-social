import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bookmark, Loader2, MessageCircle, Star, UserMinus, UserPlus } from 'lucide-react';

import { Avatar } from '../common/Avatar';
import { EmptyState } from '../common/EmptyState';
import { useToast } from '../common/Toast';
import { navigate } from '../../lib/router';
import { useWorkspace } from '../../lib/socialStore';
import { createConversation, getOrCreateSavedMessages } from '../../services/chats';
import { addContact, discoverPeople, fetchContacts, removeContact, updateContact } from '../../services/contacts';
import type { Contact, PublicProfile } from '../../lib/types';

interface ContactsDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function ContactsDrawer({ open, onClose }: ContactsDrawerProps) {
  const { notify, notifyError } = useToast();
  const { refreshConversations } = useWorkspace();
  const [tab, setTab] = useState<'contacts' | 'discover'>('contacts');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [people, setPeople] = useState<PublicProfile[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'contacts') {
        const list = await fetchContacts();
        setContacts(list);
      } else {
        const list = await discoverPeople(query, 30);
        setPeople(list);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [tab, query]);

  useEffect(() => {
    if (!open) return;
    void loadData();
  }, [open, loadData]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const openChatWith = async (user: PublicProfile) => {
    setBusyId(user.id);
    try {
      const conv = await createConversation({
        name: user.full_name,
        username: `@${user.username}`,
        conversation_type: 'direct',
        participant_ids: [user.id],
      });
      await refreshConversations();
      onClose();
      navigate(`/messages/${conv.id}`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Could not start chat');
    } finally {
      setBusyId(null);
    }
  };

  const openSavedMessages = async () => {
    setBusyId('saved');
    try {
      const conv = await getOrCreateSavedMessages();
      await refreshConversations();
      onClose();
      navigate(`/messages/${conv.id}`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Could not open Saved Messages');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddContact = async (user: PublicProfile) => {
    setBusyId(user.id);
    try {
      await addContact({ user_id: user.id });
      notify(`Added ${user.full_name} to contacts`);
      await loadData();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Could not add contact');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveContact = async (contactUserId: string) => {
    setBusyId(contactUserId);
    try {
      await removeContact(contactUserId);
      notify('Removed from contacts');
      await loadData();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Could not remove contact');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleFavorite = async (c: Contact) => {
    try {
      await updateContact(c.contact_user_id, { is_favorite: !c.is_favorite });
      await loadData();
    } catch {
      // ignore
    }
  };

  const drawer = (
    <div
      className="profile-drawer-backdrop notifications-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Contacts"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="profile-drawer notifications-drawer">
        <div className="notifications-drawer__header calls-drawer__header">
          <div>
            <h2>Contacts</h2>
            <p className="calls-drawer__sub">Connect with friends by @username, name, or phone.</p>
          </div>
        </div>

        <div className="notifications-drawer__body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <button
            type="button"
            className="list__row"
            disabled={busyId === 'saved'}
            onClick={openSavedMessages}
            style={{ justifyContent: 'space-between' }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Bookmark size={18} style={{ color: 'var(--primary)' }} />
              <span className="list__body">
                <span className="list__title">Saved Messages</span>
                <span className="list__meta">Private cloud notes &amp; forwarded messages</span>
              </span>
            </span>
            {busyId === 'saved' ? <Loader2 size={16} className="btn-spin" /> : <MessageCircle size={16} />}
          </button>

          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className={`btn ${tab === 'contacts' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('contacts')}>
              My Contacts ({contacts.length})
            </button>
            <button type="button" className={`btn ${tab === 'discover' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('discover')}>
              Find People
            </button>
          </div>

          {tab === 'discover' && (
            <input
              className="input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by @username, name, or phone"
            />
          )}

          {loading ? (
            <div className="notifications-drawer__empty">
              <Loader2 size={24} style={{ color: 'var(--primary)', animation: 'spin 0.8s linear infinite' }} />
            </div>
          ) : tab === 'contacts' ? (
            contacts.length ? (
              <div className="list">
                {contacts.map((c) => (
                  <div className="list__row" key={c.id} style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => openChatWith(c.user)}
                      style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', flex: 1 }}
                    >
                      <Avatar name={c.nickname || c.user.full_name} src={c.user.avatar_url} online={c.user.is_online} showPresence />
                      <span className="list__body">
                        <span className="list__title">{c.nickname || c.user.full_name}</span>
                        <span className="list__meta">@{c.user.username}{c.user.bio ? ` · ${c.user.bio}` : ''}</span>
                      </span>
                    </button>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button type="button" className="btn btn-secondary" style={{ padding: 6 }} onClick={() => handleToggleFavorite(c)} title="Favorite">
                        <Star size={14} fill={c.is_favorite ? 'currentColor' : 'none'} />
                      </button>
                      <button type="button" className="btn btn-secondary" style={{ padding: 6 }} onClick={() => handleRemoveContact(c.contact_user_id)} title="Remove contact">
                        <UserMinus size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No contacts yet" body="Switch to Find People to add friends by @username." />
            )
          ) : people.length ? (
            <div className="list">
              {people.map((p) => (
                <div className="list__row" key={p.id} style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <Avatar name={p.full_name} src={p.avatar_url} online={p.is_online} showPresence />
                    <span className="list__body">
                      <span className="list__title">{p.full_name}</span>
                      <span className="list__meta">@{p.username}{p.bio ? ` · ${p.bio}` : ''}</span>
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {!p.is_contact && (
                      <button type="button" className="btn btn-secondary" style={{ padding: '6px 10px' }} disabled={busyId === p.id} onClick={() => handleAddContact(p)} title="Add contact">
                        <UserPlus size={14} />
                      </button>
                    )}
                    <button type="button" className="btn btn-primary" style={{ padding: '6px 10px' }} disabled={busyId === p.id} onClick={() => openChatWith(p)} title="Message">
                      <MessageCircle size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No people found" body="Try searching with a different name or @username." />
          )}
        </div>
      </aside>
    </div>
  );

  const host = typeof document !== 'undefined' ? document.querySelector('.shell__main') ?? document.body : null;
  return host ? createPortal(drawer, host) : drawer;
}
