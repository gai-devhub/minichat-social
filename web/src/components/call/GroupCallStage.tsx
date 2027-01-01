import { useMemo, useState, type RefObject } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Grid,
  Hand,
  Mic,
  MicOff,
  Pin,
  Search,
  User,
  Users,
  X,
} from 'lucide-react';
import { Avatar } from '../common/Avatar';
import type { CallParticipant } from '../../lib/callContext';

export function sortWebCallParticipants(
  participants: CallParticipant[],
  pinnedId?: string | null,
): CallParticipant[] {
  const score = (p: CallParticipant): number => {
    if (pinnedId && p.id === pinnedId) return 1000;
    let s = 0;
    if (p.status === 'joined') s += 100;
    if (p.isSpeaking && !p.isMuted) s += 80;
    if (p.handRaised) s += 40;
    if (!p.isVideoOff && p.status === 'joined') s += 20;
    if (p.role === 'host') s += 10;
    if (p.isSelf) s += 5;
    return s;
  };
  return [...participants].sort((a, b) => score(b) - score(a));
}

interface GroupCallStageProps {
  callType: 'voice' | 'video';
  participants: CallParticipant[];
  pinnedParticipantId: string | null;
  viewMode: 'grid' | 'speaker';
  handRaised: boolean;
  maxParticipants: number;
  isVideoOff: boolean;
  localVideoRef: RefObject<HTMLVideoElement | null>;
  onPinParticipant: (id: string | null) => void;
  onSetViewMode: (mode: 'grid' | 'speaker') => void;
  onToggleHandRaise: () => void;
  onMuteAll: () => void;
}

export function GroupCallStage({
  callType,
  participants,
  pinnedParticipantId,
  viewMode,
  handRaised,
  maxParticipants,
  isVideoOff,
  localVideoRef,
  onPinParticipant,
  onSetViewMode,
  onToggleHandRaise,
  onMuteAll,
}: GroupCallStageProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'speaking' | 'hands'>('all');
  const [page, setPage] = useState(0);

  const sorted = useMemo(
    () => sortWebCallParticipants(participants, pinnedParticipantId),
    [participants, pinnedParticipantId],
  );
  const count = sorted.length;
  const isHost = useMemo(() => participants.some((p) => p.isSelf && p.role === 'host'), [participants]);
  const raisedCount = useMemo(() => participants.filter((p) => p.handRaised).length, [participants]);

  const filteredDrawer = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sorted.filter((p) => {
      if (filter === 'speaking' && !(p.isSpeaking && !p.isMuted)) return false;
      if (filter === 'hands' && !p.handRaised) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.handle.toLowerCase().includes(q);
    });
  }, [sorted, search, filter]);

  // Video pagination: 9 per page on desktop/web (3x3), 6 for 5-6, 4 for 4, 2+1 for 3
  const pageSize = callType === 'video' ? (count <= 4 ? 4 : count <= 6 ? 6 : 9) : 12;
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const visiblePageItems = sorted.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const renderVideoTile = (item: CallParticipant, isLarge = false) => {
    const isPinned = pinnedParticipantId === item.id;
    const speaking = item.isSpeaking && !item.isMuted;
    const showLocalVideo = item.isSelf && !isVideoOff && callType === 'video';

    return (
      <div
        key={item.id}
        onDoubleClick={() => onPinParticipant(item.id)}
        onClick={() => {
          if (viewMode === 'speaker' && !isLarge) onPinParticipant(item.id);
        }}
        style={{
          position: 'relative',
          borderRadius: 16,
          overflow: 'hidden',
          background: 'rgba(255,255,255,0.06)',
          border: isPinned
            ? '2px solid #2DD4BF'
            : speaking
              ? '2px solid var(--primary, #f05a47)'
              : '1px solid rgba(255,255,255,0.12)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: isLarge ? 260 : 120,
          cursor: 'pointer',
        }}
      >
        {showLocalVideo ? (
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
          />
        ) : (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 8,
              opacity: item.status === 'ringing' ? 0.55 : 1,
            }}
          >
            <Avatar name={item.name} src={item.avatarUrl} size={isLarge ? 'xl' : 'lg'} />
            {item.status === 'ringing' && (
              <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.65)' }}>Ringing…</span>
            )}
          </div>
        )}

        {/* Top-right badges */}
        <div style={{ position: 'absolute', top: 8, right: 8, display: 'flex', gap: 4 }}>
          {item.handRaised && (
            <span
              title="Hand raised"
              style={{
                width: 24,
                height: 24,
                borderRadius: 999,
                background: '#FBBF24',
                color: '#111827',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Hand size={12} />
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPinParticipant(item.id);
            }}
            title={isPinned ? 'Unpin' : 'Pin to stage'}
            style={{
              width: 24,
              height: 24,
              borderRadius: 999,
              border: 'none',
              background: isPinned ? '#2DD4BF' : 'rgba(11,19,27,0.65)',
              color: isPinned ? '#0D161C' : '#FFFFFF',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <Pin size={12} />
          </button>
        </div>

        {/* Bottom-left name & mic pill */}
        <div
          style={{
            position: 'absolute',
            left: 8,
            bottom: 8,
            maxWidth: '82%',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '4px 9px',
            borderRadius: 999,
            background: 'rgba(11,19,27,0.72)',
            color: '#FFFFFF',
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          {item.isMuted ? <MicOff size={12} color="#EF4444" /> : <Mic size={12} color="#2DD4BF" />}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {item.isSelf ? 'You' : item.name}
          </span>
        </div>
      </div>
    );
  };

  const renderVoiceContent = () => {
    // Tier 3: 13 - 300 members -> Stage + Listeners
    if (count >= 13) {
      const speakers = sorted.filter(
        (p) => p.role === 'host' || p.isSelf || (p.status === 'joined' && (!p.isMuted || p.isSpeaking)),
      );
      const stageSpeakers = (speakers.length > 0 ? speakers : sorted.slice(0, 6)).slice(0, 8);
      const stageIds = new Set(stageSpeakers.map((p) => p.id));
      const listeners = sorted.filter((p) => !stageIds.has(p.id));

      return (
        <div style={{ flex: 1, overflowY: 'auto', padding: '4px 16px 12px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', color: 'rgba(255,255,255,0.6)' }}>
                SPEAKING · {stageSpeakers.length}
              </span>
              {raisedCount > 0 && (
                <span style={{ fontSize: 11.5, color: '#FDE68A', fontWeight: 600 }}>
                  ✋ {raisedCount} raised {raisedCount === 1 ? 'hand' : 'hands'}
                </span>
              )}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 10 }}>
              {stageSpeakers.map((p) => {
                const speaking = p.isSpeaking && !p.isMuted;
                return (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 6,
                      padding: 10,
                      borderRadius: 14,
                      background: 'rgba(255,255,255,0.07)',
                      backdropFilter: 'blur(16px)',
                      WebkitBackdropFilter: 'blur(16px)',
                      border: speaking ? '1.5px solid var(--primary, #f05a47)' : '1px solid rgba(255,255,255,0.1)',
                    }}
                  >
                    <Avatar name={p.name} src={p.avatarUrl} size="md" />
                    <span style={{ fontSize: 12, color: '#FFFFFF', fontWeight: 600, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p.isSelf ? 'You' : p.name}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', color: 'rgba(255,255,255,0.6)', marginBottom: 8 }}>
              LISTENERS · {listeners.length}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))', gap: 8 }}>
              {listeners.slice(0, 60).map((p) => (
                <div key={p.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, opacity: p.status === 'ringing' ? 0.55 : 1 }}>
                  <Avatar name={p.name} src={p.avatarUrl} size="sm" />
                  <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.78)', maxWidth: 68, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.isSelf ? 'You' : p.name}
                  </span>
                </div>
              ))}
            </div>
            {listeners.length > 60 && (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                style={{
                  marginTop: 10,
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.12)',
                  background: 'rgba(255,255,255,0.06)',
                  color: '#FFFFFF',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                View all {count} participants
              </button>
            )}
          </div>
        </div>
      );
    }

    // Tier 1 (3-4) & Tier 2 (5-12)
    const cols = count <= 4 ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fill, minmax(120px, 1fr))';
    return (
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '8px 16px 12px',
          display: 'grid',
          gridTemplateColumns: cols,
          gap: 10,
          alignContent: 'center',
        }}
      >
        {sorted.map((p) => {
          const speaking = p.isSpeaking && !p.isMuted;
          return (
            <div
              key={p.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                padding: count <= 4 ? '18px 12px' : '12px 8px',
                borderRadius: 18,
                background: 'rgba(255,255,255,0.08)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                border: speaking ? '1.5px solid var(--primary, #f05a47)' : '1px solid rgba(255,255,255,0.1)',
                position: 'relative',
                opacity: p.status === 'ringing' ? 0.65 : 1,
              }}
            >
              {p.handRaised && (
                <span style={{ position: 'absolute', top: 8, right: 8, color: '#FBBF24' }}>
                  <Hand size={14} />
                </span>
              )}
              <Avatar name={p.name} src={p.avatarUrl} size={count <= 4 ? 'lg' : 'md'} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, maxWidth: '100%' }}>
                {p.isMuted ? <MicOff size={12} color="#EF4444" /> : <Mic size={12} color="#2DD4BF" />}
                <span style={{ fontSize: 13, fontWeight: 600, color: '#FFFFFF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {p.isSelf ? 'You' : p.name}
                </span>
              </div>
              <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.58)' }}>
                {p.status === 'ringing' ? 'Ringing…' : p.role === 'host' ? 'Host' : speaking ? 'Speaking' : 'In call'}
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  const renderVideoContent = () => {
    if (viewMode === 'speaker' && count >= 2) {
      const featured = sorted[0];
      const strip = sorted.slice(1, 25);
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, padding: '4px 12px 10px', minHeight: 0 }}>
          <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
            <div style={{ flex: 1, display: 'grid' }}>{renderVideoTile(featured, true)}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2, height: 96, flexShrink: 0 }}>
            {strip.map((p) => (
              <div key={p.id} style={{ width: 120, flexShrink: 0, display: 'grid' }}>
                {renderVideoTile(p, false)}
              </div>
            ))}
          </div>
        </div>
      );
    }

    const cols = visiblePageItems.length <= 4 ? 2 : 3;
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '4px 12px 10px', minHeight: 0 }}>
        <div
          style={{
            flex: 1,
            display: 'grid',
            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            gap: 8,
            minHeight: 0,
          }}
        >
          {visiblePageItems.map((p) => renderVideoTile(p, false))}
        </div>

        {totalPages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 8 }}>
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              style={{
                border: '1px solid rgba(255,255,255,0.16)',
                background: 'rgba(255,255,255,0.08)',
                color: '#FFFFFF',
                borderRadius: 999,
                width: 28,
                height: 28,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: safePage === 0 ? 'default' : 'pointer',
                opacity: safePage === 0 ? 0.4 : 1,
              }}
            >
              <ChevronLeft size={15} />
            </button>
            <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.82)', fontWeight: 600 }}>
              Page {safePage + 1} / {totalPages} · {count} in call
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              style={{
                border: '1px solid rgba(255,255,255,0.16)',
                background: 'rgba(255,255,255,0.08)',
                color: '#FFFFFF',
                borderRadius: 999,
                width: 28,
                height: 28,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: safePage >= totalPages - 1 ? 'default' : 'pointer',
                opacity: safePage >= totalPages - 1 ? 0.4 : 1,
              }}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, position: 'relative' }}>
      {/* Group toolbar strip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 14px 8px',
          gap: 8,
        }}
      >
        <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', fontWeight: 600 }}>
          {count} / {maxParticipants} in call
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {callType === 'video' && (
            <button
              type="button"
              onClick={() => onSetViewMode(viewMode === 'grid' ? 'speaker' : 'grid')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '5px 10px',
                borderRadius: 999,
                border: '1px solid rgba(255,255,255,0.14)',
                background: 'rgba(255,255,255,0.08)',
                color: '#FFFFFF',
                fontSize: 11.5,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {viewMode === 'grid' ? <User size={13} /> : <Grid size={13} />}
              <span>{viewMode === 'grid' ? 'Speaker' : 'Grid'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleHandRaise}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '5px 10px',
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.14)',
              background: handRaised ? 'rgba(251,191,36,0.24)' : 'rgba(255,255,255,0.08)',
              color: handRaised ? '#FDE68A' : '#FFFFFF',
              fontSize: 11.5,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Hand size={13} />
            <span>{handRaised ? 'Lower' : 'Raise'}</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '5px 10px',
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.14)',
              background: drawerOpen ? 'color-mix(in srgb, var(--primary, #f05a47) 26%, transparent)' : 'rgba(255,255,255,0.08)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              color: '#FFFFFF',
              fontSize: 11.5,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Users size={13} />
            <span>{count}</span>
          </button>
        </div>
      </div>

      {/* Main Stage */}
      {callType === 'video' ? renderVideoContent() : renderVoiceContent()}

      {/* Collapsible Searchable Participants Drawer (up to 300 members) */}
      {drawerOpen && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(11,19,27,0.82)',
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            zIndex: 20,
            display: 'flex',
            flexDirection: 'column',
            padding: 16,
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <strong style={{ color: '#FFFFFF', fontSize: 15 }}>
              Participants ({count}/{maxParticipants})
            </strong>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {isHost && (
                <button
                  type="button"
                  onClick={onMuteAll}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 999,
                    border: '1px solid color-mix(in srgb, var(--primary, #f05a47) 45%, transparent)',
                    background: 'color-mix(in srgb, var(--primary, #f05a47) 18%, transparent)',
                    color: 'var(--primary, #f05a47)',
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Mute all
                </button>
              )}
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close participants"
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 999,
                  border: 'none',
                  background: 'rgba(255,255,255,0.1)',
                  color: '#FFFFFF',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '0 10px',
              height: 36,
              borderRadius: 10,
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.1)',
            }}
          >
            <Search size={14} color="rgba(255,255,255,0.6)" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search participants..."
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: '#FFFFFF',
                fontSize: 13,
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            {([
              { id: 'all', label: `All (${count})` },
              { id: 'speaking', label: 'Speaking' },
              { id: 'hands', label: `Hands (${raisedCount})` },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                style={{
                  padding: '4px 10px',
                  borderRadius: 999,
                  border: 'none',
                  background: filter === tab.id ? 'var(--primary, #f05a47)' : 'rgba(255,255,255,0.08)',
                  color: filter === tab.id ? 'var(--primary-fg, #FFFFFF)' : '#FFFFFF',
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {filteredDrawer.map((p) => {
              const isPinned = pinnedParticipantId === p.id;
              return (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '8px 6px',
                    borderBottom: '1px solid rgba(255,255,255,0.07)',
                  }}
                >
                  <Avatar name={p.name} src={p.avatarUrl} size="sm" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ color: '#FFFFFF', fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p.isSelf ? `${p.name} (You)` : p.name}
                      {p.role === 'host' && (
                        <span style={{ marginLeft: 6, fontSize: 10, padding: '1px 6px', borderRadius: 6, background: 'color-mix(in srgb, var(--primary, #f05a47) 22%, transparent)', color: 'var(--primary, #f05a47)' }}>
                          Host
                        </span>
                      )}
                    </div>
                    <div style={{ color: 'rgba(255,255,255,0.55)', fontSize: 11.5 }}>
                      {p.handle} · {p.status === 'ringing' ? 'Ringing…' : p.isSpeaking && !p.isMuted ? 'Speaking' : 'Connected'}
                    </div>
                  </div>
                  {p.handRaised && <Hand size={14} color="#FBBF24" />}
                  {p.isMuted ? <MicOff size={14} color="#EF4444" /> : <Mic size={14} color="#2DD4BF" />}
                  <button
                    type="button"
                    onClick={() => {
                      onPinParticipant(p.id);
                      setDrawerOpen(false);
                    }}
                    title={isPinned ? 'Unpin' : 'Pin'}
                    style={{
                      border: 'none',
                      background: isPinned ? 'rgba(45,212,191,0.2)' : 'transparent',
                      color: isPinned ? '#2DD4BF' : 'rgba(255,255,255,0.6)',
                      borderRadius: 6,
                      padding: 4,
                      cursor: 'pointer',
                    }}
                  >
                    <Pin size={14} />
                  </button>
                </div>
              );
            })}
            {filteredDrawer.length === 0 && (
              <div style={{ textAlign: 'center', color: 'rgba(255,255,255,0.5)', fontSize: 12.5, padding: 24 }}>
                No matching participants
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
