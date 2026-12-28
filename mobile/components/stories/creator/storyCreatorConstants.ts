import AsyncStorage from '@react-native-async-storage/async-storage';
import { FONTS_LIST } from '@/hooks/useFonts';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import { StatusStory } from '../StoryViewerModal';

// 5 primary background colors
export const PRIMARY_STATUS_COLORS = [
  { name: 'Sea Blue', hex: '#0E7490' },
  { name: 'Sky Blue', hex: '#38BDF8' },
  { name: 'Gray', hex: '#4B5563' },
  { name: 'Black', hex: '#111827' },
  { name: 'Light Green', hex: '#22C55E' },
];

// Extended color picker palette
export const EXTENDED_COLOR_PALETTE = [
  '#0E7490', '#38BDF8', '#4B5563', '#111827', '#22C55E', '#E11D48', '#FF6B55', '#F59E0B',
  '#10B981', '#06B6D4', '#6366F1', '#8B5CF6', '#D946EF', '#EC4899', '#334155', '#1E3A8A',
];

export const DEFAULT_STATUS_FONT =
  FONTS_LIST.find((f) => f.id === 'inter')?.fontFamilyBold || 'Inter_600SemiBold';

export type StatusCreatorMode = 'text' | 'media' | 'audio';

export interface MusicCatalogTrack {
  trackId: number;
  trackName: string;
  artistName: string;
  collectionName?: string;
  artworkUrl100?: string;
  trackViewUrl: string;
}

export interface SelectedMusicLink {
  title: string;
  subtitle: string;
  provider: 'Apple Music' | 'Spotify';
  url: string;
  artworkUrl?: string;
}

export interface MediaItem {
  uri: string;
  type: 'image' | 'video';
  fileName?: string;
  mimeType?: string;
}

export interface DeviceStatusMedia extends MediaItem {
  id: string;
}

export interface SavedStatusSettings {
  duration?: number;
  mediaQuality?: 'HD Quality' | 'Standard' | 'Data Saver';
  autoSaveToGallery?: boolean;
  audience?: string;
  allowComments?: boolean;
}

export interface CreateStatusModalProps {
  visible: boolean;
  onClose: () => void;
  onCreateStatus: (newStories: StatusStory[]) => void;
  initialMode?: StatusCreatorMode;
}

export function formatSeconds(sec: number): string {
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export async function persistStatusStory(payload: Record<string, unknown>): Promise<{ id: string }> {
  const token = await AsyncStorage.getItem('@minichat_access_token');
  if (!token) throw new Error('Please sign in before posting a status.');
  const response = await fetch(`${getApiBaseUrl()}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const body = await response.text();
  if (!response.ok) {
    let detail = body;
    try {
      detail = JSON.parse(body).detail || body;
    } catch {}
    throw new Error(`Status could not be saved (${response.status}): ${detail || 'Please try again.'}`);
  }
  const saved = body ? JSON.parse(body) : null;
  if (!saved?.id) throw new Error('The server did not return the saved status ID.');
  return saved as { id: string };
}

