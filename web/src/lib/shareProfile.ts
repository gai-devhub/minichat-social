export interface ShareableProfile {
  username: string;
  full_name?: string | null;
  role?: string | null;
  department?: string | null;
  organization?: string | null;
  bio?: string | null;
}

export function buildPublicProfileUrl(username: string): string {
  const handle = username.trim().replace(/^@/, '');
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  return `${origin}/#/u/${encodeURIComponent(handle)}`;
}

export function buildProfileCardText(profile: ShareableProfile): string {
  const name = profile.full_name?.trim() || profile.username;
  const handle = `@${profile.username.trim().replace(/^@/, '')}`;
  const headline = [profile.role, profile.department, profile.organization].filter(Boolean).join(' · ');
  const url = buildPublicProfileUrl(profile.username);

  return [
    `${name} (${handle})`,
    headline || null,
    profile.bio?.trim() || null,
    `View profile card: ${url}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Opens the native OS/browser share sheet when available, otherwise copies the public profile card.
 */
export async function shareProfileCard(profile: ShareableProfile): Promise<'shared' | 'copied'> {
  const url = buildPublicProfileUrl(profile.username);
  const title = `${profile.full_name || profile.username} · MiniChat Profile`;
  const text = buildProfileCardText(profile);

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    await navigator.share({ title, text, url });
    return 'shared';
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return 'copied';
  }

  throw new Error('Sharing is not supported in this browser');
}
