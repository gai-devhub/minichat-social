import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { BlurView } from 'expo-blur';
import { AppVideo as Video, ResizeMode } from '@/components/common/AppVideo';
type AVPlaybackStatus = any;
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Alert, Dimensions, Easing, Keyboard, KeyboardAvoidingView, LayoutChangeEvent, Modal, Platform, Pressable, Share, StatusBar, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { EmojiKeyboardDrawer, KeyboardGlyphIcon } from '@/components/common/EmojiKeyboardDrawer';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { usePreventScreenCapture } from '@/utils/screenProtection';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import { saveMediaToPhotosIfEnabled } from '@/services/saveMediaToPhotos';
import { downloadMediaToCache } from '@/services/downloadServices';
import { isImagePreloaded, markImageLoaded, preloadImages, preloadVideo } from '@/services/mediaPreload';

function AutoSaveMediaOnView({
  enabled,
  visible,
  uri,
  isVideo,
}: {
  enabled: boolean;
  visible: boolean;
  uri?: string;
  isVideo: boolean;
}) {
  useEffect(() => {
    if (!enabled || !visible || !uri || Platform.OS === 'web') return;
    void saveMediaToPhotosIfEnabled(uri, isVideo)
      .catch((error) => console.warn('Could not automatically save viewed media:', error));
  }, [enabled, visible, uri, isVideo]);

  return null;
}

export interface MediaViewerItem {
  uri: string;
  type?: 'image' | 'video' | 'audio' | 'document' | string;
  senderName?: string;
  timestamp?: string;
  caption?: string;
}

export interface EphemeralViewerConfig {
  badgeText: string;
  activeAccent?: string;
  onReplySubmit?: (text: string) => Promise<void> | void;
}

export interface MediaViewerModalProps {
  visible: boolean;
  onClose: () => void;
  mediaUrl?: string | null;
  mediaType?: 'image' | 'video' | 'audio' | 'document' | string;
  senderName?: string;
  timestamp?: string;
  caption?: string;
  items?: MediaViewerItem[];
  initialIndex?: number;
  autoPlayGifs?: boolean;
  ephemeral?: EphemeralViewerConfig;
}

function formatMillis(millis: number): string {
  if (isNaN(millis) || millis < 0) return '0:00';
  const totalSeconds = Math.floor(millis / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function MediaViewerModal({
  visible,
  onClose,
  mediaUrl,
  mediaType,
  senderName,
  timestamp,
  caption,
  items,
  initialIndex = 0,
  autoPlayGifs = true,
  ephemeral,
}: MediaViewerModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const isDark = colors.scheme === 'dark';
  const insets = useSafeAreaInsets();
  const [isLoading, setIsLoading] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [positionMillis, setPositionMillis] = useState(0);
  const [durationMillis, setDurationMillis] = useState(0);
  const [aspectRatio, setAspectRatio] = useState<number | undefined>(undefined);
  const [videoThumbnail, setVideoThumbnail] = useState<any>(null);
  const [progressWidth, setProgressWidth] = useState(SCREEN_WIDTH - 140);
  const [showToast, setShowToast] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [emojiDrawerVisible, setEmojiDrawerVisible] = useState(false);

  const videoRef = useRef<any>(null);
  const replyInputRef = useRef<any>(null);
  const progressAnimation = useRef(new Animated.Value(0)).current;
  const userPausedVideoRef = useRef(false);
  const autoplayStartedUriRef = useRef<string | null>(null);

  usePreventScreenCapture(Boolean(visible && ephemeral), { tag: 'minichat-view-once' });

  const mediaItems: MediaViewerItem[] = useMemo(() => {
    if (items && items.length > 0) return items;
    if (mediaUrl) {
      return [
        {
          uri: mediaUrl,
          type: mediaType,
          senderName,
          timestamp,
          caption,
        },
      ];
    }
    return [];
  }, [items, mediaUrl, mediaType, senderName, timestamp, caption]);

  const [currentIndex, setCurrentIndex] = useState(initialIndex || 0);

  useEffect(() => {
    if (visible) {
      const idx = initialIndex >= 0 && initialIndex < mediaItems.length ? initialIndex : 0;
      setCurrentIndex(idx);
      setIsPlaying(true);
      userPausedVideoRef.current = false;
      autoplayStartedUriRef.current = null;
      setPositionMillis(0);
      setIsLoading(true);
      setAspectRatio(undefined);
    } else {
      setIsPlaying(false);
    }
  }, [visible, initialIndex, mediaItems]);

  useEffect(() => {
    setIsPlaying(true);
    userPausedVideoRef.current = false;
    autoplayStartedUriRef.current = null;
    setPositionMillis(0);
    const activeUri = mediaItems[currentIndex]?.uri;
    const isActiveImage = Boolean(
      activeUri &&
      mediaItems[currentIndex]?.type !== 'video' &&
      !/\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(activeUri),
    );
    setIsLoading(!(isActiveImage && isImagePreloaded(activeUri)));
    setAspectRatio(undefined);
    setVideoThumbnail(null);
  }, [currentIndex, mediaItems]);

  useEffect(() => {
    if (!visible || mediaItems.length <= 1) return;
    const neighborItems = [currentIndex - 1, currentIndex + 1, currentIndex + 2]
      .map((idx) => mediaItems[(idx + mediaItems.length) % mediaItems.length])
      .filter(Boolean);
    const neighborImageUris: string[] = [];
    for (const item of neighborItems) {
      const isNeighborVideo = item.type === 'video' || /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(item.uri);
      if (isNeighborVideo) {
        void preloadVideo(item.uri);
      } else {
        neighborImageUris.push(item.uri);
      }
    }
    if (neighborImageUris.length > 0) {
      preloadImages(neighborImageUris, 6);
    }
  }, [visible, currentIndex, mediaItems]);

  const animatedProgressWidth = progressAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, progressWidth],
  });
  const animatedThumbLeft = progressAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, progressWidth * 0.96],
  });
  const animateProgress = (position: number, duration: number) => {
    if (duration <= 0) return;
    Animated.timing(progressAnimation, {
      toValue: Math.min(1, Math.max(0, position / duration)),
      duration: 250,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start();
  };

  const currentItem = mediaItems[currentIndex] || mediaItems[0];
  const activeMediaUrl = currentItem?.uri;
  if (!activeMediaUrl) return null;

  const activeMediaType = currentItem?.type || mediaType;
  const activeSenderName = currentItem?.senderName || senderName;
  const activeTimestamp = currentItem?.timestamp || timestamp;
  const activeCaption = currentItem?.caption || caption;

  const isVideo =
    activeMediaType === 'video' ||
    /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(activeMediaUrl);

  const startVideoAutoplay = () => {
    if (
      !isVideo ||
      userPausedVideoRef.current ||
      autoplayStartedUriRef.current === activeMediaUrl
    ) return;
    autoplayStartedUriRef.current = activeMediaUrl;
    setIsPlaying(true);
    void videoRef.current?.playAsync();
  };

  const hasReplyBar = Boolean(ephemeral?.onReplySubmit);
  const curveRadius = hasReplyBar ? (compact ? 26 : 34) : 0;
  const replyAccent = ephemeral?.activeAccent || colors.primary;

  const handleClose = () => {
    setEmojiDrawerVisible(false);
    setReplyDraft('');
    onClose();
  };

  const handleSendReply = async () => {
    const trimmed = replyDraft.trim();
    if (!trimmed || !ephemeral?.onReplySubmit || sendingReply) return;
    setSendingReply(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      await ephemeral.onReplySubmit(trimmed);
      setReplyDraft('');
      setEmojiDrawerVisible(false);
      Keyboard.dismiss();
      onClose();
    } finally {
      setSendingReply(false);
    }
  };
  const topInset = Math.max(insets.top, Platform.OS === 'ios' ? 54 : (StatusBar.currentHeight || 44)) + (compact ? 6 : 10);
  const bottomInset = Math.max(insets.bottom, compact ? 12 : 18);
  const canvasBackground = colors.scheme === 'light' ? '#E6E1D7' : '#0D161C';

  const handlePlayVideo = async (e?: any) => {
    e?.stopPropagation?.();
    Haptics.selectionAsync();
    if (!videoRef.current) {
      setIsPlaying(true);
      return;
    }
    userPausedVideoRef.current = false;
    try {
      if (durationMillis > 0 && positionMillis >= durationMillis - 100) {
        if (typeof videoRef.current.replayAsync === 'function') {
          await videoRef.current.replayAsync();
        } else {
          await videoRef.current.setPositionAsync?.(0);
          await videoRef.current.playAsync?.();
        }
      } else {
        await videoRef.current.playAsync?.();
      }
    } catch (err) {
      console.warn('Error playing video:', err);
    }
    setIsPlaying(true);
  };

  const handlePauseVideo = async (e?: any) => {
    e?.stopPropagation?.();
    Haptics.selectionAsync();
    if (!videoRef.current) {
      setIsPlaying(false);
      return;
    }
    userPausedVideoRef.current = true;
    try {
      await videoRef.current.pauseAsync?.();
    } catch (err) {
      console.warn('Error pausing video:', err);
    }
    setIsPlaying(false);
  };

  const handleTogglePlay = async (e?: any) => {
    if (isPlaying) {
      await handlePauseVideo(e);
    } else {
      await handlePlayVideo(e);
    }
  };

  const handleCanvasPress = () => {
    if (!isVideo) return;
    if (isPlaying) {
      void handlePauseVideo();
    }
  };

  const handleToggleMute = async () => {
    Haptics.selectionAsync();
    if (!videoRef.current) return;
    const nextMuted = !isMuted;
    await videoRef.current.setIsMutedAsync(nextMuted);
    setIsMuted(nextMuted);
  };

  const handleSeek = async (e: any) => {
    if (!videoRef.current || durationMillis <= 0 || progressWidth <= 0) return;
    const clickX = Math.max(0, Math.min(e.nativeEvent.locationX, progressWidth));
    const ratio = clickX / progressWidth;
    const newPos = ratio * durationMillis;
    setPositionMillis(newPos);
    animateProgress(newPos, durationMillis);
    await videoRef.current.setPositionAsync(newPos);
  };

  const handlePrev = (e: any) => {
    e.stopPropagation();
    if (currentIndex > 0) {
      Haptics.selectionAsync();
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const handleNext = (e: any) => {
    e.stopPropagation();
    if (currentIndex < mediaItems.length - 1) {
      Haptics.selectionAsync();
      setCurrentIndex((prev) => prev + 1);
    }
  };

  const handleShare = async () => {
    Haptics.selectionAsync();
    try {
      if (Platform.OS !== 'web' && (await Sharing.isAvailableAsync())) {
        const ext = isVideo ? 'mp4' : 'jpg';
        const fileUri = `${FileSystem.cacheDirectory || ''}share_${Date.now()}.${ext}`;
        const downloadRes = await FileSystem.downloadAsync(activeMediaUrl, fileUri);
        await Sharing.shareAsync(downloadRes.uri, {
          dialogTitle: activeSenderName ? `${activeSenderName}'s Media` : 'Share Media',
          mimeType: isVideo ? 'video/mp4' : 'image/jpeg',
        });
      } else {
        await Share.share({
          url: activeMediaUrl,
          message: activeCaption ? `${activeCaption}\n${activeMediaUrl}` : activeMediaUrl,
          title: activeSenderName ? `${activeSenderName}'s Media` : 'Media',
        });
      }
    } catch (err) {
      console.warn('Share error:', err);
    }
  };

  const handleSaveMedia = async () => {
    Haptics.selectionAsync();
    try {
      if (Platform.OS === 'web') {
        const link = document.createElement('a');
        link.href = activeMediaUrl;
        link.download = `media_${Date.now()}.${isVideo ? 'mp4' : 'jpg'}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setShowToast('Download started');
        setTimeout(() => setShowToast(null), 2500);
        return;
      }

      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Please grant photo library permissions to save media to your device.');
        return;
      }

      const fileUri = await downloadMediaToCache(activeMediaUrl);
      await MediaLibrary.saveToLibraryAsync(fileUri);

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setShowToast(isVideo ? 'Video saved to Gallery' : 'Photo saved to Photos');
      setTimeout(() => setShowToast(null), 2500);
    } catch (err) {
      console.warn('Save media error:', err);
      Alert.alert('Save Failed', 'Could not save media to device library.');
    }
  };

  return (
    <>
    <AutoSaveMediaOnView enabled={!ephemeral} visible={visible} uri={activeMediaUrl} isVideo={isVideo} />
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor="transparent"
      />
      <KeyboardAvoidingView
        style={[styles.outerRoot, { backgroundColor: canvasBackground }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Main Curved Media Scene */}
        <View
          style={[
            styles.curvedMediaScene,
            {
              backgroundColor: '#000000',
              borderBottomLeftRadius: curveRadius,
              borderBottomRightRadius: curveRadius,
            },
          ]}
        >
          {/* Ambient blurred backdrop for both photos and videos */}
          {Boolean(isVideo ? videoThumbnail : activeMediaUrl) && (
            <View
              style={[
                StyleSheet.absoluteFill,
                {
                  borderBottomLeftRadius: curveRadius,
                  borderBottomRightRadius: curveRadius,
                  overflow: 'hidden',
                },
              ]}
              pointerEvents="none"
            >
              <Image
                source={isVideo ? videoThumbnail : { uri: activeMediaUrl }}
                style={[
                  StyleSheet.absoluteFill,
                  {
                    width: '100%',
                    height: '100%',
                    opacity: 0.85,
                    borderBottomLeftRadius: curveRadius,
                    borderBottomRightRadius: curveRadius,
                  },
                ]}
                contentFit="cover"
                cachePolicy="memory-disk"
                blurRadius={Platform.OS === 'ios' ? 36 : 22}
                autoplay={autoPlayGifs}
              />
              <BlurView
                intensity={Platform.OS === 'ios' ? 45 : 65}
                tint="dark"
                style={[
                  StyleSheet.absoluteFill,
                  {
                    borderBottomLeftRadius: curveRadius,
                    borderBottomRightRadius: curveRadius,
                    overflow: 'hidden',
                  },
                ]}
              />
              <View
                style={[
                  StyleSheet.absoluteFill,
                  {
                    backgroundColor: 'rgba(0, 0, 0, 0.35)',
                    borderBottomLeftRadius: curveRadius,
                    borderBottomRightRadius: curveRadius,
                  },
                ]}
              />
            </View>
          )}

          <Pressable
            onPress={handleCanvasPress}
            style={[
              styles.canvasPressable,
              {
                borderBottomLeftRadius: curveRadius,
                borderBottomRightRadius: curveRadius,
                overflow: 'hidden',
              },
            ]}
          >
            {isLoading && (
              <View style={styles.loadingWrap}>
                <ActivityIndicator size="large" color={colors.primary} />
              </View>
            )}

            {isVideo ? (
              <View
                pointerEvents="none"
                style={[
                  styles.fullMedia,
                  aspectRatio ? { aspectRatio } : undefined,
                ]}
              >
                <Video
                  ref={videoRef}
                  source={{ uri: activeMediaUrl }}
                  style={styles.fullMedia}
                  videoStyle={{
                    objectFit: 'contain',
                    width: '100%',
                    height: '100%',
                  } as any}
                  resizeMode={ResizeMode.CONTAIN}
                  useNativeControls={false}
                  shouldPlay={isPlaying}
                  isLooping
                  isMuted={isMuted}
                  onLoadStart={() => {
                    if (positionMillis === 0) setIsLoading(true);
                  }}
                  onLoad={(status: AVPlaybackStatus) => {
                    setIsLoading(false);
                    if (status.isLoaded && status.durationMillis) {
                      setDurationMillis(status.durationMillis);
                    }
                    startVideoAutoplay();
                    void videoRef.current?.generateThumbnailAsync?.(0.1)
                      .then((thumb: any) => {
                        if (thumb) setVideoThumbnail(thumb);
                      })
                      .catch(() => {});
                  }}
                  onReadyForDisplay={(event) => {
                    setIsLoading(false);
                    if (event.naturalSize?.width && event.naturalSize?.height) {
                      setAspectRatio(event.naturalSize.width / event.naturalSize.height);
                    }
                    startVideoAutoplay();
                    if (!videoThumbnail) {
                      void videoRef.current?.generateThumbnailAsync?.(0.1)
                        .then((thumb: any) => {
                          if (thumb) setVideoThumbnail(thumb);
                        })
                        .catch(() => {});
                    }
                  }}
                  onPlaybackStatusUpdate={(status: AVPlaybackStatus) => {
                    if (status.isLoaded) {
                      setIsLoading(false);
                      const nextPositionMillis = status.positionMillis || 0;
                      setPositionMillis(nextPositionMillis);
                      if (status.durationMillis) {
                        setDurationMillis(status.durationMillis);
                        animateProgress(nextPositionMillis, status.durationMillis);
                      }
                    }
                  }}
                />
              </View>
            ) : (
              <Image
                source={{ uri: activeMediaUrl }}
                style={[
                  styles.fullMedia,
                  aspectRatio ? { aspectRatio } : undefined,
                ]}
                contentFit="contain"
                cachePolicy="memory-disk"
                priority="high"
                transition={isImagePreloaded(activeMediaUrl) ? 0 : 120}
                autoplay={autoPlayGifs}
                onLoadStart={() => {
                  if (!isImagePreloaded(activeMediaUrl)) {
                    setIsLoading(true);
                  }
                }}
                onLoad={(event) => {
                  markImageLoaded(activeMediaUrl);
                  setIsLoading(false);
                  if (event.source?.width && event.source?.height) {
                    setAspectRatio(event.source.width / event.source.height);
                  }
                }}
              />
            )}

            {/* Navigation Arrows for multi-item / group */}
            {mediaItems.length > 1 && (
              <>
                {currentIndex > 0 && (
                  <Pressable
                    onPress={handlePrev}
                    style={[styles.stageNavBtn, compact && styles.stageNavBtnCompact, styles.stageNavLeft, compact && styles.stageNavLeftCompact]}
                    hitSlop={8}
                  >
                    <Ionicons name="chevron-back" size={compact ? 22 : 26} color="#FFFFFF" />
                  </Pressable>
                )}
                {currentIndex < mediaItems.length - 1 && (
                  <Pressable
                    onPress={handleNext}
                    style={[styles.stageNavBtn, compact && styles.stageNavBtnCompact, styles.stageNavRight, compact && styles.stageNavRightCompact]}
                    hitSlop={8}
                  >
                    <Ionicons name="chevron-forward" size={compact ? 22 : 26} color="#FFFFFF" />
                  </Pressable>
                )}
              </>
            )}

            {/* Big center play icon for video when paused or toggling */}
            {isVideo && !isLoading && !isPlaying && (
              <Pressable
                onPress={handlePlayVideo}
                style={({ pressed }) => [
                  styles.centerPlayBtn,
                  compact && styles.centerPlayBtnCompact,
                  { opacity: pressed ? 0.8 : 1 },
                ]}
                hitSlop={24}
                accessibilityRole="button"
                accessibilityLabel="Play video"
              >
                <Ionicons
                  name="play"
                  size={compact ? 30 : 36}
                  color="#FFFFFF"
                  style={{ marginLeft: 3 }}
                />
              </Pressable>
            )}
          </Pressable>

          {/* Top Header Overlay: Ephemeral badge on left, Close (+ Share & Save stacked underneath) on right */}
          <View
            pointerEvents="box-none"
            style={[
              styles.headerOverlay,
              compact && styles.headerOverlayCompact,
              {
                paddingTop: topInset,
                justifyContent: ephemeral ? 'space-between' : 'flex-end',
                alignItems: 'flex-start',
              },
            ]}
          >
            {ephemeral && (
              <View style={styles.ephemeralBadge}>
                <Ionicons name="flame" size={14} color={replyAccent} />
                <Text style={styles.ephemeralBadgeText}>{ephemeral.badgeText}</Text>
              </View>
            )}

            <View style={styles.headerRightStack}>
              <ModalCloseButton onPress={handleClose} />
              {!ephemeral && (
                <>
                  <Pressable
                    onPress={handleShare}
                    style={({ pressed }) => [
                      styles.topHoverBtn,
                      compact && styles.topHoverBtnCompact,
                      { opacity: pressed ? 0.72 : 1 },
                    ]}
                    hitSlop={6}
                    accessibilityLabel="Share media"
                  >
                    <Ionicons name="share-social-outline" size={compact ? 17 : 19} color="#FFFFFF" />
                  </Pressable>
                  <Pressable
                    onPress={handleSaveMedia}
                    style={({ pressed }) => [
                      styles.topHoverBtn,
                      compact && styles.topHoverBtnCompact,
                      { opacity: pressed ? 0.72 : 1 },
                    ]}
                    hitSlop={6}
                    accessibilityLabel="Save media"
                  >
                    <Ionicons name="download-outline" size={compact ? 17 : 19} color="#FFFFFF" />
                  </Pressable>
                </>
              )}
            </View>
          </View>

          {/* Toast Notification */}
          {Boolean(showToast) && (
            <View
              style={[
                styles.toastWrap,
                compact && styles.toastWrapCompact,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  top: topInset + (compact ? 50 : 64),
                },
              ]}
            >
              <Ionicons name="checkmark-circle" size={compact ? 16 : 18} color={colors.primary} />
              <Text
                style={[
                  styles.toastText,
                  compact && styles.toastTextCompact,
                  {
                    color: colors.foreground,
                    fontFamily: colors.systemFontFamily,
                  },
                ]}
              >
                {showToast}
              </Text>
            </View>
          )}

          {/* Bottom Inside-Canvas Controls (Caption & Video Progress Bar) */}
          {(isVideo || Boolean(activeCaption)) && (
            <View
              style={[
                styles.canvasBottomOverlay,
                compact && styles.canvasBottomOverlayCompact,
                { paddingBottom: bottomInset + (compact ? 10 : 14) },
              ]}
              pointerEvents="box-none"
            >
              {/* Optional Caption */}
              {Boolean(activeCaption) && (
                <View style={[styles.captionContainer, compact && styles.captionContainerCompact]}>
                  <Text
                    {...({ preserveFont: true } as any)}
                    style={[
                      styles.captionText,
                      compact && styles.captionTextCompact,
                      { fontFamily: colors.chatFontFamily },
                    ]}
                  >
                    {activeCaption}
                  </Text>
                </View>
              )}

              {/* Video Timeline Bar inside bottom of curved scene */}
              {isVideo && (
                <View style={[styles.videoPlayerBar, compact && styles.videoPlayerBarCompact]}>
                  <View
                    style={styles.progressBarWrapper}
                    onLayout={(e: LayoutChangeEvent) => setProgressWidth(e.nativeEvent.layout.width)}
                  >
                    <Pressable style={styles.progressBarHitArea} onPress={handleSeek}>
                      <View style={styles.progressTrackBackground}>
                        <Animated.View
                          style={[
                            styles.progressTrackFill,
                            {
                              width: animatedProgressWidth,
                              backgroundColor: colors.primary,
                            },
                          ]}
                        />
                      </View>
                      <Animated.View
                        style={[
                          styles.progressThumb,
                          {
                            left: animatedThumbLeft,
                            borderColor: colors.primary,
                          },
                        ]}
                      />
                    </Pressable>
                  </View>

                  <Text
                    style={[
                      styles.timeText,
                      compact && styles.timeTextCompact,
                      { fontFamily: colors.systemFontFamily },
                    ]}
                  >
                    {formatMillis(positionMillis)} / {formatMillis(durationMillis)}
                  </Text>

                  <Pressable
                    onPress={handleToggleMute}
                    style={({ pressed }) => [styles.mediaIconBtn, { opacity: pressed ? 0.7 : 1 }]}
                    hitSlop={8}
                  >
                    <Ionicons
                      name={isMuted ? 'volume-mute' : 'volume-high'}
                      size={compact ? 16 : 18}
                      color="#FFFFFF"
                    />
                  </Pressable>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Optional Ephemeral Reply Bar (for View Once / View Twice) */}
        {hasReplyBar && (
          <View
            style={[
              styles.ephemeralReplyFooter,
              {
                paddingBottom: emojiDrawerVisible ? 8 : bottomInset,
              },
            ]}
          >
            <View
              style={[
                styles.ephemeralReplyPill,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                },
              ]}
            >
              <TextInput
                ref={replyInputRef}
                style={[styles.ephemeralReplyInput, { color: colors.foreground }]}
                value={replyDraft}
                onChangeText={setReplyDraft}
                onFocus={() => setEmojiDrawerVisible(false)}
                placeholder={isVideo ? 'Reply to this video...' : 'Reply to this photo...'}
                placeholderTextColor={colors.mutedForeground}
                returnKeyType="send"
                onSubmitEditing={() => void handleSendReply()}
                editable={!sendingReply}
              />
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  if (emojiDrawerVisible) {
                    setEmojiDrawerVisible(false);
                    replyInputRef.current?.focus();
                  } else {
                    Keyboard.dismiss();
                    setEmojiDrawerVisible(true);
                  }
                }}
                style={({ pressed }) => [styles.ephemeralEmojiBtn, { opacity: pressed ? 0.65 : 1 }]}
                hitSlop={6}
              >
                {emojiDrawerVisible ? (
                  <KeyboardGlyphIcon size={19} color={colors.primary} />
                ) : (
                  <Ionicons name="happy-outline" size={20} color={colors.mutedForeground} />
                )}
              </Pressable>
            </View>

            <Pressable
              onPress={() => void handleSendReply()}
              disabled={!replyDraft.trim() || sendingReply}
              style={({ pressed }) => [
                styles.ephemeralSendCircle,
                {
                  backgroundColor: replyDraft.trim() ? replyAccent : colors.card,
                  opacity: !replyDraft.trim() ? 0.55 : pressed ? 0.8 : 1,
                },
              ]}
              hitSlop={8}
            >
              <Ionicons
                name="send"
                size={19}
                color={replyDraft.trim() ? '#FFFFFF' : colors.mutedForeground}
                style={{ marginLeft: 2 }}
              />
            </Pressable>
          </View>
        )}

        {hasReplyBar && emojiDrawerVisible && (
          <View style={{ paddingHorizontal: 10, paddingBottom: Math.max(insets.bottom, 12) }}>
            <EmojiKeyboardDrawer
              visible={emojiDrawerVisible}
              activeAccent={replyAccent}
              onInsertEmoji={(emoji: string) => setReplyDraft((prev) => `${prev}${emoji}`)}
              onBackspace={() => setReplyDraft((prev) => Array.from(prev).slice(0, -1).join(''))}
            />
          </View>
        )}
      </KeyboardAvoidingView>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  outerRoot: {
    flex: 1,
  },
  curvedMediaScene: {
    flex: 1,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: 'hidden',
    position: 'relative',
  },
  canvasPressable: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullMedia: {
    maxWidth: '100%',
    maxHeight: '100%',
    width: '100%',
    height: '100%',
  },
  loadingWrap: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 2,
  },
  centerPlayBtn: {
    position: 'absolute',
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 5,
  },
  headerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 0,
    backgroundColor: 'transparent',
    zIndex: 10,
  },
  headerRightStack: {
    flexDirection: 'column',
    alignItems: 'center',
    gap: 10,
  },
  topHoverBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topHoverBtnCompact: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  ephemeralBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  ephemeralBadgeText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
  },
  ephemeralReplyFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  ephemeralReplyPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 46,
    borderRadius: 23,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 16,
    paddingRight: 8,
    gap: 6,
  },
  ephemeralReplyInput: {
    flex: 1,
    fontSize: 14.5,
    paddingVertical: 6,
  },
  ephemeralEmojiBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ephemeralSendCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerMeta: {
    flex: 1,
    marginRight: 16,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 16,
  },
  headerSubtitle: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 12,
    marginTop: 2,
  },
  toastWrap: {
    position: 'absolute',
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    zIndex: 30,
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 8,
  },
  toastText: {
    fontSize: 13,
  },
  canvasBottomOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingBottom: 18,
    paddingTop: 16,
    backgroundColor: 'transparent',
    zIndex: 10,
  },
  captionContainer: {
    marginBottom: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignSelf: 'center',
    maxWidth: '90%',
  },
  captionText: {
    color: '#FFFFFF',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  videoPlayerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 14,
    paddingRight: 10,
    paddingVertical: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    borderRadius: 20,
  },
  mediaIconBtn: {
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  progressBarWrapper: {
    flex: 1,
    height: 20,
    justifyContent: 'center',
  },
  progressBarHitArea: {
    width: '100%',
    height: 20,
    justifyContent: 'center',
    position: 'relative',
  },
  progressTrackBackground: {
    width: '100%',
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    overflow: 'hidden',
  },
  progressTrackFill: {
    height: '100%',
    borderRadius: 2,
  },
  progressThumb: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    top: 4,
    marginLeft: -6,
  },
  timeText: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 11,
    minWidth: 68,
    textAlign: 'center',
  },
  bottomFooterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 14,
    paddingHorizontal: 40,
  },
  footerActionBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  footerActionLabel: {
    fontSize: 10.5,
  },
  stageNavBtn: {
    position: 'absolute',
    top: '50%',
    marginTop: -22,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 20,
  },
  stageNavLeft: {
    left: 14,
  },
  stageNavRight: {
    right: 14,
  },
  centerPlayBtnCompact: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  headerOverlayCompact: {
    paddingHorizontal: 12,
  },
  toastWrapCompact: {
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 6,
  },
  toastTextCompact: {
    fontSize: 12,
  },
  canvasBottomOverlayCompact: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    paddingTop: 12,
  },
  captionContainerCompact: {
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  captionTextCompact: {
    fontSize: 13,
    lineHeight: 18,
  },
  videoPlayerBarCompact: {
    gap: 8,
    paddingLeft: 10,
    paddingRight: 8,
    paddingVertical: 6,
    borderRadius: 16,
  },
  timeTextCompact: {
    fontSize: 10.5,
    minWidth: 60,
  },
  bottomFooterBarCompact: {
    paddingTop: 12,
    paddingHorizontal: 32,
  },
  footerActionBtnCompact: {
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  footerActionLabelCompact: {
    fontSize: 10,
  },
  stageNavBtnCompact: {
    marginTop: -18,
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  stageNavLeftCompact: {
    left: 10,
  },
  stageNavRightCompact: {
    right: 10,
  },
});
