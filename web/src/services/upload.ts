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

interface PresignResponse {
  direct?: boolean;
  upload_url?: string;
  public_url?: string;
  headers?: Record<string, string>;
}

/**
 * Uploads a browser File directly to S3 via presigned PUT URL (zero backend RAM),
 * automatically falling back to multipart POST /api/upload when S3 direct upload
 * is unavailable or blocked by bucket CORS.
 */
export async function uploadFile(
  file: File,
  folder: 'media' | 'avatars' | 'audios' | 'videos' | 'stories' | 'reels' = 'media',
): Promise<UploadResult> {
  const contentType = file.type || 'application/octet-stream';

  // Fast path: direct-to-S3 presigned PUT
  try {
    const presign = await apiFetch<PresignResponse>('/upload/presign', {
      method: 'POST',
      body: JSON.stringify({
        filename: file.name,
        content_type: contentType,
        folder,
      }),
    });
    if (presign?.direct && presign.upload_url && presign.public_url) {
      const putRes = await fetch(presign.upload_url, {
        method: 'PUT',
        headers: presign.headers || { 'Content-Type': contentType },
        body: file,
      });
      if (putRes.ok) {
        return {
          url: presign.public_url,
          media_type: guessMediaType(file.type),
          name: file.name,
          size: file.size,
        };
      }
    }
  } catch {
    // Fall back to backend multipart upload below
  }

  const form = new FormData();
  form.append('folder', folder);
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
  const rawS3Match = url.match(/^https?:\/\/s3\.[^/]+\.amazonaws\.com\/minichat\.social\/([^?]+)$/);
  if (rawS3Match) return `${API_ROOT}/api/upload/media/${rawS3Match[1]}`;
  if (/^(https?:|data:|blob:)/.test(url)) return url;
  if (url.startsWith('/uploads') || url.startsWith('/api/upload/media/')) return `${API_ROOT}${url}`;
  return url;
}
