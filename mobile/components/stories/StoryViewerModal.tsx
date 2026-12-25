import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { AppVideo as Video, ResizeMode } from '@/components/common/AppVideo';
import { Audio } from '@/components/common/AppAudio';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, Dimensions, FlatList, Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/context/auth-context';
import { normalizeServerMediaUrl, ReplyTarget, useChat } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import { EmojiKeyboardDrawer, KeyboardGlyphIcon } from '@/components/EmojiKeyboardDrawer';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { UserAvatar } from '@/components/UserAvatar';
import { StoryCommentsModal, StoryComment } from './StoryCommentsModal';
import { StoryLikesModal, StoryLiker } from './StoryLikesModal';
import { StoryViewersModal, StoryViewer } from './StoryViewersModal';
import {
  DoubleTapHeartBurst,
  SaveToHighlightModal,
} from './StoryInteractiveOverlay';
import { trackStoryEngagement } from '@/services/storyService';
import { usePreventScreenCapture } from '@/utils/screenProtection';
import { uploadMediaFile } from '@/services/uploadService';
import { saveMediaToPhotosIfEnabled } from '@/services/saveMediaToPhotos';
import { applyMediaRetentionPeriod } from '@/services/downloadServices';
import { fetchMediaBehaviorSettings } from '@/services/dataSettingsService';
import { getCachedVideoUri, isImagePreloaded, markImageLoaded, preloadStoryMedia } from '@/services/mediaPreload';

export { StoryComment, StoryViewer };

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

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

interface CircularSegmentedProgressProps {
  total: number;
  activeIndex: number;
  progress: number;
  size?: number;
}

// Circular Segmented Progress Indicator loading clockwise from North (12 o'clock)
function CircularSegmentedProgress({
  total,
  activeIndex,
  progress,
  size = 28,
}: CircularSegmentedProgressProps) {
  const strokeWidth = 2.2;
  const radius = (size - strokeWidth * 2) / 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;

  if (total <= 1) {
    const strokeDashoffset = circumference * (1 - progress);
    return (
      <View style={[styles.circularProgressWrap, { width: size, height: size }]}>
        <Svg width={size} height={size}>
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke="rgba(255,255,255,0.25)"
            strokeWidth={strokeWidth}
            fill="transparent"
          />
            <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke="#FFF"
            strokeWidth={strokeWidth}
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="transparent"
            transform={`rotate(-90 ${center} ${center})`}
          />
        </Svg>
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <View style={styles.circleCenterTextWrap}>
            <Text style={styles.circleCenterText}>1</Text>
          </View>
        </View>
      </View>
    );
  }

  // Multi-segment circular progress
  const gapAngle = (Math.PI * 2 * 0.045); // subtle spacing between dashes
  const segAngle = (Math.PI * 2 - gapAngle * total) / total;

  return (
    <View style={[styles.circularProgressWrap, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        {Array.from({ length: total }).map((_, idx) => {
          // North is -PI / 2 (12 o'clock)
          const startAngle = -Math.PI / 2 + idx * (segAngle + gapAngle);
          const endAngle = startAngle + segAngle;

          const startX = center + radius * Math.cos(startAngle);
          const startY = center + radius * Math.sin(startAngle);
          const endX = center + radius * Math.cos(endAngle);
          const endY = center + radius * Math.sin(endAngle);
          const largeArcFlag = segAngle > Math.PI ? 1 : 0;
          const pathData = `M ${startX} ${startY} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${endX} ${endY}`;

          let fillFraction = 0;
          if (idx < activeIndex) fillFraction = 1;
          else if (idx === activeIndex) fillFraction = progress;

          const arcLength = radius * segAngle;
          const dashOffset = arcLength * (1 - fillFraction);

          return (
            <G key={idx}>
              {/* Background segment track */}
              <Path
                d={pathData}
                stroke="rgba(255,255,255,0.25)"
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                fill="transparent"
              />
              {/* Active fill segment */}
              {fillFraction > 0 && (
                <Path
                  d={pathData}
                  stroke="#FFF"
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${arcLength} ${arcLength}`}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="round"
                  fill="transparent"
                />
              )}
            </G>
          );
        })}
      </Svg>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={styles.circleCenterTextWrap}>
          <Text style={styles.circleCenterText}>
            {activeIndex + 1}/{total}
          </Text>
        </View>
      </View>
    </View>
  );
}

export interface StoryViewerModalProps {
  visible: boolean;
  initialIndex: number;
  stories: StatusStory[];
  onClose: () => void;
  onUpdateStories: (updated: StatusStory[]) => void;
}

function CancelledCommentIcon({ size = 24, color }: { size?: number; color: string }) {
  return (
    <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
      <Ionicons name="chatbubble-outline" size={size} color={color} style={{ opacity: 0.55 }} />
      <View
        style={{
          position: 'absolute',
          width: size + 3,
          height: 2,
          backgroundColor: '#FF6B55',
          borderRadius: 1,
          transform: [{ rotate: '-45deg' }],
        }}
      />
    </View>
  );
}

export function StoryViewerModal({
  visible,
  initialIndex,
  stories,
  onClose,
  onUpdateStories,
}: StoryViewerModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { conversations, sendMessage, refreshChatsFromDatabase, registerStatusListener, sendWebSocketMessage } = useChat();

  const [activeStoryIndex, setActiveStoryIndex] = useState(initialIndex);
  const [storyProgress, setStoryProgress] = useState(0);
  const [commentsSheetVisible, setCommentsSheetVisible] = useState(false);
  const [likesSheetVisible, setLikesSheetVisible] = useState(false);
  const [isRefreshingLikers, setIsRefreshingLikers] = useState(false);
  const [viewersSheetVisible, setViewersSheetVisible] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [isReplying, setIsReplying] = useState(false);
  const [replyEmojiVisible, setReplyEmojiVisible] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(true);
  const [isStoryMediaLoading, setIsStoryMediaLoading] = useState(false);
  const [storyMediaLoadError, setStoryMediaLoadError] = useState(false);
  const [videoBackdropThumb, setVideoBackdropThumb] = useState<any>(null);
  const storyVideoRef = useRef<any>(null);
  const generatedVideoThumbUriRef = useRef<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2200);
  };
  const [userSettings, setUserSettings] = useState<{
    readReceipts?: boolean;
    allowComments?: boolean;
    allowReplies?: 'Everyone' | 'My Contacts' | 'Nobody';
    allowQuickReactions?: boolean;
    allowForwarding?: boolean;
  }>({});
  const audioSoundRef = useRef<any>(null);
  const videoWebRef = useRef<any>(null);
  const audioWebRef = useRef<any>(null);
  const replyInputRef = useRef<TextInput>(null);
  const migratingStoryIds = useRef<Set<string>>(new Set());
  const interactionRefreshes = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!visible || !stories.length) return;
    const neighbors = [
      stories[activeStoryIndex + 1],
      stories[activeStoryIndex + 2],
      stories[activeStoryIndex - 1],
    ].filter(Boolean);
    if (neighbors.length > 0) {
      preloadStoryMedia(neighbors, 8);
    }
  }, [visible, activeStoryIndex, stories]);

  useEffect(() => {
    if (!visible) return;
    void fetchMediaBehaviorSettings()
      .then((settings) => applyMediaRetentionPeriod(settings.keep_media_period))
      .catch((error) => console.warn('Could not apply media retention policy:', error));
  }, [visible]);

  // Sync index and load status settings when opening
  useEffect(() => {
    if (visible) {
      setActiveStoryIndex(initialIndex);
      setStoryProgress(0);
      setCommentsSheetVisible(false);
      setLikesSheetVisible(false);
      setViewersSheetVisible(false);
      setReplyText('');
      setIsReplying(false);
      setReplyEmojiVisible(false);

      AsyncStorage.getItem('mini_chat_status_settings_v1')
        .then((raw) => {
          if (raw) {
            setUserSettings(JSON.parse(raw));
          }
        })
        .catch(() => {});
    }
  }, [visible, initialIndex]);

  // Reset emoji drawers when switching stories
  useEffect(() => {
    setReplyEmojiVisible(false);
  }, [activeStoryIndex]);

  const currentStory = stories[activeStoryIndex] || stories[0];
  usePreventScreenCapture(visible, { warnOnScreenshot: true, tag: 'story-streak-viewer' });
  const [heartBurstKey, setHeartBurstKey] = useState(0);
  const [highlightModalVisible, setHighlightModalVisible] = useState(false);
  const lastDoubleTapRef = useRef<number>(0);
  const storyViewStartedAtRef = useRef<number>(Date.now());
  const trackedStoryIdRef = useRef<string | null>(null);

  // Track real watch duration for the backend recommendation algorithm
  useEffect(() => {
    if (!visible || !currentStory?.id) return;
    const prevId = trackedStoryIdRef.current;
    const now = Date.now();
    if (prevId && prevId !== currentStory.id) {
      const watchMs = now - storyViewStartedAtRef.current;
      const evt = watchMs < 1300 ? 'skip' : watchMs >= 6500 ? 'watch_complete' : 'view';
      void trackStoryEngagement(prevId, evt, watchMs);
    }
    trackedStoryIdRef.current = currentStory.id;
    storyViewStartedAtRef.current = now;
  }, [visible, currentStory?.id]);

  useEffect(() => {
    if (!visible && trackedStoryIdRef.current) {
      const watchMs = Date.now() - storyViewStartedAtRef.current;
      const evt = watchMs < 1300 ? 'skip' : watchMs >= 6500 ? 'watch_complete' : 'view';
      void trackStoryEngagement(trackedStoryIdRef.current, evt, watchMs);
      trackedStoryIdRef.current = null;
    }
  }, [visible]);

  const handleCardDoubleTapCheck = () => {
    const now = Date.now();
    if (now - lastDoubleTapRef.current < 280) {
      lastDoubleTapRef.current = 0;
      setHeartBurstKey((k) => k + 1);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      if (currentStory && !currentStory.isLiked) {
        void handleToggleLike();
      }
      return true;
    }
    lastDoubleTapRef.current = now;
    return false;
  };
  const isMyStory = Boolean(
    currentStory && (
      currentStory.userId === 'you' ||
      currentStory.userId === user?.id ||
      currentStory.userName?.toLowerCase() === 'you' ||
      (user?.fullName && currentStory.userName?.toLowerCase() === user.fullName.toLowerCase())
    )
  );

  const isVideoStory = Boolean(
    currentStory && (
      currentStory.mediaType === 'video' ||
      Boolean(currentStory.videoUrl) ||
      (Boolean(currentStory.imageUrl) && /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(currentStory.imageUrl!))
    )
  );

  const isMusicLinkStory = currentStory?.mediaType === 'music_link';

  const isAudioStory = Boolean(
    currentStory && (
      !isMusicLinkStory && (
        currentStory.mediaType === 'audio' ||
        Boolean(currentStory.audioUrl) ||
        (Boolean(currentStory.imageUrl) && /\.(mp3|m4a|wav|aac|ogg)(\?.*)?$/i.test(currentStory.imageUrl!))
      )
    )
  );

  const currentMediaUri = currentStory?.videoUrl || (isMusicLinkStory ? undefined : currentStory?.audioUrl) || currentStory?.imageUrl;
  const isVisualStory = Boolean(
    currentStory && (
      currentStory.mediaType === 'image' ||
      currentStory.mediaType === 'video' ||
      currentStory.videoUrl ||
      (!isAudioStory && currentStory.imageUrl)
    )
  );

  useEffect(() => {
    const alreadyCached = isVideoStory
      ? Boolean(getCachedVideoUri(currentMediaUri))
      : isImagePreloaded(currentMediaUri);
    setStoryMediaLoadError(Boolean(isVisualStory && !currentMediaUri));
    setIsStoryMediaLoading(Boolean(isVisualStory && currentMediaUri && !alreadyCached));
  }, [currentStory?.id, currentStory?.mediaType, currentMediaUri, isVisualStory, isVideoStory]);

  // Older stories may have persisted an iOS photo-library URI (ph://) instead
  // of the hosted URL. Only the author’s device can read that URI, so migrate
  // it to S3 here and replace the URL on the shared story record.
  useEffect(() => {
    if (!visible || !currentStory || !isMyStory || !currentStory.id || !currentMediaUri) return;
    if (/^https?:\/\//i.test(currentMediaUri)) return;
    if (migratingStoryIds.current.has(currentStory.id)) return;

    migratingStoryIds.current.add(currentStory.id);
    let cancelled = false;
    (async () => {
      try {
        const mimeType = currentStory.mediaType === 'video'
          ? 'video/mp4'
          : undefined;
        const hostedUrl = await uploadMediaFile(currentMediaUri, { folder: 'stories', mimeType });
        const token = await AsyncStorage.getItem('@minichat_access_token');
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;

        const mediaType = currentStory.mediaType || (currentStory.videoUrl ? 'video' : currentStory.audioUrl ? 'audio' : 'image');
        const body = {
          image_url: mediaType === 'image' ? hostedUrl : null,
          video_url: mediaType === 'video' ? hostedUrl : null,
          audio_url: mediaType === 'audio' ? hostedUrl : null,
          media_type: mediaType,
        };
        const response = await fetch(`${getApiBaseUrl()}/status/${currentStory.id}`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify(body),
        });
        if (!response.ok) throw new Error(`Story update failed (${response.status})`);
        onUpdateStories(stories.map((story) => story.id === currentStory.id
          ? { ...story, imageUrl: body.image_url || undefined, videoUrl: body.video_url || undefined, audioUrl: body.audio_url || undefined, mediaType: mediaType as StatusStory['mediaType'] }
          : story));
      } catch (error) {
        console.warn('Could not migrate this story media to hosted storage:', error);
        if (!cancelled) showToast('This story image is unavailable. Please repost it from this device.');
      }
    })();

    return () => { cancelled = true; };
  }, [visible, currentStory?.id, currentStory?.imageUrl, currentStory?.videoUrl, currentStory?.audioUrl, currentStory?.mediaType, currentMediaUri, isMyStory]);

  const isStoryPaused =
    !visible ||
    commentsSheetVisible ||
    likesSheetVisible ||
    viewersSheetVisible ||
    isReplying ||
    replyText.length > 0;
  const isStoryPausedRef = useRef(isStoryPaused);
  isStoryPausedRef.current = isStoryPaused;

  // Active audio/video playback handling for Web and Native
  useEffect(() => {
    if (!visible || !currentStory) {
      if (audioSoundRef.current) {
        audioSoundRef.current.unloadAsync().catch(() => { });
        audioSoundRef.current = null;
      }
      return;
    }

    if (Platform.OS === 'web') {
      if (isVideoStory && videoWebRef.current) {
        videoWebRef.current.currentTime = 0;
        videoWebRef.current.muted = isMuted;
        if (!isStoryPausedRef.current) {
          videoWebRef.current.play().catch(() => {
            // If browser blocks unmuted audio on autoplay without interaction, temporarily mute element
            if (videoWebRef.current) {
              videoWebRef.current.muted = true;
              videoWebRef.current.play().catch(() => { });
            }
          });
        }
      }

      if (isAudioStory && audioWebRef.current) {
        audioWebRef.current.currentTime = currentStory.audioStartTime || 0;
        audioWebRef.current.muted = isMuted;
        audioWebRef.current.play().catch(() => { });
      }
    } else {
      // Native (iOS/Android)
      Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        allowsRecordingIOS: false,
        staysActiveInBackground: false,
      }).catch(() => { });

      if (isAudioStory && currentMediaUri) {
        (async () => {
          try {
            if (audioSoundRef.current) {
              await audioSoundRef.current.unloadAsync();
              audioSoundRef.current = null;
            }
            const { sound } = await Audio.Sound.createAsync(
              { uri: currentMediaUri },
              { shouldPlay: false, isLooping: true, isMuted: isMuted, positionMillis: (currentStory.audioStartTime || 0) * 1000 }
            );
            await sound.playAsync();
            audioSoundRef.current = sound;
          } catch (err) {
            console.warn('Native story audio playback error:', err);
          }
        })();
      }
    }

    return () => {
      if (audioSoundRef.current) {
        audioSoundRef.current.unloadAsync().catch(() => { });
        audioSoundRef.current = null;
      }
    };
  }, [visible, activeStoryIndex, isVideoStory, isAudioStory, currentMediaUri]);

  // Pause/resume web video when story interaction pauses playback
  useEffect(() => {
    if (Platform.OS !== 'web' || !isVideoStory || !videoWebRef.current) return;
    if (isStoryPaused) {
      videoWebRef.current.pause();
    } else if (!videoWebRef.current.ended) {
      videoWebRef.current.play().catch(() => { });
    }
  }, [isStoryPaused, isVideoStory]);

  // Update mute state on refs
  useEffect(() => {
    if (Platform.OS === 'web') {
      if (videoWebRef.current) videoWebRef.current.muted = isMuted;
      if (audioWebRef.current) audioWebRef.current.muted = isMuted;
    } else if (audioSoundRef.current) {
      audioSoundRef.current.setIsMutedAsync(isMuted).catch(() => { });
    }
  }, [isMuted]);

  // Keep the duration ring still until image/video media is ready. Do not
  // consume the viewer's story time while the media itself is loading.
  // Video stories drive progress directly from actual playback position and
  // advance when the video finishes instead of using a fixed timer.
  useEffect(() => {
    if (
      isVideoStory ||
      isStoryPaused ||
      (isVisualStory && (isStoryMediaLoading || storyMediaLoadError))
    ) {
      return;
    }

    const durationSec = currentStory?.audioClipDuration ? currentStory.audioClipDuration : 8;
    const step = 0.05 / durationSec;

    const interval = setInterval(() => {
      setStoryProgress((prev) => {
        const next = prev + step;
        return next >= 1 ? 1 : next;
      });
    }, 50);

    return () => clearInterval(interval);
  }, [isVideoStory, isStoryPaused, isVisualStory, isStoryMediaLoading, storyMediaLoadError, activeStoryIndex, currentStory?.audioClipDuration]);

  // Handle auto-advancing to next story or closing when progress reaches 100%
  useEffect(() => {
    if (!visible || storyProgress < 1) return;

    if (activeStoryIndex < stories.length - 1) {
      setActiveStoryIndex((curr) => curr + 1);
      setStoryProgress(0);
    } else {
      onClose();
    }
  }, [storyProgress, visible, activeStoryIndex, stories.length, onClose]);

  // Real-time status listeners for likes, comments, viewers, and updates
  useEffect(() => {
    if (!registerStatusListener) return;

    const unsubscribe = registerStatusListener((data) => {
      if (!data || !data.type) return;

      if (data.type === 'status_like_update') {
        const { status_id, likes_count, is_liked, likers, user_id: senderUserId } = data;
        const currentUserId = user?.id || 'you';
        onUpdateStories(
          stories.map((s) => {
            if (s.id === status_id) {
              const myIsLiked = senderUserId === currentUserId ? is_liked : s.isLiked;
              return {
                ...s,
                likesCount: typeof likes_count === 'number' ? likes_count : s.likesCount,
                isLiked: myIsLiked,
                likers: Array.isArray(likers) ? likers : s.likers,
              };
            }
            return s;
          })
        );
      } else if (data.type === 'status_comment_added') {
        const { status_id, comment } = data;
        if (!comment) return;
        const currentUserId = user?.id || 'you';
        const isFromMe = comment.user_id === currentUserId || comment.author === 'You';
        const formattedComment: StoryComment = {
          id: String(comment.id || `c-${Date.now()}`),
          author: isFromMe ? 'You' : (comment.author || 'User'),
          avatar: comment.avatar || (isFromMe ? user?.avatarUrl : undefined),
          text: comment.text || '',
          time: comment.time || 'Just now',
          replyTo: comment.reply_to,
        };

        onUpdateStories(
          stories.map((s) => {
            if (s.id === status_id) {
              const existingList = s.comments || [];
              const exists = existingList.some(
                (c) =>
                  c.id === formattedComment.id ||
                  (c.id.startsWith('c-') && c.text.trim() === formattedComment.text.trim() && isFromMe)
              );
              if (exists) {
                return {
                  ...s,
                  comments: existingList.map((c) =>
                    c.id.startsWith('c-') && c.text.trim() === formattedComment.text.trim() && isFromMe
                      ? { ...c, id: formattedComment.id, time: formattedComment.time }
                      : c
                  ),
                };
              }
              return {
                ...s,
                comments: [...existingList, formattedComment],
              };
            }
            return s;
          })
        );
      } else if (data.type === 'status_view_update') {
        const { status_id, views_count, viewers, viewer_id } = data;
        const wasViewedByCurrentUser = String(viewer_id || '').toLowerCase() === String(user?.id || '').toLowerCase();
        onUpdateStories(
          stories.map((s) => {
            if (s.id === status_id) {
              return {
                ...s,
                viewed: s.viewed || wasViewedByCurrentUser,
                viewsCount: typeof views_count === 'number' ? views_count : s.viewsCount,
                viewers: Array.isArray(viewers) ? viewers : s.viewers,
              };
            }
            return s;
          })
        );
      }
    });

    return () => {
      unsubscribe();
    };
  }, [registerStatusListener, stories, user?.id, onUpdateStories]);

  // Persist the viewer's own seen state, even when they opt out of sharing
  // view receipts with the story author.
  useEffect(() => {
    if (!visible || !currentStory || !currentStory.id) return;
    let isCurrentStory = true;
    (async () => {
      try {
        const token = await AsyncStorage.getItem('@minichat_access_token');
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const response = await fetch(`${getApiBaseUrl()}/status/${currentStory.id}/view`, {
          method: 'POST',
          headers,
        });
        if (!response.ok || !isCurrentStory) return;
        const result = await response.json();
        onUpdateStories(stories.map((story) => story.id === currentStory.id
          ? {
              ...story,
              viewed: true,
              viewsCount: typeof result.views_count === 'number' ? result.views_count : story.viewsCount,
              viewers: Array.isArray(result.viewers) ? result.viewers : story.viewers,
            }
          : story));
      } catch {
        // Silently catch local/demo story IDs
      }
    })();
    return () => {
      isCurrentStory = false;
    };
  }, [visible, currentStory?.id]);

  const isCommentsDisabledForCurrentStory = isMyStory
    ? userSettings.allowComments === false
    : currentStory?.allowComments === false;

  const handleNextStory = () => {
    Haptics.selectionAsync();
    if (activeStoryIndex < stories.length - 1) {
      setActiveStoryIndex((prev) => prev + 1);
      setStoryProgress(0);
    } else {
      onClose();
    }
  };

  const handlePrevStory = () => {
    Haptics.selectionAsync();
    if (activeStoryIndex > 0) {
      setActiveStoryIndex((prev) => prev - 1);
      setStoryProgress(0);
    }
  };

  const handleToggleLike = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const storyToLike = currentStory;
    if (!storyToLike) return;

    const nextLiked = !storyToLike.isLiked;
    const nextLikesCount = nextLiked
      ? (storyToLike.likesCount || 0) + 1
      : Math.max(0, (storyToLike.likesCount || 0) - 1);
    const userAvatar = user?.avatarUrl || '';
    const userName = user?.fullName || 'You';
    const userId = String(user?.id || 'you');
    let nextLikers = Array.isArray(storyToLike.likers) ? [...storyToLike.likers] : [];
    if (nextLiked) {
      if (!nextLikers.some((liker) => String(liker.id) === userId || liker.name === userName || liker.name === 'You')) {
        nextLikers.unshift({ id: userId, name: 'You', avatar: userAvatar, time: 'Just now', reaction: '❤️' });
      }
    } else {
      nextLikers = nextLikers.filter((liker) => String(liker.id) !== userId && liker.name !== userName && liker.name !== 'You');
    }

    const optimistic = stories.map((story) => story.id === storyToLike.id
      ? { ...story, isLiked: nextLiked, likesCount: nextLikesCount, likers: nextLikers }
      : story);
    onUpdateStories(optimistic);

    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      if (!token) throw new Error('Sign in again to like this story.');
      const response = await fetch(`${getApiBaseUrl()}/status/${storyToLike.id}/like`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await response.text();
      if (!response.ok) {
        let detail = body;
        try { detail = JSON.parse(body).detail || body; } catch {}
        throw new Error(detail || `Request failed (${response.status}).`);
      }
      const result = JSON.parse(body);
      onUpdateStories(stories.map((story) => story.id === storyToLike.id
        ? {
            ...story,
            isLiked: Boolean(result.is_liked),
            likesCount: Number(result.likes_count) || 0,
            likers: Array.isArray(result.likers) ? result.likers : story.likers,
          }
        : story));
    } catch (error) {
      onUpdateStories(stories.map((story) => story.id === storyToLike.id
        ? { ...story, isLiked: storyToLike.isLiked, likesCount: storyToLike.likesCount, likers: storyToLike.likers }
        : story));
      console.warn('Failed to persist status like:', error);
      showToast(error instanceof Error ? `Like not saved: ${error.message}` : 'Like not saved. Please try again.');
    }
  };

  const refreshStoryInteractions = async (story: StatusStory) => {
    if (interactionRefreshes.current.has(story.id)) return;
    interactionRefreshes.current.add(story.id);
    setIsRefreshingLikers(true);
    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      if (!token) throw new Error('Sign in again to view story reactions.');
      const response = await fetch(getApiBaseUrl() + '/status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error(`Could not refresh reactions (${response.status}).`);
      const data = await response.json();
      const savedStory = Array.isArray(data) ? data.find((item: any) => String(item.id) === story.id) : null;
      if (!savedStory) throw new Error('This story could not be found on the server.');
      const savedLikers = Array.isArray(savedStory.likers)
        ? savedStory.likers.map((liker: any) => ({
            id: String(liker.id),
            name: liker.name || 'User',
            avatar: liker.avatar || '',
            time: liker.time || 'Just now',
            reaction: liker.reaction || '❤️',
          }))
        : [];

      const updatedStories = stories.map((item) => item.id === story.id
        ? {
            ...item,
            likesCount: Math.max(Number(savedStory.likes_count) || 0, savedLikers.length),
            likers: savedLikers,
            comments: Array.isArray(savedStory.comments)
              ? savedStory.comments.map((comment: any) => ({
                  id: String(comment.id),
                  author: comment.author || 'User',
                  avatar: comment.avatar || '',
                  text: comment.text || '',
                  time: comment.time || 'Just now',
                  replyTo: comment.reply_to,
                }))
              : item.comments,
          }
        : item);
      onUpdateStories(updatedStories);
    } catch (error) {
      console.warn('Could not refresh story reactions:', error);
      showToast(error instanceof Error ? error.message : 'Could not load story reactions.');
    } finally {
      interactionRefreshes.current.delete(story.id);
      setIsRefreshingLikers(false);
    }
  };

  // The story screen and the currently-open viewer keep separate arrays.
  // Fetch the authoritative persisted interactions whenever a story is opened
  // or advanced to, so the visible counters do not depend on a websocket event.
  useEffect(() => {
    if (!visible || !currentStory?.id) return;
    void refreshStoryInteractions(currentStory);
  }, [visible, currentStory?.id]);

  const handleAddComment = async (text: string, replyTo?: { author: string; text: string }) => {
    const cleanText = text.trim();
    if (!cleanText || !currentStory) return;
    const storyToComment = currentStory;
    const commentObj: StoryComment = {
      id: `pending-${Date.now()}`,
      author: 'You',
      avatar: user?.avatarUrl || '',
      text: cleanText,
      time: 'Just now',
      replyTo,
    };
    const optimistic = stories.map((story) => story.id === storyToComment.id
      ? { ...story, comments: [...(story.comments || []), commentObj] }
      : story);
    onUpdateStories(optimistic);

    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      if (!token) throw new Error('Sign in again to comment on this story.');
      const response = await fetch(`${getApiBaseUrl()}/status/${storyToComment.id}/comment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          text: cleanText,
          reply_to_author: replyTo?.author,
          reply_to_text: replyTo?.text,
        }),
      });
      const body = await response.text();
      if (!response.ok) {
        let detail = body;
        try { detail = JSON.parse(body).detail || body; } catch {}
        throw new Error(detail || `Request failed (${response.status}).`);
      }
      const savedComment = JSON.parse(body);
      onUpdateStories(stories.map((story) => story.id === storyToComment.id
        ? {
            ...story,
            comments: [...(story.comments || []).filter((comment) => comment.id !== commentObj.id), {
              ...commentObj,
              id: String(savedComment.id),
              author: savedComment.author || commentObj.author,
              avatar: savedComment.avatar || commentObj.avatar,
              time: savedComment.time || commentObj.time,
            }],
          }
        : story));
    } catch (error) {
      onUpdateStories(stories.map((story) => story.id === storyToComment.id
        ? { ...story, comments: (story.comments || []).filter((comment) => comment.id !== commentObj.id) }
        : story));
      console.warn('Failed to persist status comment:', error);
      showToast(error instanceof Error ? `Comment not sent: ${error.message}` : 'Comment not sent. Please try again.');
    }
  };

  const ensureReplyConversation = async () => {
    const storyUserId = String(currentStory.userId || '');
    const existingConversation = conversations.find(
      (conversation) =>
        conversation.userId === storyUserId ||
        conversation.id === storyUserId ||
        conversation.name.trim().toLowerCase() === currentStory.userName.trim().toLowerCase(),
    );
    if (existingConversation) return existingConversation.id;

    if (!storyUserId || storyUserId === 'you') {
      throw new Error('Could not identify this status owner.');
    }

    const token = await AsyncStorage.getItem('@minichat_access_token');
    if (!token) throw new Error('You need to sign in before replying.');

    // Create the chat on the server first so the reply is sent to a real
    // conversation ID, not the temporary ID used by the local chat list.
    const response = await fetch(`${getApiBaseUrl()}/chats`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        name: currentStory.userName,
        username: storyUserId,
        avatar_url: currentStory.userAvatar,
        is_team: false,
      }),
    });
    if (!response.ok) {
      throw new Error(`Could not open this chat (HTTP ${response.status}).`);
    }

    const conversation = await response.json();
    if (!conversation?.id) throw new Error('The server did not return a conversation ID.');
    await refreshChatsFromDatabase();
    return String(conversation.id);
  };

  const handleSendReply = async () => {
    const trimmed = replyText.trim();
    if (!trimmed) {
      Haptics.selectionAsync();
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    // If replying to your own status, show gentle notice
    if (isMyStory) {
      Alert.alert('Status Reply', 'You cannot send a direct message reply to your own status.');
      setReplyText('');
      setIsReplying(false);
      return;
    }

    // Quoted story reply context
    const replySnapshot: ReplyTarget = {
      id: currentStory.id,
      text: currentStory.text || (currentStory.imageUrl ? 'Photo status' : currentStory.videoUrl ? 'Video status' : currentStory.audioUrl ? 'Voice status' : 'Status update'),
      sender: 'them',
      senderName: currentStory.userName,
      mediaUrl: currentStory.imageUrl || currentStory.videoUrl || currentStory.audioUrl,
      mediaType: currentStory.imageUrl ? 'image' : currentStory.videoUrl ? 'video' : currentStory.audioUrl ? 'audio' : undefined,
    };

    try {
      const conversationId = await ensureReplyConversation();
      await sendMessage(conversationId, trimmed, undefined, undefined, replySnapshot);
      showToast(`Reply sent to ${currentStory.userName}`);
    } catch (error) {
      console.warn('Failed to send story reply:', error);
      Alert.alert('Reply not sent', error instanceof Error ? error.message : 'Please try again.');
      return;
    }

    setReplyText('');
    setIsReplying(false);
    setReplyEmojiVisible(false);
    Keyboard.dismiss();
  };

  const handleSendReplyWithMedia = async (mediaUrl: string, mediaType: 'image' = 'image') => {
    if (isMyStory) {
      Alert.alert('Status Reply', 'You cannot send a direct message reply to your own status.');
      setReplyEmojiVisible(false);
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const replySnapshot: ReplyTarget = {
      id: currentStory.id,
      text: currentStory.text || (currentStory.imageUrl ? 'Photo status' : currentStory.videoUrl ? 'Video status' : currentStory.audioUrl ? 'Voice status' : 'Status update'),
      sender: 'them',
      senderName: currentStory.userName,
      mediaUrl: currentStory.imageUrl || currentStory.videoUrl || currentStory.audioUrl,
      mediaType: currentStory.imageUrl ? 'image' : currentStory.videoUrl ? 'video' : currentStory.audioUrl ? 'audio' : undefined,
    };

    try {
      const conversationId = await ensureReplyConversation();
      await sendMessage(conversationId, '', mediaUrl, 'image', replySnapshot);
      showToast(`Reply sent to ${currentStory.userName}`);
    } catch (error) {
      console.warn('Failed to send story media reply:', error);
      Alert.alert('Reply not sent', error instanceof Error ? error.message : 'Please try again.');
      return;
    }

    setReplyEmojiVisible(false);
  };

  if (!visible || !currentStory) return null;

  const safeImageUrl = normalizeServerMediaUrl(currentStory.imageUrl);
  const safeVideoUrl = normalizeServerMediaUrl(currentStory.videoUrl);
  const safeAudioUrl = normalizeServerMediaUrl(currentStory.audioUrl);
  const isVideo =
    currentStory.mediaType === 'video' ||
    Boolean(safeVideoUrl) ||
    (Boolean(currentStory.imageUrl) && /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(currentStory.imageUrl!));

  const isMusicLink = currentStory.mediaType === 'music_link';

  const isAudio =
    !isMusicLink && (
      currentStory.mediaType === 'audio' ||
      Boolean(safeAudioUrl) ||
      (Boolean(currentStory.imageUrl) && /\.(mp3|m4a|wav|aac|ogg)(\?.*)?$/i.test(currentStory.imageUrl!))
    );

  const isImage = !isVideo && !isAudio && Boolean(safeImageUrl);
  const mediaUri = safeVideoUrl || safeAudioUrl || safeImageUrl;
  // Fill the full curved story card so vertical and horizontal media touch
  // their respective edges cleanly instead of shrinking inside top/bottom insets.
  const storyMediaStageStyle = StyleSheet.absoluteFill;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.viewerBackdrop, { backgroundColor: colors.canvasBackground || (colors.scheme === 'light' ? '#E6E1D7' : '#0D161C') }]}
      >
        {/* Main Story Container: Touches top, left, right edges, with curved bottom */}
        <View
          style={[
            styles.curvedStoryCard,
            {
              backgroundColor: isImage || isVideo ? '#0A1117' : currentStory.bgColor || '#102A43',
              borderBottomLeftRadius: compact ? 22 : 28,
              borderBottomRightRadius: compact ? 22 : 28,
            },
          ]}
        >
          {/* VIDEO STORY */}
          {isVideo && mediaUri && (
            <>
              {videoBackdropThumb && (
                <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                  <Image
                    source={videoBackdropThumb}
                    style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.15 }] }]}
                    contentFit="cover"
                    priority="high"
                    transition={0}
                    blurRadius={Platform.OS === 'ios' ? undefined : 24}
                  />
                  <BlurView
                    intensity={Platform.OS === 'ios' ? 92 : 80}
                    tint="dark"
                    style={StyleSheet.absoluteFill}
                  />
                  <View style={[StyleSheet.absoluteFill, styles.ambientBackdropShade]} />
                </View>
              )}
              <View pointerEvents="none" style={storyMediaStageStyle}>
                {Platform.OS === 'web' ? (
                  <video
                    ref={videoWebRef}
                    src={mediaUri}
                    autoPlay
                    playsInline
                    muted={isMuted}
                    onLoadStart={() => { setIsStoryMediaLoading(true); setStoryMediaLoadError(false); }}
                    onCanPlay={() => setIsStoryMediaLoading(false)}
                    onTimeUpdate={(event) => {
                      const el = event.currentTarget;
                      if (el.duration > 0 && Number.isFinite(el.duration)) {
                        setStoryProgress(Math.min(1, Math.max(0, el.currentTime / el.duration)));
                      }
                    }}
                    onEnded={() => setStoryProgress(1)}
                    onError={() => { setIsStoryMediaLoading(false); setStoryMediaLoadError(true); }}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'contain',
                      position: 'absolute',
                      top: 0,
                      left: 0,
                    }}
                  />
                ) : (
                  <Video
                    ref={storyVideoRef}
                    key={mediaUri}
                    source={{ uri: mediaUri }}
                    style={StyleSheet.absoluteFill}
                    contentFit="contain"
                    resizeMode={ResizeMode.CONTAIN}
                    shouldPlay={!isStoryPaused}
                    isLooping={false}
                    isMuted={isMuted}
                    onLoadStart={() => {
                      generatedVideoThumbUriRef.current = null;
                      setVideoBackdropThumb(null);
                      if (!getCachedVideoUri(mediaUri)) {
                        setIsStoryMediaLoading(true);
                      }
                      setStoryMediaLoadError(false);
                    }}
                    onPlaybackStatusUpdate={(status: any) => {
                      if (!status) return;
                      if (status.isLoaded || status.isPlaying || (status.positionMillis ?? 0) > 0) {
                        setIsStoryMediaLoading(false);
                        setStoryMediaLoadError(false);
                      }
                      if (status.didJustFinish) {
                        setStoryProgress(1);
                        return;
                      }
                      if (status.isLoaded && status.durationMillis > 0) {
                        const nextProgress = Math.min(1, Math.max(0, status.positionMillis / status.durationMillis));
                        setStoryProgress(nextProgress);
                      }
                    }}
                    onError={() => { setIsStoryMediaLoading(false); setStoryMediaLoadError(true); }}
                    onReadyForDisplay={() => {
                      setIsStoryMediaLoading(false);
                      setStoryMediaLoadError(false);
                      void saveMediaToPhotosIfEnabled(mediaUri, true);
                      if (generatedVideoThumbUriRef.current === mediaUri) return;
                      generatedVideoThumbUriRef.current = mediaUri;
                      storyVideoRef.current?.generateThumbnailAsync?.(0.1)
                        .then((thumb: any) => {
                          if (thumb) setVideoBackdropThumb(thumb);
                          if (!isStoryPausedRef.current) {
                            void storyVideoRef.current?.playAsync?.();
                          }
                        })
                        .catch(() => {
                          if (!isStoryPausedRef.current) {
                            void storyVideoRef.current?.playAsync?.();
                          }
                        });
                    }}
                  />
                )}
              </View>
            </>
          )}

          {/* AUDIO BACKGROUND PLAYER (Auto-plays continuously with no pause) */}
          {isAudio && mediaUri && (
            <>
              {Platform.OS === 'web' ? (
                <audio
                  ref={audioWebRef}
                  key={mediaUri}
                  src={mediaUri}
                  autoPlay
                  playsInline
                  muted={isMuted}
                  style={{ display: 'none' }}
                />
              ) : (
                <Video
                  key={mediaUri}
                  source={{ uri: mediaUri }}
                  style={{ width: 0, height: 0, position: 'absolute' }}
                  resizeMode={ResizeMode.CONTAIN}
                  shouldPlay={true}
                  isLooping={false}
                  isMuted={isMuted}
                />
              )}
            </>
          )}

          {/* IMAGE STORY */}
          {isImage && (
            <>
              {/* Ambient blurred backdrop (shares decoded cache entry with foreground so both appear together) */}
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                <Image
                  source={{ uri: safeImageUrl! }}
                  style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.15 }] }]}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  priority="high"
                  transition={isImagePreloaded(safeImageUrl) ? 0 : 120}
                  blurRadius={Platform.OS === 'ios' ? undefined : 24}
                />
                <BlurView
                  intensity={Platform.OS === 'ios' ? 92 : 80}
                  tint="dark"
                  style={StyleSheet.absoluteFill}
                />
                <View style={[StyleSheet.absoluteFill, styles.ambientBackdropShade]} />
              </View>
              {/* Full uncropped image */}
              <View pointerEvents="none" style={storyMediaStageStyle}>
                <Image
                  source={{ uri: safeImageUrl! }}
                  style={StyleSheet.absoluteFill}
                  contentFit="contain"
                  cachePolicy="memory-disk"
                  priority="high"
                  transition={isImagePreloaded(safeImageUrl) ? 0 : 120}
                  onLoadStart={() => {
                    if (!isImagePreloaded(safeImageUrl)) {
                      setIsStoryMediaLoading(true);
                    }
                    setStoryMediaLoadError(false);
                  }}
                  onLoad={() => {
                    markImageLoaded(safeImageUrl);
                    setIsStoryMediaLoading(false);
                    setStoryMediaLoadError(false);
                    void saveMediaToPhotosIfEnabled(safeImageUrl!, false);
                  }}
                  onError={() => { setIsStoryMediaLoading(false); setStoryMediaLoadError(true); }}
                />
              </View>
            </>
          )}

          {(isStoryMediaLoading || storyMediaLoadError) && isVisualStory && (
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.storyMediaStatusOverlay]}>
              {isStoryMediaLoading && <ActivityIndicator size="large" color="#FFFFFF" />}
              {storyMediaLoadError && (
                <Text style={styles.storyMediaErrorText}>
                  {mediaUri ? 'This story media could not be loaded.' : 'This story has no available media file.'}
                </Text>
              )}
            </View>
          )}

          {/* TEXT & AUDIO BACKGROUND COLOR */}
          {(!isVideo && !isImage) && (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: currentStory.bgColor || '#102A43' }]} />
          )}

          {(isImage || isVideo) && (
            <>
              <LinearGradient
                pointerEvents="none"
                colors={['rgba(0,0,0,0.45)', 'transparent']}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: Math.max(insets.top, 44) + 72,
                  zIndex: 4,
                }}
              />
              <LinearGradient
                pointerEvents="none"
                colors={['transparent', 'rgba(0,0,0,0.42)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={styles.storyCaptionGradient}
              />
            </>
          )}

          {/* Tap navigation zones */}
          <View style={styles.tapZones}>
            <Pressable style={styles.leftTapZone} onPress={handlePrevStory} />
            <Pressable style={styles.rightTapZone} onPress={handleNextStory} />
          </View>

          {/* Top Bar (Author Details, View Count Badge on own story, Mute Toggle & Close Button) */}
          <View
            style={[
              styles.storyTopBar,
              {
                paddingTop: Math.max(insets.top, 44) + (compact ? 6 : 8),
                paddingHorizontal: compact ? 12 : 16,
              },
            ]}
          >
            <View style={styles.viewerHeader}>
              <View style={[styles.viewerUserRow, { gap: compact ? 8 : 10 }]}>
                <UserAvatar
                  url={currentStory.userAvatar}
                  name={currentStory.userName}
                  isOnline={
                    isMyStory ||
                    conversations.find((conversation) => conversation.userId === currentStory.userId)?.online === true
                  }
                  size={compact ? 32 : 38}
                  shape="squircle"
                  showStatusDot={false}
                />
                <View style={styles.viewerUserCopy}>
                  <Text style={[styles.viewerUserName, { fontSize: compact ? 13.5 : 15 }]}>
                    {isMyStory ? 'You' : currentStory.userName}
                  </Text>
                  <Text style={[styles.viewerTime, { fontSize: compact ? 10 : 11 }]}>{currentStory.timestamp}</Text>
                </View>
              </View>

              {/* Top Right Flexed Actions: View List + Mute Toggle + Close Button */}
              <View style={[styles.topRightActions, { gap: compact ? 6 : 8 }]}>
                {/* Mute/Unmute for Videos and Audios */}
                {(isVideo || isAudio) && (
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setIsMuted((m) => !m);
                    }}
                    style={[
                      styles.storyHeaderActionBtn,
                      {
                        width: compact ? 28 : 32,
                        height: compact ? 28 : 32,
                        borderRadius: compact ? 9 : 11,
                      },
                    ]}
                    hitSlop={8}
                    accessibilityLabel={isMuted ? 'Unmute' : 'Mute'}
                  >
                    <Ionicons name={isMuted ? 'volume-mute' : 'volume-high'} size={compact ? 14 : 16} color="#FFF" />
                  </Pressable>
                )}

                {isMyStory && (
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      if (userSettings.readReceipts === false) {
                        Alert.alert(
                          'View Receipts Disabled',
                          'You have turned off status view receipts in Settings. Turn view receipts back on to see who viewed your status.',
                          [{ text: 'OK' }]
                        );
                        return;
                      }
                      setViewersSheetVisible(true);
                    }}
                    style={({ pressed }) => [
                      styles.viewsBadgeBtn,
                      {
                        height: compact ? 24 : 28,
                        borderRadius: compact ? 12 : 14,
                        paddingHorizontal: compact ? 8 : 10,
                        gap: compact ? 4 : 5,
                      },
                      pressed && { opacity: 0.75 },
                    ]}
                    hitSlop={8}
                    accessibilityLabel="View story viewers list"
                  >
                    <Ionicons
                      name={userSettings.readReceipts === false ? 'eye-off-outline' : 'eye-outline'}
                      size={compact ? 12 : 14}
                      color="#FFF"
                    />
                    <Text style={[styles.viewsBadgeText, { fontSize: compact ? 11 : 12 }]}>
                      {userSettings.readReceipts === false ? 'Off' : (currentStory.viewers?.length ?? currentStory.viewsCount ?? 0)}
                    </Text>
                  </Pressable>
                )}

                {isMyStory && (
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setHighlightModalVisible(true);
                    }}
                    style={({ pressed }) => [
                      styles.viewsBadgeBtn,
                      {
                        height: compact ? 24 : 28,
                        borderRadius: compact ? 12 : 14,
                        paddingHorizontal: compact ? 8 : 10,
                        gap: 4,
                      },
                      pressed && { opacity: 0.75 },
                    ]}
                    hitSlop={8}
                    accessibilityLabel="Add to Highlight"
                  >
                    <Ionicons name="bookmark-outline" size={compact ? 12 : 14} color="#FFF" />
                    <Text style={[styles.viewsBadgeText, { fontSize: compact ? 11 : 12 }]}>Highlight</Text>
                  </Pressable>
                )}

                <ModalCloseButton onPress={onClose} />
              </View>
            </View>
          </View>

          {/* Text-Only Status: Centered in the middle of the card */}
          {!isMusicLink && !isVideo && !isAudio && !isImage && Boolean(currentStory.text) && (
            <View style={styles.centeredTextWrap}>
              <Text
                {...({ preserveFont: true } as any)}
                style={[
                  styles.centeredStoryText,
                  Boolean(currentStory.fontFamily) && { fontFamily: currentStory.fontFamily },
                ]}
              >
                {currentStory.text}
              </Text>
            </View>
          )}

          {/* AUDIO STORY: Centered in the middle of the card */}
          {isAudio && (
            <View style={styles.audioStoryCardCenter}>
              <View style={styles.audioDiscGlow}>
                <Ionicons name="musical-notes" size={38} color="#FFF" />
              </View>
              <Text
                {...({ preserveFont: true } as any)}
                style={[
                  styles.audioStoryTitle,
                  Boolean(currentStory.fontFamily) && { fontFamily: currentStory.fontFamily },
                ]}
                numberOfLines={3}
              >
                {currentStory.audioTitle || 'Voice Status'}
              </Text>
              {Boolean(currentStory.audioDuration) && (
                <Text style={styles.audioStoryDuration}>{currentStory.audioDuration}</Text>
              )}

              {/* Animated Waveform Bars */}
              <View style={styles.audioWaveformRow}>
                {[14, 28, 42, 22, 36, 18, 44, 30, 20, 38, 26, 16].map((h, i) => (
                  <View
                    key={i}
                    style={[
                      styles.waveformBar,
                      { height: h, backgroundColor: 'rgba(255,255,255,0.85)' },
                    ]}
                  />
                ))}
              </View>
            </View>
          )}

          {isMusicLink && (
            <View style={styles.musicLinkStoryCenter}>
              <View style={styles.audioDiscGlow}>
                <Ionicons name="musical-notes" size={38} color="#FFF" />
              </View>
              <Text
                {...({ preserveFont: true } as any)}
                style={[
                  styles.audioStoryTitle,
                  Boolean(currentStory.fontFamily) && { fontFamily: currentStory.fontFamily },
                ]}
                numberOfLines={3}
              >
                {currentStory.audioTitle || 'Shared song'}
              </Text>
              <Text style={styles.audioStoryDuration}>{currentStory.audioDuration || 'Music link'}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open ${currentStory.audioTitle || 'song'} in ${currentStory.audioDuration || 'music app'}`}
                onPress={() => {
                  if (!currentStory.audioUrl) return;
                  void Linking.openURL(currentStory.audioUrl).catch(() => {
                    Alert.alert('Could not open song', 'Try again or open the music app directly.');
                  });
                }}
                style={styles.musicLinkStoryButton}
              >
                <Ionicons name="open-outline" size={17} color="#FFFFFF" />
                <Text style={styles.musicLinkStoryButtonText}>
                  {currentStory.audioDuration === 'Spotify' ? 'Search in Spotify' : `Open in ${currentStory.audioDuration || 'Apple Music'}`}
                </Text>
              </Pressable>
              {Boolean(currentStory.text) && (
                <Text
                  {...({ preserveFont: true } as any)}
                  style={[
                    styles.musicLinkStoryCaption,
                    Boolean(currentStory.fontFamily) && { fontFamily: currentStory.fontFamily },
                  ]}
                >
                  {currentStory.text}
                </Text>
              )}
            </View>
          )}

          {/* Double-tap heart burst */}
          <Pressable
            onPress={() => {
              handleCardDoubleTapCheck();
            }}
            style={StyleSheet.absoluteFill}
            pointerEvents="box-none"
          />
          <DoubleTapHeartBurst triggerKey={heartBurstKey} />

          {/* Caption: Placed at the bottom of the card for Media/Audio */}
          {(isVideo || isAudio || isImage) && Boolean(currentStory.text) && (
            <View
              style={[
                styles.bottomCaptionWrap,
                {
                  paddingLeft: compact ? 14 : 20,
                  paddingRight: compact ? 40 : 46,
                  paddingBottom: compact ? 12 : 16,
                  paddingTop: compact ? 8 : 12,
                },
              ]}
            >
              <Text
                {...({ preserveFont: true } as any)}
                style={[
                  styles.bottomCaptionText,
                  { fontSize: compact ? 14 : 16, lineHeight: compact ? 20 : 23 },
                  Boolean(currentStory.fontFamily) && { fontFamily: currentStory.fontFamily },
                ]}
              >
                {currentStory.text}
              </Text>
            </View>
          )}

          {/* Circular Segmented Progress Indicator (Bottom Right Corner of Card) */}
          <View style={[styles.bottomRightIndicatorWrap, { bottom: compact ? 10 : 12, right: compact ? 10 : 12 }]}>
            <CircularSegmentedProgress
              total={stories.length}
              activeIndex={activeStoryIndex}
              progress={storyProgress}
              size={compact ? 24 : 28}
            />
          </View>

          {/* Bottom Spacer so centered text and audio status are balanced against topBar */}
          {(!isVideo && !isImage && !Boolean(currentStory.text)) || (!isVideo && !isAudio && !isImage) ? (
            <View style={styles.bottomSpacer} />
          ) : null}
        </View>

        {/* Social Media Action Bar (Positioned under the curved bottom of the card) */}
        <View
          style={[
            styles.socialBar,
            {
              paddingTop: compact ? 10 : 14,
              paddingBottom: replyEmojiVisible ? 4 : Math.max(insets.bottom, compact ? 12 : 16) + 4,
              paddingHorizontal: isMyStory ? (compact ? 18 : 24) : (compact ? 12 : 16),
              gap: compact ? 8 : 12,
            },
          ]}
        >
          {isMyStory ? (
            <>
              {/* Like Button on far left - opens who loved your status modal */}
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setLikesSheetVisible(true);
                  if (currentStory) void refreshStoryInteractions(currentStory);
                }}
                style={[styles.socialActionBtn, { gap: compact ? 4 : 6 }]}
                hitSlop={8}
              >
                <Ionicons
                  name="heart"
                  size={compact ? 22 : 26}
                  color="#FF6B55"
                />
                <Text
                  style={[
                    styles.socialCountText,
                    { color: '#FF6B55', fontSize: compact ? 12 : 13 },
                  ]}
                >
                  {currentStory.likesCount || 0}
                </Text>
              </Pressable>

              {/* Comment Button on far right */}
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setCommentsSheetVisible(true);
                  if (isMyStory && currentStory) void refreshStoryInteractions(currentStory);
                }}
                style={[styles.socialActionBtn, { gap: compact ? 4 : 6 }]}
                hitSlop={8}
              >
                {isCommentsDisabledForCurrentStory ? (
                  <CancelledCommentIcon size={compact ? 20 : 24} color={colors.foreground} />
                ) : (
                  <Ionicons name="chatbubble-outline" size={compact ? 20 : 24} color={colors.foreground} />
                )}
                <Text
                  style={[
                    styles.socialCountText,
                    {
                      color: isCommentsDisabledForCurrentStory ? colors.mutedForeground : colors.foreground,
                      fontSize: compact ? 12 : 13,
                    },
                  ]}
                >
                  {currentStory.comments?.length || 0}
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <View style={[styles.socialLeftActions, { gap: compact ? 12 : 18 }]}>
                {/* Like Button */}
                <Pressable onPress={handleToggleLike} style={[styles.socialActionBtn, { gap: compact ? 4 : 6 }]} hitSlop={8}>
                  <Ionicons
                    name={currentStory.isLiked ? 'heart' : 'heart-outline'}
                    size={compact ? 22 : 26}
                    color={currentStory.isLiked ? '#FF6B55' : colors.foreground}
                  />
                  <Text
                    style={[
                      styles.socialCountText,
                      { color: currentStory.isLiked ? '#FF6B55' : colors.foreground, fontSize: compact ? 12 : 13 },
                    ]}
                  >
                    {currentStory.likesCount || 0}
                  </Text>
                </Pressable>

                {/* Comment Button */}
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setCommentsSheetVisible(true);
                    if (isMyStory && currentStory) void refreshStoryInteractions(currentStory);
                  }}
                  style={[styles.socialActionBtn, { gap: compact ? 4 : 6 }]}
                  hitSlop={8}
                >
                  {isCommentsDisabledForCurrentStory ? (
                    <CancelledCommentIcon size={compact ? 20 : 24} color={colors.foreground} />
                  ) : (
                    <Ionicons name="chatbubble-outline" size={compact ? 20 : 24} color={colors.foreground} />
                  )}
                  <Text
                    style={[
                      styles.socialCountText,
                      {
                        color: isCommentsDisabledForCurrentStory ? colors.mutedForeground : colors.foreground,
                        fontSize: compact ? 12 : 13,
                      },
                    ]}
                  >
                    {currentStory.comments?.length || 0}
                  </Text>
                </Pressable>
              </View>

              {/* Reply Text Input Pill - sends real-time direct chat message to story author */}
              <View
                style={[
                  styles.quickReplyPill,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    
                    height: compact ? 36 : 44,
                    borderRadius: compact ? 18 : 22,
                    paddingLeft: compact ? 12 : 16,
                    paddingRight: compact ? 6 : 8,
                  },
                ]}
              >
                  <TextInput
                    ref={replyInputRef}
                    value={replyText}
                    onChangeText={setReplyText}
                    onFocus={() => {
                      setIsReplying(true);
                      setReplyEmojiVisible(false);
                    }}
                    onBlur={() => setIsReplying(false)}
                    placeholder=""
                    style={[
                      styles.replyTextInput,
                      { color: colors.foreground, fontSize: compact ? 12.5 : 13.5 },
                      Platform.OS === 'web' && ({ outlineStyle: 'none', outlineWidth: 0 } as any),
                    ]}
                    returnKeyType="send"
                    onSubmitEditing={handleSendReply}
                  />
                  {!replyText && (
                    <View
                      pointerEvents="none"
                      style={[
                        styles.replyPlaceholder,
                        { left: compact ? 12 : 16, right: compact ? 38 : 48 },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={{
                          color: colors.scheme === 'light' ? '#5F6765' : colors.mutedForeground,
                          fontFamily: 'Inter_400Regular',
                          fontSize: compact ? 12.5 : 13.5,
                        }}
                      >
                        Reply...
                      </Text>
                    </View>
                  )}

                  {userSettings.allowQuickReactions !== false && (
                    <Pressable
                      onPress={() => {
                        Haptics.selectionAsync();
                        if (replyEmojiVisible) {
                          setReplyEmojiVisible(false);
                          replyInputRef.current?.focus();
                        } else {
                          Keyboard.dismiss();
                          setReplyEmojiVisible(true);
                        }
                      }}
                      style={({ pressed }) => [
                        styles.emojiInsideBtn,
                        { height: compact ? 28 : 32, opacity: pressed ? 0.6 : 1 },
                      ]}
                      hitSlop={6}
                    >
                      {replyEmojiVisible ? (
                        <KeyboardGlyphIcon size={compact ? 17 : 19} color={colors.primary} />
                      ) : (
                        <Ionicons
                          name="happy-outline"
                          size={compact ? 17 : 19}
                          color={colors.mutedForeground}
                        />
                      )}
                    </Pressable>
                  )}
                </View>

              {/* Send Reply or Forward Button */}
              {Boolean(replyText.trim()) ? (
                <Pressable
                  onPress={handleSendReply}
                  style={({ pressed }) => [styles.socialActionBtn, { gap: compact ? 4 : 6 }, pressed && { opacity: 0.7 }]}
                  hitSlop={8}
                >
                  <Ionicons
                    name="send"
                    size={compact ? 18 : 21}
                    color={colors.primary}
                  />
                </Pressable>
              ) : userSettings.allowForwarding !== false ? (
                <Pressable
                  onPress={handleSendReply}
                  style={({ pressed }) => [styles.socialActionBtn, { gap: compact ? 4 : 6 }, pressed && { opacity: 0.7 }]}
                  hitSlop={8}
                >
                  <Ionicons
                    name="paper-plane-outline"
                    size={compact ? 20 : 23}
                    color={colors.foreground}
                  />
                </Pressable>
              ) : null}
            </>
          )}
        </View>

        {/* Modular Emoji Drawer for Story Reply with safe area bottom clearance */}
        {!isMyStory && replyEmojiVisible && (
          <View style={{ paddingBottom: Math.max(insets.bottom, 14) }}>
            <EmojiKeyboardDrawer
              visible={replyEmojiVisible}
              activeAccent={colors.primary}
              onInsertEmoji={(emoji) => setReplyText((prev) => prev + emoji)}
              onSendSticker={(url) => {
                handleSendReplyWithMedia(url, 'image');
              }}
              onSendGif={(url) => {
                handleSendReplyWithMedia(url, 'image');
              }}
              onBackspace={() => {
                setReplyText((prev) => {
                  const arr = Array.from(prev);
                  arr.pop();
                  return arr.join('');
                });
              }}
            />
          </View>
        )}
      </KeyboardAvoidingView>

      {/* Modular Social Media Comments Bottom Sheet Modal */}
      <StoryCommentsModal
        visible={commentsSheetVisible}
        comments={currentStory.comments || []}
        disabled={isCommentsDisabledForCurrentStory}
        onClose={() => setCommentsSheetVisible(false)}
        onAddComment={handleAddComment}
      />

      {/* Modular Story Likes/Loved Bottom Sheet Modal (Only for status owner) */}
      <StoryLikesModal
        visible={likesSheetVisible}
        likesCount={currentStory.likesCount || 0}
        likers={currentStory.likers}
        isRefreshing={isRefreshingLikers}
        onClose={() => setLikesSheetVisible(false)}
      />

      {/* Modular Status Viewers Bottom Sheet Modal (Only shown for status owner) */}
      <StoryViewersModal
        visible={viewersSheetVisible}
        viewsCount={currentStory.viewsCount}
        viewers={currentStory.viewers}
        onClose={() => setViewersSheetVisible(false)}
      />

      {/* Floating Toast Alert Notification */}
      {toastMessage && (
        <View
          style={[
            styles.toastContainer,
            {
              bottom: compact ? 70 : 84,
              paddingHorizontal: compact ? 14 : 18,
              paddingVertical: compact ? 8 : 10,
              borderRadius: compact ? 18 : 22,
              gap: compact ? 6 : 8,
            },
          ]}
          pointerEvents="none"
        >
          <Ionicons name="checkmark-circle" size={compact ? 16 : 18} color="#FFFFFF" />
          <Text style={[styles.toastText, { fontSize: compact ? 12 : 13 }]}>{toastMessage}</Text>
        </View>
      )}
      <SaveToHighlightModal
        visible={highlightModalVisible}
        story={currentStory}
        onClose={() => setHighlightModalVisible(false)}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  viewerBackdrop: {
    flex: 1,
    justifyContent: 'space-between',
  },
  curvedStoryCard: {
    flex: 1,
    width: '100%',
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'space-between',
  },
  ambientBackdropShade: {
    backgroundColor: 'rgba(6, 10, 14, 0.35)',
  },
  storyMediaStatusOverlay: {
    zIndex: 5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 28,
    backgroundColor: 'rgba(6, 12, 16, 0.64)',
  },
  storyMediaErrorText: {
    color: '#FFFFFF',
    fontSize: 14,
    textAlign: 'center',
  },
  storyCaptionGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 170,
    zIndex: 2,
  },
  tapZones: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    zIndex: 1,
  },
  leftTapZone: {
    flex: 1,
    height: '100%',
  },
  rightTapZone: {
    flex: 1,
    height: '100%',
  },
  storyTopBar: {
    width: '100%',
    zIndex: 10,
    paddingHorizontal: 16,
  },
  viewerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  viewerUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  viewsBadgeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0,0,0,0.38)',
    paddingHorizontal: 10,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  viewsBadgeText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    color: '#FFF',
  },
  viewerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 11,
  },
  viewerUserCopy: {
    gap: 1,
  },
  viewerUserName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    color: '#FFF',
  },
  viewerTime: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    color: 'rgba(255,255,255,0.7)',
  },
  storyHeaderActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.38)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  centeredTextWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    zIndex: 5,
    width: '100%',
  },
  audioStoryCardCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    gap: 12,
    zIndex: 5,
    width: '100%',
  },
  musicLinkStoryCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    gap: 12,
    zIndex: 5,
    width: '100%',
  },
  musicLinkStoryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  musicLinkStoryButtonText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  musicLinkStoryCaption: {
    color: '#FFFFFF',
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 6,
  },
  audioDiscGlow: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.18)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
    marginBottom: 6,
  },
  audioStoryTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    lineHeight: 25,
    color: '#FFF',
    textAlign: 'center',
    maxWidth: '92%',
    paddingHorizontal: 8,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
    ...(Platform.OS === 'web'
      ? ({
        wordBreak: 'break-word',
        overflowWrap: 'anywhere',
      } as any)
      : {}),
  },
  audioStoryDuration: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    color: 'rgba(255,255,255,0.75)',
  },
  audioWaveformRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 48,
    marginTop: 8,
  },
  waveformBar: {
    width: 4,
    borderRadius: 2,
  },
  centeredStoryText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 22,
    lineHeight: 32,
    color: '#FFF',
    textAlign: 'center',
    width: '100%',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
    ...(Platform.OS === 'web'
      ? ({
        wordBreak: 'break-word',
        overflowWrap: 'anywhere',
      } as any)
      : {}),
  },
  bottomCaptionWrap: {
    paddingLeft: 20,
    paddingRight: 46,
    paddingBottom: 16,
    paddingTop: 12,
    zIndex: 5,
    width: '100%',
  },
  bottomCaptionText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    lineHeight: 23,
    color: '#FFF',
    width: '100%',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
    ...(Platform.OS === 'web'
      ? ({
        wordBreak: 'break-word',
        overflowWrap: 'anywhere',
      } as any)
      : {}),
  },
  bottomRightIndicatorWrap: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    zIndex: 20,
  },
  circularProgressWrap: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  circleCenterTextWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  circleCenterText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 9.5,
    color: '#FFF',
    letterSpacing: -0.3,
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  bottomSpacer: {
    height: 20,
  },
  socialBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 14,
    paddingHorizontal: 16,
    gap: 12,
  },
  socialLeftActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  socialActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  socialCountText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  quickReplyPill: {
    flex: 1,
    position: 'relative',
    borderRadius: 22,
    paddingLeft: 16,
    paddingRight: 8,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  replyTextInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: 'Inter_400Regular',
    fontSize: 13.5,
    paddingVertical: 0,
    height: '100%',
    textAlignVertical: 'center',
    includeFontPadding: false,
    borderWidth: 0,
  },
  replyPlaceholder: {
    position: 'absolute',
    left: 16,
    right: 48,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  emojiInsideBtn: {
    paddingHorizontal: 4,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  toastContainer: {
    position: 'absolute',
    bottom: 84,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: '#0F172A',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
    zIndex: 99999,
  },
  toastText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: '#FFFFFF',
  },
});
