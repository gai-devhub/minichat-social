import { preloadImage, preloadVideo } from './mediaPreload';
import { resolveMediaUrl } from './upload';

const WEB_DOWNLOADED_MEDIA_KEY = '@minichat_web_downloaded_media';
const DOWNLOADED_MEDIA_EVENT = 'minichat:downloaded-media-changed';
const MAX_TRACKED_DOWNLOADED = 600;

let downloadedSet: Set<string> | null = null;

function readLocalDownloadedSet(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(WEB_DOWNLOADED_MEDIA_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((item): item is string => typeof item === 'string' && Boolean(item)))
      : new Set();
  } catch {
    return new Set();
  }
}

function getDownloadedSet(): Set<string> {
  if (!downloadedSet) {
    downloadedSet = readLocalDownloadedSet();
  }
  return downloadedSet;
}

function normalizeMediaKey(url: string | null | undefined): string {
  if (!url) return '';
  const trimmed = url.trim().split('#')[0];
  if (!trimmed) return '';
  if (/^(blob|data):/i.test(trimmed)) return trimmed;
  return resolveMediaUrl(trimmed).split('#')[0];
}

export function isWebMediaDownloaded(url: string | null | undefined): boolean {
  const key = normalizeMediaKey(url);
  if (!key) return false;
  if (/^(blob|data):/i.test(key)) return true;
  return getDownloadedSet().has(key);
}

export function markWebMediaDownloaded(url: string | null | undefined): void {
  const key = normalizeMediaKey(url);
  if (!key || /^(blob|data):/i.test(key)) return;
  const set = getDownloadedSet();
  if (set.has(key)) return;
  set.add(key);
  while (set.size > MAX_TRACKED_DOWNLOADED) {
    const oldest = set.values().next().value;
    if (oldest === undefined) break;
    set.delete(oldest);
  }
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(WEB_DOWNLOADED_MEDIA_KEY, JSON.stringify(Array.from(set)));
    } catch {
      // Ignore storage quota issues
    }
    window.dispatchEvent(new CustomEvent(DOWNLOADED_MEDIA_EVENT));
  }
}

export function clearWebDownloadedMedia(): void {
  downloadedSet = new Set();
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(WEB_DOWNLOADED_MEDIA_KEY);
    } catch {
      // Ignore
    }
    window.dispatchEvent(new CustomEvent(DOWNLOADED_MEDIA_EVENT));
  }
}

export function subscribeWebDownloadedMedia(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  const storageHandler = (event: StorageEvent) => {
    if (event.key === WEB_DOWNLOADED_MEDIA_KEY) {
      downloadedSet = readLocalDownloadedSet();
      listener();
    }
  };
  window.addEventListener(DOWNLOADED_MEDIA_EVENT, handler);
  window.addEventListener('storage', storageHandler);
  return () => {
    window.removeEventListener(DOWNLOADED_MEDIA_EVENT, handler);
    window.removeEventListener('storage', storageHandler);
  };
}

export async function downloadWebMediaItem(url: string, isVideo: boolean): Promise<void> {
  const key = normalizeMediaKey(url);
  if (!key) return;
  if (isVideo) {
    preloadVideo(key);
    await new Promise<void>((resolve) => {
      if (typeof document === 'undefined') {
        resolve();
        return;
      }
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'metadata';
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.clearTimeout(timeout);
        video.removeAttribute('src');
        video.load();
        resolve();
      };
      const timeout = window.setTimeout(finish, 3500);
      video.addEventListener('loadeddata', finish, { once: true });
      video.addEventListener('loadedmetadata', finish, { once: true });
      video.addEventListener('error', finish, { once: true });
      video.src = key;
    });
  } else {
    await Promise.race([
      preloadImage(key),
      new Promise<void>((resolve) => window.setTimeout(resolve, 4000)),
    ]);
  }
  markWebMediaDownloaded(key);
}
