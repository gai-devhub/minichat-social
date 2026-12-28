import * as Haptics from 'expo-haptics';
import { Alert, Platform } from 'react-native';
import { type StorySticker } from '@/services/storyService';
import { uploadMediaFile } from '@/services/uploadService';
import { StatusStory } from '../StoryViewerModal';
import {
  MediaItem,
  persistStatusStory,
  SavedStatusSettings,
  SelectedMusicLink,
  StatusCreatorMode,
} from './storyCreatorConstants';

export interface PublishStoryParams {
  statusType: StatusCreatorMode;
  userAvatar: string;
  selectedBgColor: string;
  selectedFont: string;
  savedSettings: SavedStatusSettings;
  selectedTopics: string[];
  activeStickers: StorySticker[];
  newStatusText: string;
  selectedMediaItems: MediaItem[];
  mediaCaptions: { [index: number]: string };
  selectedMusicLink: SelectedMusicLink | null;
  selectedAudioUri: string | null;
  selectedAudioTitle: string;
  selectedAudioMimeType?: string;
  audioClipDuration: 30 | 60;
  audioStartSeconds: number;
  audioCaption: string;
}

export interface PublishStoryResult {
  published: boolean;
  stories?: StatusStory[];
  skipReset?: boolean;
}

export async function publishStatusStories(params: PublishStoryParams): Promise<PublishStoryResult> {
  const {
    statusType,
    userAvatar,
    selectedBgColor,
    selectedFont,
    savedSettings,
    selectedTopics,
    activeStickers,
    newStatusText,
    selectedMediaItems,
    mediaCaptions,
    selectedMusicLink,
    selectedAudioUri,
    selectedAudioTitle,
    selectedAudioMimeType,
    audioClipDuration,
    audioStartSeconds,
    audioCaption,
  } = params;

  if (statusType === 'text') {
    if (!newStatusText.trim()) return { published: false };
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const newStory: StatusStory = {
      id: `my-status-${Date.now()}`,
      userId: 'you',
      userName: 'You',
      userAvatar,
      timeAgo: 'Just now',
      timestamp: 'Today, Just now',
      bgColor: selectedBgColor,
      fontFamily: selectedFont,
      text: newStatusText.trim(),
      viewed: false,
      likesCount: 0,
      isLiked: false,
      comments: [],
      viewsCount: 0,
      viewers: [],
      allowComments: savedSettings.allowComments !== false,
      tags: selectedTopics,
      stickers: activeStickers,
    };

    try {
      const savedStory = await persistStatusStory({
        text: newStatusText.trim(),
        bg_color: selectedBgColor,
        font_family: selectedFont,
        media_type: 'text',
        duration_hours: savedSettings.duration || 24,
        tags: selectedTopics,
        stickers: activeStickers,
      });
      newStory.id = savedStory.id;
    } catch (err) {
      Alert.alert('Status not posted', err instanceof Error ? err.message : 'Please try again.');
      return { published: false };
    }

    return { published: true, stories: [newStory] };
  }

  if (statusType === 'audio') {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    if (selectedMusicLink) {
      const newStory: StatusStory = {
        id: `my-status-${Date.now()}`,
        userId: 'you',
        userName: 'You',
        userAvatar,
        timeAgo: 'Just now',
        timestamp: 'Today, Just now',
        mediaType: 'music_link',
        audioUrl: selectedMusicLink.url,
        audioTitle: selectedMusicLink.title,
        audioDuration: selectedMusicLink.provider,
        bgColor: selectedBgColor,
        fontFamily: selectedFont,
        text: audioCaption.trim() || undefined,
        viewed: false,
        likesCount: 0,
        isLiked: false,
        comments: [],
        viewsCount: 0,
        viewers: [],
        allowComments: savedSettings.allowComments !== false,
        tags: selectedTopics,
        stickers: activeStickers,
      };

      try {
        const savedStory = await persistStatusStory({
          text: audioCaption.trim() || undefined,
          audio_url: selectedMusicLink.url,
          audio_title: selectedMusicLink.title,
          audio_duration: selectedMusicLink.provider,
          bg_color: selectedBgColor,
          font_family: selectedFont,
          media_type: 'music_link',
          duration_hours: savedSettings.duration || 24,
          tags: selectedTopics,
          stickers: activeStickers,
        });
        newStory.id = savedStory.id;
      } catch (err) {
        Alert.alert('Song link not posted', err instanceof Error ? err.message : 'Please try again.');
        return { published: false };
      }

      return { published: true, stories: [newStory], skipReset: true };
    }

    if (!selectedAudioUri) return { published: false };

    let uploadedAudioUrl: string;
    try {
      const recordedExtension = selectedAudioMimeType?.includes('webm')
        ? 'webm'
        : selectedAudioMimeType?.includes('mp4')
          ? 'm4a'
          : 'mp3';
      uploadedAudioUrl = await uploadMediaFile(selectedAudioUri, {
        folder: 'stories',
        filename:
          Platform.OS === 'web' && selectedAudioTitle === 'Voice Recording'
            ? `voice-recording.${recordedExtension}`
            : undefined,
        mimeType:
          selectedAudioMimeType ||
          (/\.m4a(?:\?|$)/i.test(selectedAudioUri)
            ? 'audio/mp4'
            : /\.wav(?:\?|$)/i.test(selectedAudioUri)
              ? 'audio/wav'
              : /\.ogg(?:\?|$)/i.test(selectedAudioUri)
                ? 'audio/ogg'
                : /\.aac(?:\?|$)/i.test(selectedAudioUri)
                  ? 'audio/aac'
                  : /\.webm(?:\?|$)/i.test(selectedAudioUri)
                    ? 'audio/webm'
                    : 'audio/mpeg'),
      });
    } catch {
      Alert.alert('Could not upload audio', 'Please try again when the server is available.');
      return { published: false };
    }

    const newStory: StatusStory = {
      id: `my-status-${Date.now()}`,
      userId: 'you',
      userName: 'You',
      userAvatar,
      timeAgo: 'Just now',
      timestamp: 'Today, Just now',
      mediaType: 'audio',
      audioUrl: uploadedAudioUrl,
      audioTitle: selectedAudioTitle || 'Voice Status',
      audioDuration: audioClipDuration === 60 ? '1:00' : '0:30',
      audioStartTime: audioStartSeconds,
      audioClipDuration,
      bgColor: selectedBgColor,
      fontFamily: selectedFont,
      text: audioCaption.trim() || undefined,
      viewed: false,
      likesCount: 0,
      isLiked: false,
      comments: [],
      viewsCount: 0,
      viewers: [],
      allowComments: savedSettings.allowComments !== false,
      tags: selectedTopics,
      stickers: activeStickers,
    };

    try {
      const savedStory = await persistStatusStory({
        text: audioCaption.trim() || undefined,
        audio_url: uploadedAudioUrl,
        audio_title: selectedAudioTitle || 'Voice Status',
        audio_duration: audioClipDuration === 60 ? '1:00' : '0:30',
        bg_color: selectedBgColor,
        font_family: selectedFont,
        media_type: 'audio',
        duration_hours: savedSettings.duration || 24,
        tags: selectedTopics,
        stickers: activeStickers,
      });
      newStory.id = savedStory.id;
    } catch (err) {
      Alert.alert('Status not posted', err instanceof Error ? err.message : 'Please try again.');
      return { published: false };
    }

    return { published: true, stories: [newStory] };
  }

  // Media (photo / video)
  if (selectedMediaItems.length === 0) return { published: false };
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

  const createdStories: StatusStory[] = [];
  for (let idx = 0; idx < selectedMediaItems.length; idx++) {
    const item = selectedMediaItems[idx];

    if (savedSettings.autoSaveToGallery && Platform.OS !== 'web') {
      try {
        const MediaLib = require('expo-media-library');
        if (MediaLib?.requestPermissionsAsync && MediaLib?.saveToLibraryAsync) {
          const { status } = await MediaLib.requestPermissionsAsync();
          if (status === 'granted') {
            await MediaLib.saveToLibraryAsync(item.uri);
          }
        }
      } catch {
        // Native media library module unavailable in current environment
      }
    }

    let uploadedUrl: string;
    try {
      uploadedUrl = await uploadMediaFile(item.uri, {
        folder: 'stories',
        filename: item.fileName,
        mimeType: item.mimeType || (item.type === 'video' ? 'video/mp4' : undefined),
      });
    } catch {
      Alert.alert('Could not upload status media', 'Please try again when the server is available.');
      return { published: false };
    }

    const newStory: StatusStory = {
      id: `my-status-${Date.now()}-${idx}`,
      userId: 'you',
      userName: 'You',
      userAvatar,
      timeAgo: 'Just now',
      timestamp: 'Today, Just now',
      mediaType: item.type,
      imageUrl: item.type === 'image' ? uploadedUrl : undefined,
      videoUrl: item.type === 'video' ? uploadedUrl : undefined,
      bgColor: selectedBgColor,
      fontFamily: selectedFont,
      text: mediaCaptions[idx]?.trim() || undefined,
      viewed: false,
      likesCount: 0,
      isLiked: false,
      comments: [],
      viewsCount: 0,
      viewers: [],
      allowComments: savedSettings.allowComments !== false,
      tags: selectedTopics,
      stickers: activeStickers,
    };

    try {
      const savedStory = await persistStatusStory({
        text: mediaCaptions[idx]?.trim() || undefined,
        image_url: item.type === 'image' ? uploadedUrl : undefined,
        video_url: item.type === 'video' ? uploadedUrl : undefined,
        bg_color: selectedBgColor,
        font_family: selectedFont,
        media_type: item.type,
        duration_hours: savedSettings.duration || 24,
        tags: selectedTopics,
        stickers: activeStickers,
      });
      newStory.id = savedStory.id;
    } catch (err) {
      Alert.alert('Status not posted', err instanceof Error ? err.message : 'Please try again.');
      return { published: false };
    }

    createdStories.push(newStory);
  }

  return { published: true, stories: createdStories };
}
