import AsyncStorage from '@react-native-async-storage/async-storage';
import * as MediaLibrary from 'expo-media-library/legacy';
import { Platform } from 'react-native';
import { fetchMediaBehaviorSettings } from './dataSettingsService';
import { downloadMediaToCache } from './downloadServices';

const SAVED_MEDIA_KEY = '@minichat_auto_saved_media';
const savingMedia = new Set<string>();

export async function saveMediaToPhotosIfEnabled(uri: string, isVideo: boolean): Promise<void> {
  if (!uri || Platform.OS === 'web' || savingMedia.has(uri)) return;
  savingMedia.add(uri);
  try {
    const settings = await fetchMediaBehaviorSettings();
    if (!settings.save_to_photos) return;

    const savedRaw = await AsyncStorage.getItem(SAVED_MEDIA_KEY);
    const saved: string[] = savedRaw ? JSON.parse(savedRaw) : [];
    if (saved.includes(uri)) return;

    const permission = await MediaLibrary.requestPermissionsAsync(false, [isVideo ? 'video' : 'photo']);
    if (permission.status !== 'granted') return;
    const localUri = await downloadMediaToCache(uri);
    await MediaLibrary.saveToLibraryAsync(localUri);
    await AsyncStorage.setItem(SAVED_MEDIA_KEY, JSON.stringify([...saved, uri].slice(-200)));
  } finally {
    savingMedia.delete(uri);
  }
}
