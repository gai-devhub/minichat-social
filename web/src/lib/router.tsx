import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

interface RouteState {
  path: string;
  segments: string[];
}

function readRoute(): RouteState {
  const raw = window.location.hash.replace(/^#/, '');
  const clean = raw.startsWith('/') ? raw : `/${raw}`;
  const requestedPath = clean.split('?')[0];
  const path = requestedPath === '/' ? '/dashboard' : requestedPath || '/dashboard';
  const segments = path.split('/').filter(Boolean);
  return { path, segments };
}

export function navigate(path: string): void {
  const next = path.startsWith('/') ? path : `/${path}`;
  if (window.location.hash === `#${next}`) return;
  window.location.hash = next;
}

export function useRoute(): RouteState {
  const [route, setRoute] = useState<RouteState>(readRoute);

  useEffect(() => {
    const handleChange = () => setRoute(readRoute());
    window.addEventListener('hashchange', handleChange);
    if (!window.location.hash) window.location.hash = '/dashboard';
    return () => window.removeEventListener('hashchange', handleChange);
  }, []);

  return route;
}

export function useNavigate() {
  return useCallback((path: string) => navigate(path), []);
}

interface LinkProps {
  to: string;
  children: ReactNode;
  className?: string;
  title?: string;
  onNavigate?: () => void;
}

export function Link({ to, children, className, title, onNavigate }: LinkProps) {
  const href = useMemo(() => `#${to.startsWith('/') ? to : `/${to}`}`, [to]);
  return (
    <a className={className} href={href} title={title} onClick={() => onNavigate?.()}>
      {children}
    </a>
  );
}

export function isActive(route: RouteState, prefix: string): boolean {
  return route.path === prefix || route.path.startsWith(`${prefix}/`);
}
