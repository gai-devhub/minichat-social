import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, StatusBar, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppVideo as Video, ResizeMode, VideoStillFrame } from '@/components/common/AppVideo';
import { EmojiKeyboardDrawer, KeyboardGlyphIcon } from '@/components/EmojiKeyboardDrawer';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { useColors } from '@/hooks/useColors';

export interface StatusMediaPreviewItem {
  uri: string;
  type: 'image' | 'video';
}

interface StatusMediaPreviewModalProps {
  visible: boolean;
  items: StatusMediaPreviewItem[];
  activeIndex: number;
  captions: Record<number, string>;
  onClose: () => void;
  onSelectIndex: (index: number) => void;
  onChangeCaption: (index: number, caption: string) => void;
  onRemove: (index: number) => void;
  onAddMore: () => void;
  onConfirm: () => void;
  isSending?: boolean;
}

export function StatusMediaPreviewModal({
  visible,
  items,
  activeIndex,
  captions,
  onClose,
  onSelectIndex,
  onChangeCaption,
  onRemove,
  onAddMore,
  onConfirm,
  isSending = false,
}: StatusMediaPreviewModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const insets = useSafeAreaInsets();
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [isVideoReady, setIsVideoReady] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [isImageReady, setIsImageReady] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [emojiPickerVisible, setEmojiPickerVisible] = useState(false);
  const sendButtonScale = useRef(new Animated.Value(1)).current;
  const activeVideoRef = useRef<any>(null);
  const activeItem = items[activeIndex];
  const topInset = Math.max(insets.top, Platform.OS === 'ios' ? 52 : (StatusBar.currentHeight || 44)) + 8;
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'web' ? 20 : 16) + 4;
  const canvasBackground = colors.scheme === 'light' ? '#E6E1D7' : '#0D161C';

  const toggleActiveVideoPlayback = () => {
    if (activeItem?.type !== 'video' || !isVideoReady || videoError) return;
    const willPlay = !isVideoPlaying;
    setIsVideoPlaying(willPlay);
    if (willPlay) {
      void activeVideoRef.current?.playAsync?.();
    } else {
      void activeVideoRef.current?.pauseAsync?.();
    }
  };

  useEffect(() => {
    setIsVideoPlaying(Boolean(visible && activeItem?.type === 'video'));
    setIsVideoReady(false);
    setVideoError(null);
    setIsImageReady(false);
    setImageError(false);
  }, [activeIndex, activeItem?.uri, activeItem?.type, visible]);

  useEffect(() => {
    if (!visible) setEmojiPickerVisible(false);
  }, [visible]);

  if (!visible || !activeItem) return null;

  return (
    <View style={[StyleSheet.absoluteFill, styles.outerRoot, { backgroundColor: canvasBackground }]}>
      <View
        style={[
          styles.mediaScene,
          {
            borderBottomLeftRadius: compact ? 26 : 36,
            borderBottomRightRadius: compact ? 26 : 36,
          },
        ]}
      >
        {Boolean(activeItem.uri) && (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Image
              source={{ uri: activeItem.uri }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              blurRadius={Platform.OS === 'ios' ? 36 : 22}
            />
            <BlurView
              intensity={Platform.OS === 'ios' ? 50 : 70}
              tint="dark"
              style={StyleSheet.absoluteFill}
            />
            <View
              style={[
                StyleSheet.absoluteFill,
                styles.backdropShade,
                {
                  borderBottomLeftRadius: compact ? 26 : 36,
                  borderBottomRightRadius: compact ? 26 : 36,
                },
              ]}
            />
          </View>
        )}

        <View style={[styles.header, { paddingTop: topInset, paddingHorizontal: compact ? 12 : 16 }]}>
          <ModalCloseButton
            onPress={onClose}
          />
        </View>

        <View style={styles.mediaStage}>
          {activeItem.type === 'video' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isVideoPlaying ? 'Pause video preview' : 'Play video preview'}
              onPress={toggleActiveVideoPlayback}
              style={styles.mediaFrame}
            >
              <Video
                ref={activeVideoRef}
                source={{ uri: activeItem.uri }}
                style={styles.mainMedia}
                contentFit="cover"
                resizeMode={ResizeMode.COVER}
                shouldPlay={isVideoPlaying}
                isLooping
                isMuted={false}
                onLoadStart={() => {
                  setIsVideoReady(false);
                  setVideoError(null);
                }}
                onLoad={() => setIsVideoReady(true)}
                onError={(error) => {
                  setVideoError(error instanceof Error ? error.message : 'This video could not be loaded.');
                  setIsVideoPlaying(false);
                }}
              />
              {!isVideoReady || videoError ? (
                <View style={styles.playOverlay} pointerEvents="none">
                  {videoError ? (
                    <Text style={styles.videoErrorText}>{videoError}</Text>
                  ) : (
                    <ActivityIndicator size="large" color="#FFFFFF" />
                  )}
                </View>
              ) : !isVideoPlaying ? (
                <View style={styles.playOverlay} pointerEvents="box-none">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={isVideoPlaying ? 'Pause video preview' : 'Play video preview'}
                    onPress={(event) => {
                      event.stopPropagation();
                      toggleActiveVideoPlayback();
                    }}
                    style={[
                      styles.videoPlaybackButton,
                      {
                        width: compact ? 52 : 64,
                        height: compact ? 52 : 64,
                        borderRadius: compact ? 26 : 32,
                      },
                    ]}
                  >
                    <Ionicons name="play" size={compact ? 28 : 36} color="#FFFFFF" style={{ marginLeft: 3 }} />
                  </Pressable>
                </View>
              ) : null}
            </Pressable>
          ) : (
            <View style={styles.mediaFrame}>
              <Image
                key={activeItem.uri}
                source={{ uri: activeItem.uri }}
                style={styles.mainMedia}
                contentFit="contain"
                cachePolicy="memory-disk"
                transition={200}
                onLoad={() => setIsImageReady(true)}
                onError={() => {
                  setImageError(true);
                  setIsImageReady(false);
                }}
              />
              {!isImageReady && (
                <View style={styles.playOverlay} pointerEvents="none">
                  {imageError ? (
                    <Text style={styles.videoErrorText}>This image could not be loaded.</Text>
                  ) : (
                    <ActivityIndicator size="large" color="#FFFFFF" />
                  )}
                </View>
              )}
            </View>
          )}
          {items.length > 1 && (
            <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
              {activeIndex > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Previous media"
                  onPress={() => onSelectIndex(activeIndex - 1)}
                  style={[
                    styles.stageNavBtn,
                    styles.stageNavLeft,
                    {
                      width: compact ? 36 : 44,
                      height: compact ? 36 : 44,
                      borderRadius: compact ? 18 : 22,
                      marginTop: compact ? -18 : -22,
                      left: compact ? 8 : 12,
                    },
                  ]}
                >
                  <Ionicons name="chevron-back" size={compact ? 20 : 24} color="#FFFFFF" />
                </Pressable>
              )}
              {activeIndex < items.length - 1 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Next media"
                  onPress={() => onSelectIndex(activeIndex + 1)}
                  style={[
                    styles.stageNavBtn,
                    styles.stageNavRight,
                    {
                      width: compact ? 36 : 44,
                      height: compact ? 36 : 44,
                      borderRadius: compact ? 18 : 22,
                      marginTop: compact ? -18 : -22,
                      right: compact ? 8 : 12,
                    },
                  ]}
                >
                  <Ionicons name="chevron-forward" size={compact ? 20 : 24} color="#FFFFFF" />
                </Pressable>
              )}
            </View>
          )}
        </View>

          {/* Thumbnail Strip overlaid on the media */}
          <View style={[styles.thumbnailStrip, { bottom: compact ? 10 : 16 }]}>
            <FlatList
              data={items}
              horizontal
              keyExtractor={(item, index) => `${item.uri}_${index}`}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[
                styles.thumbnailList,
                { paddingHorizontal: compact ? 10 : 14, gap: compact ? 6 : 8 },
              ]}
              renderItem={({ item, index }) => (
                <View style={[styles.thumbnailWrapper, { paddingTop: compact ? 5 : 6, paddingRight: compact ? 5 : 6 }]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Preview item ${index + 1}`}
                    onPress={() => {
                      if (index === activeIndex && item.type === 'video') {
                        toggleActiveVideoPlayback();
                        return;
                      }
                      onSelectIndex(index);
                    }}
                    style={[
                      styles.thumbnail,
                      {
                        borderColor: index === activeIndex ? colors.primary : colors.border,
                        width: compact ? 44 : 52,
                        height: compact ? 44 : 52,
                        borderRadius: compact ? 11 : 14,
                      },
                      index === activeIndex && styles.thumbnailActive,
                    ]}
                  >
                    {item.type === 'video' ? (
                      <View style={styles.videoThumbnail}>
                        <VideoStillFrame
                          uri={item.uri}
                          style={StyleSheet.absoluteFill}
                          contentFit="cover"
                        />
                        <View style={styles.videoThumbnailPlay}>
                          <Ionicons name="play" size={compact ? 11 : 13} color="#FFFFFF" />
                        </View>
                      </View>
                    ) : (
                      <Image source={{ uri: item.uri }} style={styles.thumbnailImage} contentFit="cover" />
                    )}
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove item ${index + 1}`}
                    onPress={() => onRemove(index)}
                    style={[
                      styles.removeThumbnail,
                      {
                        borderColor: colors.border,
                        width: compact ? 17 : 20,
                        height: compact ? 17 : 20,
                        borderRadius: compact ? 8.5 : 10,
                      },
                    ]}
                    hitSlop={6}
                  >
                    <Ionicons name="close" size={compact ? 10 : 12} color="#FFFFFF" />
                  </Pressable>
                </View>
              )}
              ListFooterComponent={(
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add more photos or videos"
                  onPress={onAddMore}
                  style={[
                    styles.addThumbnail,
                    {
                      borderColor: colors.border,
                      width: compact ? 44 : 52,
                      height: compact ? 44 : 52,
                      marginTop: compact ? 5 : 6,
                      borderRadius: compact ? 11 : 14,
                    },
                  ]}
                >
                  <Ionicons name="add" size={compact ? 17 : 20} color="#FFFFFF" />
                  <Text style={[styles.addThumbnailText, { fontFamily: colors.systemFontFamilyBold, fontSize: compact ? 8.5 : 9.5 }]}>Add</Text>
                </Pressable>
              )}
            />
          </View>
        </View>{/* end mediaScene */}

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View
          style={[
            styles.actionSection,
            {
              paddingHorizontal: compact ? 12 : 16,
              paddingTop: compact ? 8 : 10,
              paddingBottom: emojiPickerVisible ? 0 : bottomInset,
            },
          ]}
        >
          <View style={[styles.captionAndConfirmRow, { gap: compact ? 8 : 10 }]}>
            <View
              style={[
                styles.captionWrapper,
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
                value={captions[activeIndex] || ''}
                onChangeText={(text) => onChangeCaption(activeIndex, text)}
                placeholder=""
                style={[
                  styles.captionInput,
                  {
                    color: colors.foreground,
                    paddingRight: compact ? 28 : 34,
                    fontSize: compact ? 14 : 16,
                    lineHeight: compact ? 18 : 20,
                  },
                ]}
                multiline={false}
                returnKeyType="done"
                textAlignVertical="center"
                maxLength={500}
              />
              {!captions[activeIndex] && (
                <View
                  pointerEvents="none"
                  style={[
                    styles.captionPlaceholder,
                    { left: compact ? 12 : 16, right: compact ? 34 : 42 },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      color: colors.scheme === 'light' ? '#5F6765' : colors.mutedForeground,
                      fontSize: compact ? 14 : 16,
                      lineHeight: compact ? 18 : 20,
                    }}
                  >
                    Add a caption...
                  </Text>
                </View>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={emojiPickerVisible ? 'Close emoji picker' : 'Open emoji picker'}
                onPress={() => {
                  Keyboard.dismiss();
                  setEmojiPickerVisible((open) => !open);
                }}
                style={[styles.captionEmojiIcon, { right: compact ? 8 : 12, width: compact ? 24 : 28 }]}
                hitSlop={8}
              >
                {emojiPickerVisible ? (
                  <KeyboardGlyphIcon size={compact ? 17 : 20} color={colors.primary} />
                ) : (
                  <Ionicons name="happy-outline" size={compact ? 17 : 20} color={colors.mutedForeground} />
                )}
              </Pressable>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isSending ? 'Sending status' : 'Send status'}
              accessibilityState={{ disabled: isSending, busy: isSending }}
              onPress={onConfirm}
              disabled={isSending}
              onPressIn={() => {
                Animated.spring(sendButtonScale, {
                  toValue: 0.9,
                  friction: 5,
                  tension: 180,
                  useNativeDriver: true,
                }).start();
              }}
              onPressOut={() => {
                Animated.spring(sendButtonScale, {
                  toValue: 1,
                  friction: 5,
                  tension: 180,
                  useNativeDriver: true,
                }).start();
              }}
              style={[
                styles.confirmButton,
                {
                  backgroundColor: colors.primary,
                  opacity: isSending ? 0.85 : 1,
                  width: compact ? 36 : 44,
                  height: compact ? 36 : 44,
                  borderRadius: compact ? 18 : 22,
                },
              ]}
              hitSlop={6}
            >
              {isSending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Animated.View style={{ transform: [{ scale: sendButtonScale }] }}>
                  <Ionicons name="send" size={compact ? 16 : 18} color="#FFFFFF" style={styles.sendIcon} />
                </Animated.View>
              )}
            </Pressable>
          </View>
        </View>
        <View style={{ paddingBottom: emojiPickerVisible ? bottomInset : 0 }}>
          <EmojiKeyboardDrawer
            visible={emojiPickerVisible}
            activeAccent={colors.primary}
            onInsertEmoji={(emoji) => onChangeCaption(activeIndex, `${captions[activeIndex] || ''}${emoji}`)}
            onBackspace={() => {
              const chars = Array.from(captions[activeIndex] || '');
              chars.pop();
              onChangeCaption(activeIndex, chars.join(''));
            }}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  outerRoot: {
    flex: 1,
    justifyContent: 'space-between',
  },
  mediaScene: {
    flex: 1,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  backdropShade: {
    backgroundColor: 'rgba(0,0,0,0.42)',
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingBottom: 0,
    backgroundColor: 'transparent',
  },
  headerTitles: {
    flex: 1,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 16,
  },
  headerSubtitle: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12,
    marginTop: 1,
  },
  mediaStage: {
    flex: 1,
    alignSelf: 'stretch',
    position: 'relative',
  },
  stageNavBtn: {
    position: 'absolute',
    top: '50%',
    marginTop: -22,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 15,
  },
  stageNavLeft: { left: 12 },
  stageNavRight: { right: 12 },
  mediaFrame: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mainMedia: {
    width: '100%',
    height: '100%',
  },
  playOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  videoPlaybackButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  videoErrorText: {
    color: '#FFFFFF',
    fontSize: 14,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  thumbnailStrip: {
    position: 'absolute',
    bottom: 16,
    left: 0,
    right: 0,
    zIndex: 20,
  },
  thumbnailList: {
    paddingHorizontal: 14,
    gap: 8,
    alignItems: 'center',
  },
  thumbnailWrapper: {
    position: 'relative',
    paddingTop: 6,
    paddingRight: 6,
  },
  thumbnail: {
    width: 52,
    height: 52,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1.5,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  thumbnailActive: {
    borderWidth: 2.5,
    transform: [{ scale: 1.06 }],
  },
  thumbnailImage: {
    width: '100%',
    height: '100%',
  },
  videoThumbnail: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: '#101820',
  },
  videoThumbnailPlay: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  removeThumbnail: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0F172A',
    zIndex: 20,
  },
  addThumbnail: {
    width: 52,
    height: 52,
    marginTop: 6,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    backgroundColor: 'rgba(255,255,255,0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 1,
  },
  addThumbnailText: {
    fontSize: 9.5,
    color: '#FFFFFF',
  },
  actionSection: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  captionAndConfirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  captionWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 16,
    paddingRight: 8,
    height: 44,
  },
  captionInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    lineHeight: 20,
    borderWidth: 0,
    padding: 0,
    paddingVertical: 0,
    paddingTop: 0,
    paddingBottom: 0,
    textAlignVertical: 'center',
    includeFontPadding: false,
    height: '100%',
    alignSelf: 'center',
    textShadowColor: 'transparent',
    textShadowRadius: 0,
  },
  captionPlaceholder: {
    position: 'absolute',
    left: 16,
    right: 42,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  captionEmojiIcon: {
    position: 'absolute',
    right: 12,
    top: 0,
    bottom: 0,
    width: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendIcon: {
    marginLeft: 2,
  },
});
