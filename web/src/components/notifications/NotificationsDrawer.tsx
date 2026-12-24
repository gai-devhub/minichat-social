import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Building2,
  CalendarDays,
  Check,
  CheckCheck,
  Coffee,
  Loader2,
  Megaphone,
  MessageCircle,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';

import { Avatar } from '../common/Avatar';
import { CurvedCardBackground } from '../common/CurvedCardBackground';
import { LoadingBlock } from '../common/EmptyState';
import { useToast } from '../common/Toast';
import { messagePreviewText, relativeTime } from '../../lib/format';
import { navigate } from '../../lib/router';
import type { Notification } from '../../lib/types';
import { useWorkspace } from '../../lib/socialStore';
import {
  deleteNotification,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/notifications';

type FilterType = 'all' | 'unread' | 'messages' | 'updates';

interface DisplayNotification extends Notification {
  isTeam?: boolean;
  isSynthetic?: boolean;
}

function normalizeCopy(value: string): string {
  return value.replace(/\bagendas\b/gi, 'events').replace(/\bagenda\b/gi, 'event');
}

function NotificationGlyph({ iconName }: { iconName: string }) {
  switch (iconName) {
    case 'shield-checkmark':
      return <ShieldCheck size={19} />;
    case 'chatbubble-ellipses':
      return <MessageCircle size={19} />;
    case 'business-outline':
    case 'business':
      return <Building2 size={19} />;
    case 'calendar-outline':
    case 'calendar':
      return <CalendarDays size={19} />;
    case 'cafe-outline':
    case 'cafe':
      return <Coffee size={19} />;
    case 'megaphone-outline':
    case 'megaphone':
      return <Megaphone size={19} />;
    default:
      return <Bell size={19} />;
  }
}

export function NotificationsDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const {
    notifications,
    notificationsLoading,
    refreshNotifications,
    conversations,
  } = useWorkspace();
  const { notify, notifyError } = useToast();
  const [filter, setFilter] = useState<FilterType>('all');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const filterWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!filterMenuOpen) return undefined;
    const handlePointerDown = (event: MouseEvent) => {
      if (!filterWrapRef.current?.contains(event.target as Node)) {
        setFilterMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    return () => window.removeEventListener('mousedown', handlePointerDown);
  }, [filterMenuOpen]);

  useEffect(() => {
    if (!open) return;
    refreshNotifications();
  }, [open, refreshNotifications]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const items = useMemo<DisplayNotification[]>(() => {
    const dbNotifs: DisplayNotification[] = notifications.map((d) => {
      const actionRoute = d.action_route || undefined;
      const routedConv = actionRoute
        ? conversations.find(
            (conv) => actionRoute === `/chat/${conv.id}` || actionRoute === `/messages/${conv.id}`,
          )
        : undefined;
      return {
        ...d,
        title: normalizeCopy(d.title || ''),
        body: normalizeCopy(d.body || ''),
        isTeam: Boolean(routedConv?.is_team),
      };
    });

    const convNotifs: DisplayNotification[] = [];
    for (const conv of conversations) {
      const nonCoffeeMsgs = conv.messages.filter(
        (m) =>
          m.media_type !== 'coffee_match' &&
          !m.text?.trim().startsWith('{"type":"coffee_match"'),
      );
      const unreadMsgs = nonCoffeeMsgs.filter(
        (m) => !m.is_me && m.sender !== 'me' && m.status !== 'read',
      );
      const msg = unreadMsgs[unreadMsgs.length - 1] ?? nonCoffeeMsgs[nonCoffeeMsgs.length - 1];
      if ((conv.unread_count > 0 || unreadMsgs.length > 0) && msg) {
        const body = messagePreviewText(
          msg,
          msg.media_type ? `Sent an attachment (${msg.media_type})` : 'Sent a message',
        );
        convNotifs.push({
          id: `conv-msg-${conv.id}`,
          user_id: '',
          sender_id: conv.peer_user_id ?? conv.id,
          title: conv.name,
          body,
          type: 'message',
          action_route: `/messages/${conv.id}`,
          icon_name: 'chatbubble-ellipses',
          icon_bg: 'var(--coral-soft)',
          icon_color: 'var(--primary)',
          is_read: false,
          created_at: msg.created_at || conv.updated_at || new Date().toISOString(),
          sender_name: conv.name,
          sender_avatar_url: conv.avatar_url,
          isTeam: Boolean(conv.is_team),
          isSynthetic: true,
        });
      }
    }

    const allCandidates = [...convNotifs, ...dbNotifs];
    const finalNotifs: DisplayNotification[] = [];
    const seenMessages = new Set<string>();
    const seenAutomated = new Set<string>();

    for (const item of allCandidates) {
      const route = item.action_route ?? '';
      if (item.type === 'message' && (route.startsWith('/chat/') || route.startsWith('/messages/'))) {
        const convId = route.split('/')[2] || route;
        if (!seenMessages.has(convId)) {
          seenMessages.add(convId);
          finalNotifs.push(item);
        }
      } else if (
        item.title === 'Sarah Chen' ||
        item.title.startsWith('Welcome to ') ||
        item.title === 'End-to-End Encryption Ready'
      ) {
        const autoKey =
          item.title === 'Sarah Chen'
            ? 'sarah_chen'
            : item.title.startsWith('Welcome to ')
              ? 'welcome_announcement'
              : 'e2ee_system';
        if (!seenAutomated.has(autoKey)) {
          seenAutomated.add(autoKey);
          finalNotifs.push(item);
        }
      } else if (item.type === 'message') {
        const msgKey = route || (item.sender_id ? `sender-${item.sender_id}` : item.title);
        if (!seenMessages.has(msgKey)) {
          seenMessages.add(msgKey);
          finalNotifs.push(item);
        }
      } else {
        const otherKey = `${item.type}-${item.title}`;
        if (!seenAutomated.has(otherKey)) {
          seenAutomated.add(otherKey);
          finalNotifs.push(item);
        }
      }
    }

    return finalNotifs;
  }, [notifications, conversations]);

  const unreadCount = useMemo(
    () => items.filter((item) => !item.is_read).length,
    [items],
  );

  const filtered = useMemo(() => {
    switch (filter) {
      case 'unread':
        return items.filter((item) => !item.is_read);
      case 'messages':
        return items.filter((item) => item.type === 'message');
      case 'updates':
        return items.filter((item) => item.type !== 'message');
      default:
        return items;
    }
  }, [items, filter]);

  if (!open) return null;

  const handleMarkAllRead = async () => {
    setBusy(true);
    try {
      await markAllNotificationsRead();
      refreshNotifications();
      notify('All caught up');
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not update notifications');
    } finally {
      setBusy(false);
    }
  };

  const handleOpen = async (item: DisplayNotification) => {
    try {
      if (!item.is_read && !item.isSynthetic) {
        await markNotificationRead(item.id);
        refreshNotifications();
      }
      if (item.action_route?.startsWith('/')) {
        const target = item.action_route.startsWith('/chat/')
          ? item.action_route.replace('/chat/', '/messages/')
          : item.action_route;
        navigate(target);
        onClose();
      }
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not open notification');
    }
  };

  const handleMarkSingleRead = async (item: DisplayNotification) => {
    if (item.isSynthetic) return;
    try {
      await markNotificationRead(item.id);
      refreshNotifications();
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not update notification');
    }
  };

  const handleDelete = async (item: DisplayNotification) => {
    if (item.isSynthetic) return;
    try {
      await deleteNotification(item.id);
      refreshNotifications();
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Could not delete notification');
    }
  };

  const emptyMessage =
    filter === 'unread'
      ? "You've read all your notifications."
      : filter === 'messages'
        ? 'No message notifications right now.'
        : filter === 'updates'
          ? 'No update notifications right now.'
          : 'No activity found in this category.';

  return (
    <div
      className="profile-drawer-backdrop notifications-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="profile-drawer notifications-drawer">
        <div className="notifications-drawer__header">
          <h2>Notifications</h2>
          <div className="notifications-drawer__header-actions">
            <button
              type="button"
              className={`notifications-drawer__icon-btn is-accent${busy ? ' is-loading' : ''}`}
              disabled={!unreadCount || busy}
              onClick={() => void handleMarkAllRead()}
              aria-label="Mark all read"
              title="Mark all read"
            >
              {busy ? <Loader2 size={17} className="btn-spin" /> : <CheckCheck size={17} />}
            </button>
          </div>
        </div>

        <div className="notifications-drawer__body">
          <div className="profile-modal__hero notifications-drawer__hero">
            <CurvedCardBackground borderRadius={20} />
            <div className="notifications-drawer__hero-row">
              <div className="notifications-drawer__hero-icon">
                <Bell size={22} />
              </div>
              <div className="notifications-drawer__hero-copy">
                <span className="notifications-drawer__hero-label">ACTIVITY FEED</span>
                <h3>
                  {unreadCount > 0
                    ? `${unreadCount} unread ${unreadCount === 1 ? 'update' : 'updates'}`
                    : 'All caught up!'}
                </h3>
                <p>Stay updated with messages, meetings and team announcements.</p>
              </div>
            </div>
          </div>

          <div className="notifications-drawer__filter-row">
            <span className="notifications-drawer__count">
              {filtered.length} {filtered.length === 1 ? 'NOTIFICATION' : 'NOTIFICATIONS'}
            </span>
            <div className="chat__filter-wrap" ref={filterWrapRef}>
              <button
                type="button"
                className={`chat__filter-btn${filterMenuOpen ? ' is-open' : ''}`}
                onClick={() => setFilterMenuOpen((prev) => !prev)}
                aria-label="Filter notifications"
                aria-expanded={filterMenuOpen}
                title={`Filter: ${filter.charAt(0).toUpperCase() + filter.slice(1)}`}
              >
                <svg viewBox="0 0 16 14" width="16" height="14" aria-hidden="true">
                  <rect x="0" y="0" width="16" height="2.3" rx="1.15" className={filter === 'all' ? 'is-active' : ''} />
                  <rect x="0" y="3.9" width="16" height="2.3" rx="1.15" className={filter === 'unread' ? 'is-active' : ''} />
                  <rect x="0" y="7.8" width="16" height="2.3" rx="1.15" className={filter === 'messages' ? 'is-active' : ''} />
                  <rect x="0" y="11.7" width="16" height="2.3" rx="1.15" className={filter === 'updates' ? 'is-active' : ''} />
                </svg>
              </button>
              {filterMenuOpen && (
                <div className="chat__filter-menu" role="menu" aria-label="Notification filter">
                  {([
                    ['all', 'All'],
                    ['unread', 'Unread'],
                    ['messages', 'Messages'],
                    ['updates', 'Updates'],
                  ] as const).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={filter === value}
                      className={`chat__filter-option${filter === value ? ' is-active' : ''}`}
                      onClick={() => {
                        setFilter(value);
                        setFilterMenuOpen(false);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {notificationsLoading && items.length === 0 ? (
            <LoadingBlock height={220} />
          ) : filtered.length > 0 ? (
            <div className="notifications-drawer__list">
              {filtered.map((item) => (
                <div
                  key={item.id}
                  className={`notifications-drawer__row${item.is_read ? '' : ' is-unread'}`}
                >
                  <button
                    type="button"
                    className="notifications-drawer__row-btn"
                    onClick={() => void handleOpen(item)}
                  >
                    {item.isTeam ? (
                      <span className="notifications-drawer__glyph is-team">
                        <Users size={19} />
                      </span>
                    ) : item.sender_name ? (
                      <span className="notifications-drawer__avatar">
                        <Avatar
                          name={item.sender_name || item.title}
                          src={item.sender_avatar_url}
                          size="md"
                        />
                      </span>
                    ) : (
                      <span
                        className="notifications-drawer__glyph"
                        style={{
                          backgroundColor: item.icon_bg || 'var(--coral-soft)',
                          color: item.icon_color || 'var(--primary)',
                        }}
                      >
                        <NotificationGlyph iconName={item.icon_name} />
                      </span>
                    )}

                    <span className="notifications-drawer__copy">
                      <span className="notifications-drawer__top-row">
                        <span className="notifications-drawer__title-wrap">
                          {!item.is_read && <span className="notifications-drawer__dot" />}
                          <span className="notifications-drawer__title">{item.title}</span>
                        </span>
                        <span className="notifications-drawer__time">
                          {relativeTime(item.created_at)}
                        </span>
                      </span>
                      <span className="notifications-drawer__message">{item.body}</span>
                    </span>
                  </button>

                  {!item.isSynthetic && (
                    <div className="notifications-drawer__row-actions">
                      {!item.is_read && (
                        <button
                          type="button"
                          className="notifications-drawer__row-action"
                          title="Mark as read"
                          aria-label="Mark as read"
                          onClick={() => void handleMarkSingleRead(item)}
                        >
                          <Check size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="notifications-drawer__row-action is-danger"
                        title="Delete notification"
                        aria-label="Delete notification"
                        onClick={() => void handleDelete(item)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="notifications-drawer__empty">
              <div className="notifications-drawer__empty-icon">
                <BellOff size={34} />
              </div>
              <h4>No notifications</h4>
              <p>{emptyMessage}</p>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
