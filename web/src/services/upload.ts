import { apiFetch, getApiBaseUrl } from '../lib/api';

export interface UploadResult {
  url: string;
  media_type: string;
  name: string;
  size: number;
}

interface UploadResponse {
  status: string;
  url: string;
}

/**
 * Uploads a browser File to the API. The backend replies with `{ status, url }`
 * and serves the stored asset from /uploads.
 */
export async function uploadFile(file: File): Promise<UploadResult> {
  const form = new FormData();
  form.append('file', file, file.name);
  const response = await apiFetch<UploadResponse>('/upload', {
    method: 'POST',
    body: form,
  });
  return {
    url: response.url,
    media_type: guessMediaType(file.type),
    name: file.name,
    size: file.size,
  };
}

export function guessMediaType(mimeType: string): string {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'audio';
  return 'document';
}

const API_ROOT = getApiBaseUrl().replace(/\/api\/?$/, '');

/** Absolute URL for a stored relative upload path. */
export function resolveMediaUrl(url: string | undefined | null): string {
  if (!url) return '';
  if (/^(https?:|data:|blob:)/.test(url)) return url;
  if (url.startsWith('/uploads')) return `${API_ROOT}${url}`;
  return url;
}
