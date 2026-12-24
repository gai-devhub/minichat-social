import { Share } from 'react-native';

export interface MobileShareProfileInput {
  username?: string | null;
  fullName?: string | null;
  role?: string | null;
  department?: string | null;
  organization?: string | null;
  aboutMe?: string | null;
}

const WEB_PUBLIC_ORIGIN = process.env.EXPO_PUBLIC_WEB_URL || 'http://localhost:5173';

export function buildPublicProfileUrl(username: string): string {
  const handle = username.trim().replace(/^@/, '');
  return `${WEB_PUBLIC_ORIGIN}/#/u/${encodeURIComponent(handle)}`;
}

/**
 * Opens the native OS share sheet with a public MiniChat profile card and URL.
 */
export async function shareProfileCard(profile: MobileShareProfileInput): Promise<void> {
  const handle = (profile.username || '').trim().replace(/^@/, '');
  if (!handle) return;

  const displayName = profile.fullName?.trim() || handle;
  const headline = [profile.role, profile.department, profile.organization].filter(Boolean).join(' · ');
  const url = buildPublicProfileUrl(handle);

  const message = [
    `${displayName} (@${handle})`,
    headline || null,
    profile.aboutMe?.trim() || null,
    `View profile card: ${url}`,
  ]
    .filter(Boolean)
    .join('\n');

  await Share.share({
    title: `${displayName} · MiniChat Profile`,
    message,
    url,
  });
}
