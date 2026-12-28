export const STATUS_QUICK_EMOJIS = ['😀', '😂', '❤️', '🔥', '👏', '🙌', '😍', '🎉', '✨', '👍'];

export const STATUS_COLORS = [
  '#0E7490', '#38BDF8', '#4B5563', '#111827',
  '#22C55E', '#E11D48', '#FF6B55', '#F59E0B',
  '#10B981', '#06B6D4', '#6366F1', '#8B5CF6',
  '#D946EF', '#EC4899', '#334155', '#1E3A8A',
];

export interface StatusMediaItem {
  id: string;
  file: File;
  previewUrl: string;
  kind: 'image' | 'video';
  caption: string;
}
