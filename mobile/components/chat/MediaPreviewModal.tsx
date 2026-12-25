import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { AppVideo as Video, ResizeMode, VideoStillFrame } from '@/components/common/AppVideo';
type AVPlaybackStatus = any;
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useRef, useState } from 'react';
import {
  Dimensions, Animated, FlatList, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, StatusBar, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmojiKeyboardDrawer, KeyboardGlyphIcon } from '@/components/chat/EmojiKeyboardDrawer';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { useColors } from '@/hooks/useColors';
import { type EphemeralViewLimit } from '@/utils/chatEnhancements';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export interface SelectedMediaItem {
  id: string;
  uri: string;
  type: 'image' | 'video' | 'audio' | 'document' | 'contact';
  name?: string;
  contact?: {
    name: string;
    phone?: string;
    email?: string;
    note?: string;
  };
  caption?: string;
  viewLimit?: EphemeralViewLimit | null;
}

export interface MediaPreviewModalProps {
  visible: boolean;
  items: SelectedMediaItem[];
  onClose: () => void;
  onSend: (items: SelectedMediaItem[]) => void;
  onAddMore?: () => void;
  recipientName?: string;
  activeAccent?: string;
  defaultViewLimit?: EphemeralViewLimit | null;
}

export function MediaPreviewModal({
  visible,
  items: initialItems,
  onClose,
  onSend,
  onAddMore,
  activeAccent,
  defaultViewLimit = null,
}: MediaPreviewModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const isDark = colors.scheme === 'dark';
  const insets = useSafeAreaInsets();
  const accentColor = activeAccent || colors.primary;

  const [items, setItems] = useState<SelectedMediaItem[]>(initialItems);
  const [activeIndex, setActiveIndex] = useState(0);
  const [captions, setCaptions] = useState<{ [id: string]: string }>({});
  const [viewLimit, setViewLimit] = useState<EphemeralViewLimit | null>(defaultViewLimit ?? null);
  const [emojiModalVisible, setEmojiModalVisible] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [positionMillis, setPositionMillis] = useState(0);
  const [durationMillis, setDurationMillis] = useState(0);

  const videoRef = useRef<any>(null);
  const thumbListRef = useRef<FlatList>(null);
  const captionInputRef = useRef<any>(null);
  const sendButtonScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    setItems(initialItems);
    setActiveIndex(0);
    const initialCaptions: { [id: string]: string } = {};
    initialItems.forEach((it) => {
      if (it.caption) initialCaptions[it.id] = it.caption;
    });
    setCaptions(initialCaptions);
    setViewLimit(defaultViewLimit ?? null);
    setEmojiModalVisible(false);
  }, [initialItems, visible, defaultViewLimit]);

  useEffect(() => {
    const activeItem = items[activeIndex] || items[0];
    const activeIsVideo = activeItem?.type === 'video' || /\.(mp4|mov|webm|m4v)$/i.test(activeItem?.uri || '');
    setIsPlaying(visible && activeIsVideo);
    setPositionMillis(0);
    setDurationMillis(0);
  }, [activeIndex, items, visible]);

  if (!visible || items.length === 0) return null;

  const currentItem = items[activeIndex] || items[0];
  const isVideo = currentItem?.type === 'video' || /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(currentItem?.uri || '');
  const isDoc = currentItem?.type === 'document';
  const isContact = currentItem?.type === 'contact';
  const isAudio = currentItem?.type === 'audio';

  const curveRadius = compact ? 26 : 36;
  const topInset = Math.max(insets.top, Platform.OS === 'ios' ? 52 : (StatusBar.currentHeight || 44)) + (compact ? 4 : 8);
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'web' ? 20 : 16) + (compact ? 2 : 4);
  const canvasBackground = colors.scheme === 'light' ? '#E6E1D7' : '#0D161C';

  const handleRemoveItem = (indexToRemove: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const nextItems = items.filter((_, idx) => idx !== indexToRemove);
    if (nextItems.length === 0) {
      onClose();
      return;
    }
    setItems(nextItems);
    if (activeIndex >= nextItems.length) {
      setActiveIndex(nextItems.length - 1);
    }
  };

  const handleCaptionChange = (text: string) => {
    if (!currentItem) return;
    setCaptions((prev) => ({ ...prev, [currentItem.id]: text }));
  };

  const handleInsertEmoji = (emoji: string) => {
    if (!currentItem) return;
    setCaptions((prev) => {
      const existing = prev[currentItem.id] || '';
      const next = `${existing}${emoji}`.slice(0, 500);
      return { ...prev, [currentItem.id]: next };
    });
  };

  const handleEmojiBackspace = () => {
    if (!currentItem) return;
    setCaptions((prev) => {
      const existing = prev[currentItem.id] || '';
      if (!existing) return prev;
      const chars = Array.from(existing);
      chars.pop();
      return { ...prev, [currentItem.id]: chars.join('') };
    });
  };

  const handleSendAll = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    const finalItems = items.map((it) => ({
      ...it,
      caption: captions[it.id]?.trim() || undefined,
      viewLimit,
    }));
    onSend(finalItems);
    onClose();
  };

  const handleTogglePlay = async () => {
    Haptics.selectionAsync();
    if (!videoRef.current) return;
    if (isPlaying) {
      await videoRef.current.pauseAsync();
      setIsPlaying(false);
    } else {
      if (durationMillis > 0 && positionMillis >= durationMillis - 100) {
        await videoRef.current.setPositionAsync(0);
      }
      await videoRef.current.playAsync();
      setIsPlaying(true);
    }
  };

  const handleAddMore = async () => {
    Haptics.selectionAsync();
    const remainingSlots = 10 - items.length;
    if (remainingSlots <= 0) return;

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        quality: 0.85,
        allowsEditing: false,
        allowsMultipleSelection: true,
        selectionLimit: remainingSlots,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const newItems: SelectedMediaItem[] = result.assets.slice(0, remainingSlots).map((asset, idx) => {
          const isVideo = asset.type === 'video' || /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(asset.uri);
          return {
            id: `add_${Date.now()}_${idx}_${Math.random()}`,
            uri: asset.uri,
            type: isVideo ? 'video' : 'image',
            name: asset.fileName || (isVideo ? 'Video' : 'Photo'),
          };
        });

        const updated = [...items, ...newItems];
        setItems(updated);
        setActiveIndex(items.length);
        thumbListRef.current?.scrollToIndex({ index: items.length, animated: true, viewPosition: 0.5 });
      }
    } catch (err) {
      console.warn('Could not launch image picker:', err);
      onAddMore?.();
    }
  };

  const handleSelectThumbnail = (index: number) => {
    Haptics.selectionAsync();
    setActiveIndex(index);
    thumbListRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" />
      <View style={[styles.outerRoot, { backgroundColor: canvasBackground }]}>
        {/* Main Curved Media Scene (Signature curve over the canvas footer) */}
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
          {/* Ambient Frosted Blurred Backdrop */}
          {Boolean(currentItem?.uri) && !isDoc && !isContact && (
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
              {isVideo ? (
                <VideoStillFrame
                  uri={currentItem.uri}
                  style={[
                    StyleSheet.absoluteFill,
                    {
                      width: '100%',
                      height: '100%',
                      borderBottomLeftRadius: curveRadius,
                      borderBottomRightRadius: curveRadius,
                    },
                  ]}
                  contentFit="cover"
                  blurRadius={Platform.OS === 'ios' ? 36 : 22}
                />
              ) : (
                <Image
                  source={{ uri: currentItem.uri }}
                  style={[
                    StyleSheet.absoluteFill,
                    {
                      width: '100%',
                      height: '100%',
                      borderBottomLeftRadius: curveRadius,
                      borderBottomRightRadius: curveRadius,
                    },
                  ]}
                  contentFit="cover"
                  blurRadius={Platform.OS === 'ios' ? 36 : 22}
                />
              )}
              <BlurView
                intensity={Platform.OS === 'ios' ? 40 : 50}
                tint="default"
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
                    backgroundColor: 'rgba(0, 0, 0, 0.42)',
                    borderBottomLeftRadius: curveRadius,
                    borderBottomRightRadius: curveRadius,
                  },
                ]}
              />
            </View>
          )}

          {/* Fixed header controls */}
          <View style={[styles.headerOverlay, compact && styles.headerOverlayCompact, { paddingTop: topInset }]}>
            <View style={[styles.headerRight, compact && styles.headerRightCompact]}>
              <ModalCloseButton
                onPress={onClose}
              />
            </View>
          </View>

          {/* Main Media Stage Area */}
          <View style={styles.mediaStageContainer}>
            {isVideo ? (
              <View style={styles.mediaFrame}>
                <Video
                  ref={videoRef}
                  source={{ uri: currentItem.uri }}
                  style={styles.mainMediaContent}
                  videoStyle={{ objectFit: 'cover', width: '100%', height: '100%' } as any}
                  resizeMode={ResizeMode.COVER}
                  useNativeControls={false}
                  shouldPlay={isPlaying}
                  isLooping
                  isMuted={isMuted}
                  positionMillis={100}
                  onLoad={(status: AVPlaybackStatus) => {
                    if (status.isLoaded && status.durationMillis) {
                      setDurationMillis(status.durationMillis);
                    }
                  }}
                  onPlaybackStatusUpdate={(status: AVPlaybackStatus) => {
                    if (status.isLoaded) {
                      setPositionMillis(status.positionMillis || 0);
                      if (status.durationMillis) {
                        setDurationMillis(status.durationMillis);
                      }
                    }
                  }}
                />
                <Pressable onPress={handleTogglePlay} style={styles.centerPlayOverlay}>
                  {!isPlaying && (
                    <View style={[styles.largePlayBtn, compact && styles.largePlayBtnCompact]}>
                      <Ionicons name="play" size={compact ? 30 : 36} color="#FFFFFF" style={{ marginLeft: 3 }} />
                    </View>
                  )}
                </Pressable>
              </View>
            ) : isContact ? (
              <View style={[styles.cardStageFrame, compact && styles.cardStageFrameCompact, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={[styles.largeIconCircle, compact && styles.largeIconCircleCompact, { backgroundColor: 'rgba(129, 140, 248, 0.2)' }]}>
                  <Ionicons name="person" size={compact ? 38 : 48} color="#818CF8" />
                </View>
                <Text style={[styles.cardStageTitle, compact && styles.cardStageTitleCompact, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                  {currentItem.name || 'Shared Contact'}
                </Text>
                <Text style={[styles.cardStageSub, compact && styles.cardStageSubCompact, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                  Contact Card
                </Text>
              </View>
            ) : isDoc ? (
              <View style={[styles.cardStageFrame, compact && styles.cardStageFrameCompact, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={[styles.largeIconCircle, compact && styles.largeIconCircleCompact, { backgroundColor: accentColor + '20' }]}>
                  <Ionicons name="document-text" size={compact ? 38 : 48} color={accentColor} />
                </View>
                <Text style={[styles.cardStageTitle, compact && styles.cardStageTitleCompact, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]} numberOfLines={2}>
                  {currentItem.name || 'Document'}
                </Text>
                <Text style={[styles.cardStageSub, compact && styles.cardStageSubCompact, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                  Attached Document
                </Text>
              </View>
            ) : isAudio ? (
              <View style={[styles.cardStageFrame, compact && styles.cardStageFrameCompact, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={[styles.largeIconCircle, compact && styles.largeIconCircleCompact, { backgroundColor: 'rgba(56, 189, 248, 0.2)' }]}>
                  <Ionicons name="mic" size={compact ? 38 : 48} color="#38BDF8" />
                </View>
                <Text style={[styles.cardStageTitle, compact && styles.cardStageTitleCompact, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                  {currentItem.name || 'Audio Recording'}
                </Text>
                <Text style={[styles.cardStageSub, compact && styles.cardStageSubCompact, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                  Voice Note
                </Text>
              </View>
            ) : (
              <View style={styles.mediaFrame} pointerEvents="none">
                <Image source={{ uri: currentItem.uri }} style={styles.mainMediaContent} contentFit="contain" transition={200} />
              </View>
            )}

            {/* Navigation Arrows for multi-item */}
            {items.length > 1 && (
              <>
                {activeIndex > 0 && (
                  <Pressable
                    onPress={() => handleSelectThumbnail(activeIndex - 1)}
                    style={[styles.stageNavBtn, compact && styles.stageNavBtnCompact, styles.stageNavLeft, compact && styles.stageNavLeftCompact]}
                  >
                    <Ionicons name="chevron-back" size={compact ? 20 : 24} color="#FFFFFF" />
                  </Pressable>
                )}
                {activeIndex < items.length - 1 && (
                  <Pressable
                    onPress={() => handleSelectThumbnail(activeIndex + 1)}
                    style={[styles.stageNavBtn, compact && styles.stageNavBtnCompact, styles.stageNavRight, compact && styles.stageNavRightCompact]}
                  >
                    <Ionicons name="chevron-forward" size={compact ? 20 : 24} color="#FFFFFF" />
                  </Pressable>
                )}
              </>
            )}

            {/* Horizontal Thumbnail Strip overlaid on the media */}
            <View style={[styles.thumbnailStripWrap, compact && styles.thumbnailStripWrapCompact]}>
              <FlatList
                ref={thumbListRef}
                data={items}
                keyExtractor={(it, idx) => `${it.id || it.uri}_${idx}`}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={[styles.thumbnailListContent, compact && styles.thumbnailListContentCompact]}
                renderItem={({ item: thumbItem, index }) => {
                  const isSelected = index === activeIndex;
                  const isThumbVideo =
                    thumbItem.type === 'video' || /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(thumbItem.uri);

                  return (
                  <View style={[styles.thumbWrapper, compact && styles.thumbWrapperCompact]}>
                    <Pressable
                      onPress={() => handleSelectThumbnail(index)}
                      style={[
                        styles.thumbItemBox,
                        compact && styles.thumbItemBoxCompact,
                        { borderColor: isSelected ? accentColor : colors.border },
                        isSelected && [styles.thumbItemBoxActive, { borderColor: accentColor }],
                      ]}
                    >
                      {thumbItem.type === 'contact' ? (
                        <View style={styles.thumbPlaceholder}>
                          <Ionicons name="person" size={compact ? 17 : 20} color="#818CF8" />
                        </View>
                      ) : thumbItem.type === 'document' ? (
                        <View style={styles.thumbPlaceholder}>
                          <Ionicons name="document-text" size={compact ? 17 : 20} color={accentColor} />
                        </View>
                      ) : thumbItem.type === 'audio' ? (
                        <View style={styles.thumbPlaceholder}>
                          <Ionicons name="mic" size={compact ? 17 : 20} color="#38BDF8" />
                        </View>
                      ) : isThumbVideo ? (
                        <VideoStillFrame
                          uri={thumbItem.uri}
                          style={styles.thumbImage}
                          contentFit="cover"
                        />
                      ) : (
                        <Image source={{ uri: thumbItem.uri }} style={styles.thumbImage} contentFit="cover" />
                      )}

                      {isThumbVideo && (
                        <View style={styles.thumbVideoBadge}>
                          <Ionicons name="play" size={compact ? 9 : 10} color="#FFFFFF" />
                        </View>
                      )}
                    </Pressable>

                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        handleRemoveItem(index);
                      }}
                      style={[styles.thumbDeleteBadge, compact && styles.thumbDeleteBadgeCompact, { borderColor: colors.border }]}
                      hitSlop={6}
                    >
                      <Ionicons name="close" size={compact ? 10 : 12} color="#FFFFFF" />
                    </Pressable>
                  </View>
                );
              }}
              ListFooterComponent={
                items.length < 10 ? (
                  <Pressable
                    onPress={handleAddMore}
                    style={[styles.addMoreThumbBtn, compact && styles.addMoreThumbBtnCompact, { borderColor: colors.border }]}
                  >
                    <Ionicons name="add" size={compact ? 17 : 20} color="#FFFFFF" />
                    <Text style={[styles.addMoreThumbLabel, compact && styles.addMoreThumbLabelCompact, { fontFamily: colors.systemFontFamilyBold }]}>
                      Add
                    </Text>
                  </Pressable>
                ) : null
              }
            />
            </View>{/* end thumbnailStripWrap */}
          </View>{/* end mediaStageContainer */}
        </View>{/* end curvedMediaScene */}

        {/* The Curving Action Section (Rests smoothly below the curve on canvasBackground) */}
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View
            style={[
              styles.curvingActionSection,
              compact && styles.curvingActionSectionCompact,
              { paddingBottom: emojiModalVisible ? 0 : bottomInset },
            ]}
          >
            {/* Themed Caption Input and Send CTA (Neat and modern like reference) */}
            <View style={[styles.inputAndSendRow, compact && styles.inputAndSendRowCompact, emojiModalVisible && { marginBottom: 8 }]}>
              <View
                style={[
                  styles.captionInputWrapper,
                  compact && styles.captionInputWrapperCompact,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                  },
                ]}
              >
                <TextInput
                  ref={captionInputRef}
                  {...({ preserveFont: true } as any)}
                  value={captions[currentItem?.id] || ''}
                  onChangeText={handleCaptionChange}
                  onFocus={() => setEmojiModalVisible(false)}
                  placeholder="Add a caption..."
                  placeholderTextColor={colors.mutedForeground}
                  style={[
                    styles.captionInputField,
                    compact && styles.captionInputFieldCompact,
                    {
                      color: colors.foreground,
                      fontFamily: colors.chatFontFamily,
                      paddingRight: 64,
                    },
                  ]}
                  multiline={false}
                  returnKeyType="done"
                  textAlignVertical="center"
                  maxLength={500}
                />
                <Pressable
                  accessibilityLabel="Toggle View Once or View Twice"
                  accessibilityRole="button"
                  onPress={() => {
                    Haptics.selectionAsync();
                    setViewLimit((prev) => (prev === null ? 1 : prev === 1 ? 2 : null));
                  }}
                  style={({ pressed }) => [
                    styles.viewLimitInsideBtn,
                    {
                      opacity: pressed ? 0.65 : 1,
                      backgroundColor: viewLimit ? accentColor + '22' : 'transparent',
                    },
                  ]}
                  hitSlop={6}
                >
                  <View
                    style={[
                      styles.viewLimitRing,
                      {
                        borderColor: viewLimit ? accentColor : colors.mutedForeground,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.viewLimitText,
                        { color: viewLimit ? accentColor : colors.mutedForeground },
                      ]}
                    >
                      {viewLimit ? `${viewLimit}×` : '1×'}
                    </Text>
                  </View>
                </Pressable>
                <Pressable
                  accessibilityLabel={emojiModalVisible ? 'Close emoji picker' : 'Open emoji picker'}
                  accessibilityRole="button"
                  onPress={() => {
                    Haptics.selectionAsync();
                    if (emojiModalVisible) {
                      setEmojiModalVisible(false);
                      captionInputRef.current?.focus();
                    } else {
                      Keyboard.dismiss();
                      setEmojiModalVisible(true);
                    }
                  }}
                  style={({ pressed }) => [
                    styles.captionRightIcon,
                    compact && styles.captionRightIconCompact,
                    { opacity: pressed ? 0.6 : 1 },
                  ]}
                  hitSlop={6}
                >
                  {emojiModalVisible ? (
                    <KeyboardGlyphIcon size={20} color={accentColor} />
                  ) : (
                    <Ionicons name="happy-outline" size={20} color={colors.mutedForeground} />
                  )}
                </Pressable>
              </View>

              <Pressable
                accessibilityLabel="Send media"
                accessibilityRole="button"
                onPress={handleSendAll}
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
                style={({ pressed }) => [
                  styles.sendBatchBtn,
                  compact && styles.sendBatchBtnCompact,
                  { backgroundColor: accentColor, opacity: pressed ? 0.85 : 1 },
                ]}
                hitSlop={6}
              >
                <Animated.View style={{ transform: [{ scale: sendButtonScale }] }}>
                  <Ionicons name="send" size={compact ? 16 : 18} color="#FFFFFF" style={{ marginLeft: 2 }} />
                </Animated.View>
                {items.length > 1 && (
                  <View style={[styles.sendCountFloatingBadge, compact && styles.sendCountFloatingBadgeCompact]}>
                    <Text style={[styles.sendCountBadge, compact && styles.sendCountBadgeCompact, { fontFamily: colors.systemFontFamilyBold }]}>
                      {items.length}
                    </Text>
                  </View>
                )}
              </Pressable>
            </View>
            <EmojiKeyboardDrawer
              visible={emojiModalVisible}
              activeAccent={accentColor}
              onInsertEmoji={handleInsertEmoji}
              onBackspace={handleEmojiBackspace}
            />
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  outerRoot: {
    flex: 1,
    justifyContent: 'space-between',
  },
  curvedMediaScene: {
    flex: 1,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: 'hidden',
    position: 'relative',
  },
  headerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingBottom: 0,
    backgroundColor: 'transparent',
    zIndex: 20,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  headerTitles: {
    flex: 1,
  },
  recipientLabel: {
    color: '#FFFFFF',
    fontSize: 16,
  },
  counterBadge: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 12,
    marginTop: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mediaStageContainer: {
    flex: 1,
    position: 'relative',
  },
  mediaFrame: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mainMediaContent: {
    width: '100%',
    height: '100%',
  },
  centerPlayOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  largePlayBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardStageFrame: {
    width: '85%',
    paddingVertical: 40,
    paddingHorizontal: 24,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
  },
  largeIconCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  cardStageTitle: {
    fontSize: 18,
    textAlign: 'center',
  },
  cardStageSub: {
    fontSize: 13,
    textAlign: 'center',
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
  stageNavLeft: {
    left: 12,
  },
  stageNavRight: {
    right: 12,
  },
  curvingActionSection: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  thumbnailStripWrap: {
    position: 'absolute',
    bottom: 16,
    left: 0,
    right: 0,
    paddingBottom: 0,
    paddingTop: 0,
    backgroundColor: 'transparent',
    zIndex: 20,
  },
  thumbnailListContent: {
    paddingHorizontal: 14,
    gap: 8,
    alignItems: 'center',
  },
  thumbWrapper: {
    position: 'relative',
    paddingTop: 6,
    paddingRight: 6,
  },
  thumbItemBox: {
    width: 52,
    height: 52,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1.5,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  thumbItemBoxActive: {
    borderWidth: 2.5,
    transform: [{ scale: 1.06 }],
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  thumbPlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  thumbVideoBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  thumbDeleteBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: '#0F172A',
    borderWidth: 1.5,
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 20,
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    elevation: 4,
  },
  addMoreThumbBtn: {
    width: 52,
    height: 52,
    marginTop: 6,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 1,
  },
  addMoreThumbLabel: {
    fontSize: 9.5,
    color: '#FFFFFF',
  },
  inputAndSendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  captionInputWrapper: {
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
  captionInputField: {
    flex: 1,
    minWidth: 0,
    fontSize: 13.5,
    borderWidth: 0,
    paddingVertical: 0,
    paddingTop: 0,
    paddingBottom: 0,
    textAlignVertical: 'center',
    includeFontPadding: false,
    height: '100%',
    alignSelf: 'center',
  },
  captionRightIcon: {
    position: 'absolute',
    right: 12,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewLimitInsideBtn: {
    position: 'absolute',
    right: 38,
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewLimitRing: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewLimitText: {
    fontSize: 10,
    fontWeight: '800',
  },
  sendBatchBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  sendCountFloatingBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#0F172A',
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 3,
  },
  sendCountBadge: {
    color: '#FFFFFF',
    fontSize: 9.5,
    textAlign: 'center',
  },
  headerOverlayCompact: {
    paddingHorizontal: 12,
  },
  headerRightCompact: {
    gap: 8,
  },
  largePlayBtnCompact: {
    width: 58,
    height: 58,
    borderRadius: 29,
  },
  cardStageFrameCompact: {
    paddingVertical: 28,
    paddingHorizontal: 18,
    borderRadius: 18,
    gap: 8,
  },
  largeIconCircleCompact: {
    width: 68,
    height: 68,
    borderRadius: 34,
    marginBottom: 2,
  },
  cardStageTitleCompact: {
    fontSize: 16,
  },
  cardStageSubCompact: {
    fontSize: 12,
  },
  stageNavBtnCompact: {
    marginTop: -18,
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  stageNavLeftCompact: {
    left: 8,
  },
  stageNavRightCompact: {
    right: 8,
  },
  curvingActionSectionCompact: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  thumbnailStripWrapCompact: {
    bottom: 10,
  },
  thumbnailListContentCompact: {
    paddingHorizontal: 10,
    gap: 6,
  },
  thumbWrapperCompact: {
    paddingTop: 5,
    paddingRight: 5,
  },
  thumbItemBoxCompact: {
    width: 44,
    height: 44,
    borderRadius: 11,
  },
  thumbDeleteBadgeCompact: {
    width: 17,
    height: 17,
    borderRadius: 8.5,
  },
  addMoreThumbBtnCompact: {
    width: 44,
    height: 44,
    marginTop: 5,
    borderRadius: 11,
  },
  addMoreThumbLabelCompact: {
    fontSize: 9,
  },
  inputAndSendRowCompact: {
    gap: 8,
  },
  captionInputWrapperCompact: {
    borderRadius: 22,
    paddingLeft: 16,
    paddingRight: 8,
    height: 44,
  },
  captionInputFieldCompact: {
    fontSize: 13.5,
  },
  captionRightIconCompact: {
    right: 12,
  },
  sendBatchBtnCompact: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  sendCountFloatingBadgeCompact: {
    minWidth: 16,
    height: 16,
    borderRadius: 8,
  },
  sendCountBadgeCompact: {
    fontSize: 8.5,
  },
});
