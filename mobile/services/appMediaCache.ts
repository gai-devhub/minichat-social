import * as FileSystem from 'expo-file-system/legacy';
import { Image } from 'expo-image';
import { clearAllPreloadedSources } from 'expo-audio';
import { clearPreloadTracking } from './mediaPreload';
import { clearDownloadedMediaRegistry } from './downloadServices';

async function getDirectoryBytes(uri: string): Promise<number> {
  let entries: string[];
  try {
    entries = await FileSystem.readDirectoryAsync(uri);
  } catch {
    return 0;
  }

  const sizes = await Promise.all(entries.map(async (entry) => {
    const childUri = `${uri}${uri.endsWith('/') ? '' : '/'}${entry}`;
    try {
      const info = await FileSystem.getInfoAsync(childUri);
      if (!info.exists) return 0;
      return info.isDirectory ? getDirectoryBytes(childUri) : info.size || 0;
    } catch {
      return 0;
    }
  }));
  return sizes.reduce((total, size) => total + size, 0);
}

export async function getManagedMediaCacheBytes(): Promise<number> {
  return FileSystem.cacheDirectory ? getDirectoryBytes(FileSystem.cacheDirectory) : 0;
}

export async function clearAppMediaCache(): Promise<void> {
  clearPreloadTracking();
  await clearDownloadedMediaRegistry();
  const results = await Promise.allSettled([
    Image.clearDiskCache(),
    Image.clearMemoryCache(),
    Promise.resolve().then(() => {
      clearAllPreloadedSources();
      return true;
    }),
  ]);
  const failedCacheClear = results.some((result) =>
    result.status === 'rejected' || result.value === false,
  );

  const cacheDirectory = FileSystem.cacheDirectory;
  if (cacheDirectory) {
    const entries = await FileSystem.readDirectoryAsync(cacheDirectory).catch(() => []);
    await Promise.all(entries.map((entry) => {
      const uri = `${cacheDirectory}${cacheDirectory.endsWith('/') ? '' : '/'}${entry}`;
      return FileSystem.deleteAsync(uri, { idempotent: true });
    }));
  }

  if (failedCacheClear) {
    throw new Error('Some in-memory or image cache data could not be cleared.');
  }
}
