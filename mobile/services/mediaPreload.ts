import { Image } from 'expo-image';
import { Platform } from 'react-native';
import { getApiBaseUrl } from './apiBaseUrl';
import { downloadMediaToCache } from './downloadServices';

function normalizeServerMediaUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;

  const apiRoot = getApiBaseUrl().replace(/\/api\/?$/, '');
  let normalized = trimmed;
  if (normalized.startsWith('/uploads') || normalized.startsWith('/api/upload/media/')) {
    normalized = `${apiRoot}${normalized}`;
  } else if (!/^https?:\/\//i.test(normalized)) {
    return undefined;
  }

  if (normalized.includes('.s3.') && normalized.includes('.amazonaws.com/')) {
    const match = normalized.match(/^https?:\/\/([^/]+)\.s3\.([^/]+)\.amazonaws\.com\/(.+)$/);
    if (match && match[1].includes('.')) {
      normalized = `https://s3.${match[2]}.amazonaws.com/${match[1]}/${match[3]}`;
    }
  }

  const rawS3Match = normalized.match(/^https?:\/\/s3\.[^/]+\.amazonaws\.com\/minichat\.social\/([^?]+)$/);
  if (rawS3Match) {
    normalized = `${apiRoot}/api/upload/media/${rawS3Match[1]}`;
  } else {
    normalized = normalized
      .replace('http://127.0.0.1:8000', apiRoot)
      .replace('http://localhost:8000', apiRoot)
      .replace('http://10.0.2.2:8000', apiRoot);
  }

  return normalized;
}

const MAX_TRACKED_IMAGES = 500;
const MAX_TRACKED_VIDEOS = 24;
const prefetchedImages = new Set<string>();
const inFlightImages = new Set<string>();
const cachedVideos = new Map<string, string>();
const inFlightVideos = new Map<string, Promise<string | undefined>>();

function trimSet<T>(set: Set<T>, max: number) {
  while (set.size > max) {
    const oldest = set.values().next().value;
    if (oldest === undefined) break;
    set.delete(oldest);
  }
}

/** Check whether an image URL has already been prefetched into expo-image memory/disk cache. */
export function isImagePreloaded(url: string | null | undefined): boolean {
  const normalized = normalizeServerMediaUrl(url);
  return Boolean(normalized && prefetchedImages.has(normalized));
}

/** Mark an image URL as loaded (e.g. from an Image onLoad callback). */
export function markImageLoaded(url: string | null | undefined): void {
  const normalized = normalizeServerMediaUrl(url);
  if (!normalized) return;
  prefetchedImages.add(normalized);
  trimSet(prefetchedImages, MAX_TRACKED_IMAGES);
}

/** Clear in-memory prefetch tracking when the user clears app media cache. */
export function clearPreloadTracking(): void {
  prefetchedImages.clear();
  inFlightImages.clear();
  cachedVideos.clear();
  inFlightVideos.clear();
}

/** Synchronously return the local file:// URI if a video has been preloaded to disk cache. */
export function getCachedVideoUri(url: string | null | undefined): string | undefined {
  const normalized = normalizeServerMediaUrl(url)?.split('#')[0];
  if (!normalized) return undefined;
  return cachedVideos.get(normalized);
}

/** Download a remote video into the local app cache so playback starts instantaneously. */
export function preloadVideo(url: string | null | undefined): Promise<string | undefined> {
  if (Platform.OS === 'web') return Promise.resolve(undefined);
  const normalized = normalizeServerMediaUrl(url)?.split('#')[0];
  if (!normalized || !/^https?:\/\//i.test(normalized)) return Promise.resolve(undefined);

  const existing = cachedVideos.get(normalized);
  if (existing) return Promise.resolve(existing);

  const inFlight = inFlightVideos.get(normalized);
  if (inFlight) return inFlight;

  const task = downloadMediaToCache(normalized)
    .then((localUri) => {
      cachedVideos.set(normalized, localUri);
      while (cachedVideos.size > MAX_TRACKED_VIDEOS) {
        const oldestKey = cachedVideos.keys().next().value;
        if (oldestKey === undefined) break;
        cachedVideos.delete(oldestKey);
      }
      return localUri;
    })
    .catch(() => undefined)
    .finally(() => {
      inFlightVideos.delete(normalized);
    });

  inFlightVideos.set(normalized, task);
  return task;
}

/** Prefetch a single image URL into expo-image's memory-disk cache. */
export async function preloadImage(url: string | null | undefined): Promise<void> {
  const normalized = normalizeServerMediaUrl(url);
  if (!normalized || !/^https?:\/\//i.test(normalized)) return;
  if (prefetchedImages.has(normalized) || inFlightImages.has(normalized)) return;

  inFlightImages.add(normalized);
  try {
    const ok = await Image.prefetch(normalized, 'memory-disk');
    if (ok) {
      prefetchedImages.add(normalized);
      trimSet(prefetchedImages, MAX_TRACKED_IMAGES);
    }
  } catch {
    // Best-effort prefetch
  } finally {
    inFlightImages.delete(normalized);
  }
}

/** Batch-prefetch up to `limit` unique image URLs into expo-image's memory-disk cache. */
export function preloadImages(
  urls: Iterable<string | null | undefined>,
  limit = 36,
): void {
  const batch: string[] = [];
  for (const raw of urls) {
    if (batch.length >= limit) break;
    const normalized = normalizeServerMediaUrl(raw);
    if (!normalized || !/^https?:\/\//i.test(normalized)) continue;
    if (prefetchedImages.has(normalized) || inFlightImages.has(normalized)) continue;
    if (batch.includes(normalized)) continue;
    batch.push(normalized);
    inFlightImages.add(normalized);
  }

  if (batch.length === 0) return;

  void Image.prefetch(batch, 'memory-disk')
    .then((ok) => {
      if (ok) {
        for (const uri of batch) {
          prefetchedImages.add(uri);
        }
        trimSet(prefetchedImages, MAX_TRACKED_IMAGES);
      }
    })
    .catch(() => {
      // Best-effort batch prefetch
    })
    .finally(() => {
      for (const uri of batch) {
        inFlightImages.delete(uri);
      }
    });
}

export interface PreloadableMobileStory {
  imageUrl?: string | null;
  image_url?: string | null;
  videoUrl?: string | null;
  video_url?: string | null;
  userAvatar?: string | null;
  user_avatar?: string | null;
}

/** Prefetch story images, author avatars, and recent videos into local cache. */
export function preloadStoryMedia(
  stories: Iterable<PreloadableMobileStory>,
  limit = 32,
  videoLimit = 4,
): void {
  const urls: string[] = [];
  let videosQueued = 0;
  for (const story of stories) {
    const avatar = story.userAvatar ?? story.user_avatar;
    const image = story.imageUrl ?? story.image_url;
    const video = story.videoUrl ?? story.video_url;
    if (avatar) urls.push(avatar);
    if (image) urls.push(image);
    if (video && videosQueued < videoLimit) {
      videosQueued += 1;
      void preloadVideo(video);
    }
  }
  preloadImages(urls, limit);
}
