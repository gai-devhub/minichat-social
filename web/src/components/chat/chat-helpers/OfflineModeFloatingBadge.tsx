import { useEffect, useRef, useState } from 'react';
import { CloudOff, X } from 'lucide-react';
import type { OfflineQuotaState } from '../../../services/offlineMessaging';

export interface OfflineModeFloatingBadgeProps {
  visible: boolean;
  quota: OfflineQuotaState;
  onGoOnline: () => void;
}

const BUTTON_SIZE = 42;
const EDGE_MARGIN = 14;
const POS_STORAGE_KEY = '@minichat/web-offline-badge-pos-v1';

function loadSavedWebPos(): { x: number; y: number; dockSide: 'left' | 'right' } {
  const fallbackX = typeof window !== 'undefined' ? window.innerWidth - BUTTON_SIZE - EDGE_MARGIN : 24;
  const fallbackY = typeof window !== 'undefined' ? Math.max(96, Math.round(window.innerHeight * 0.44)) : 200;
  try {
    const raw = localStorage.getItem(POS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { y?: number; dockSide?: 'left' | 'right' };
      if (typeof parsed.y === 'number' && (parsed.dockSide === 'left' || parsed.dockSide === 'right')) {
        const x = parsed.dockSide === 'left'
          ? EDGE_MARGIN
          : (typeof window !== 'undefined' ? window.innerWidth - BUTTON_SIZE - EDGE_MARGIN : fallbackX);
        const y = typeof window !== 'undefined'
          ? Math.max(76, Math.min(window.innerHeight - 104, parsed.y))
          : parsed.y;
        return { x, y, dockSide: parsed.dockSide };
      }
    }
  } catch {}
  return { x: fallbackX, y: fallbackY, dockSide: 'right' };
}

export function OfflineModeFloatingBadge({
  visible,
  quota,
  onGoOnline,
}: OfflineModeFloatingBadgeProps) {
  const [expanded, setExpanded] = useState(false);
  const initial = loadSavedWebPos();
  const [dockSide, setDockSide] = useState<'left' | 'right'>(initial.dockSide);
  const [pos, setPos] = useState(() => ({ x: initial.x, y: initial.y }));

  const draggingRef = useRef(false);
  const movedRef = useRef(false);
  const startRef = useRef({ pointerX: 0, pointerY: 0, x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleResize = () => {
      setPos((prev) => ({
        x: dockSide === 'right' ? window.innerWidth - BUTTON_SIZE - EDGE_MARGIN : EDGE_MARGIN,
        y: Math.max(76, Math.min(window.innerHeight - 104, prev.y)),
      }));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [dockSide]);

  useEffect(() => {
    if (!expanded) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setExpanded(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [expanded]);

  if (!visible) return null;

  const limit = Math.max(1, quota.limit || 250);
  const used = Math.max(0, quota.used || 0);
  const remaining = Math.max(0, quota.remaining ?? limit - used);
  const usedPct = Math.min(100, Math.round((used / limit) * 100));

  const onPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    draggingRef.current = true;
    movedRef.current = false;
    startRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      x: pos.x,
      y: pos.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current) return;
    const dx = event.clientX - startRef.current.pointerX;
    const dy = event.clientY - startRef.current.pointerY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      movedRef.current = true;
    }
    const nextX = Math.max(
      EDGE_MARGIN,
      Math.min(window.innerWidth - BUTTON_SIZE - EDGE_MARGIN, startRef.current.x + dx),
    );
    const nextY = Math.max(
      76,
      Math.min(window.innerHeight - 104, startRef.current.y + dy),
    );
    setPos({ x: nextX, y: nextY });
  };

  const onPointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {}
    if (!movedRef.current) {
      setExpanded((prev) => !prev);
      return;
    }
    const snapRight = pos.x + BUTTON_SIZE / 2 >= window.innerWidth / 2;
    const nextDock: 'left' | 'right' = snapRight ? 'right' : 'left';
    const nextX = snapRight ? window.innerWidth - BUTTON_SIZE - EDGE_MARGIN : EDGE_MARGIN;
    const nextY = Math.max(76, Math.min(window.innerHeight - 104, pos.y));
    setDockSide(nextDock);
    setPos({ x: nextX, y: nextY });
    try {
      localStorage.setItem(POS_STORAGE_KEY, JSON.stringify({ x: nextX, y: nextY, dockSide: nextDock }));
    } catch {}
  };

  return (
    <div
      ref={containerRef}
      style={{
        position: 'fixed',
        left: pos.x,
        top: pos.y,
        zIndex: 60,
        transition: draggingRef.current ? 'none' : 'left 200ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      {expanded && (
        <div
          style={{
            position: 'absolute',
            top: -54,
            ...(dockSide === 'right' ? { right: BUTTON_SIZE + 10 } : { left: BUTTON_SIZE + 10 }),
            width: 184,
            borderRadius: 14,
            background: 'var(--card)',
            border: '1px solid var(--border)',
            padding: '10px 12px 8px',
            boxShadow: '0 10px 28px rgba(0, 0, 0, 0.18)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--fg)' }}>
              <CloudOff size={14} color="var(--primary)" />
              Offline Mode
            </span>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-label="Close"
              style={{
                border: 0,
                background: 'transparent',
                color: 'var(--muted-fg)',
                cursor: 'pointer',
                padding: 2,
                display: 'inline-flex',
              }}
            >
              <X size={14} />
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', marginBottom: 8 }}>
            <div style={{ textAlign: 'center', flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--fg)' }}>{used}</div>
              <div style={{ fontSize: 10.5, color: 'var(--muted-fg)' }}>Spent</div>
            </div>
            <div style={{ width: 1, height: 22, background: 'var(--border)' }} />
            <div style={{ textAlign: 'center', flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--fg)' }}>{remaining}</div>
              <div style={{ fontSize: 10.5, color: 'var(--muted-fg)' }}>Left</div>
            </div>
          </div>

          <div style={{ height: 4, borderRadius: 999, background: 'var(--border)', overflow: 'hidden', marginBottom: 8 }}>
            <div style={{ height: '100%', width: `${usedPct}%`, background: 'var(--primary)', borderRadius: 999 }} />
          </div>

          <button
            type="button"
            onClick={() => {
              setExpanded(false);
              onGoOnline();
            }}
            style={{
              width: '100%',
              border: 0,
              borderTop: '1px solid var(--border)',
              background: 'transparent',
              color: 'var(--primary)',
              fontSize: 12,
              fontWeight: 600,
              padding: '7px 0 2px',
              cursor: 'pointer',
            }}
          >
            Go Online
          </button>
        </div>
      )}

      <button
        type="button"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        title="Offline Mode (drag to move, click for quota)"
        aria-label="Offline mode status"
        style={{
          width: BUTTON_SIZE,
          height: BUTTON_SIZE,
          borderRadius: '999px',
          border: expanded ? '1px solid var(--primary)' : '1px solid var(--border)',
          background: 'var(--card)',
          color: 'var(--primary)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'grab',
          touchAction: 'none',
          boxShadow: '0 4px 14px rgba(0, 0, 0, 0.14)',
        }}
      >
        <CloudOff size={18} />
      </button>
    </div>
  );
}
