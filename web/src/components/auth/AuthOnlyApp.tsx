/** @jsxImportSource react */
import { useAuth } from '../../lib/context';
import { AuthScreen } from './AuthScreen';
import { Link } from '../../lib/router';

export function AuthOnlyApp() {
  const { isAuthenticated, isLoading, signOut, user } = useAuth();

  if (isLoading) {
    return (
      <main className="auth-only-state" aria-live="polite">
        <div className="auth-spinner" aria-label="Checking your session" />
        <p>Checking your MiniChat session...</p>
      </main>
    );
  }

  if (!isAuthenticated) return <AuthScreen />;

  if (!user) {
    return <main className="auth-only-state" role="alert">Your MiniChat profile could not be loaded.</main>;
  }

  return (
    <main className="auth-only-shell">
      <header className="auth-only-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <img
            src="./images/icon-192.png"
            alt="MiniChat"
            style={{ width: 32, height: 32, borderRadius: 9, objectFit: 'cover' }}
          />
          <span style={{ fontWeight: 700, fontSize: 17, letterSpacing: '-0.01em' }}>
            MiniChat
          </span>
        </div>
      </header>
      <section className="auth-only-card">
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
        <h1>You’re signed in</h1>
        <p className="auth-only-user">{user.full_name || user.username}</p>
        <p>{user.email}</p>
        <p>Authentication is complete. Your MiniChat workspace is ready.</p>
        <Link className="btn btn-primary" to="/dashboard">Open workspace</Link>
        <button className="btn btn-secondary" onClick={signOut} type="button">Sign out</button>
      </section>
    </main>
  );
}
