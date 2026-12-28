import {
  Ban,
  Bookmark,
  Check,
  CheckCheck,
  CheckCircle2,
  Circle,
  Heart,
  Lock,
  Send,
  Sparkles,
  Zap,
} from 'lucide-react';

export type ChatTickStyle =
  | 'classic'
  | 'minimal'
  | 'rounded'
  | 'double_check'
  | 'circle'
  | 'filled_circle'
  | 'dot'
  | 'spark'
  | 'heart'
  | 'bolt'
  | 'paper_plane'
  | 'lock'
  | 'ribbon'
  | 'bars'
  | 'pill'
  | 'seen_text'
  | 'minimal_dot';

export const CHAT_TICK_OPTIONS: Array<{ id: ChatTickStyle; label: string }> = [
  { id: 'classic', label: 'Classic' },
  { id: 'minimal', label: 'Minimal' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'double_check', label: 'Double' },
  { id: 'circle', label: 'Circle' },
  { id: 'filled_circle', label: 'Badge' },
  { id: 'dot', label: 'Dots' },
  { id: 'spark', label: 'Spark' },
  { id: 'heart', label: 'Heart' },
  { id: 'bolt', label: 'Bolt' },
  { id: 'paper_plane', label: 'Plane' },
  { id: 'lock', label: 'Lock' },
  { id: 'ribbon', label: 'Ribbon' },
  { id: 'bars', label: 'Bars' },
  { id: 'pill', label: 'Pill' },
  { id: 'seen_text', label: 'Seen' },
  { id: 'minimal_dot', label: 'Dot' },
];

export function MessageTick({
  status = 'sent',
  tickStyle = 'classic',
  size = 13,
  colorOverride,
}: {
  status?: 'sent' | 'read' | 'blocked' | string;
  tickStyle?: ChatTickStyle;
  size?: number;
  colorOverride?: string;
}) {
  if (status === 'blocked') {
    return <Ban size={size} color="#EF4444" />;
  }
  const isRead = status === 'read';
  const color = colorOverride ?? (isRead ? 'var(--accent, #f05a47)' : 'currentColor');

  switch (tickStyle) {
    case 'seen_text':
      return (
        <span style={{ fontSize: 10, fontWeight: 700, color, letterSpacing: 0.2 }}>
          {isRead ? 'Seen' : 'Sent'}
        </span>
      );
    case 'pill':
      return (
        <span
          style={{
            fontSize: 9.5,
            fontWeight: 700,
            padding: '1px 6px',
            borderRadius: 999,
            background: isRead ? 'var(--accent, #f05a47)' : 'rgba(148,163,184,0.22)',
            color: isRead ? '#fff' : 'currentColor',
          }}
        >
          {isRead ? 'Read' : 'Sent'}
        </span>
      );
    case 'dot':
      return (
        <span style={{ display: 'inline-flex', gap: 2.5, alignItems: 'center' }}>
          <span style={{ width: 5, height: 5, borderRadius: 99, background: color, display: 'inline-block' }} />
          {isRead && <span style={{ width: 5, height: 5, borderRadius: 99, background: color, display: 'inline-block' }} />}
        </span>
      );
    case 'minimal_dot':
      return (
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: 99,
            background: isRead ? color : 'transparent',
            border: `1.5px solid ${color}`,
            display: 'inline-block',
          }}
        />
      );
    case 'bars':
      return (
        <span style={{ display: 'inline-flex', gap: 1.5, alignItems: 'flex-end', height: 10 }}>
          <span style={{ width: 2.5, height: 6, borderRadius: 2, background: color }} />
          <span style={{ width: 2.5, height: isRead ? 10 : 6, borderRadius: 2, background: color, opacity: isRead ? 1 : 0.4 }} />
        </span>
      );
    case 'circle':
      return isRead ? <CheckCircle2 size={size} color={color} /> : <Circle size={size - 1} color={color} />;
    case 'filled_circle':
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: size + 3,
            height: size + 3,
            borderRadius: 99,
            background: isRead ? color : 'rgba(148,163,184,0.25)',
            color: isRead ? '#fff' : 'currentColor',
          }}
        >
          {isRead ? <CheckCheck size={size - 3} /> : <Check size={size - 3} />}
        </span>
      );
    case 'spark':
      return <Sparkles size={size} color={color} fill={isRead ? color : 'none'} />;
    case 'heart':
      return <Heart size={size - 1} color={color} fill={isRead ? color : 'none'} />;
    case 'bolt':
      return <Zap size={size} color={color} fill={isRead ? color : 'none'} />;
    case 'paper_plane':
      return <Send size={size - 1} color={color} fill={isRead ? color : 'none'} />;
    case 'lock':
      return <Lock size={size - 1} color={color} />;
    case 'ribbon':
      return <Bookmark size={size - 1} color={color} fill={isRead ? color : 'none'} />;
    case 'minimal':
      return <Check size={size} color={color} strokeWidth={isRead ? 2.6 : 1.8} />;
    case 'rounded':
    case 'double_check':
    case 'classic':
    default:
      return isRead ? <CheckCheck size={size} color={color} /> : <Check size={size} color={color} />;
  }
}
