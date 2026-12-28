import { AppVideo as Video, ResizeMode } from '@/components/common/AppVideo';
import { Text } from '@/context/theme-context';
import { getCachedVideoUri, isImagePreloaded, markImageLoaded } from '@/services/mediaPreload';
import { saveMediaToPhotosIfEnabled } from '@/services/saveMediaToPhotos';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { storyViewerStyles as styles } from './storyViewerStyles';
import { StatusStory } from './storyViewerTypes';

export interface StoryMediaCanvasProps {
  story: StatusStory;
  isVideo: boolean;
  isAudio: boolean;
  isMusicLink: boolean;
  isImage: boolean;
  isVisual: boolean;
  mediaUri?: string;
  safeImageUrl?: string;
  isMuted: boolean;
  isStoryPaused: boolean;
  isStoryPausedRef: React.MutableRefObject<boolean>;
  isStoryMediaLoading: boolean;
  storyMediaLoadError: boolean;
  videoBackdropThumb: any;
  storyVideoRef: React.MutableRefObject<any>;
  videoWebRef: React.MutableRefObject<any>;
  audioWebRef: React.MutableRefObject<any>;
  generatedVideoThumbUriRef: React.MutableRefObject<string | null>;
  topInset: number;
  compact: boolean;
  onSetMediaLoading: (loading: boolean) => void;
  onSetMediaLoadError: (err: boolean) => void;
  onSetVideoBackdropThumb: (thumb: any) => void;
  onSetStoryProgress: (progress: number) => void;
}

export function StoryMediaCanvas({
  story,
  isVideo,
  isAudio,
  isMusicLink,
  isImage,
  isVisual,
  mediaUri,
  safeImageUrl,
  isMuted,
  isStoryPaused,
  isStoryPausedRef,
  isStoryMediaLoading,
  storyMediaLoadError,
  videoBackdropThumb,
  storyVideoRef,
  videoWebRef,
  audioWebRef,
  generatedVideoThumbUriRef,
  topInset,
  compact,
  onSetMediaLoading,
  onSetMediaLoadError,
  onSetVideoBackdropThumb,
  onSetStoryProgress,
}: StoryMediaCanvasProps) {
  const storyMediaStageStyle = StyleSheet.absoluteFill;

  return (
    <>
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
                onLoadStart={() => {
                  onSetMediaLoading(true);
                  onSetMediaLoadError(false);
                }}
                onCanPlay={() => onSetMediaLoading(false)}
                onTimeUpdate={(event) => {
                  const el = event.currentTarget;
                  if (el.duration > 0 && Number.isFinite(el.duration)) {
                    onSetStoryProgress(Math.min(1, Math.max(0, el.currentTime / el.duration)));
                  }
                }}
                onEnded={() => onSetStoryProgress(1)}
                onError={() => {
                  onSetMediaLoading(false);
                  onSetMediaLoadError(true);
                }}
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
                  onSetVideoBackdropThumb(null);
                  if (!getCachedVideoUri(mediaUri)) {
                    onSetMediaLoading(true);
                  }
                  onSetMediaLoadError(false);
                }}
                onPlaybackStatusUpdate={(status: any) => {
                  if (!status) return;
                  if (status.isLoaded || status.isPlaying || (status.positionMillis ?? 0) > 0) {
                    onSetMediaLoading(false);
                    onSetMediaLoadError(false);
                  }
                  if (status.didJustFinish) {
                    onSetStoryProgress(1);
                    return;
                  }
                  if (status.isLoaded && status.durationMillis > 0) {
                    const nextProgress = Math.min(1, Math.max(0, status.positionMillis / status.durationMillis));
                    onSetStoryProgress(nextProgress);
                  }
                }}
                onError={() => {
                  onSetMediaLoading(false);
                  onSetMediaLoadError(true);
                }}
                onReadyForDisplay={() => {
                  onSetMediaLoading(false);
                  onSetMediaLoadError(false);
                  void saveMediaToPhotosIfEnabled(mediaUri, true);
                  if (generatedVideoThumbUriRef.current === mediaUri) return;
                  generatedVideoThumbUriRef.current = mediaUri;
                  storyVideoRef.current
                    ?.generateThumbnailAsync?.(0.1)
                    .then((thumb: any) => {
                      if (thumb) onSetVideoBackdropThumb(thumb);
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
      {isImage && safeImageUrl && (
        <>
          {/* Ambient blurred backdrop (shares decoded cache entry with foreground so both appear together) */}
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Image
              source={{ uri: safeImageUrl }}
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
              source={{ uri: safeImageUrl }}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
              cachePolicy="memory-disk"
              priority="high"
              transition={isImagePreloaded(safeImageUrl) ? 0 : 120}
              onLoadStart={() => {
                if (!isImagePreloaded(safeImageUrl)) {
                  onSetMediaLoading(true);
                }
                onSetMediaLoadError(false);
              }}
              onLoad={() => {
                markImageLoaded(safeImageUrl);
                onSetMediaLoading(false);
                onSetMediaLoadError(false);
                void saveMediaToPhotosIfEnabled(safeImageUrl, false);
              }}
              onError={() => {
                onSetMediaLoading(false);
                onSetMediaLoadError(true);
              }}
            />
          </View>
        </>
      )}

      {(isStoryMediaLoading || storyMediaLoadError) && isVisual && (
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
      {!isVideo && !isImage && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: story.bgColor || '#102A43' }]} />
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
              height: Math.max(topInset, 44) + 72,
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
    </>
  );
}

export interface StoryBodyOverlayProps {
  story: StatusStory;
  isVideo: boolean;
  isAudio: boolean;
  isMusicLink: boolean;
  isImage: boolean;
  compact: boolean;
}

export function StoryBodyOverlay({
  story,
  isVideo,
  isAudio,
  isMusicLink,
  isImage,
  compact,
}: StoryBodyOverlayProps) {
  return (
    <>
      {/* Text-Only Status: Centered in the middle of the card */}
      {!isMusicLink && !isVideo && !isAudio && !isImage && Boolean(story.text) && (
        <View style={styles.centeredTextWrap}>
          <Text
            {...({ preserveFont: true } as any)}
            style={[
              styles.centeredStoryText,
              Boolean(story.fontFamily) && { fontFamily: story.fontFamily },
            ]}
          >
            {story.text}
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
              Boolean(story.fontFamily) && { fontFamily: story.fontFamily },
            ]}
            numberOfLines={3}
          >
            {story.audioTitle || 'Voice Status'}
          </Text>
          {Boolean(story.audioDuration) && (
            <Text style={styles.audioStoryDuration}>{story.audioDuration}</Text>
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
              Boolean(story.fontFamily) && { fontFamily: story.fontFamily },
            ]}
            numberOfLines={3}
          >
            {story.audioTitle || 'Shared song'}
          </Text>
          <Text style={styles.audioStoryDuration}>{story.audioDuration || 'Music link'}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open ${story.audioTitle || 'song'} in ${story.audioDuration || 'music app'}`}
            onPress={() => {
              if (!story.audioUrl) return;
              void Linking.openURL(story.audioUrl).catch(() => {
                Alert.alert('Could not open song', 'Try again or open the music app directly.');
              });
            }}
            style={styles.musicLinkStoryButton}
          >
            <Ionicons name="open-outline" size={17} color="#FFFFFF" />
            <Text style={styles.musicLinkStoryButtonText}>
              {story.audioDuration === 'Spotify'
                ? 'Search in Spotify'
                : `Open in ${story.audioDuration || 'Apple Music'}`}
            </Text>
          </Pressable>
          {Boolean(story.text) && (
            <Text
              {...({ preserveFont: true } as any)}
              style={[
                styles.musicLinkStoryCaption,
                Boolean(story.fontFamily) && { fontFamily: story.fontFamily },
              ]}
            >
              {story.text}
            </Text>
          )}
        </View>
      )}

      {/* Caption: Placed at the bottom of the card for Media/Audio */}
      {(isVideo || isAudio || isImage) && Boolean(story.text) && (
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
              Boolean(story.fontFamily) && { fontFamily: story.fontFamily },
            ]}
          >
            {story.text}
          </Text>
        </View>
      )}
    </>
  );
}

