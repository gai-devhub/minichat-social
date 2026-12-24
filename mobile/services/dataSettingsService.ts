import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

export type DownloadRule = 'Wi-Fi & Cellular' | 'Wi-Fi Only' | 'Never';
export type AutoplayRule = 'Always' | 'Wi-Fi Only' | 'Never';
export type MediaRetentionRule = '3 days' | '1 week' | '1 month' | 'Keep Forever';

export interface MediaBehaviorSettings {
  auto_download_photos: DownloadRule;
  auto_download_videos: DownloadRule;
  auto_download_documents: DownloadRule;
  auto_download_voice: DownloadRule;
  auto_play_videos: AutoplayRule;
  auto_play_gifs: boolean;
  low_data_mode: boolean;
  media_upload_quality: 'Standard' | 'High' | 'Best Quality';
  save_to_photos: boolean;
  keep_media_period: MediaRetentionRule;
}

export const DEFAULT_MEDIA_BEHAVIOR_SETTINGS: MediaBehaviorSettings = {
  auto_download_photos: 'Wi-Fi & Cellular',
  auto_download_videos: 'Wi-Fi Only',
  auto_download_documents: 'Wi-Fi Only',
  auto_download_voice: 'Wi-Fi & Cellular',
  auto_play_videos: 'Always',
  auto_play_gifs: true,
  low_data_mode: false,
  media_upload_quality: 'High',
  save_to_photos: false,
  keep_media_period: 'Keep Forever',
};

export const DATA_SETTINGS_CACHE_KEY = '@minichat_data_settings';
const ACCESS_TOKEN_KEY = '@minichat_access_token';
let memoryCache: { token: string; settings: MediaBehaviorSettings; expiresAt: number } | null = null;
let pendingFetch: { token: string; promise: Promise<MediaBehaviorSettings> } | null = null;

export function getDataSettingsApiBaseUrl() {
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost ||
    (Constants as any).manifest?.debuggerHost;
  if (hostUri) return `http://${hostUri.split(':')[0]}:8000/api`;
  if (Platform.OS === 'android') return 'http://10.0.2.2:8000/api';
  return 'http://127.0.0.1:8000/api';
}

export async function readCachedMediaBehaviorSettings(): Promise<MediaBehaviorSettings> {
  try {
    const token = await AsyncStorage.getItem(ACCESS_TOKEN_KEY);
    if (token && memoryCache?.token === token && memoryCache.expiresAt > Date.now()) {
      return memoryCache.settings;
    }
    const key = token ? `${DATA_SETTINGS_CACHE_KEY}_${token.slice(-24)}` : DATA_SETTINGS_CACHE_KEY;
    const raw = await AsyncStorage.getItem(key);
    return { ...DEFAULT_MEDIA_BEHAVIOR_SETTINGS, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return DEFAULT_MEDIA_BEHAVIOR_SETTINGS;
  }
}

export async function cacheMediaBehaviorSettings(
  settings: Partial<MediaBehaviorSettings>,
): Promise<MediaBehaviorSettings> {
  const token = await AsyncStorage.getItem(ACCESS_TOKEN_KEY);
  const current = await readCachedMediaBehaviorSettings();
  const updated = { ...current, ...settings };
  const key = token ? `${DATA_SETTINGS_CACHE_KEY}_${token.slice(-24)}` : DATA_SETTINGS_CACHE_KEY;
  await AsyncStorage.setItem(key, JSON.stringify(updated));
  if (token) memoryCache = { token, settings: updated, expiresAt: Date.now() + 60_000 };
  return updated;
}

export async function fetchMediaBehaviorSettings(): Promise<MediaBehaviorSettings> {
  const cached = await readCachedMediaBehaviorSettings();
  const token = await AsyncStorage.getItem(ACCESS_TOKEN_KEY);
  if (!token) return cached;
  if (memoryCache?.token === token && memoryCache.expiresAt > Date.now()) return memoryCache.settings;
  if (pendingFetch?.token === token) return pendingFetch.promise;
  const promise = (async () => {
    try {
      const response = await fetch(`${getDataSettingsApiBaseUrl()}/auth/data-settings`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) return cached;
      const data = await response.json();
      return await cacheMediaBehaviorSettings(data);
    } catch {
      return cached;
    } finally {
      if (pendingFetch?.token === token) pendingFetch = null;
    }
  })();
  pendingFetch = { token, promise };
  return promise;
}
