import { forwardRef, useEffect, useImperativeHandle, useRef, type KeyboardEvent, type ReactNode } from 'react';

export interface ExpandingMessageInputProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit?: () => void;
  sendWithEnter?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  maxHeight?: number;
  rightAccessory?: ReactNode;
  className?: string;
}

/**
 * Shared WhatsApp / Telegram-style auto-expanding pill textarea for Web & Electron.
 * Smoothly expands upward as lines wrap or Shift+Enter newlines are added, hides scrollbars,
 * and snaps cleanly back to single-line height when cleared.
 */
export const ExpandingMessageInput = forwardRef<HTMLTextAreaElement, ExpandingMessageInputProps>(
  function ExpandingMessageInput(
    {
      value,
      onChange,
      onSubmit,
      sendWithEnter = true,
      placeholder = 'Write a message...',
      ariaLabel = 'Write a message',
      disabled = false,
      maxHeight = 136,
      rightAccessory,
      className = '',
    },
    ref,
  ) {
    const innerRef = useRef<HTMLTextAreaElement>(null);

    useImperativeHandle(ref, () => innerRef.current as HTMLTextAreaElement);

    useEffect(() => {
      const el = innerRef.current;
      if (!el) return;
      el.style.height = 'auto';
      const nextHeight = Math.min(maxHeight, Math.max(24, el.scrollHeight));
      el.style.height = `${nextHeight}px`;
    }, [value, maxHeight]);

    const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key === 'Enter' && !event.shiftKey && sendWithEnter) {
        event.preventDefault();
        if (onSubmit) {
          onSubmit();
        } else {
          event.currentTarget.form?.requestSubmit();
        }
      }
    };

    return (
      <div className={`expanding-composer-pill${className ? ` ${className}` : ''}`}>
        <textarea
          ref={innerRef}
          className="expanding-composer-pill__input"
          value={value}
          rows={1}
          disabled={disabled}
          aria-label={ariaLabel}
          placeholder={placeholder}
          style={{ maxHeight }}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
        />
        {rightAccessory && (
          <div className="expanding-composer-pill__right">{rightAccessory}</div>
        )}
      </div>
    );
  },
);
