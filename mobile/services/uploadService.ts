import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { requireOptionalNativeModule } from 'expo';
import { File, UploadType } from 'expo-file-system';
import { fetchMediaBehaviorSettings } from './dataSettingsService';

const getHostIp = () => {
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost ||
    (Constants as any).manifest?.debuggerHost;
  if (hostUri) {
    return hostUri.split(':')[0];
  }
  return null;
};

export const getApiBaseUrl = () => {
  const hostIp = getHostIp();
  if (hostIp) return `http://${hostIp}:8000/api`;
  if (Platform.OS === 'android') return 'http://10.0.2.2:8000/api';
  return 'http://127.0.0.1:8000/api';
};

export interface UploadResult {
  status: string;
  url: string;
}

/**
 * Uploads a local file URI, blob URL, or data URI to AWS S3 (via backend /api/upload)
 * Returns the permanent public/served URL accessible to all users.
 */
export async function uploadMediaFile(
  uri: string,
  options?: {
    filename?: string;
    folder?: 'media' | 'avatars' | 'audios' | 'videos' | 'stories' | 'reels';
    mimeType?: string;
  }
): Promise<string> {
  if (!uri) return uri;

  // If already a remote public URL (and not a local blob/localhost URL)
  if (
    (uri.startsWith('http://') || uri.startsWith('https://')) &&
    !uri.startsWith('blob:') &&
    !uri.includes('localhost:8081') &&
    !uri.includes('127.0.0.1:8081')
  ) {
    return uri;
  }

  try {
    const token = await AsyncStorage.getItem('@minichat_access_token');
    const folder = options?.folder || 'media';

    // iOS photo picker assets can be returned as ph:// identifiers. Resolve
    // them to a temporary file before sending the multipart upload; the ph://
    // identifier itself is not a shareable URL and is not readable by fetch.
    let localUri = uri;
    let libraryFilename: string | undefined;
    if (Platform.OS === 'ios' && /^ph:\/\//i.test(uri)) {
      // Expo's current default media-library API is class based; use the
      // supported legacy asset lookup for IDs returned by the image picker.
      const MediaLibrary = require('expo-media-library/legacy');
      const assetId = uri.replace(/^ph:\/\//i, '').split('/')[0];
      const assetInfo = await MediaLibrary.getAssetInfoAsync(assetId, { shouldDownloadFromNetwork: true });
      if (!assetInfo?.localUri) {
        throw new Error('Could not access the selected photo from the iOS photo library.');
      }
      localUri = assetInfo.localUri;
      libraryFilename = assetInfo.filename;
    }

    let uploadFilename = options?.filename || libraryFilename || localUri.split('/').pop() || `upload-${Date.now()}.jpg`;
    const lowerFilename = uploadFilename.split('?')[0].toLowerCase();
    const inferredMimeType = /\.mov$/i.test(lowerFilename)
      ? 'video/quicktime'
      : /\.webm$/i.test(lowerFilename)
        ? (folder === 'audios' ? 'audio/webm' : 'video/webm')
        : /\.(mp4|m4v)$/i.test(lowerFilename)
          ? 'video/mp4'
          : /\.m4a$/i.test(lowerFilename)
            ? 'audio/mp4'
            : /\.mp3$/i.test(lowerFilename)
              ? 'audio/mpeg'
              : /\.wav$/i.test(lowerFilename)
                ? 'audio/wav'
                : /\.aac$/i.test(lowerFilename)
                  ? 'audio/aac'
                  : /\.ogg$/i.test(lowerFilename)
                    ? 'audio/ogg'
                    : lowerFilename.endsWith('.png')
                      ? 'image/png'
                      : /\.(jpe?g|heic|webp)$/i.test(lowerFilename)
                        ? 'image/jpeg'
                        : undefined;
    let uploadMimeType = options?.mimeType ||
      (folder === 'videos'
        ? inferredMimeType?.startsWith('video/') ? inferredMimeType : 'video/mp4'
        : folder === 'audios'
          ? inferredMimeType?.startsWith('audio/') ? inferredMimeType : 'audio/mpeg'
          : inferredMimeType);
    const isImage = uploadMimeType
      ? uploadMimeType.startsWith('image/')
      : /\.(jpe?g|png|heic|webp)$/i.test(uploadFilename);
    if (isImage && uploadMimeType?.startsWith('image/')) {
      const settings = await fetchMediaBehaviorSettings();
      const compress = settings.low_data_mode || settings.media_upload_quality === 'Standard'
        ? 0.55
        : settings.media_upload_quality === 'Best Quality' ? 0.94 : 0.78;
      const nativeImageManipulator = requireOptionalNativeModule('ExpoImageManipulator');
      if (nativeImageManipulator) {
        try {
          // Keep this native module out of startup evaluation. An already-installed
          // development build may predate expo-image-manipulator; in that case
          // uploads still work and the original image is sent unchanged.
          const { manipulateAsync, SaveFormat } = await import('expo-image-manipulator');
          const optimized = await manipulateAsync(localUri, [], {
            compress,
            format: SaveFormat.JPEG,
          });
          localUri = optimized.uri;
          uploadFilename = uploadFilename.replace(/\.[^.]+$/, '.jpg');
          uploadMimeType = 'image/jpeg';
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (!/cannot find native module|expoimagemanipulator/i.test(message)) {
            throw error;
          }
          console.warn('Image compression is unavailable in this app build; uploading the original image.');
        }
      } else {
        console.warn('Image compression is unavailable in this app build; uploading the original image.');
      }
    }

    const uploadHeaders: Record<string, string> = {};
    if (token) {
      uploadHeaders['Authorization'] = `Bearer ${token}`;
    }

    let result: UploadResult;
    if (Platform.OS === 'web') {
      const formData = new FormData();
      formData.append('folder', folder);
      const response = await fetch(localUri);
      const blob = await response.blob();
      const detectedType = blob.type || uploadMimeType ||
        (folder === 'videos' ? 'video/mp4' : folder === 'audios' ? 'audio/mpeg' : 'image/jpeg');
      let defaultExt = '.jpg';
      if (detectedType.includes('video')) defaultExt = '.mp4';
      else if (detectedType.includes('audio')) defaultExt = '.webm';
      else if (detectedType.includes('png')) defaultExt = '.png';

      const filename = /\.[a-z0-9]{2,5}$/i.test(uploadFilename)
        ? uploadFilename
        : `upload-${Date.now()}${defaultExt}`;
      const typedBlob = blob.type ? blob : new Blob([blob], { type: detectedType });
      formData.append('file', typedBlob, filename);

      const res = await fetch(`${getApiBaseUrl()}/upload`, {
        method: 'POST',
        headers: uploadHeaders,
        body: formData,
      });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Upload failed (${res.status}): ${errText || 'Could not store the file.'}`);
      }
      result = (await res.json()) as UploadResult;
    } else {
      const filename = uploadFilename;
      const detectedType =
        uploadMimeType ||
        (filename.endsWith('.mp4')
          ? 'video/mp4'
          : filename.endsWith('.mov')
          ? 'video/quicktime'
          : filename.endsWith('.m4a') || filename.endsWith('.mp3') || filename.endsWith('.wav')
          ? 'audio/mpeg'
          : 'image/jpeg');

      // Fast path: upload directly to S3 via presigned PUT URL (zero backend RAM/bandwidth).
      // Falls back automatically to multipart /api/upload if S3 presign is unavailable.
      try {
        const presignRes = await fetch(`${getApiBaseUrl()}/upload/presign`, {
          method: 'POST',
          headers: { ...uploadHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename,
            content_type: detectedType,
            folder,
          }),
        });
        if (presignRes.ok) {
          const presign = await presignRes.json();
          if (presign?.direct && presign?.upload_url && presign?.public_url) {
            const FileSystemLegacy = require('expo-file-system/legacy');
            const putRes = await FileSystemLegacy.uploadAsync(presign.upload_url, localUri, {
              httpMethod: 'PUT',
              uploadType: FileSystemLegacy.FileSystemUploadType.BINARY_CONTENT,
              headers: presign.headers || { 'Content-Type': detectedType },
            });
            if (putRes && putRes.status >= 200 && putRes.status < 300) {
              return presign.public_url;
            }
          }
        }
      } catch {
        // Fall back to standard backend multipart upload below
      }

      // Expo's newer fetch/FormData implementation doesn't accept React
      // Native's { uri, name, type } file part. Use Expo's native multipart
      // uploader so iOS and Android stream the selected file correctly.
      const uploaded = await new File(localUri).upload(`${getApiBaseUrl()}/upload`, {
        httpMethod: 'POST',
        uploadType: UploadType.MULTIPART,
        fieldName: 'file',
        parameters: { folder },
        headers: uploadHeaders,
        mimeType: detectedType,
      });
      if (uploaded.status < 200 || uploaded.status >= 300) {
        throw new Error(`Upload failed (${uploaded.status}): ${uploaded.body || 'Could not store the file.'}`);
      }
      result = JSON.parse(uploaded.body) as UploadResult;
    }

    if (!result.url || !/^https?:\/\//i.test(result.url)) {
      throw new Error('The upload service did not return a hosted media URL.');
    }
    return result.url;
  } catch (error) {
    console.warn('Error uploading media asset:', error);
    throw error instanceof Error ? error : new Error('Could not upload the selected media.');
  }
}
