import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';

export type IoniconName = ComponentProps<typeof Ionicons>['name'];

export interface SocialPlatformMeta {
  id: string;
  label: string;
  icon: IoniconName;
  color: string;
  placeholder: string;
}

export const SOCIAL_PLATFORMS: SocialPlatformMeta[] = [
  { id: 'instagram', label: 'Instagram', icon: 'logo-instagram', color: '#E1306C', placeholder: 'https://instagram.com/username' },
  { id: 'x', label: 'X / Twitter', icon: 'logo-twitter', color: '#1DA1F2', placeholder: 'https://x.com/username' },
  { id: 'tiktok', label: 'TikTok', icon: 'logo-tiktok', color: '#111827', placeholder: 'https://tiktok.com/@username' },
  { id: 'snapchat', label: 'Snapchat', icon: 'logo-snapchat', color: '#EAB308', placeholder: 'https://snapchat.com/add/username' },
  { id: 'linkedin', label: 'LinkedIn', icon: 'logo-linkedin', color: '#0A66C2', placeholder: 'https://linkedin.com/in/username' },
  { id: 'github', label: 'GitHub', icon: 'logo-github', color: '#24292F', placeholder: 'https://github.com/username' },
  { id: 'youtube', label: 'YouTube', icon: 'logo-youtube', color: '#FF0000', placeholder: 'https://youtube.com/@channel' },
  { id: 'facebook', label: 'Facebook', icon: 'logo-facebook', color: '#1877F2', placeholder: 'https://facebook.com/username' },
  { id: 'whatsapp', label: 'WhatsApp', icon: 'logo-whatsapp', color: '#25D366', placeholder: 'https://wa.me/233599215326' },
  { id: 'telegram', label: 'Telegram', icon: 'paper-plane', color: '#229ED9', placeholder: 'https://t.me/username' },
  { id: 'discord', label: 'Discord', icon: 'logo-discord', color: '#5865F2', placeholder: 'https://discord.gg/invite' },
  { id: 'threads', label: 'Threads', icon: 'at', color: '#111827', placeholder: 'https://threads.net/@username' },
  { id: 'spotify', label: 'Spotify', icon: 'musical-notes', color: '#1DB954', placeholder: 'https://open.spotify.com/user/...' },
  { id: 'website', label: 'Website', icon: 'globe-outline', color: '#6366F1', placeholder: 'https://yourwebsite.com' },
];

const PLATFORM_MAP = new Map(SOCIAL_PLATFORMS.map((p) => [p.id, p]));

export function normalizeSocialUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function detectSocialPlatform(rawUrl: string): string {
  const lower = rawUrl.trim().toLowerCase();
  if (!lower) return 'website';
  if (lower.includes('instagram.com') || lower.includes('instagr.am')) return 'instagram';
  if (lower.includes('x.com') || lower.includes('twitter.com')) return 'x';
  if (lower.includes('tiktok.com')) return 'tiktok';
  if (lower.includes('snapchat.com')) return 'snapchat';
  if (lower.includes('linkedin.com')) return 'linkedin';
  if (lower.includes('github.com')) return 'github';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
  if (lower.includes('facebook.com') || lower.includes('fb.com')) return 'facebook';
  if (lower.includes('whatsapp.com') || lower.includes('wa.me')) return 'whatsapp';
  if (lower.includes('t.me') || lower.includes('telegram.me') || lower.includes('telegram.org')) return 'telegram';
  if (lower.includes('discord.gg') || lower.includes('discord.com')) return 'discord';
  if (lower.includes('threads.net')) return 'threads';
  if (lower.includes('spotify.com')) return 'spotify';
  return 'website';
}

export function getSocialPlatformMeta(platformId?: string, url?: string): SocialPlatformMeta {
  const resolved = (platformId && PLATFORM_MAP.has(platformId.toLowerCase()))
    ? platformId.toLowerCase()
    : detectSocialPlatform(url || '');
  return PLATFORM_MAP.get(resolved) || SOCIAL_PLATFORMS[SOCIAL_PLATFORMS.length - 1];
}

export function formatSocialDisplayHost(url: string): string {
  try {
    const parsed = new URL(normalizeSocialUrl(url));
    const path = parsed.pathname.replace(/\/$/, '');
    return `${parsed.hostname.replace(/^www\./, '')}${path}`;
  } catch {
    return url;
  }
}
