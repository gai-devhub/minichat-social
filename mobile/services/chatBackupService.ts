import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { getApiBaseUrl } from './apiBaseUrl';

export type BackupProvider = 'icloud' | 'google_drive' | 'onedrive' | 'dropbox' | 'local' | 'none';
export type OAuthCloudProvider = 'google_drive' | 'onedrive' | 'dropbox';
export type AutoBackupFrequency = 'off' | 'daily' | 'weekly' | 'monthly';
export type BackupE2eSecretType = 'none' | 'passcode' | 'password';

export interface CloudProviderConnectionInfo {
  configured: boolean;
  connected: boolean;
  native_ios_only?: boolean;
  account_email?: string | null;
  account_name?: string | null;
  has_remote_backup: boolean;
  last_synced_at?: string | null;
}

export interface BackupMetadata {
  provider: BackupProvider;
  account_label?: string | null;
  auto_backup_frequency: AutoBackupFrequency;
  include_videos: boolean;
  include_media: boolean;
  e2e_encrypted: boolean;
  has_e2e_secret: boolean;
  e2e_secret_type: BackupE2eSecretType;
  last_backup_at?: string | null;
  last_backup_size_bytes: number;
  formatted_last_backup_size: string;
  last_backup_message_count: number;
  last_backup_conversation_count: number;
  last_backup_filename?: string | null;
  current_conversations_count: number;
  current_messages_count: number;
  current_contacts_count: number;
  estimated_size_bytes: number;
  formatted_estimated_size: string;
}

export interface LocalBackupFileInfo {
  uri: string;
  filename: string;
  sizeBytes: number;
  modifiedAt: string;
}

export interface InspectedBackupFile {
  uri: string;
  filename: string;
  isEncrypted: boolean;
  createdAt?: string;
  ownerName?: string;
  provider?: string;
  accountLabel?: string;
  conversationsCount: number;
  messagesCount: number;
  sizeBytes: number;
  rawEnvelope: any;
}

export interface PendingRestoreJob {
  backup: InspectedBackupFile;
  passphrase?: string;
  providerLabel?: string;
}

let pendingRestoreJob: PendingRestoreJob | null = null;

export function setPendingRestoreJob(job: PendingRestoreJob | null): void {
  pendingRestoreJob = job;
}

export function getPendingRestoreJob(): PendingRestoreJob | null {
  return pendingRestoreJob;
}

export function clearPendingRestoreJob(): void {
  pendingRestoreJob = null;
}

const TOKEN_STORAGE_KEY = '@minichat_access_token';
const BACKUP_PASSPHRASE_HINT_KEY = '@minichat_backup_e2e_enabled';

function getBackupDir(): string {
  const base = FileSystem.documentDirectory || FileSystem.cacheDirectory || '';
  return `${base}backups/`;
}

export function formatBackupBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** idx).toFixed(idx > 0 ? 1 : 0)} ${units[idx]}`;
}

export function getProviderDisplayName(provider?: string | null): string {
  switch (provider) {
    case 'icloud':
      return 'iCloud';
    case 'google_drive':
      return 'Google Drive';
    case 'onedrive':
      return 'OneDrive';
    case 'dropbox':
      return 'Dropbox';
    case 'local':
      return 'Device Storage';
    default:
      return Platform.OS === 'ios' ? 'iCloud' : 'Google Drive';
  }
}

export function isOAuthCloudProvider(provider?: string | null): provider is OAuthCloudProvider {
  return provider === 'google_drive' || provider === 'onedrive' || provider === 'dropbox';
}

// ---------------------------------------------------------------------------
// Pure-JS E2E Backup Envelope Encryption (SHA-256 CTR stream + MAC)
// Works identically on iOS, Android, and Web without extra native modules.
// ---------------------------------------------------------------------------

function sha256Bytes(input: Uint8Array): Uint8Array {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = input.length * 8;
  const paddedLen = Math.ceil((input.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(input);
  padded[input.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) {
    outView.setUint32(i * 4, H[i], false);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToBase64(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let result = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const b2 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b3 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    result += chars[b1 >> 2];
    result += chars[((b1 & 3) << 4) | (b2 >> 4)];
    result += i + 1 < bytes.length ? chars[((b2 & 15) << 2) | (b3 >> 6)] : '=';
    result += i + 2 < bytes.length ? chars[b3 & 63] : '=';
  }
  return result;
}

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, '');
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Uint8Array(256);
  for (let i = 0; i < chars.length; i++) lookup[chars.charCodeAt(i)] = i;
  const pad = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((clean.length * 3) / 4 - pad);
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = lookup[clean.charCodeAt(i)];
    const b = lookup[clean.charCodeAt(i + 1)];
    const c = lookup[clean.charCodeAt(i + 2)];
    const d = lookup[clean.charCodeAt(i + 3)];
    out[p++] = (a << 2) | (b >> 4);
    if (p < out.length) out[p++] = ((b & 15) << 4) | (c >> 2);
    if (p < out.length) out[p++] = ((c & 3) << 6) | d;
  }
  return out;
}

function deriveKey(passphrase: string, saltHex: string): Uint8Array {
  const enc = new TextEncoder();
  let state = sha256Bytes(enc.encode(`minichat-e2e-v1:${saltHex}:${passphrase}`));
  // Key stretching
  for (let i = 0; i < 600; i++) {
    const next = new Uint8Array(state.length + 4);
    next.set(state);
    next[state.length] = i & 0xff;
    next[state.length + 1] = (i >> 8) & 0xff;
    state = sha256Bytes(next);
  }
  return state;
}

function xorWithKeystream(data: Uint8Array, key: Uint8Array, saltBytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length);
  const blockInput = new Uint8Array(key.length + saltBytes.length + 4);
  blockInput.set(key, 0);
  blockInput.set(saltBytes, key.length);
  const counterView = new DataView(blockInput.buffer, key.length + saltBytes.length, 4);

  let blockIndex = 0;
  for (let offset = 0; offset < data.length; offset += 32) {
    counterView.setUint32(0, blockIndex++, false);
    const keystream = sha256Bytes(blockInput);
    const chunkLen = Math.min(32, data.length - offset);
    for (let j = 0; j < chunkLen; j++) {
      out[offset + j] = data[offset + j] ^ keystream[j];
    }
  }
  return out;
}

function computeMac(key: Uint8Array, ciphertext: Uint8Array): string {
  const combined = new Uint8Array(key.length + ciphertext.length);
  combined.set(key, 0);
  combined.set(ciphertext, key.length);
  return bytesToHex(sha256Bytes(combined));
}

function encryptBackupPayload(payload: any, passphrase: string) {
  const saltBytes = new Uint8Array(16);
  for (let i = 0; i < 16; i++) saltBytes[i] = Math.floor(Math.random() * 256);
  const saltHex = bytesToHex(saltBytes);
  const key = deriveKey(passphrase, saltHex);
  const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBytes = xorWithKeystream(plainBytes, key, saltBytes);
  const mac = computeMac(key, cipherBytes);

  return {
    format: 'minichat-backup-v1',
    encrypted: true,
    created_at: payload.created_at,
    provider: payload.provider,
    account_label: payload.account_label,
    owner_name: payload.owner?.full_name || payload.owner?.username || 'MiniChat User',
    stats: payload.stats || { conversations_count: 0, messages_count: 0, contacts_count: 0 },
    salt: saltHex,
    mac,
    ciphertext: bytesToBase64(cipherBytes),
  };
}

function decryptBackupEnvelope(envelope: any, passphrase: string): any {
  const saltHex = String(envelope.salt || '');
  const saltBytes = new Uint8Array(
    (saltHex.match(/.{1,2}/g) || []).map((byte) => parseInt(byte, 16))
  );
  const key = deriveKey(passphrase, saltHex);
  const cipherBytes = base64ToBytes(String(envelope.ciphertext || ''));
  const expectedMac = computeMac(key, cipherBytes);
  if (expectedMac !== envelope.mac) {
    throw new Error('Incorrect backup password. Please check your password and try again.');
  }
  const plainBytes = xorWithKeystream(cipherBytes, key, saltBytes);
  const jsonText = new TextDecoder().decode(plainBytes);
  return JSON.parse(jsonText);
}

// ---------------------------------------------------------------------------
// API + OS Cloud Drive (iCloud / Google Drive / OneDrive / Files) Operations
// ---------------------------------------------------------------------------

async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export async function fetchBackupSettings(): Promise<BackupMetadata | null> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${getApiBaseUrl()}/auth/backup/settings`, { headers });
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    console.warn('[ChatBackup] Failed to fetch backup settings:', err);
    return null;
  }
}

export async function updateBackupSettings(
  updates: Partial<{
    provider: BackupProvider;
    account_label: string;
    auto_backup_frequency: AutoBackupFrequency;
    include_videos: boolean;
    include_media: boolean;
    e2e_encrypted: boolean;
  }>
): Promise<BackupMetadata | null> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${getApiBaseUrl()}/auth/backup/settings`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(updates),
    });
    if (!res.ok) return null;
    if (updates.e2e_encrypted !== undefined) {
      await AsyncStorage.setItem(BACKUP_PASSPHRASE_HINT_KEY, updates.e2e_encrypted ? '1' : '0');
    }
    return await res.json();
  } catch (err) {
    console.warn('[ChatBackup] Failed to update backup settings:', err);
    return null;
  }
}

export async function setupBackupE2eSecret(
  secretType: 'passcode' | 'password',
  secret: string,
  currentSecret?: string
): Promise<{ success: boolean; metadata?: BackupMetadata; error?: string }> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${getApiBaseUrl()}/auth/backup/e2e/setup`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        secret_type: secretType,
        secret: secret.trim(),
        current_secret: currentSecret?.trim() || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, error: data.detail || 'Could not save end-to-end backup protection.' };
    }
    await AsyncStorage.setItem(BACKUP_PASSPHRASE_HINT_KEY, '1');
    return { success: true, metadata: data };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error.' };
  }
}

export async function verifyBackupE2eSecret(
  secret: string
): Promise<{ valid: boolean; error?: string }> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${getApiBaseUrl()}/auth/backup/e2e/verify`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ secret: secret.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { valid: false, error: data.detail || 'Incorrect backup password or passcode.' };
    }
    return { valid: Boolean(data.valid) };
  } catch (err: any) {
    return { valid: false, error: err?.message || 'Network error.' };
  }
}

export async function disableBackupE2eSecret(
  currentSecret: string
): Promise<{ success: boolean; metadata?: BackupMetadata; error?: string }> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${getApiBaseUrl()}/auth/backup/e2e/disable`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ current_secret: currentSecret.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, error: data.detail || 'Incorrect backup password or passcode.' };
    }
    await AsyncStorage.setItem(BACKUP_PASSPHRASE_HINT_KEY, '0');
    return { success: true, metadata: data };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error.' };
  }
}

export async function listLocalBackups(): Promise<LocalBackupFileInfo[]> {
  if (Platform.OS === 'web') return [];
  try {
    const dir = getBackupDir();
    const info = await FileSystem.getInfoAsync(dir);
    if (!info.exists) return [];
    const files = await FileSystem.readDirectoryAsync(dir);
    const results: LocalBackupFileInfo[] = [];
    for (const filename of files) {
      if (!filename.endsWith('.mcbackup') && !filename.endsWith('.json')) continue;
      const uri = `${dir}${filename}`;
      const fInfo = await FileSystem.getInfoAsync(uri);
      if (fInfo.exists && !fInfo.isDirectory) {
        results.push({
          uri,
          filename,
          sizeBytes: fInfo.size || 0,
          modifiedAt: fInfo.modificationTime
            ? new Date(fInfo.modificationTime * 1000).toISOString()
            : new Date().toISOString(),
        });
      }
    }
    return results.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
  } catch {
    return [];
  }
}

export async function createAndSaveBackup(options: {
  provider: BackupProvider;
  accountLabel?: string;
  includeVideos?: boolean;
  includeMedia?: boolean;
  e2eEncrypted?: boolean;
  passphrase?: string;
  openCloudShareSheet?: boolean;
}): Promise<{
  success: boolean;
  metadata?: BackupMetadata;
  localUri?: string;
  filename?: string;
  cloudEmail?: string;
  syncedDirectlyToCloud?: boolean;
  error?: string;
}> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${getApiBaseUrl()}/auth/backup/create`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        provider: options.provider,
        account_label: options.accountLabel || null,
        include_videos: options.includeVideos,
        include_media: options.includeMedia,
        e2e_encrypted: options.e2eEncrypted,
        e2e_secret: options.passphrase?.trim() || null,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.backup_payload) {
      return { success: false, error: data.detail || 'Could not generate chat backup.' };
    }

    const useEncryption = Boolean(options.e2eEncrypted && options.passphrase?.trim());
    const envelope = useEncryption
      ? encryptBackupPayload(data.backup_payload, options.passphrase!.trim())
      : {
          format: 'minichat-backup-v1',
          encrypted: false,
          created_at: data.backup_payload.created_at,
          provider: data.backup_payload.provider,
          account_label: data.backup_payload.account_label,
          owner_name: data.backup_payload.owner?.full_name || 'MiniChat User',
          stats: data.backup_payload.stats,
          payload: data.backup_payload,
        };

    const serialized = JSON.stringify(envelope, null, 2);
    const filename = data.filename || `minichat-backup-${Date.now()}.mcbackup`;

    // Direct-to-cloud upload (Google Drive, OneDrive, Dropbox) — NO local file picker or share sheet
    if (isOAuthCloudProvider(options.provider)) {
      let uploadRes = await uploadBackupEnvelopeDirectToCloud(options.provider, envelope);
      if (!uploadRes.success && uploadRes.needsAuth) {
        const authRes = await connectCloudAccount(options.provider);
        if (!authRes.connected) {
          return {
            success: false,
            error:
              authRes.error ||
              `Connect your ${getProviderDisplayName(options.provider)} account to back up directly to your cloud.`,
          };
        }
        uploadRes = await uploadBackupEnvelopeDirectToCloud(options.provider, envelope);
      }
      if (!uploadRes.success) {
        return {
          success: false,
          error: uploadRes.error || `Could not upload backup to ${getProviderDisplayName(options.provider)}.`,
        };
      }
      return {
        success: true,
        metadata: data.metadata,
        filename: 'minichat-backup.mcbackup',
        cloudEmail: uploadRes.accountEmail,
        syncedDirectlyToCloud: true,
      };
    }

    // Native iOS iCloud Container upload (when running in an Xcode build with iCloud capability)
    if (options.provider === 'icloud') {
      const iCloudRes = await writeBackupToNativeICloud(serialized);
      if (!iCloudRes.success) {
        return {
          success: false,
          error: iCloudRes.error,
        };
      }
      return {
        success: true,
        metadata: data.metadata,
        filename: 'minichat-backup.mcbackup',
        syncedDirectlyToCloud: true,
      };
    }

    let localUri: string | undefined;
    if (Platform.OS !== 'web') {
      const dir = getBackupDir();
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
      localUri = `${dir}${filename}`;
      await FileSystem.writeAsStringAsync(localUri, serialized, {
        encoding: FileSystem.EncodingType.UTF8,
      });
    }

    return {
      success: true,
      metadata: data.metadata,
      localUri,
      filename,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Failed to create chat backup.',
    };
  }
}

export async function getCloudBackupStatus(): Promise<Record<string, CloudProviderConnectionInfo>> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${getApiBaseUrl()}/cloud-backup/status`, { headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return {};
    return data.providers || {};
  } catch {
    return {};
  }
}

export async function connectCloudAccount(
  provider: OAuthCloudProvider
): Promise<{ connected: boolean; email?: string; error?: string }> {
  try {
    const returnUrl = Linking.createURL('cloud-backup-connected');
    const headers = await getAuthHeaders();
    const res = await fetch(
      `${getApiBaseUrl()}/cloud-backup/connect/${provider}?return_url=${encodeURIComponent(returnUrl)}`,
      { headers }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.auth_url) {
      return {
        connected: false,
        error: data.detail || `Could not start ${getProviderDisplayName(provider)} sign-in.`,
      };
    }

    const browserResult = await WebBrowser.openAuthSessionAsync(data.auth_url, returnUrl);
    if (browserResult.type === 'success' && browserResult.url) {
      const parsed = Linking.parse(browserResult.url);
      const isConnected = String(parsed.queryParams?.connected || '') === 'true';
      const email = parsed.queryParams?.email ? String(parsed.queryParams.email) : undefined;
      if (isConnected) {
        return { connected: true, email };
      }
    }
    return { connected: false, error: `${getProviderDisplayName(provider)} sign-in was cancelled.` };
  } catch (err: any) {
    return { connected: false, error: err?.message || 'Cloud sign-in failed.' };
  }
}

export async function disconnectCloudAccount(provider: OAuthCloudProvider): Promise<boolean> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${getApiBaseUrl()}/cloud-backup/disconnect/${provider}`, {
      method: 'DELETE',
      headers,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function uploadBackupEnvelopeDirectToCloud(
  provider: OAuthCloudProvider,
  envelope: any
): Promise<{ success: boolean; needsAuth?: boolean; accountEmail?: string; error?: string }> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${getApiBaseUrl()}/cloud-backup/upload/${provider}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ envelope }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      return { success: false, needsAuth: true, error: data.detail };
    }
    if (!res.ok) {
      return { success: false, error: data.detail || 'Direct cloud upload failed.' };
    }
    return { success: true, accountEmail: data.account_email || undefined };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Direct cloud upload failed.' };
  }
}

async function writeBackupToNativeICloud(
  serialized: string
): Promise<{ success: boolean; error?: string }> {
  if (Platform.OS !== 'ios') {
    return { success: false, error: 'iCloud is only available on iOS devices. Use Google Drive, OneDrive, or Dropbox instead.' };
  }
  try {
    // Dynamically load native iCloud container module when built in Xcode with iCloud capability
    const dynamicRequire = (globalThis as any).require;
    const cloudStorage = dynamicRequire ? dynamicRequire('react-native-cloud-storage') : null;
    if (cloudStorage?.CloudStorage?.writeFile) {
      await cloudStorage.CloudStorage.writeFile('/minichat-backup.mcbackup', serialized);
      return { success: true };
    }
  } catch {
    // Native iCloud module not linked in Expo Go
  }
  return {
    success: false,
    error:
      'Direct iCloud sync requires an iOS Xcode build with the iCloud capability enabled. Switch to Google Drive, OneDrive, or Dropbox for instant cloud backup right now.',
  };
}

async function readBackupFromNativeICloud(): Promise<InspectedBackupFile | null> {
  if (Platform.OS !== 'ios') return null;
  try {
    const dynamicRequire = (globalThis as any).require;
    const cloudStorage = dynamicRequire ? dynamicRequire('react-native-cloud-storage') : null;
    if (cloudStorage?.CloudStorage?.readFile) {
      const rawText: string = await cloudStorage.CloudStorage.readFile('/minichat-backup.mcbackup');
      const parsed = JSON.parse(rawText);
      return envelopeToInspectedBackup(parsed, 'minichat-backup.mcbackup', rawText.length, 'icloud');
    }
  } catch {
    // Not linked or no backup yet
  }
  throw new Error(
    'Direct iCloud restore requires an iOS Xcode build with the iCloud capability enabled. Connect Google Drive, OneDrive, or Dropbox instead.'
  );
}

function envelopeToInspectedBackup(
  parsed: any,
  filename: string,
  sizeBytes: number,
  providerFallback?: string
): InspectedBackupFile {
  if (parsed?.format === 'minichat-backup-v1') {
    return {
      uri: `cloud://${providerFallback || parsed.provider || 'cloud'}/${filename}`,
      filename,
      isEncrypted: Boolean(parsed.encrypted),
      createdAt: parsed.created_at,
      ownerName: parsed.owner_name,
      provider: parsed.provider || providerFallback,
      accountLabel: parsed.account_label,
      conversationsCount: parsed.stats?.conversations_count ?? 0,
      messagesCount: parsed.stats?.messages_count ?? 0,
      sizeBytes,
      rawEnvelope: parsed,
    };
  }
  throw new Error('Cloud backup data is not a valid MiniChat backup.');
}

export async function downloadBackupDirectFromCloud(
  provider: BackupProvider
): Promise<InspectedBackupFile | null> {
  if (provider === 'icloud') {
    return readBackupFromNativeICloud();
  }
  if (!isOAuthCloudProvider(provider)) {
    throw new Error('Select Google Drive, OneDrive, Dropbox, or iCloud to restore directly from your cloud account.');
  }

  const headers = await getAuthHeaders();
  let res = await fetch(`${getApiBaseUrl()}/cloud-backup/download/${provider}`, { headers });
  let data = await res.json().catch(() => ({}));

  if (res.status === 401) {
    const authRes = await connectCloudAccount(provider);
    if (!authRes.connected) {
      throw new Error(
        authRes.error || `Please connect your ${getProviderDisplayName(provider)} account first.`
      );
    }
    res = await fetch(`${getApiBaseUrl()}/cloud-backup/download/${provider}`, { headers });
    data = await res.json().catch(() => ({}));
  }

  if (!res.ok || !data.envelope) {
    throw new Error(data.detail || `No backup found in your ${getProviderDisplayName(provider)} account.`);
  }

  return envelopeToInspectedBackup(
    data.envelope,
    data.filename || 'minichat-backup.mcbackup',
    data.size_bytes || 0,
    provider
  );
}

export async function pickBackupFromCloudDrive(): Promise<InspectedBackupFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  return inspectBackupFile(asset.uri, asset.name || 'backup.mcbackup', asset.size || 0);
}

export async function inspectBackupFile(
  uri: string,
  filename = 'backup.mcbackup',
  knownSize = 0
): Promise<InspectedBackupFile> {
  const rawText = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  const parsed = JSON.parse(rawText);

  if (parsed?.format === 'minichat-backup-v1') {
    return {
      uri,
      filename,
      isEncrypted: Boolean(parsed.encrypted),
      createdAt: parsed.created_at,
      ownerName: parsed.owner_name,
      provider: parsed.provider,
      accountLabel: parsed.account_label,
      conversationsCount: parsed.stats?.conversations_count ?? 0,
      messagesCount: parsed.stats?.messages_count ?? 0,
      sizeBytes: knownSize || rawText.length,
      rawEnvelope: parsed,
    };
  }

  // Fallback for raw unencrypted payload
  if (parsed?.app === 'MiniChat') {
    return {
      uri,
      filename,
      isEncrypted: false,
      createdAt: parsed.created_at,
      ownerName: parsed.owner?.full_name,
      provider: parsed.provider,
      accountLabel: parsed.account_label,
      conversationsCount: parsed.stats?.conversations_count ?? parsed.conversations?.length ?? 0,
      messagesCount: parsed.stats?.messages_count ?? 0,
      sizeBytes: knownSize || rawText.length,
      rawEnvelope: { format: 'minichat-backup-v1', encrypted: false, payload: parsed },
    };
  }

  throw new Error('The selected file is not a valid MiniChat backup (.mcbackup).');
}

export async function restoreFromBackupEnvelope(
  envelope: any,
  passphrase?: string
): Promise<{
  success: boolean;
  restoredConversations?: number;
  restoredMessages?: number;
  restoredContacts?: number;
  message?: string;
  error?: string;
}> {
  try {
    let backupData: any;
    if (envelope?.encrypted) {
      if (!passphrase?.trim()) {
        return { success: false, error: 'Please enter your end-to-end backup password.' };
      }
      backupData = decryptBackupEnvelope(envelope, passphrase.trim());
    } else {
      backupData = envelope?.payload || envelope;
    }

    const headers = await getAuthHeaders();
    const res = await fetch(`${getApiBaseUrl()}/auth/backup/restore`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ backup_data: backupData }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, error: data.detail || 'Could not restore chat backup.' };
    }

    return {
      success: true,
      restoredConversations: data.restored_conversations ?? 0,
      restoredMessages: data.restored_messages ?? 0,
      restoredContacts: data.restored_contacts ?? 0,
      message: data.message,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Failed to restore backup.',
    };
  }
}
