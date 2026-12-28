const TOKEN_KEY = '@minichat_access_token';

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL;
  if (configured && configured.trim()) {
    return configured.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const isDesktopBundle =
      window.location.protocol === 'file:' ||
      window.location.protocol === 'tauri:' ||
      window.location.hostname === 'tauri.localhost' ||
      '__TAURI_INTERNALS__' in window;
    if (isDesktopBundle) {
      return 'http://127.0.0.1:8000/api';
    }
  }
  return '/api';
}

export function getStoredToken(): string | undefined {
  return localStorage.getItem(TOKEN_KEY) ?? undefined;
}

export function setStoredToken(token: string | undefined): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (
    !(options.body instanceof FormData) &&
    !(options.body instanceof URLSearchParams) &&
    options.body &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = text;
  }

  if (!res.ok) {
    const errObj = data && typeof data === 'object'
      ? data as { detail?: unknown; message?: string }
      : undefined;
    let message = `Request failed (${res.status})`;
    if (errObj) {
      if (typeof errObj.detail === 'string') message = errObj.detail;
      else if (Array.isArray(errObj.detail)) {
        message = errObj.detail.map((e: { msg?: string }) => e.msg || JSON.stringify(e)).join(', ');
      } else if (errObj.message) {
        message = errObj.message;
      }
    } else if (typeof data === 'string' && data) {
      message = data;
    }
    throw new Error(message);
  }

  return data as T;
}
