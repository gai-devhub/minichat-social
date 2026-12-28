import { useEffect, useState } from 'react';
import { Pin, X } from 'lucide-react';
import type { Message } from '../../lib/types';

export interface PinnedMessageBarProps {
  pinnedMessages: Message[];
  getPreviewText: (message: Message) => string;
  onJumpToMessage: (messageId: string) => void;
  onUnpin: (message: Message) => void;
}

export function PinnedMessageBar({
  pinnedMessages,
  getPreviewText,
  onJumpToMessage,
  onUnpin,
}: PinnedMessageBarProps) {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (activeIndex >= pinnedMessages.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, pinnedMessages.length]);

  if (pinnedMessages.length === 0) return null;

  const safeIndex = Math.min(activeIndex, pinnedMessages.length - 1);
  const current = pinnedMessages[safeIndex];
  const count = pinnedMessages.length;

  const handleJump = () => {
    onJumpToMessage(current.id);
    if (count > 1) {
      setActiveIndex((prev) => (prev + 1) % count);
    }
  };

  return (
    <div
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 18,
        width: '100%',
        marginBottom: 8,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          width: '100%',
          padding: '8px 16px',
          background:
            'linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--card) 55%, transparent) 6%, color-mix(in srgb, var(--card) 86%, transparent) 14%, color-mix(in srgb, var(--card) 86%, transparent) 86%, color-mix(in srgb, var(--card) 55%, transparent) 94%, transparent 100%)',
          backdropFilter: 'blur(8px)',
        }}
      >
        <button
          type="button"
          onClick={handleJump}
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            border: 0,
            background: 'transparent',
            padding: 0,
            textAlign: 'left',
            cursor: 'pointer',
          }}
          aria-label="Jump to pinned message"
        >
          <Pin size={14} style={{ color: 'var(--primary)', flexShrink: 0 }} />
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
            <strong
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--primary)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {count > 1 ? `Pinned · ${safeIndex + 1} of ${count}` : 'Pinned message'}
            </strong>
            <span
              style={{
                fontSize: 12,
                color: 'var(--muted-fg)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {getPreviewText(current)}
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onUnpin(current)}
          aria-label="Unpin message"
          title="Unpin"
          style={{
            border: 0,
            background: 'transparent',
            color: 'var(--muted-fg)',
            cursor: 'pointer',
            padding: 4,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
}
