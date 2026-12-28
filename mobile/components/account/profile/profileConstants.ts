import type { EducationEntry, SocialLinkEntry } from '@/context/auth-context';

export const AVAILABILITY_OPTIONS = [
  { value: 'Show Active', label: 'Show Active', desc: 'Let others see when you are online', color: '#22C55E' },
  { value: 'Do Not Disturb', label: 'Do Not Disturb', desc: 'Mute notifications while focusing', color: '#EF4444' },
  { value: 'Away', label: 'Away', desc: 'Temporarily away from chat', color: '#F59E0B' },
  { value: 'Busy', label: 'Busy', desc: 'Occupied, may reply slowly', color: '#F97316' },
  { value: 'Appear Offline', label: 'Appear Offline', desc: 'Hide your active status', color: '#94A3B8' },
] as const;

export const SUGGESTED_INTERESTS = [
  'Music',
  'Technology',
  'Travel',
  'Sports',
  'Gaming',
  'Art & Design',
  'Food',
  'Movies',
  'Fitness',
  'Photography',
  'Books',
  'Startups',
];

export const PHONE_CHECK_KEY = '@minichat_phone_check_ts';
export const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function getAvailabilityMeta(raw?: string | null) {
  const normalized = !raw || raw === 'Available' ? 'Show Active' : raw;
  return (
    AVAILABILITY_OPTIONS.find((opt) => opt.value.toLowerCase() === normalized.toLowerCase()) ?? {
      value: normalized,
      label: normalized,
      desc: 'Custom availability status',
      color: '#22C55E',
    }
  );
}

export interface ProfileState {
  name: string;
  handle: string;
  avatarUrl: string;
  coverUrl: string;
  bio: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  availabilityStatus: string;
  interests: string[];
  education: EducationEntry[];
  socialLinks: SocialLinkEntry[];
}
