/** @jsxImportSource react */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  Lock,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
} from 'lucide-react';

import { apiFetch } from '../../lib/api';

import { detectDeviceLabel, useAuth } from '../../lib/context';
import { QrCodeBox } from './QrCodeBox';
import { VerifyLinkPage } from '../../pages/VerifyLinkPage';
import { useTheme } from '../../lib/ThemeContext';
import { SeasonalAmbientOverlay, SeasonalBrandBadge, useActiveOccasion } from '../common/SeasonalDecor';
import { MiniChatAppIcon, resolveAppIconId } from '../common/AppIcons';

type AuthMode = 'qr' | 'login' | 'otp' | 'reset';
type LoginPhase = 'idle' | 'loading' | 'success' | 'error';
type QrPhase = 'loading' | 'pending' | 'verifying' | 'success' | 'expired' | 'error';
type OtpStep = 'email' | 'code';
type ResetStep = 'email' | 'code' | 'password';
const CURRENT_YEAR = new Date().getFullYear();

function AuthStatusStage({
  state,
  label,
  action,
}: {
  state: 'loading' | 'success' | 'error';
  label: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="auth-status-stage">
      {state === 'loading' && <div className="auth-spinner" aria-label="Signing in" />}
      {state === 'success' && (
        <div className="auth-badge-circle success" aria-label="Sign in successful">
          <svg className="auth-badge-svg" width="42" height="42" viewBox="0 0 24 24" fill="none">
            <path
              d="M5 13l4 4L19 7"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}
      {state === 'error' && (
        <div className="auth-badge-circle error" aria-label="Sign in failed">
          <svg className="auth-badge-svg" width="40" height="40" viewBox="0 0 24 24" fill="none">
            <path
              d="M6 6l12 12M18 6l-12 12"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}
      <div
        style={{
          fontSize: 14.5,
          fontWeight: 600,
          color: state === 'error' ? 'var(--destructive)' : 'var(--fg)',
        }}
      >
        {label}
      </div>
      {action}
      <SeasonalAmbientOverlay />
    </div>
  );
}

export function AuthScreen() {
  const { loginWithToken, completeAuth, verifyTwoStep, pendingTwoStep } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();

  // Scan to log in is the primary/first screen
  const [mode, setMode] = useState<AuthMode>('qr');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [staySignedIn, setStaySignedIn] = useState(true);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string>();
  const [loginPhase, setLoginPhase] = useState<LoginPhase>('idle');
  const [statusLabel, setStatusLabel] = useState<string>('');
  const [linkEmail, setLinkEmail] = useState<string>();

  // Email OTP sign-in state
  const [otpStep, setOtpStep] = useState<OtpStep>('email');
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');

  // Forgot / Set Password state
  const [resetStep, setResetStep] = useState<ResetStep>('email');
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Backend-generated QR login session state
  const [qrSessionId, setQrSessionId] = useState<string>();
  const [qrPayload, setQrPayload] = useState<string>('');
  const [qrPhase, setQrPhase] = useState<QrPhase>('loading');

  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const startQrSession = useCallback(async () => {
    setQrPhase('loading');
    setError(undefined);
    try {
      const { device_name } = detectDeviceLabel();
      const res = await apiFetch<{ session_id: string; qr_payload: string }>('/auth/qr/session', {
        method: 'POST',
        body: JSON.stringify({ device_name }),
      });
      setQrSessionId(res.session_id);
      setQrPayload(res.qr_payload);
      setQrPhase('pending');
    } catch {
      setQrPhase('error');
    }
  }, []);

  useEffect(() => {
    if (mode !== 'qr') return;
    void startQrSession();
  }, [mode, startQrSession]);

  useEffect(() => {
    if (mode !== 'qr' || !qrSessionId || qrPhase !== 'pending') return;
    const poller = window.setInterval(async () => {
      try {
        const res = await apiFetch<{
          status: string;
          access_token?: string;
          requires_two_step?: boolean;
        }>(`/auth/qr/session/${qrSessionId}`);

        if (res.status === 'approved' && res.access_token) {
          window.clearInterval(poller);
          setQrPhase('verifying');
          const result = await loginWithToken(res.access_token, Boolean(res.requires_two_step), {
            deferCommit: true,
          });
          if (result.requiresTwoStep) {
            return;
          }
          if (result.success) {
            setQrPhase('success');
            timerRef.current = window.setTimeout(() => {
              void completeAuth();
            }, 2000);
          } else {
            setError(result.error || 'QR sign in failed');
            setQrPhase('error');
          }
        } else if (res.status === 'expired') {
          window.clearInterval(poller);
          setQrPhase('expired');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not verify QR sign-in');
        setQrPhase('error');
      }
    }, 2500);

    return () => window.clearInterval(poller);
  }, [mode, qrSessionId, qrPhase, loginWithToken, completeAuth]);

  const requestLinkCode = async () => {
    setError(undefined);
    setLoginPhase('loading');
    try {
      const res = await apiFetch<{ email: string }>('/auth/login/link/request', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      setLinkEmail(res.email);
      setLoginPhase('idle');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not send the sign-in code.');
      setLoginPhase('error');
      timerRef.current = window.setTimeout(() => {
        setLoginPhase('idle');
      }, 2000);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    setStatusLabel('Signing in...');
    setLoginPhase('loading');

    if (pendingTwoStep) {
      const res = await verifyTwoStep(pin);
      if (!res.success) {
        setError(res.error || 'Verification failed');
        setLoginPhase('error');
        timerRef.current = window.setTimeout(() => {
          setLoginPhase('idle');
        }, 2000);
      }
      return;
    }

    await requestLinkCode();
  };

  const handleRequestOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = otpEmail.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    setError(undefined);
    setStatusLabel('Sending verification code...');
    setLoginPhase('loading');
    try {
      await apiFetch('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ channel: 'email', identifier: cleaned }),
      });
      setOtpEmail(cleaned);
      setOtpCode('');
      setOtpStep('code');
      setLoginPhase('idle');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send verification code.');
      setLoginPhase('error');
      timerRef.current = window.setTimeout(() => setLoginPhase('idle'), 2000);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = otpCode.replace(/\D/g, '');
    if (cleanedCode.length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }
    setError(undefined);
    setStatusLabel('Verifying code...');
    setLoginPhase('loading');
    try {
      const { device_name } = detectDeviceLabel();
      const res = await apiFetch<{
        access_token: string;
        requires_two_step?: boolean;
      }>('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          channel: 'email',
          identifier: otpEmail.trim().toLowerCase(),
          code: cleanedCode,
          device_name,
          device_type: 'web',
        }),
      });
      const result = await loginWithToken(res.access_token, Boolean(res.requires_two_step), {
        deferCommit: true,
      });
      if (result.requiresTwoStep) {
        setLoginPhase('idle');
        return;
      }
      if (result.success) {
        setStatusLabel('Signed in!');
        setLoginPhase('success');
        timerRef.current = window.setTimeout(() => {
          void completeAuth();
        }, 1600);
      } else {
        setError(result.error || 'Could not complete sign in.');
        setLoginPhase('error');
        timerRef.current = window.setTimeout(() => setLoginPhase('idle'), 2000);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired verification code.');
      setLoginPhase('error');
      timerRef.current = window.setTimeout(() => setLoginPhase('idle'), 2000);
    }
  };

  const handleRequestPasswordReset = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = resetEmail.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    setError(undefined);
    setStatusLabel('Sending 6-digit code...');
    setLoginPhase('loading');
    try {
      await apiFetch('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: cleaned }),
      });
      setResetEmail(cleaned);
      setResetCode('');
      setResetStep('code');
      setLoginPhase('idle');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send verification code.');
      setLoginPhase('error');
      timerRef.current = window.setTimeout(() => setLoginPhase('idle'), 2000);
    }
  };

  const handleVerifyResetCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = resetCode.replace(/\D/g, '');
    if (cleanedCode.length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }
    setError(undefined);
    setStatusLabel('Verifying code...');
    setLoginPhase('loading');
    try {
      await apiFetch('/auth/verify-reset-code', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail.trim().toLowerCase(), code: cleanedCode }),
      });
      setResetCode(cleanedCode);
      setResetStep('password');
      setLoginPhase('idle');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired verification code.');
      setLoginPhase('error');
      timerRef.current = window.setTimeout(() => setLoginPhase('idle'), 2000);
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPassword.trim();
    if (trimmed.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (trimmed !== confirmNewPassword.trim()) {
      setError('Passwords do not match.');
      return;
    }
    setError(undefined);
    setStatusLabel('Saving password...');
    setLoginPhase('loading');
    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: resetEmail.trim().toLowerCase(),
          code: resetCode.trim(),
          new_password: trimmed,
        }),
      });
      setStatusLabel('Password saved! Sign in now.');
      setLoginPhase('success');
      timerRef.current = window.setTimeout(() => {
        setIdentifier(resetEmail.trim().toLowerCase());
        setPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
        setResetStep('email');
        setLoginPhase('idle');
        setMode('login');
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update password.');
      setLoginPhase('error');
      timerRef.current = window.setTimeout(() => setLoginPhase('idle'), 2000);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg)',
        color: 'var(--fg)',
      }}
    >
      {/* Top Brand Bar */}
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: 18,
          paddingBottom: 14,
          paddingRight: 28,
          paddingLeft: 92,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <SeasonalBrandBadge hatSize={24}>
            <MiniChatAppIcon
              iconId={resolveAppIconId(useTheme().systemPrefs.appIcon ?? 'auto', useActiveOccasion()?.id ?? null)}
              size={34}
            />
          </SeasonalBrandBadge>
          <span style={{ fontWeight: 700, fontSize: 17, letterSpacing: '-0.01em' }}>
            MiniChat
          </span>
        </div>

        <button
          type="button"
          className="icon-btn"
          onClick={toggleTheme}
          title="Toggle theme"
          style={{ border: 'none', background: 'var(--card)' }}
        >
          {resolvedTheme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </button>
      </header>

      {/* Centered Content */}
      <main
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '12px 24px 40px',
          gap: 18,
        }}
      >
        {/* Main Surface */}
        <div
          className="auth-card"
          style={{
            width: '100%',
            maxWidth: 760,
            padding: '38px 36px',
            borderRadius: 24,
            background: 'var(--card)',
          }}
        >
          {linkEmail ? (
            <VerifyLinkPage
              email={linkEmail}
              onResend={requestLinkCode}
              onChangeDetails={() => {
                setLinkEmail(undefined);
                setError(undefined);
                setLoginPhase('idle');
              }}
            />
          ) : pendingTwoStep ? (
            loginPhase === 'loading' ? (
              <AuthStatusStage state="loading" label="Verifying PIN..." />
            ) : loginPhase === 'error' ? (
              <AuthStatusStage state="error" label={error || 'Invalid PIN'} />
            ) : (
              <form
                onSubmit={handleSubmit}
                style={{
                  maxWidth: 340,
                  margin: '0 auto',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 14,
                  textAlign: 'center',
                }}
              >
                <div className="pill">
                  <Lock size={13} />
                  {' '}
                  Two-Step Verification
                </div>
                <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>Verify your identity</h1>
                <p style={{ margin: 0, fontSize: 13.5, color: 'var(--muted-fg)' }}>
                  Enter your 2-step verification PIN to continue.
                </p>
                <input
                  className="input"
                  type="password"
                  placeholder="Enter PIN"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  style={{ border: 'none', background: 'var(--secondary)', borderRadius: 999, padding: '12px 18px' }}
                  required
                />
                <button
                  className="btn btn-primary"
                  type="submit"
                  style={{ borderRadius: 999, padding: '10px 28px' }}
                >
                  Verify PIN
                </button>
              </form>
            )
          ) : mode === 'qr' ? (
            <>
              <div
                className="auth-main-grid"
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1.1fr 0.9fr',
                  gap: 40,
                  alignItems: 'center',
                }}
              >
                {/* Left Info & Steps Column */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                  <div>
                    <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em' }}>
                      Scan to log in
                    </h1>
                    <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--muted-fg)' }}>
                      MiniChat · Fast, private social messaging
                    </p>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
                    {[
                      'Open MiniChat on your mobile device',
                      'Scan this system-generated QR code to link your account',
                      'Or sign in directly with your email or username and password',
                    ].map((step, idx) => (
                      <div key={step} style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                        <span
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: 999,
                            background: 'var(--secondary)',
                            color: 'var(--fg)',
                            fontSize: 12,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                            marginTop: 1,
                          }}
                        >
                          {idx + 1}
                        </span>
                        <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--fg)' }}>
                          {step}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right QR Column */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, paddingTop: 28 }}>
                  {qrPhase === 'loading' || qrPhase === 'verifying' ? (
                    <AuthStatusStage
                      state="loading"
                      label={qrPhase === 'verifying' ? 'Signing you in...' : 'Generating QR code...'}
                    />
                  ) : qrPhase === 'success' ? (
                    <AuthStatusStage state="success" label="Signed in!" />
                  ) : qrPhase === 'expired' || qrPhase === 'error' ? (
                    <AuthStatusStage
                      state="error"
                      label={qrPhase === 'expired' ? 'QR code expired' : error || 'Could not generate QR'}
                      action={(
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ border: 'none', borderRadius: 999 }}
                          onClick={() => void startQrSession()}
                        >
                          <RefreshCw size={14} />
                          {' '}
                          Refresh QR
                        </button>
                      )}
                    />
                  ) : (
                    <>
                      <QrCodeBox value={qrPayload} size={188} />
                      <div style={{ fontSize: 12, color: 'var(--muted-fg)', textAlign: 'center' }}>
                        Waiting for mobile approval...
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Full-width Bottom Row */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-start',
                  marginTop: 28,
                }}
              >
                <button
                  type="button"
                  onClick={() => setStaySignedIn((v) => !v)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 9,
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    color: 'var(--fg)',
                    fontSize: 13.5,
                  }}
                >
                  <span
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: 5,
                      background: staySignedIn ? 'var(--primary)' : 'var(--secondary)',
                      color: 'var(--primary-fg)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {staySignedIn && <Check size={12} strokeWidth={3} />}
                  </span>
                  Stay signed in on this desktop
                </button>
              </div>
            </>
          ) : mode === 'otp' ? (
            /* Two-Column Email Code (OTP) Sign-In View */
            <div
              className="auth-main-grid"
              style={{
                display: 'grid',
                gridTemplateColumns: '0.88fr 1.12fr',
                gap: 28,
                alignItems: 'center',
              }}
            >
              <div>
                {loginPhase === 'loading' ? (
                  <AuthStatusStage state="loading" label={statusLabel || 'Working...'} />
                ) : loginPhase === 'success' ? (
                  <AuthStatusStage state="success" label={statusLabel || 'Signed in!'} />
                ) : loginPhase === 'error' ? (
                  <AuthStatusStage state="error" label={error || 'Verification failed'} />
                ) : otpStep === 'email' ? (
                  <form
                    onSubmit={handleRequestOtp}
                    style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 14 }}
                  >
                    <div>
                      <label
                        style={{
                          display: 'block',
                          marginBottom: 6,
                          color: 'var(--muted-fg)',
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        Email address
                      </label>
                      <input
                        className="input"
                        data-underline="true"
                        type="email"
                        placeholder="you@example.com"
                        value={otpEmail}
                        onChange={(e) => {
                          setOtpEmail(e.target.value);
                          if (error) setError(undefined);
                        }}
                        style={{
                          border: 'none',
                          borderBottom: '1.5px solid var(--border)',
                          background: 'transparent',
                          borderRadius: 0,
                          padding: '10px 4px',
                        }}
                        required
                      />
                    </div>
                    {error && (
                      <div style={{ fontSize: 12.5, color: 'var(--destructive)' }}>{error}</div>
                    )}
                    <button
                      className="btn btn-primary"
                      type="submit"
                      style={{ marginTop: 4, borderRadius: 999, padding: '12px 24px', fontSize: 14 }}
                    >
                      Send 6-Digit Code
                    </button>
                  </form>
                ) : (
                  <form
                    onSubmit={handleVerifyOtp}
                    style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 14 }}
                  >
                    <div style={{ fontSize: 13, color: 'var(--muted-fg)' }}>
                      Code sent to <strong style={{ color: 'var(--fg)' }}>{otpEmail}</strong>
                    </div>
                    <div>
                      <label
                        style={{
                          display: 'block',
                          marginBottom: 6,
                          color: 'var(--muted-fg)',
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        6-Digit Verification Code
                      </label>
                      <input
                        className="input"
                        data-underline="true"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="000000"
                        value={otpCode}
                        onChange={(e) => {
                          setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                          if (error) setError(undefined);
                        }}
                        style={{
                          border: 'none',
                          borderBottom: '1.5px solid var(--border)',
                          background: 'transparent',
                          borderRadius: 0,
                          padding: '10px 4px',
                          fontSize: 20,
                          letterSpacing: '0.35em',
                          fontWeight: 700,
                        }}
                        required
                      />
                    </div>
                    {error && (
                      <div style={{ fontSize: 12.5, color: 'var(--destructive)' }}>{error}</div>
                    )}
                    <button
                      className="btn btn-primary"
                      type="submit"
                      style={{ marginTop: 4, borderRadius: 999, padding: '12px 24px', fontSize: 14 }}
                    >
                      Verify &amp; Sign In
                    </button>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                      <button
                        type="button"
                        onClick={() => {
                          setOtpStep('email');
                          setError(undefined);
                        }}
                        style={{ background: 'transparent', border: 'none', padding: 0, color: 'var(--muted-fg)', cursor: 'pointer' }}
                      >
                        Change email
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRequestOtp()}
                        style={{ background: 'transparent', border: 'none', padding: 0, color: 'var(--primary)', fontWeight: 600, cursor: 'pointer' }}
                      >
                        Resend code
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                <div>
                  <h1 style={{ margin: 0, fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em' }}>
                    Sign in with
                    <br />
                    email code
                  </h1>
                  <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--muted-fg)' }}>
                    Passwordless sign-in · Same as mobile
                  </p>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
                  {[
                    'Enter the email linked to your MiniChat account',
                    'Check your inbox for the 6-digit verification code',
                    'Sign in instantly without needing a password',
                  ].map((step, idx) => (
                    <div key={step} style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                      <span
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 999,
                          background: 'var(--secondary)',
                          color: 'var(--fg)',
                          fontSize: 12,
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          marginTop: 1,
                        }}
                      >
                        {idx + 1}
                      </span>
                      <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--fg)' }}>{step}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : mode === 'reset' ? (
            /* Two-Column Forgot / Set Password View */
            <div
              className="auth-main-grid"
              style={{
                display: 'grid',
                gridTemplateColumns: '0.88fr 1.12fr',
                gap: 28,
                alignItems: 'center',
              }}
            >
              <div>
                {loginPhase === 'loading' ? (
                  <AuthStatusStage state="loading" label={statusLabel || 'Working...'} />
                ) : loginPhase === 'success' ? (
                  <AuthStatusStage state="success" label={statusLabel || 'Password saved!'} />
                ) : loginPhase === 'error' ? (
                  <AuthStatusStage state="error" label={error || 'Something went wrong'} />
                ) : resetStep === 'email' ? (
                  <form
                    onSubmit={handleRequestPasswordReset}
                    style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 14 }}
                  >
                    <div>
                      <label
                        style={{
                          display: 'block',
                          marginBottom: 6,
                          color: 'var(--muted-fg)',
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        Account email
                      </label>
                      <input
                        className="input"
                        data-underline="true"
                        type="email"
                        placeholder="you@example.com"
                        value={resetEmail}
                        onChange={(e) => {
                          setResetEmail(e.target.value);
                          if (error) setError(undefined);
                        }}
                        style={{
                          border: 'none',
                          borderBottom: '1.5px solid var(--border)',
                          background: 'transparent',
                          borderRadius: 0,
                          padding: '10px 4px',
                        }}
                        required
                      />
                    </div>
                    {error && (
                      <div style={{ fontSize: 12.5, color: 'var(--destructive)' }}>{error}</div>
                    )}
                    <button
                      className="btn btn-primary"
                      type="submit"
                      style={{ marginTop: 4, borderRadius: 999, padding: '12px 24px', fontSize: 14 }}
                    >
                      Send Verification Code
                    </button>
                  </form>
                ) : resetStep === 'code' ? (
                  <form
                    onSubmit={handleVerifyResetCode}
                    style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 14 }}
                  >
                    <div style={{ fontSize: 13, color: 'var(--muted-fg)' }}>
                      Code sent to <strong style={{ color: 'var(--fg)' }}>{resetEmail}</strong>
                    </div>
                    <div>
                      <label
                        style={{
                          display: 'block',
                          marginBottom: 6,
                          color: 'var(--muted-fg)',
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        6-Digit Verification Code
                      </label>
                      <input
                        className="input"
                        data-underline="true"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="000000"
                        value={resetCode}
                        onChange={(e) => {
                          setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                          if (error) setError(undefined);
                        }}
                        style={{
                          border: 'none',
                          borderBottom: '1.5px solid var(--border)',
                          background: 'transparent',
                          borderRadius: 0,
                          padding: '10px 4px',
                          fontSize: 20,
                          letterSpacing: '0.35em',
                          fontWeight: 700,
                        }}
                        required
                      />
                    </div>
                    {error && (
                      <div style={{ fontSize: 12.5, color: 'var(--destructive)' }}>{error}</div>
                    )}
                    <button
                      className="btn btn-primary"
                      type="submit"
                      style={{ marginTop: 4, borderRadius: 999, padding: '12px 24px', fontSize: 14 }}
                    >
                      Verify Code
                    </button>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                      <button
                        type="button"
                        onClick={() => {
                          setResetStep('email');
                          setError(undefined);
                        }}
                        style={{ background: 'transparent', border: 'none', padding: 0, color: 'var(--muted-fg)', cursor: 'pointer' }}
                      >
                        Change email
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRequestPasswordReset()}
                        style={{ background: 'transparent', border: 'none', padding: 0, color: 'var(--primary)', fontWeight: 600, cursor: 'pointer' }}
                      >
                        Resend code
                      </button>
                    </div>
                  </form>
                ) : (
                  <form
                    onSubmit={handleConfirmResetPassword}
                    style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 14 }}
                  >
                    <div>
                      <label
                        style={{
                          display: 'block',
                          marginBottom: 6,
                          color: 'var(--muted-fg)',
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        New password
                      </label>
                      <div style={{ position: 'relative', width: '100%' }}>
                        <input
                          className="input"
                          data-underline="true"
                          type={showNewPassword ? 'text' : 'password'}
                          placeholder="Min. 6 characters"
                          value={newPassword}
                          onChange={(e) => {
                            setNewPassword(e.target.value);
                            if (error) setError(undefined);
                          }}
                          style={{
                            border: 'none',
                            borderBottom: '1.5px solid var(--border)',
                            background: 'transparent',
                            borderRadius: 0,
                            padding: '10px 36px 10px 4px',
                          }}
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword((v) => !v)}
                          aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                          style={{
                            position: 'absolute',
                            right: 12,
                            top: '50%',
                            transform: 'translateY(-50%)',
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--muted-fg)',
                            padding: 4,
                            display: 'inline-flex',
                          }}
                        >
                          {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label
                        style={{
                          display: 'block',
                          marginBottom: 6,
                          color: 'var(--muted-fg)',
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        Confirm password
                      </label>
                      <input
                        className="input"
                        data-underline="true"
                        type={showNewPassword ? 'text' : 'password'}
                        placeholder="Re-enter new password"
                        value={confirmNewPassword}
                        onChange={(e) => {
                          setConfirmNewPassword(e.target.value);
                          if (error) setError(undefined);
                        }}
                        style={{
                          border: 'none',
                          borderBottom: '1.5px solid var(--border)',
                          background: 'transparent',
                          borderRadius: 0,
                          padding: '10px 4px',
                        }}
                        required
                      />
                    </div>
                    {error && (
                      <div style={{ fontSize: 12.5, color: 'var(--destructive)' }}>{error}</div>
                    )}
                    <button
                      className="btn btn-primary"
                      type="submit"
                      style={{ marginTop: 4, borderRadius: 999, padding: '12px 24px', fontSize: 14 }}
                    >
                      Save Password
                    </button>
                  </form>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                <div>
                  <h1 style={{ margin: 0, fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em' }}>
                    Reset
                    <br />
                    your password
                  </h1>
                  <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--muted-fg)' }}>
                    MiniChat · Verify your email to change your password
                  </p>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
                  {[
                    'Enter your account email to receive a 6-digit code',
                    'Verify the code sent to your inbox',
                    'Choose a new password to sign in on Web & Desktop',
                  ].map((step, idx) => (
                    <div key={step} style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                      <span
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 999,
                          background: 'var(--secondary)',
                          color: 'var(--fg)',
                          fontSize: 12,
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          marginTop: 1,
                        }}
                      >
                        {idx + 1}
                      </span>
                      <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--fg)' }}>{step}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            /* Two-Column Email / Username + Password View (Form on Left, Steps on Right) */
            <>
              <div
                className="auth-main-grid"
                style={{
                  display: 'grid',
                  gridTemplateColumns: '0.88fr 1.12fr',
                  gap: 28,
                  alignItems: 'center',
                }}
              >
                {/* Left Form / Animation Column */}
                <div>
                  {loginPhase === 'loading' ? (
                    <AuthStatusStage state="loading" label="Signing in..." />
                  ) : loginPhase === 'success' ? (
                    <AuthStatusStage state="success" label="Signed in!" />
                  ) : loginPhase === 'error' ? (
                    <AuthStatusStage state="error" label={error || 'Incorrect username or password'} />
                  ) : (
                    <form
                      onSubmit={handleSubmit}
                      style={{
                        width: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 14,
                      }}
                    >
                      <div>
                        <label
                          style={{
                            display: 'block',
                            marginBottom: 6,
                            color: 'var(--muted-fg)',
                            fontSize: 12,
                            fontWeight: 600,
                          }}
                        >
                          Email or username
                        </label>
                        <input
                          className="input"
                          data-underline="true"
                          placeholder="you@example.com or @username"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          style={{
                            border: 'none',
                            borderBottom: '1.5px solid var(--border)',
                            background: 'transparent',
                            borderRadius: 0,
                            padding: '10px 4px',
                          }}
                          required
                        />
                      </div>

                      <div>
                        <label
                          style={{
                            display: 'block',
                            marginBottom: 6,
                            color: 'var(--muted-fg)',
                            fontSize: 12,
                            fontWeight: 600,
                          }}
                        >
                          Password
                        </label>
                        <div style={{ position: 'relative', width: '100%' }}>
                          <input
                            className="input"
                            data-underline="true"
                            type={showPassword ? 'text' : 'password'}
                            placeholder="Enter your password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            style={{
                              border: 'none',
                              borderBottom: '1.5px solid var(--border)',
                              background: 'transparent',
                              borderRadius: 0,
                              padding: '10px 36px 10px 4px',
                            }}
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            style={{
                              position: 'absolute',
                              right: 12,
                              top: '50%',
                              transform: 'translateY(-50%)',
                              background: 'transparent',
                              border: 'none',
                              color: 'var(--muted-fg)',
                              padding: 4,
                              display: 'inline-flex',
                            }}
                          >
                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                      </div>

                      <button
                        className="btn btn-primary"
                        type="submit"
                        style={{
                          marginTop: 4,
                          borderRadius: 999,
                          padding: '12px 24px',
                          fontSize: 14,
                        }}
                      >
                        Sign In
                      </button>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          marginTop: 2,
                          flexWrap: 'wrap',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (identifier.includes('@')) setResetEmail(identifier.trim().toLowerCase());
                            setResetStep('email');
                            setError(undefined);
                            setLoginPhase('idle');
                            setMode('reset');
                          }}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            color: 'var(--muted-fg)',
                            fontSize: 12.5,
                            fontWeight: 500,
                            cursor: 'pointer',
                          }}
                        >
                          Forgot password?
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (identifier.includes('@')) setOtpEmail(identifier.trim().toLowerCase());
                            setOtpStep('email');
                            setError(undefined);
                            setLoginPhase('idle');
                            setMode('otp');
                          }}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            color: 'var(--primary)',
                            fontSize: 12.5,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Sign in with email code
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Right Info & Steps Column */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                  <div>
                    <h1 style={{ margin: 0, fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em' }}>
                      Sign in with email
                      <br />
                      or username
                    </h1>
                    <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--muted-fg)' }}>
                      MiniChat · Fast, private social messaging
                    </p>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
                    {[
                      'Enter your email or @username',
                      'Type your account password (and 2-step PIN if enabled)',
                      'Sync your chats, stories, channels, and contacts',
                    ].map((step, idx) => (
                      <div key={step} style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                        <span
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: 999,
                            background: 'var(--secondary)',
                            color: 'var(--fg)',
                            fontSize: 12,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                            marginTop: 1,
                          }}
                        >
                          {idx + 1}
                        </span>
                        <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--fg)' }}>
                          {step}
                        </span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setStaySignedIn((v) => !v)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      alignSelf: 'flex-start',
                      gap: 9,
                      marginTop: 4,
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      color: 'var(--fg)',
                      fontSize: 13.5,
                    }}
                  >
                    <span
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: 5,
                        background: staySignedIn ? 'var(--primary)' : 'var(--secondary)',
                        color: 'var(--primary-fg)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {staySignedIn && <Check size={12} strokeWidth={3} />}
                    </span>
                    Stay signed in on this desktop
                  </button>
                </div>
              </div>

            </>
          )}
        </div>

        {/* Footer Note */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
            marginTop: 4,
            fontSize: 13,
            color: 'var(--muted-fg)',
            textAlign: 'center',
          }}
        >
          {!pendingTwoStep && !linkEmail && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <span>{mode === 'qr' ? 'Prefer email sign-in?' : 'Have your mobile device handy?'}</span>
              <button
                type="button"
                onClick={() => {
                  setMode((m) => (m === 'qr' ? 'login' : 'qr'));
                  setError(undefined);
                  setLoginPhase('idle');
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  color: 'var(--primary)',
                  fontSize: 13.5,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3,
                  cursor: 'pointer',
                }}
              >
                <span>{mode === 'qr' ? 'Log in with password' : 'Log in with QR code'}</span>
                <ChevronRight size={15} />
              </button>
              {mode === 'qr' && (
                <>
                  <span style={{ opacity: 0.4 }}>·</span>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpStep('email');
                      setError(undefined);
                      setLoginPhase('idle');
                      setMode('otp');
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      color: 'var(--primary)',
                      fontSize: 13.5,
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                      cursor: 'pointer',
                    }}
                  >
                    <span>Email code</span>
                    <ChevronRight size={15} />
                  </button>
                </>
              )}
              {(mode === 'otp' || mode === 'reset') && (
                <>
                  <span style={{ opacity: 0.4 }}>·</span>
                  <button
                    type="button"
                    onClick={() => {
                      setError(undefined);
                      setLoginPhase('idle');
                      setMode('login');
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      color: 'var(--primary)',
                      fontSize: 13.5,
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                      cursor: 'pointer',
                    }}
                  >
                    <span>Use password</span>
                    <ChevronRight size={15} />
                  </button>
                </>
              )}
            </div>
          )}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12.5,
            }}
          >
            <ShieldCheck size={14} />
            Your personal messages are end-to-end encrypted
          </div>
        </div>
      </main>

      <footer
        style={{
          padding: '12px 24px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          fontSize: 11.5,
          color: 'var(--muted-fg)',
          opacity: 0.85,
        }}
      >
        <span>
          © {CURRENT_YEAR} JI Corp. All rights reserved.
        </span>
        <span>·</span>
        <span>MiniChat</span>
        <span>·</span>
        <span>Version 1.0.0</span>
        <span>·</span>
        <span>Terms &amp; Privacy</span>
      </footer>
      <SeasonalAmbientOverlay />
    </div>
  );
}
