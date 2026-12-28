import { normalizeServerMediaUrl } from '@/context/chat-context';
import { StoryComment } from '../StoryCommentsModal';
import { StoryLiker } from '../StoryLikesModal';
import { StoryViewer } from '../StoryViewersModal';

export { StoryComment, StoryViewer };

export interface StatusStory {
  id: string;
  userId: string;
  userName: string;
  userAvatar: string;
  timeAgo: string;
  timestamp: string;
  imageUrl?: string;
  videoUrl?: string;
  audioUrl?: string;
  audioTitle?: string;
  audioDuration?: string;
  audioStartTime?: number;
  audioClipDuration?: number;
  text?: string;
  bgColor?: string;
  fontFamily?: string;
  mediaType?: 'text' | 'image' | 'video' | 'audio' | 'music_link';
  tags?: string[];
  stickers?: Array<{
    id: string;
    type: 'poll' | 'location' | 'mention' | 'question';
    question?: string;
    options?: Array<{ text: string; votes: string[] }>;
    location?: string;
    handle?: string;
    text?: string;
  }>;
  reactions?: Record<string, number>;
  recommendationReason?: string;
  recommendationScore?: number;
  viewed: boolean;
  likesCount: number;
  isLiked?: boolean;
  comments: StoryComment[];
  likers?: StoryLiker[];
  viewsCount?: number;
  viewers?: StoryViewer[];
  allowComments?: boolean;
}

export interface StoryViewerModalProps {
  visible: boolean;
  initialIndex: number;
  stories: StatusStory[];
  onClose: () => void;
  onUpdateStories: (updated: StatusStory[]) => void;
}

export interface StoryUserSettings {
  readReceipts?: boolean;
  allowComments?: boolean;
  allowReplies?: 'Everyone' | 'My Contacts' | 'Nobody';
  allowQuickReactions?: boolean;
  allowForwarding?: boolean;
}

export function getStoryMediaFlags(story?: StatusStory) {
  const safeImageUrl = normalizeServerMediaUrl(story?.imageUrl);
  const safeVideoUrl = normalizeServerMediaUrl(story?.videoUrl);
  const safeAudioUrl = normalizeServerMediaUrl(story?.audioUrl);

  const isVideo = Boolean(
    story && (
      story.mediaType === 'video' ||
      Boolean(safeVideoUrl) ||
      (Boolean(story.imageUrl) && /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(story.imageUrl!))
    )
  );

  const isMusicLink = story?.mediaType === 'music_link';

  const isAudio = Boolean(
    story && (
      !isMusicLink && (
        story.mediaType === 'audio' ||
        Boolean(safeAudioUrl) ||
        (Boolean(story.imageUrl) && /\.(mp3|m4a|wav|aac|ogg)(\?.*)?$/i.test(story.imageUrl!))
      )
    )
  );

  const isImage = !isVideo && !isAudio && Boolean(safeImageUrl);
  const rawMediaUri = story?.videoUrl || (isMusicLink ? undefined : story?.audioUrl) || story?.imageUrl;
  const mediaUri = safeVideoUrl || safeAudioUrl || safeImageUrl;
  const isVisual = Boolean(
    story && (
      story.mediaType === 'image' ||
      story.mediaType === 'video' ||
      story.videoUrl ||
      (!isAudio && story.imageUrl)
    )
  );

  return {
    safeImageUrl,
    safeVideoUrl,
    safeAudioUrl,
    isVideo,
    isMusicLink,
    isAudio,
    isImage,
    isVisual,
    rawMediaUri,
    mediaUri,
  };
}
