import type { StatusStory } from '../../../lib/types';

export interface StoryUserGroup {
  userId: string;
  userName: string;
  userAvatar?: string | null;
  stories: StatusStory[];
  hasUnviewed: boolean;
}

export type StoryDrawerMode = 'viewers' | 'likes' | 'comments' | null;

export const STORY_DURATION_MS = 6000;
export const QUICK_EMOJIS = ['😀', '😂', '❤️', '🔥', '👏', '🙌', '😍', '🎉', '✨', '👍'];
