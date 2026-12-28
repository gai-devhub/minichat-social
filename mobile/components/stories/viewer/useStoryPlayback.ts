import { Audio } from '@/components/common/AppAudio';
import { getCachedVideoUri, isImagePreloaded, preloadStoryMedia } from '@/services/mediaPreload';
import { trackStoryEngagement } from '@/services/storyService';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { StatusStory } from './storyViewerTypes';

export interface UseStoryPlaybackParams {
  visible: boolean;
  stories: StatusStory[];
  activeStoryIndex: number;
  currentStory?: StatusStory;
  isVideoStory: boolean;
  isAudioStory: boolean;
  isVisualStory: boolean;
  currentMediaUri?: string;
  isMuted: boolean;
  isStoryPaused: boolean;
  isStoryPausedRef: React.MutableRefObject<boolean>;
  isStoryMediaLoading: boolean;
  storyMediaLoadError: boolean;
  storyProgress: number;
  videoWebRef: React.MutableRefObject<any>;
  audioWebRef: React.MutableRefObject<any>;
  setActiveStoryIndex: React.Dispatch<React.SetStateAction<number>>;
  setStoryProgress: React.Dispatch<React.SetStateAction<number>>;
  setIsStoryMediaLoading: React.Dispatch<React.SetStateAction<boolean>>;
  setStoryMediaLoadError: React.Dispatch<React.SetStateAction<boolean>>;
  onClose: () => void;
}

export function useStoryPlayback({
  visible,
  stories,
  activeStoryIndex,
  currentStory,
  isVideoStory,
  isAudioStory,
  isVisualStory,
  currentMediaUri,
  isMuted,
  isStoryPaused,
  isStoryPausedRef,
  isStoryMediaLoading,
  storyMediaLoadError,
  storyProgress,
  videoWebRef,
  audioWebRef,
  setActiveStoryIndex,
  setStoryProgress,
  setIsStoryMediaLoading,
  setStoryMediaLoadError,
  onClose,
}: UseStoryPlaybackParams) {
  const audioSoundRef = useRef<any>(null);
  const storyViewStartedAtRef = useRef<number>(Date.now());
  const trackedStoryIdRef = useRef<string | null>(null);

  // Preload neighbor stories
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

  // Reset media loading/error flags when switching stories
  useEffect(() => {
    const alreadyCached = isVideoStory
      ? Boolean(getCachedVideoUri(currentMediaUri))
      : isImagePreloaded(currentMediaUri);
    setStoryMediaLoadError(Boolean(isVisualStory && !currentMediaUri));
    setIsStoryMediaLoading(Boolean(isVisualStory && currentMediaUri && !alreadyCached));
  }, [currentStory?.id, currentStory?.mediaType, currentMediaUri, isVisualStory, isVideoStory]);

  // Active audio/video playback handling for Web and Native
  useEffect(() => {
    if (!visible || !currentStory) {
      if (audioSoundRef.current) {
        audioSoundRef.current.unloadAsync().catch(() => {});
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
            if (videoWebRef.current) {
              videoWebRef.current.muted = true;
              videoWebRef.current.play().catch(() => {});
            }
          });
        }
      }

      if (isAudioStory && audioWebRef.current) {
        audioWebRef.current.currentTime = currentStory.audioStartTime || 0;
        audioWebRef.current.muted = isMuted;
        audioWebRef.current.play().catch(() => {});
      }
    } else {
      Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        allowsRecordingIOS: false,
        staysActiveInBackground: false,
      }).catch(() => {});

      if (isAudioStory && currentMediaUri) {
        (async () => {
          try {
            if (audioSoundRef.current) {
              await audioSoundRef.current.unloadAsync();
              audioSoundRef.current = null;
            }
            const { sound } = await Audio.Sound.createAsync(
              { uri: currentMediaUri },
              {
                shouldPlay: false,
                isLooping: true,
                isMuted: isMuted,
                positionMillis: (currentStory.audioStartTime || 0) * 1000,
              }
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
        audioSoundRef.current.unloadAsync().catch(() => {});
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
      videoWebRef.current.play().catch(() => {});
    }
  }, [isStoryPaused, isVideoStory]);

  // Update mute state on refs
  useEffect(() => {
    if (Platform.OS === 'web') {
      if (videoWebRef.current) videoWebRef.current.muted = isMuted;
      if (audioWebRef.current) audioWebRef.current.muted = isMuted;
    } else if (audioSoundRef.current) {
      audioSoundRef.current.setIsMutedAsync(isMuted).catch(() => {});
    }
  }, [isMuted]);

  // Keep the duration ring still until image/video media is ready.
  // Video stories drive progress directly from actual playback position.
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
  }, [
    isVideoStory,
    isStoryPaused,
    isVisualStory,
    isStoryMediaLoading,
    storyMediaLoadError,
    activeStoryIndex,
    currentStory?.audioClipDuration,
  ]);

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
}

