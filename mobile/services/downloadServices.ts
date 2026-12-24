import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Image } from 'expo-image';
import { Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { MediaRetentionRule } from './dataSettingsService';

const downloadsInProgress = new Map<string, Promise<string>>();
const DOWNLOADED_MEDIA_STORAGE_KEY = '@minichat_downloaded_media_urls';
const MAX_TRACKED_DOWNLOADED_URLS = 600;
const downloadedMediaUrls = new Set<string>();
const downloadedMediaListeners = new Set<() => void>();
let downloadedRegistryHydrated = false;
let hydratePromise: Promise<void> | null = null;

function normalizeMediaKey(url: string | null | undefined): string | null {
  if (!url) return null;
  const cleaned = url.trim().split('#')[0];
  return cleaned || null;
}

function notifyDownloadedMediaListeners(): void {
  downloadedMediaListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore listener errors
    }
  });
}

async function persistDownloadedMediaRegistry(): Promise<void> {
  try {
    const entries = Array.from(downloadedMediaUrls).slice(-MAX_TRACKED_DOWNLOADED_URLS);
    await AsyncStorage.setItem(DOWNLOADED_MEDIA_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Best-effort persistence
  }
}

export async function hydrateDownloadedMediaRegistry(): Promise<void> {
  if (downloadedRegistryHydrated) return;
  if (hydratePromise) return hydratePromise;
  hydratePromise = (async () => {
    try {
      const raw = await AsyncStorage.getItem(DOWNLOADED_MEDIA_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const entry of parsed) {
            if (typeof entry === 'string' && entry) {
              downloadedMediaUrls.add(entry);
            }
          }
        }
      }
    } catch {
      // Ignore corrupt cache
    } finally {
      downloadedRegistryHydrated = true;
      hydratePromise = null;
      notifyDownloadedMediaListeners();
    }
  })();
  return hydratePromise;
}

export function isMediaDownloadedSync(url: string | null | undefined): boolean {
  const key = normalizeMediaKey(url);
  if (!key) return false;
  if (/^(file|content|ph|blob|data):/i.test(key)) return true;
  return downloadedMediaUrls.has(key);
}

export async function markMediaDownloaded(url: string | null | undefined): Promise<void> {
  const key = normalizeMediaKey(url);
  if (!key) return;
  if (!downloadedMediaUrls.has(key)) {
    downloadedMediaUrls.add(key);
    while (downloadedMediaUrls.size > MAX_TRACKED_DOWNLOADED_URLS) {
      const oldest = downloadedMediaUrls.values().next().value;
      if (oldest === undefined) break;
      downloadedMediaUrls.delete(oldest);
    }
    notifyDownloadedMediaListeners();
    await persistDownloadedMediaRegistry();
  }
}

export async function clearDownloadedMediaRegistry(): Promise<void> {
  downloadedMediaUrls.clear();
  notifyDownloadedMediaListeners();
  try {
    await AsyncStorage.removeItem(DOWNLOADED_MEDIA_STORAGE_KEY);
  } catch {
    // Best-effort clear
  }
}

export function subscribeDownloadedMedia(listener: () => void): () => void {
  downloadedMediaListeners.add(listener);
  return () => {
    downloadedMediaListeners.delete(listener);
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, ms);
    promise
      .then((value) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(value);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(fallback);
        }
      });
  });
}

export async function downloadChatMediaItem(url: string, isVideo: boolean): Promise<string> {
  const key = normalizeMediaKey(url);
  if (!key) throw new Error('Invalid media URL');
  if (/^(file|content|ph|blob|data):/i.test(key)) {
    return key;
  }
  if (isVideo) {
    if (Platform.OS !== 'web') {
      const localUri = await withTimeout(
        downloadMediaToCache(key).catch(() => key),
        12000,
        key,
      );
      await markMediaDownloaded(key);
      return localUri;
    }
    await markMediaDownloaded(key);
    return key;
  }
  await withTimeout(
    Image.prefetch(key, 'memory-disk').catch(() => false),
    5000,
    false,
  );
  await markMediaDownloaded(key);
  return key;
}

function hash(value: string): string {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return (result >>> 0).toString(16);
}

export async function downloadMediaToCache(url: string): Promise<string> {
  if (!FileSystem.cacheDirectory) throw new Error('App cache is unavailable.');
  const pendingDownload = downloadsInProgress.get(url);
  if (pendingDownload) return pendingDownload;
  const path = url.split('?')[0].split('#')[0];
  const ext = path.match(/\.([a-z0-9]{1,8})$/i)?.[1] || 'bin';
  const destination = `${FileSystem.cacheDirectory}media_${hash(url)}.${ext}`;
  const info = await FileSystem.getInfoAsync(destination);
  if (info.exists) return destination;
  const downloadAfterStat = downloadsInProgress.get(url);
  if (downloadAfterStat) return downloadAfterStat;
  const download = FileSystem.downloadAsync(url, destination).then((response) => response.uri);
  downloadsInProgress.set(url, download);
  try {
    return await download;
  } finally {
    downloadsInProgress.delete(url);
  }
}

export async function openMediaAttachment(url: string, filename: string): Promise<void> {
  if (Platform.OS === 'web') {
    await Linking.openURL(url);
    return;
  }
  const localUri = await downloadMediaToCache(url);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(localUri, { dialogTitle: filename });
  } else {
    await Linking.openURL(localUri);
  }
}

export async function applyMediaRetentionPeriod(period: MediaRetentionRule): Promise<void> {
  const cacheDirectory = FileSystem.cacheDirectory;
  const imageCacheTimestampKey = '@minichat_image_cache_last_pruned';
  if (period === 'Keep Forever') {
    await AsyncStorage.removeItem(imageCacheTimestampKey);
    return;
  }
  const retentionMs = period === '3 days'
    ? 3 * 24 * 60 * 60 * 1000
    : period === '1 week' ? 7 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const previousPrune = Number(await AsyncStorage.getItem(imageCacheTimestampKey));
  if (!previousPrune) {
    await AsyncStorage.setItem(imageCacheTimestampKey, String(now));
  } else if (now - previousPrune >= retentionMs) {
    await Image.clearDiskCache();
    await AsyncStorage.setItem(imageCacheTimestampKey, String(now));
  }

  if (!cacheDirectory) return;
  const cutoffSeconds = (Date.now() - retentionMs) / 1000;
  const entries = await FileSystem.readDirectoryAsync(cacheDirectory).catch(() => []);
  await Promise.all(entries.filter((entry) => entry.startsWith('media_')).map(async (entry) => {
    const uri = `${cacheDirectory}${cacheDirectory.endsWith('/') ? '' : '/'}${entry}`;
    const info = await FileSystem.getInfoAsync(uri).catch(() => null);
    if (info?.exists && info.modificationTime && info.modificationTime < cutoffSeconds) {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    }
  }));
}
