/** @jsxImportSource react */
import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';
import { Loader2 } from 'lucide-react';

import { apiFetch } from '../lib/api';
import { useAuth } from '../lib/context';

const CODE_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 45;

interface VerifyLinkPageProps {
  email: string;
  onResend: () => Promise<void> | void;
  onChangeDetails: () => void;
}

export function VerifyLinkPage({ email, onResend, onChangeDetails }: VerifyLinkPageProps) {
  const { loginWithToken } = useAuth();
  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(''));
  const [error, setError] = useState<string>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resendInSeconds, setResendInSeconds] = useState(RESEND_COOLDOWN_SECONDS);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const code = digits.join('');

  useEffect(() => {
    if (resendInSeconds === 0) return undefined;

    const timer = window.setTimeout(() => {
      setResendInSeconds((seconds) => seconds - 1);
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [resendInSeconds]);

  const focusInput = (index: number) => {
    const input = inputRefs.current[index];
    if (input) {
      input.focus();
      input.select();
    }
  };

  const setCharAt = (index: number, rawValue: string) => {
    const cleaned = rawValue.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleaned) {
      setDigits((current) => current.map((value, i) => (i === index ? '' : value)));
      return;
    }
    setDigits((current) => {
      const next = [...current];
      next[index] = cleaned[0];
      return next;
    });
    if (index < CODE_LENGTH - 1) {
      focusInput(index + 1);
    }
  };

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace') {
      if (digits[index]) {
        setDigits((current) => current.map((value, i) => (i === index ? '' : value)));
        return;
      }
      if (index > 0) {
        setDigits((current) => current.map((value, i) => (i === index - 1 ? '' : value)));
        focusInput(index - 1);
      }
      return;
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      focusInput(index - 1);
    } else if (event.key === 'ArrowRight' && index < CODE_LENGTH - 1) {
      event.preventDefault();
      focusInput(index + 1);
    }
  };

  const handlePaste = (index: number, event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const cleaned = event.clipboardData
      .getData('text')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, CODE_LENGTH);
    if (!cleaned) return;

    setDigits((current) => {
      const next = [...current];
      for (let i = 0; i < cleaned.length && index + i < CODE_LENGTH; i += 1) {
        next[index + i] = cleaned[i];
      }
      return next;
    });
    const lastIndex = Math.min(index + cleaned.length, CODE_LENGTH - 1);
    focusInput(lastIndex);
  };

  const handleVerify = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(undefined);

    if (code.length !== CODE_LENGTH) {
      setError(`Enter the ${CODE_LENGTH}-character code sent to your email.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await apiFetch<{ access_token: string; requires_two_step?: boolean }>(
        '/auth/login/link/verify',
        {
          method: 'POST',
          body: JSON.stringify({ email, code }),
        },
      );
      const result = await loginWithToken(response.access_token, Boolean(response.requires_two_step));
      if (!result.success) {
        setError(result.error || 'Code verified, but sign-in could not be completed. Please try again.');
      }
    } catch (verifyError) {
      setError(verifyError instanceof Error ? verifyError.message : 'Could not verify this code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResend = async () => {
    setError(undefined);
    setDigits(Array(CODE_LENGTH).fill(''));
    setResendInSeconds(RESEND_COOLDOWN_SECONDS);
    await onResend();
    focusInput(0);
  };

  const renderCodeGroups = () => (
    <div className="auth-code-row">
      {Array.from({ length: CODE_LENGTH }).map((_, index) => (
        <div className="auth-code-slot" key={index}>
          <input
            ref={(element) => {
              inputRefs.current[index] = element;
            }}
            autoComplete="one-time-code"
            autoCapitalize="characters"
            autoFocus={index === 0}
            className="input auth-code-cell"
            inputMode="text"
            maxLength={1}
            onChange={(event) => setCharAt(index, event.target.value)}
            onKeyDown={(event) => handleKeyDown(index, event)}
            onPaste={(event) => handlePaste(index, event)}
            value={digits[index]}
          />
          {index === 2 && <span className="auth-code-dash" aria-hidden="true">-</span>}
        </div>
      ))}
    </div>
  );

  return (
    <section className="auth-link-panel">
      <div className="auth-link-head">
        <h1>Link this device</h1>
        <p>
          Enter the {CODE_LENGTH}-character code sent to
          {' '}
          <strong>{email}</strong>
          . It expires in 10 minutes.
        </p>
      </div>
      <form className="auth-link-form" onSubmit={handleVerify}>
        <div className="auth-link-field">
          <span className="auth-link-label">Sign-in code</span>
          {renderCodeGroups()}
        </div>
        {error && <p className="auth-registration-error" role="alert">{error}</p>}
        <button
          className={`btn btn-primary auth-link-submit${isSubmitting ? ' is-loading' : ''}`}
          disabled={isSubmitting || code.length !== CODE_LENGTH}
          type="submit"
        >
          {isSubmitting && <Loader2 size={16} className="btn-spin" />}
          {isSubmitting ? 'Verifying...' : 'Verify and continue'}
        </button>
      </form>
      <div className="auth-link-actions">
        <button
          className="auth-registration-link"
          disabled={isSubmitting || resendInSeconds > 0}
          onClick={() => void handleResend()}
          type="button"
        >
          {resendInSeconds > 0 ? `Resend code in ${resendInSeconds}s` : 'Resend code'}
        </button>
        <span className="auth-link-divider" aria-hidden="true">·</span>
        <button
          className="auth-registration-link"
          disabled={isSubmitting}
          onClick={onChangeDetails}
          type="button"
        >
          Change details
        </button>
      </div>
    </section>
  );
}