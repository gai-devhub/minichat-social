import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library/legacy';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useAuth } from '@/context/auth-context';
import { StatusStory } from './StoryViewerModal';
import { useColors } from '@/hooks/useColors';
import { ModalSheetHeader } from '@/components/common/ModalSheetHeader';
import { StatusMediaPreviewModal } from './StoryMediaPreviewModal';
import { type StorySticker } from '@/services/storyService';
import {
  CreateStatusModalProps,
  DEFAULT_STATUS_FONT,
  DeviceStatusMedia,
  MediaItem,
  PRIMARY_STATUS_COLORS,
  SavedStatusSettings,
  StatusCreatorMode,
} from './creator/storyCreatorConstants';
import { publishStatusStories } from './creator/storyPublisher';
import { createStoryStyles as styles } from './creator/createStoryStyles';
import { StoryCreatorToolbar } from './creator/StoryCreatorToolbar';
import { TextStoryEditor } from './creator/TextStoryEditor';
import { AudioStoryEditor } from './creator/AudioStoryEditor';
import { MediaStoryEditor } from './creator/MediaStoryEditor';
import { TopicsAndStickersSection } from './creator/TopicsAndStickersSection';
import { useAudioStoryState } from './creator/useAudioStoryState';

export type { MediaItem, CreateStatusModalProps };

export function CreateStatusModal({
  visible,
  onClose,
  onCreateStatus,
  initialMode,
}: CreateStatusModalProps) {
  const colors = useColors();
  const { user } = useAuth();

  // Status settings from user preferences
  const [savedSettings, setSavedSettings] = useState<SavedStatusSettings>({});

  useEffect(() => {
    if (visible) {
      AsyncStorage.getItem('mini_chat_status_settings_v1')
        .then((raw) => {
          if (raw) {
            setSavedSettings(JSON.parse(raw));
          }
        })
        .catch(() => {});
    }
  }, [visible]);

  // Status Type Segment: 'text' | 'media' | 'audio'
  const [statusType, setStatusType] = useState<StatusCreatorMode>(initialMode || 'text');

  useEffect(() => {
    if (visible && initialMode) {
      setStatusType(initialMode);
    }
  }, [visible, initialMode]);

  // Topic Tags & Interactive Stickers (Poll, Location, Mention)
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [showPollEditor, setShowPollEditor] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptA, setPollOptA] = useState('');
  const [pollOptB, setPollOptB] = useState('');
  const [showLocationSticker, setShowLocationSticker] = useState(false);
  const [locationStickerText, setLocationStickerText] = useState('');
  const [showMentionSticker, setShowMentionSticker] = useState(false);
  const [mentionStickerHandle, setMentionStickerHandle] = useState('');

  const buildActiveStickers = (): StorySticker[] => {
    const out: StorySticker[] = [];
    if (showPollEditor && pollQuestion.trim() && (pollOptA.trim() || pollOptB.trim())) {
      out.push({
        id: `poll-${Date.now()}`,
        type: 'poll',
        question: pollQuestion.trim(),
        options: [
          { text: pollOptA.trim() || 'Yes', votes: [] },
          { text: pollOptB.trim() || 'No', votes: [] },
        ],
      });
    }
    if (showLocationSticker && locationStickerText.trim()) {
      out.push({
        id: `loc-${Date.now()}`,
        type: 'location',
        location: locationStickerText.trim(),
      });
    }
    if (showMentionSticker && mentionStickerHandle.trim()) {
      const cleanHandle = mentionStickerHandle.trim().replace(/^@/, '');
      out.push({
        id: `mention-${Date.now()}`,
        type: 'mention',
        handle: `@${cleanHandle}`,
      });
    }
    return out;
  };

  // Text Status State
  const [newStatusText, setNewStatusText] = useState('');
  const [selectedBgColor, setSelectedBgColor] = useState(PRIMARY_STATUS_COLORS[0].hex);
  const [selectedFont, setSelectedFont] = useState(DEFAULT_STATUS_FONT);
  const [fontSearchQuery, setFontSearchQuery] = useState('');
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showFontDropdown, setShowFontDropdown] = useState(false);

  // Media (Photo / Video) Status State
  const [selectedMediaItems, setSelectedMediaItems] = useState<MediaItem[]>([]);
  const [recentDeviceMedia, setRecentDeviceMedia] = useState<DeviceStatusMedia[]>([]);
  const [isLoadingDeviceMedia, setIsLoadingDeviceMedia] = useState(false);
  const [mediaCaptions, setMediaCaptions] = useState<{ [index: number]: string }>({});
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [isMediaPreviewVisible, setIsMediaPreviewVisible] = useState(false);
  const [isSharingStatus, setIsSharingStatus] = useState(false);
  const isSharingStatusRef = useRef(false);

  // Audio Status State & Logic
  const audio = useAudioStoryState(visible, statusType);

  const getCompressionQuality = () => {
    if (savedSettings.mediaQuality === 'HD Quality') return 0.95;
    if (savedSettings.mediaQuality === 'Data Saver') return 0.5;
    return 0.75; // Standard
  };

  useEffect(() => {
    if (!visible || statusType !== 'media') return;
    if (Platform.OS === 'web') {
      setRecentDeviceMedia([]);
      return;
    }

    let isActive = true;
    const loadRecentDeviceMedia = async () => {
      setIsLoadingDeviceMedia(true);
      try {
        const permission = await MediaLibrary.requestPermissionsAsync(false, ['photo', 'video']);
        if (!permission.granted && permission.accessPrivileges !== 'limited') {
          if (isActive) setRecentDeviceMedia([]);
          return;
        }

        const result = await MediaLibrary.getAssetsAsync({
          first: 100,
          mediaType: [MediaLibrary.MediaType.photo, MediaLibrary.MediaType.video],
          sortBy: [MediaLibrary.SortBy.creationTime],
        });
        if (!isActive) return;
        setRecentDeviceMedia(
          result.assets.map((asset) => ({
            id: asset.id,
            uri: asset.uri,
            type: asset.mediaType === 'video' ? 'video' : 'image',
            fileName: (asset as any).filename,
            mimeType: asset.mediaType === 'video' ? 'video/quicktime' : 'image/jpeg',
          }))
        );
      } catch (error) {
        console.warn('Could not load recent device media for status:', error);
        if (isActive) {
          setRecentDeviceMedia([]);
          Alert.alert('Photo Library', 'Could not load recent photos and videos from this device.');
        }
      } finally {
        if (isActive) setIsLoadingDeviceMedia(false);
      }
    };

    void loadRecentDeviceMedia();
    return () => {
      isActive = false;
    };
  }, [visible, statusType]);

  const toggleRecentDeviceMedia = (media: DeviceStatusMedia) => {
    Haptics.selectionAsync();
    const selectedIndex = selectedMediaItems.findIndex((item) => item.uri === media.uri);
    if (selectedIndex >= 0) {
      const updated = selectedMediaItems.filter((item) => item.uri !== media.uri);
      setSelectedMediaItems(updated);
      setActiveMediaIndex(Math.min(selectedIndex, Math.max(updated.length - 1, 0)));
      return;
    }
    if (selectedMediaItems.length >= 10) {
      Alert.alert('Selection limit', 'You can select up to 10 photos or videos for a status.');
      return;
    }
    const updated = [
      ...selectedMediaItems,
      { uri: media.uri, type: media.type, fileName: media.fileName, mimeType: media.mimeType },
    ];
    setSelectedMediaItems(updated);
    setActiveMediaIndex(updated.length - 1);
  };

  const handlePickFromGallery = async () => {
    Haptics.selectionAsync();
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: false,
        allowsMultipleSelection: true,
        selectionLimit: 0,
        quality: getCompressionQuality(),
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const items: MediaItem[] = result.assets.map((a) => ({
          uri: a.uri,
          type: a.type === 'video' || /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(a.uri) ? 'video' : 'image',
          fileName: a.fileName || undefined,
          mimeType: a.mimeType || undefined,
        }));
        const updated = [...selectedMediaItems, ...items].slice(0, 10);
        setSelectedMediaItems(updated);
        setActiveMediaIndex(Math.max(updated.length - 1, 0));
        if (selectedMediaItems.length + items.length > 10) {
          Alert.alert('Selection limit', 'Only 10 photos or videos can be added to a status.');
        }
      }
    } catch (error) {
      console.warn('Could not launch status media picker:', error);
      Alert.alert(
        'Media Picker',
        error instanceof Error ? error.message : 'Could not access the photo/video gallery.'
      );
    }
  };

  const handleAddMoreFromPreview = () => {
    setIsMediaPreviewVisible(false);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        void handlePickFromGallery();
      });
    });
  };

  const handleTakePhoto = async () => {
    Haptics.selectionAsync();
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Camera Permission', 'Camera permission is required to capture photos.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: getCompressionQuality(),
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const item: MediaItem = {
          uri: result.assets[0].uri,
          type: result.assets[0].type === 'video' ? 'video' : 'image',
          fileName: result.assets[0].fileName || undefined,
          mimeType: result.assets[0].mimeType || undefined,
        };
        if (selectedMediaItems.length >= 10) {
          Alert.alert('Selection limit', 'You can select up to 10 photos or videos for a status.');
          return;
        }
        const updated = [...selectedMediaItems, item];
        setSelectedMediaItems(updated);
        setActiveMediaIndex(updated.length - 1);
      }
    } catch {
      Alert.alert('Camera', 'Could not open camera.');
    }
  };

  const handleRemoveMedia = (indexToRemove: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedMediaItems((prev) => {
      const updated = prev.filter((_, i) => i !== indexToRemove);
      setMediaCaptions((old) => {
        const nextCaptions: { [index: number]: string } = {};
        let targetIdx = 0;
        for (let i = 0; i < prev.length; i++) {
          if (i !== indexToRemove) {
            if (old[i]) {
              nextCaptions[targetIdx] = old[i];
            }
            targetIdx++;
          }
        }
        return nextCaptions;
      });
      setActiveMediaIndex((currentIndex) => {
        if (updated.length === 0) return 0;
        if (currentIndex > indexToRemove) return currentIndex - 1;
        if (currentIndex >= updated.length) return updated.length - 1;
        return currentIndex;
      });
      return updated;
    });
  };

  const handleRemovePreviewMedia = (indexToRemove: number) => {
    if (selectedMediaItems.length <= 1) {
      setIsMediaPreviewVisible(false);
    }
    handleRemoveMedia(indexToRemove);
  };

  const handleShare = async () => {
    const userAvatar =
      user?.avatarUrl ||
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80';

    const result = await publishStatusStories({
      statusType,
      userAvatar,
      selectedBgColor,
      selectedFont,
      savedSettings,
      selectedTopics,
      activeStickers: buildActiveStickers(),
      newStatusText,
      selectedMediaItems,
      mediaCaptions,
      selectedMusicLink: audio.selectedMusicLink,
      selectedAudioUri: audio.selectedAudioUri,
      selectedAudioTitle: audio.selectedAudioTitle,
      selectedAudioMimeType: audio.selectedAudioMimeType,
      audioClipDuration: audio.audioClipDuration,
      audioStartSeconds: audio.audioStartSeconds,
      audioCaption: audio.audioCaption,
    });

    if (!result.published || !result.stories) return;
    onCreateStatus(result.stories);
    if (result.skipReset) return;

    // Reset fields and close
    setNewStatusText('');
    setSelectedMediaItems([]);
    audio.resetAudioState();
    setMediaCaptions({});
    setActiveMediaIndex(0);
    setIsMediaPreviewVisible(false);
    setShowColorPicker(false);
    setShowFontDropdown(false);
    setFontSearchQuery('');
    setSelectedTopics([]);
    setShowPollEditor(false);
    setPollQuestion('');
    setPollOptA('');
    setPollOptB('');
    setShowLocationSticker(false);
    setLocationStickerText('');
    setShowMentionSticker(false);
    setMentionStickerHandle('');
    onClose();
  };

  const confirmShare = async () => {
    if (isSharingStatusRef.current) return;
    isSharingStatusRef.current = true;
    setIsSharingStatus(true);
    try {
      await handleShare();
    } finally {
      isSharingStatusRef.current = false;
      setIsSharingStatus(false);
    }
  };

  const isShareEnabled =
    statusType === 'text'
      ? Boolean(newStatusText.trim())
      : statusType === 'audio'
        ? (Boolean(audio.selectedMusicLink) || Boolean(audio.selectedAudioUri)) && !audio.isRecording
        : selectedMediaItems.length > 0;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.newStatusBackdrop}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            onClose();
            setShowColorPicker(false);
          }}
        />
        <View style={[styles.newStatusSheet, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <View style={{ marginHorizontal: -20, marginTop: -12 }}>
            <ModalSheetHeader
              eyebrow="STORIES"
              title="Create Status"
              onClose={() => {
                onClose();
                setShowColorPicker(false);
                setShowFontDropdown(false);
                setFontSearchQuery('');
              }}
            />
          </View>

          <StoryCreatorToolbar
            statusType={statusType}
            selectedFont={selectedFont}
            selectedBgColor={selectedBgColor}
            showFontDropdown={showFontDropdown}
            showColorPicker={showColorPicker}
            fontSearchQuery={fontSearchQuery}
            onChangeStatusType={(val) => {
              setStatusType(val);
              setShowColorPicker(false);
              setShowFontDropdown(false);
            }}
            onToggleFontDropdown={() => {
              setShowFontDropdown((v) => !v);
              setShowColorPicker(false);
            }}
            onToggleColorPicker={() => {
              setShowColorPicker((v) => !v);
              setShowFontDropdown(false);
            }}
            onCloseColorPicker={() => setShowColorPicker(false)}
            onSelectBgColor={setSelectedBgColor}
            onChangeFontSearchQuery={setFontSearchQuery}
            onSelectFont={(fontFamily) => {
              setSelectedFont(fontFamily);
              setShowFontDropdown(false);
              setFontSearchQuery('');
            }}
            onPickFromGallery={() => void handlePickFromGallery()}
            onTakePhoto={() => void handleTakePhoto()}
          />

          <View style={styles.createStatusContentWrap}>
            <ScrollView
              style={styles.createStatusContent}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.createStatusScroll}
              keyboardShouldPersistTaps="handled"
            >
              {statusType === 'text' ? (
                <TextStoryEditor
                  text={newStatusText}
                  selectedBgColor={selectedBgColor}
                  selectedFont={selectedFont}
                  onChangeText={setNewStatusText}
                />
              ) : statusType === 'audio' ? (
                <AudioStoryEditor
                  selectedBgColor={selectedBgColor}
                  selectedFont={selectedFont}
                  selectedAudioUri={audio.selectedAudioUri}
                  selectedAudioTitle={audio.selectedAudioTitle}
                  selectedMusicLink={audio.selectedMusicLink}
                  songSearchQuery={audio.songSearchQuery}
                  songSearchResults={audio.songSearchResults}
                  latestSongs={audio.latestSongs}
                  isLoadingLatestSongs={audio.isLoadingLatestSongs}
                  latestSongsError={audio.latestSongsError}
                  isSearchingSongs={audio.isSearchingSongs}
                  songSearchError={audio.songSearchError}
                  audioTotalDuration={audio.audioTotalDuration}
                  audioClipDuration={audio.audioClipDuration}
                  audioStartSeconds={audio.audioStartSeconds}
                  clipEndSeconds={audio.clipEndSeconds}
                  audioCaption={audio.audioCaption}
                  isPreviewAudioPlaying={audio.isPreviewAudioPlaying}
                  isRecording={audio.isRecording}
                  recordingSeconds={audio.recordingSeconds}
                  onChangeSongSearchQuery={audio.setSongSearchQuery}
                  onSearchSongsOnline={() => void audio.searchSongsOnline()}
                  onPickAudio={() => void audio.handlePickAudio()}
                  onToggleRecord={audio.handleToggleRecord}
                  onSelectMusicLink={audio.selectMusicLink}
                  onClearMusicLink={() => audio.setSelectedMusicLink(null)}
                  onClearAudio={audio.handleClearAudio}
                  onChangeAudioCaption={audio.setAudioCaption}
                  onTogglePlayPreview={() => void audio.togglePlayAudioPreview()}
                  onChangeClipDuration={audio.handleChangeClipDuration}
                  onStepAudioStart={audio.handleStepAudioStart}
                />
              ) : (
                <MediaStoryEditor
                  selectedMediaItems={selectedMediaItems}
                  activeMediaIndex={activeMediaIndex}
                  recentDeviceMedia={recentDeviceMedia}
                  isLoadingDeviceMedia={isLoadingDeviceMedia}
                  onOpenPreview={() => setIsMediaPreviewVisible(true)}
                  onPickFromGallery={() => void handlePickFromGallery()}
                  onToggleDeviceMedia={toggleRecentDeviceMedia}
                />
              )}

              <TopicsAndStickersSection
                selectedTopics={selectedTopics}
                showPollEditor={showPollEditor}
                pollQuestion={pollQuestion}
                pollOptA={pollOptA}
                pollOptB={pollOptB}
                showLocationSticker={showLocationSticker}
                locationStickerText={locationStickerText}
                showMentionSticker={showMentionSticker}
                mentionStickerHandle={mentionStickerHandle}
                userLocation={user?.location}
                onToggleTopic={(topicId) =>
                  setSelectedTopics((prev) =>
                    prev.includes(topicId) ? prev.filter((id) => id !== topicId) : [...prev, topicId]
                  )
                }
                onTogglePollEditor={() => setShowPollEditor((p) => !p)}
                onChangePollQuestion={setPollQuestion}
                onChangePollOptA={setPollOptA}
                onChangePollOptB={setPollOptB}
                onToggleLocationSticker={() => setShowLocationSticker((p) => !p)}
                onChangeLocationStickerText={setLocationStickerText}
                onToggleMentionSticker={() => setShowMentionSticker((p) => !p)}
                onChangeMentionStickerHandle={setMentionStickerHandle}
              />
            </ScrollView>

            {!isMediaPreviewVisible && (
              <View pointerEvents="box-none" style={styles.statusActions}>
                <Pressable
                  onPress={() => {
                    if (statusType === 'media') {
                      setIsMediaPreviewVisible(true);
                      return;
                    }
                    void confirmShare();
                  }}
                  disabled={!isShareEnabled || isSharingStatus}
                  style={({ pressed }) => [
                    styles.postStatusBtn,
                    {
                      opacity: isSharingStatus ? 0.75 : pressed ? 0.7 : 1,
                      backgroundColor: colors.background,
                      borderColor: `${colors.foreground}99`,
                    },
                  ]}
                  accessibilityLabel={statusType === 'media' ? 'Preview status before sending' : 'Send status'}
                >
                  {isSharingStatus ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Ionicons
                      name={isShareEnabled ? 'send' : 'paper-plane-outline'}
                      size={21}
                      color={isShareEnabled ? colors.primary : colors.mutedForeground}
                    />
                  )}
                </Pressable>
              </View>
            )}
          </View>
        </View>

        <StatusMediaPreviewModal
          visible={isMediaPreviewVisible}
          items={selectedMediaItems}
          activeIndex={activeMediaIndex}
          captions={mediaCaptions}
          onClose={() => {
            setIsMediaPreviewVisible(false);
          }}
          onSelectIndex={setActiveMediaIndex}
          onChangeCaption={(index, caption) => {
            setMediaCaptions((current) => ({ ...current, [index]: caption }));
          }}
          onRemove={handleRemovePreviewMedia}
          onAddMore={handleAddMoreFromPreview}
          onConfirm={() => void confirmShare()}
          isSending={isSharingStatus}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}
