import type { DataSettings } from '../lib/types';
import { clearWebPreloadTracking } from './mediaPreload';
import { fetchDataSettings } from './profile';

export const WEB_DATA_SETTINGS_CACHE_KEY = '@minichat_web_data_settings';
const DATA_SETTINGS_EVENT = 'minichat:data-settings-changed';

export const DEFAULT_WEB_DATA_SETTINGS: DataSettings = {
  auto_download_photos: 'Wi-Fi & Cellular',
  auto_download_videos: 'Wi-Fi Only',
  auto_download_documents: 'Wi-Fi Only',
  auto_download_voice: 'Wi-Fi & Cellular',
  auto_play_videos: 'Always',
  auto_play_gifs: true,
  low_data_mode: false,
  media_upload_quality: 'High',
  save_to_photos: false,
  max_cache_size_mb: 2048,
  keep_media_period: 'Keep Forever',
  total_used_bytes: 0,
  formatted_total_used: '0 B',
  cache_bytes: 0,
  formatted_cache_size: '0 B',
  breakdown: [],
  top_chats: [],
};

export interface WebMediaLoadingPolicy {
  photos: boolean;
  videos: boolean;
  documents: boolean;
  voice: boolean;
  autoplayVideos: boolean;
  autoplayGifs: boolean;
}

let cachedSettings: DataSettings | null = null;
let cachedAt = 0;
let pendingFetch: Promise<DataSettings> | null = null;

export function readCachedWebDataSettings(): DataSettings {
  if (cachedSettings) return cachedSettings;
  if (typeof window === 'undefined') return DEFAULT_WEB_DATA_SETTINGS;
  try {
    const raw = localStorage.getItem(WEB_DATA_SETTINGS_CACHE_KEY);
    const merged = raw ? { ...DEFAULT_WEB_DATA_SETTINGS, ...JSON.parse(raw) } : DEFAULT_WEB_DATA_SETTINGS;
    cachedSettings = merged;
    return merged;
  } catch {
    return DEFAULT_WEB_DATA_SETTINGS;
  }
}

export function saveCachedWebDataSettings(settings: DataSettings): void {
  cachedSettings = settings;
  cachedAt = Date.now();
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(WEB_DATA_SETTINGS_CACHE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota issues
    }
    window.dispatchEvent(new CustomEvent(DATA_SETTINGS_EVENT, { detail: settings }));
  }
}

export async function loadWebDataSettings(force = false): Promise<DataSettings> {
  const cached = readCachedWebDataSettings();
  if (!force && cachedAt > 0 && Date.now() - cachedAt < 60_000) {
    return cached;
  }
  if (pendingFetch) return pendingFetch;
  pendingFetch = fetchDataSettings()
    .then((remote) => {
      saveCachedWebDataSettings(remote);
      return remote;
    })
    .catch(() => cached)
    .finally(() => {
      pendingFetch = null;
    });
  return pendingFetch;
}

export function subscribeWebDataSettings(listener: (settings: DataSettings) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<DataSettings>).detail;
    listener(detail ?? readCachedWebDataSettings());
  };
  const storageHandler = (event: StorageEvent) => {
    if (event.key === WEB_DATA_SETTINGS_CACHE_KEY) {
      cachedSettings = null;
      listener(readCachedWebDataSettings());
    }
  };
  window.addEventListener(DATA_SETTINGS_EVENT, handler);
  window.addEventListener('storage', storageHandler);
  return () => {
    window.removeEventListener(DATA_SETTINGS_EVENT, handler);
    window.removeEventListener('storage', storageHandler);
  };
}

function isCellularOrSaveData(): { isCellular: boolean; saveData: boolean } {
  if (typeof navigator === 'undefined') return { isCellular: false, saveData: false };
  const conn = (navigator as Navigator & {
    connection?: { type?: string; saveData?: boolean };
  }).connection;
  return {
    isCellular: conn?.type === 'cellular',
    saveData: Boolean(conn?.saveData),
  };
}

export function getWebMediaLoadingPolicy(settings: DataSettings): WebMediaLoadingPolicy {
  const { isCellular, saveData } = isCellularOrSaveData();
  const canUseRule = (rule: string) => {
    if (settings.low_data_mode || saveData || rule === 'Never') return false;
    if (rule === 'Wi-Fi Only') return !isCellular;
    return true;
  };
  return {
    photos: canUseRule(settings.auto_download_photos),
    videos: canUseRule(settings.auto_download_videos),
    documents: canUseRule(settings.auto_download_documents),
    voice: canUseRule(settings.auto_download_voice),
    autoplayVideos:
      !settings.low_data_mode &&
      !saveData &&
      (settings.auto_play_videos === 'Always' ||
        (settings.auto_play_videos === 'Wi-Fi Only' && !isCellular)),
    autoplayGifs: !settings.low_data_mode && !saveData && Boolean(settings.auto_play_gifs),
  };
}

interface MiniChatDesktopBridge {
  getCacheSize?: () => Promise<number>;
  clearCache?: () => Promise<number>;
}

function getDesktopBridge(): MiniChatDesktopBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as Window & { minichatDesktop?: MiniChatDesktopBridge }).minichatDesktop;
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return idx === 0 ? `${Math.round(value)} B` : `${value.toFixed(1)} ${units[idx]}`;
}

function getWebStorageBytes(storage: Storage | undefined): number {
  if (!storage) return 0;
  let total = 0;
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key) continue;
      const value = storage.getItem(key) ?? '';
      total += (key.length + value.length) * 2;
    }
  } catch {
    // Ignore storage access errors
  }
  return total;
}

export async function getWebLocalCacheBytes(): Promise<number> {
  if (typeof window === 'undefined') return 0;

  let totalBytes = 0;
  const desktop = getDesktopBridge();

  if (desktop?.getCacheSize) {
    try {
      const electronCache = await desktop.getCacheSize();
      if (Number.isFinite(electronCache) && electronCache > 0) {
        totalBytes += electronCache;
      }
    } catch {
      // Ignore Electron IPC errors
    }
  }

  let estimatedBrowserUsage = 0;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const estimate = await navigator.storage.estimate();
      if (typeof estimate.usage === 'number' && Number.isFinite(estimate.usage) && estimate.usage > 0) {
        estimatedBrowserUsage = estimate.usage;
      }
    } catch {
      // Ignore estimate errors
    }
  }

  if (estimatedBrowserUsage > 0) {
    totalBytes += estimatedBrowserUsage;
  } else {
    totalBytes += getWebStorageBytes(window.localStorage) + getWebStorageBytes(window.sessionStorage);
  }

  return Math.max(0, Math.round(totalBytes));
}

export async function clearWebLocalCache(): Promise<number> {
  const before = await getWebLocalCacheBytes();
  clearWebPreloadTracking();
  const desktop = getDesktopBridge();

  if (desktop?.clearCache) {
    try {
      await desktop.clearCache();
    } catch {
      // Ignore Electron IPC errors
    }
  }

  if (typeof caches !== 'undefined') {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    } catch {
      // Ignore Cache API errors
    }
  }

  return before;
}

export function mergeWebLocalCacheIntoSettings(
  settings: DataSettings,
  localCacheBytes: number,
): DataSettings {
  const safeCacheBytes = Math.max(0, Math.round(localCacheBytes));
  const hasCacheRow = settings.breakdown.some((item) => item.category === 'Local App File Cache');
  const breakdown = hasCacheRow
    ? settings.breakdown.map((item) =>
        item.category === 'Local App File Cache'
          ? {
              ...item,
              count: safeCacheBytes > 0 ? 1 : 0,
              size_bytes: safeCacheBytes,
              formatted_size: formatByteSize(safeCacheBytes),
            }
          : item,
      )
    : settings.breakdown;

  const totalBytes =
    breakdown.length > 0
      ? breakdown.reduce((sum, item) => sum + item.size_bytes, 0)
      : settings.total_used_bytes - (settings.cache_bytes || 0) + safeCacheBytes;

  return {
    ...settings,
    breakdown,
    cache_bytes: safeCacheBytes,
    formatted_cache_size: formatByteSize(safeCacheBytes),
    total_used_bytes: Math.max(0, totalBytes),
    formatted_total_used: formatByteSize(Math.max(0, totalBytes)),
  };
}
