import type { CSSProperties } from 'react';
import type { FlyingBubbleGhost } from '../../../hooks/chat/useMessageDeleteAnimation';

export function FlyingBubblesOverlay({ bubbles }: { bubbles: FlyingBubbleGhost[] }) {
  if (bubbles.length === 0) return null;

  return (
    <div className="chat-flying-layer" aria-hidden="true">
      {bubbles.map((ghost, idx) => (
        <div
          key={ghost.id}
          className={`chat-flying-bubble${ghost.mine ? ' is-me' : ''}`}
          style={
            {
              left: ghost.left,
              top: ghost.top,
              width: ghost.width,
              minHeight: ghost.height,
              '--throw-x': `${ghost.dx}px`,
              '--throw-y': `${ghost.dy}px`,
              animationDelay: `${Math.min(idx * 35, 140)}ms`,
            } as CSSProperties
          }
        >
          <span className="chat-flying-bubble__text">{ghost.label}</span>
        </div>
      ))}
    </div>
  );
}
