import { resolveMediaUrl } from './upload';

const MAX_CACHED_IMAGES = 400;
const MAX_CACHED_VIDEOS = 24;

const loadedImages = new Set<string>();
const inFlightImages = new Map<string, Promise<void>>();
const warmedVideos = new Set<string>();

function trimSet<T>(set: Set<T>, max: number) {
  while (set.size > max) {
    const oldest = set.values().next().value;
    if (oldest === undefined) break;
    set.delete(oldest);
  }
}

/** Synchronously check whether an image URL has already been fetched and decoded. */
export function isImagePreloaded(url: string | null | undefined): boolean {
  const resolved = resolveMediaUrl(url);
  return Boolean(resolved && loadedImages.has(resolved));
}

/** Mark an image URL as loaded (e.g. from an <img> onLoad handler). */
export function markImageLoaded(url: string | null | undefined): void {
  const resolved = resolveMediaUrl(url);
  if (!resolved) return;
  loadedImages.add(resolved);
  trimSet(loadedImages, MAX_CACHED_IMAGES);
}

/** Clear in-memory preload tracking when the user clears local app cache. */
export function clearWebPreloadTracking(): void {
  loadedImages.clear();
  inFlightImages.clear();
  warmedVideos.clear();
}

/**
 * Fetch and decode an image in the background so it renders immediately
 * without flashing a placeholder background when mounted.
 */
export function preloadImage(url: string | null | undefined): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  const resolved = resolveMediaUrl(url);
  if (!resolved) return Promise.resolve();
  if (loadedImages.has(resolved)) return Promise.resolve();

  const existing = inFlightImages.get(resolved);
  if (existing) return existing;

  const promise = new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = 'async';

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      inFlightImages.delete(resolved);
      if (ok) {
        loadedImages.add(resolved);
        trimSet(loadedImages, MAX_CACHED_IMAGES);
      }
      resolve();
    };

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(() => finish(true)).catch(() => finish(true));
      } else {
        finish(true);
      }
    };
    img.onerror = () => finish(false);
    img.src = resolved;

    if (img.complete && img.naturalWidth > 0) {
      if (typeof img.decode === 'function') {
        img.decode().then(() => finish(true)).catch(() => finish(true));
      } else {
        finish(true);
      }
    }
  });

  inFlightImages.set(resolved, promise);
  return promise;
}

/** Batch-preload up to `limit` unique image URLs. */
export function preloadImages(
  urls: Iterable<string | null | undefined>,
  limit = 32,
): void {
  if (typeof window === 'undefined') return;
  let count = 0;
  for (const url of urls) {
    if (count >= limit) break;
    const resolved = resolveMediaUrl(url);
    if (!resolved || loadedImages.has(resolved) || inFlightImages.has(resolved)) continue;
    count += 1;
    void preloadImage(resolved);
  }
}

/**
 * Warm the browser cache for a video's initial frames so opening a viewer
 * paints the first frame immediately instead of a blank card.
 */
export function preloadVideo(url: string | null | undefined): void {
  if (typeof document === 'undefined') return;
  const resolved = resolveMediaUrl(url).split('#')[0];
  if (!resolved || warmedVideos.has(resolved)) return;

  warmedVideos.add(resolved);
  trimSet(warmedVideos, MAX_CACHED_VIDEOS);

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    video.removeEventListener('loadeddata', cleanup);
    video.removeEventListener('error', handleError);
    window.clearTimeout(timeoutId);
    video.pause();
    video.removeAttribute('src');
    video.load();
  };

  const handleError = () => {
    warmedVideos.delete(resolved);
    cleanup();
  };

  const timeoutId = window.setTimeout(cleanup, 8000);
  video.addEventListener('loadeddata', cleanup, { once: true });
  video.addEventListener('error', handleError, { once: true });
  video.src = resolved;
}

export interface PreloadableStory {
  image_url?: string | null;
  video_url?: string | null;
  user_avatar?: string | null;
}

/** Preload avatars, images, and initial video frames for a list of stories. */
export function preloadStoryMedia(
  stories: Iterable<PreloadableStory>,
  options: { imageLimit?: number; videoLimit?: number } = {},
): void {
  const imageLimit = options.imageLimit ?? 24;
  const videoLimit = options.videoLimit ?? 4;
  const imageUrls: string[] = [];
  let videosWarmed = 0;

  for (const story of stories) {
    if (story.user_avatar) imageUrls.push(story.user_avatar);
    if (story.image_url) imageUrls.push(story.image_url);
    if (story.video_url && videosWarmed < videoLimit) {
      preloadVideo(story.video_url);
      videosWarmed += 1;
    }
  }

  preloadImages(imageUrls, imageLimit);
}
