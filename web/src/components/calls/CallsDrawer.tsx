import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Loader2, Phone, PhoneMissed, Video } from 'lucide-react';

import { Avatar } from '../common/Avatar';
import { useCall } from '../../lib/callContext';
import { relativeTime } from '../../lib/format';
import { navigate } from '../../lib/router';
import { fetchCallHistory, type CallHistoryItem } from '../../services/chats';

function formatCallDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function CallsDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { startCall } = useCall();
  const [calls, setCalls] = useState<CallHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'missed'>('all');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const filterWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!filterMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (filterWrapRef.current && !filterWrapRef.current.contains(event.target as Node)) {
        setFilterMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [filterMenuOpen]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    void fetchCallHistory()
      .then((rows) => {
        if (active) setCalls(rows);
      })
      .catch(() => {
        if (active) setCalls([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  const visibleCalls = useMemo(() => {
    if (filter === 'all') return calls;
    return calls.filter(
      (c) => c.duration_seconds <= 0 && (c.status === 'missed' || c.status === 'declined' || !c.status),
    );
  }, [calls, filter]);

  if (!open) return null;

  return (
    <div
      className="profile-drawer-backdrop notifications-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Call history"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="profile-drawer notifications-drawer">
        <div className="notifications-drawer__header calls-drawer__header">
          <div>
            <h2>Calls</h2>
            <p className="calls-drawer__sub">Recent voice and video calls</p>
          </div>
          <div className="chat__filter-wrap" ref={filterWrapRef}>
            <button
              type="button"
              className={`chat__filter-btn${filterMenuOpen ? ' is-open' : ''}`}
              onClick={() => setFilterMenuOpen((prev) => !prev)}
              aria-label="Filter calls"
              aria-expanded={filterMenuOpen}
              title={`Filter: ${filter === 'all' ? 'All' : 'Missed'}`}
            >
              <svg viewBox="0 0 16 8" width="16" height="8" aria-hidden="true">
                <rect x="0" y="0" width="16" height="2.8" rx="1.4" className={filter === 'all' ? 'is-active' : ''} />
                <rect x="0" y="5.1" width="16" height="2.8" rx="1.4" className={filter === 'missed' ? 'is-active' : ''} />
              </svg>
            </button>
            {filterMenuOpen && (
              <div className="chat__filter-menu" role="menu" aria-label="Call filter">
                {([
                  ['all', 'All'],
                  ['missed', 'Missed'],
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

        <div className="notifications-drawer__body">
          {loading && calls.length === 0 ? (
            <div className="notifications-drawer__empty" aria-label="Loading call history">
              <Loader2 size={24} style={{ color: 'var(--primary)', animation: 'spin 0.8s linear infinite' }} />
            </div>
          ) : visibleCalls.length === 0 ? (
            <div className="notifications-drawer__empty">
              <Phone size={26} />
              <strong>{filter === 'missed' ? 'No missed calls' : 'No call history yet'}</strong>
              <span>{filter === 'missed' ? 'Missed and unanswered calls will appear here.' : 'Voice and video calls will appear here.'}</span>
            </div>
          ) : (
            <div className="notifications-drawer__list">
              {visibleCalls.map((item) => {
                const isMissed =
                  item.duration_seconds <= 0 &&
                  (item.status === 'missed' || item.status === 'declined' || !item.status);
                const duration = formatCallDuration(item.duration_seconds);
                const statusLabel = isMissed
                  ? (item.direction === 'outgoing' ? 'No answer' : 'Missed')
                  : (duration ? `${item.direction === 'outgoing' ? 'Outgoing' : 'Incoming'} · ${duration}` : (item.direction === 'outgoing' ? 'Outgoing' : 'Incoming'));
                return (
                  <div
                    key={item.id}
                    className="notifications-drawer__item"
                    style={{ cursor: 'pointer', alignItems: 'center' }}
                    onClick={() => {
                      onClose();
                      navigate(`/messages/${item.conversation_id}`);
                    }}
                  >
                    <Avatar name={item.peer_name} src={item.peer_avatar_url || undefined} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 650, fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.peer_name}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11.5, color: isMissed ? '#e5484d' : 'var(--muted-fg)', marginTop: 2, minWidth: 0 }}>
                        {isMissed ? (
                          <PhoneMissed size={12} style={{ flexShrink: 0 }} />
                        ) : item.direction === 'outgoing' ? (
                          <ArrowUpRight size={12} style={{ flexShrink: 0 }} />
                        ) : (
                          <ArrowDownLeft size={12} style={{ flexShrink: 0 }} />
                        )}
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                          {item.call_type === 'video' ? 'Video' : 'Voice'} · {statusLabel}
                          {item.created_at && <span style={{ opacity: 0.72 }}> · {relativeTime(item.created_at)}</span>}
                        </span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="calls-drawer__action-btn"
                        title="Voice call"
                        aria-label={`Voice call ${item.peer_name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onClose();
                          startCall({
                            type: 'voice',
                            callerName: item.peer_name,
                            callerHandle: item.peer_username ? `@${item.peer_username}` : undefined,
                            callerAvatarUrl: item.peer_avatar_url || undefined,
                            conversationId: item.conversation_id,
                            teamName: item.is_team ? item.peer_name : undefined,
                            teamUsername: item.is_team && item.peer_username ? `@${item.peer_username}` : undefined,
                            teamAvatarUrl: item.is_team ? item.peer_avatar_url || undefined : undefined,
                          });
                        }}
                      >
                        <Phone size={15} />
                      </button>
                      <button
                        type="button"
                        className="calls-drawer__action-btn"
                        title="Video call"
                        aria-label={`Video call ${item.peer_name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onClose();
                          startCall({
                            type: 'video',
                            callerName: item.peer_name,
                            callerHandle: item.peer_username ? `@${item.peer_username}` : undefined,
                            callerAvatarUrl: item.peer_avatar_url || undefined,
                            conversationId: item.conversation_id,
                            teamName: item.is_team ? item.peer_name : undefined,
                            teamUsername: item.is_team && item.peer_username ? `@${item.peer_username}` : undefined,
                            teamAvatarUrl: item.is_team ? item.peer_avatar_url || undefined : undefined,
                          });
                        }}
                      >
                        <Video size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
