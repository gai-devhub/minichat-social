import { AppSwitch } from '@/components/common/AppSwitch';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppVideo as Video, ResizeMode } from '@/components/common/AppVideo';
import { FloatingSaveButton } from '@/components/FloatingSaveButton';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { Text, TextInput } from '@/context/theme-context';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import { createReelOnBackend } from '@/services/reelService';
import { STORY_TOPICS } from '@/services/storyService';
import type { StatusStory } from './StoryViewerModal';

interface CreateReelModalProps {
  visible: boolean;
  onClose: () => void;
  onReelCreated: (reel: StatusStory) => void;
}

export function CreateReelModal({
  visible,
  onClose,
  onReelCreated,
}: CreateReelModalProps) {
  const colors = useColors();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  const [pickedUri, setPickedUri] = useState<string | null>(null);
  const [pickedType, setPickedType] = useState<'video' | 'image'>('video');
  const [pickedMime, setPickedMime] = useState<string | undefined>(undefined);
  const [pickedFilename, setPickedFilename] = useState<string | undefined>(undefined);
  const [caption, setCaption] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [customTopic, setCustomTopic] = useState('');
  const [allowComments, setAllowComments] = useState(true);
  const [publishing, setPublishing] = useState(false);

  const currentUserAvatar =
    user?.avatarUrl ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.fullName || 'User')}&background=FF6B55&color=fff&size=200`;

  const resetForm = () => {
    setPickedUri(null);
    setPickedType('video');
    setPickedMime(undefined);
    setPickedFilename(undefined);
    setCaption('');
    setSelectedTags([]);
    setCustomTopic('');
    setAllowComments(true);
  };

  const handleClose = () => {
    if (publishing) return;
    resetForm();
    onClose();
  };

  const pickFromLibrary = async () => {
    Haptics.selectionAsync();
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Please allow access to your photo library to create a Reel.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos', 'images'],
      quality: 0.85,
      videoMaxDuration: 90,
    });
    if (!result.canceled && result.assets?.[0]) {
      const asset = result.assets[0];
      setPickedUri(asset.uri);
      setPickedType(asset.type === 'video' ? 'video' : 'image');
      setPickedMime(asset.mimeType || undefined);
      setPickedFilename(asset.fileName || undefined);
    }
  };

  const captureWithCamera = async () => {
    Haptics.selectionAsync();
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Please allow camera access to record a Reel.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['videos', 'images'],
      quality: 0.85,
      videoMaxDuration: 60,
    });
    if (!result.canceled && result.assets?.[0]) {
      const asset = result.assets[0];
      setPickedUri(asset.uri);
      setPickedType(asset.type === 'video' ? 'video' : 'image');
      setPickedMime(asset.mimeType || undefined);
      setPickedFilename(asset.fileName || undefined);
    }
  };

  const toggleTag = (tagId: string) => {
    Haptics.selectionAsync();
    setSelectedTags((prev) =>
      prev.includes(tagId) ? prev.filter((t) => t !== tagId) : [...prev, tagId].slice(0, 5),
    );
  };

  const handlePublish = async () => {
    if (!pickedUri && !caption.trim()) {
      Alert.alert('Add Content', 'Select a video or photo (or write a caption) to post your Reel.');
      return;
    }
    setPublishing(true);
    try {
      const created = await createReelOnBackend(
        {
          localUri: pickedUri || undefined,
          mimeType: pickedMime,
          filename: pickedFilename,
          mediaType: pickedUri ? pickedType : 'text',
          caption: caption.trim(),
          tags: selectedTags,
          allowComments,
        },
        currentUserAvatar,
        user?.id,
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onReelCreated(created);
      resetForm();
      onClose();
    } catch (err: any) {
      Alert.alert('Upload Failed', err?.message || 'Could not publish your Reel. Please try again.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={[styles.root, { backgroundColor: colors.background }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Top Header */}
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 48) + 4, borderBottomColor: colors.border }]}>
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>Create Reel</Text>
          <ModalCloseButton onPress={handleClose} />
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[styles.body, { paddingBottom: Math.max(insets.bottom, 24) + 76 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Media Preview / Picker Stage */}
          {pickedUri ? (
            <View style={[styles.previewBox, { borderColor: colors.border }]}>
              {pickedType === 'video' ? (
                <Video
                  source={{ uri: pickedUri }}
                  style={StyleSheet.absoluteFill}
                  resizeMode={ResizeMode.COVER}
                  shouldPlay
                  isLooping
                  isMuted
                />
              ) : (
                <Image source={{ uri: pickedUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
              )}
              <Pressable
                onPress={() => setPickedUri(null)}
                style={styles.removeMediaBtn}
                hitSlop={8}
              >
                <Ionicons name="trash-outline" size={16} color="#FFFFFF" />
                <Text style={styles.removeMediaText}>Change</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.pickerRow}>
              <Pressable
                onPress={() => void pickFromLibrary()}
                style={({ pressed }) => [
                  styles.pickerCard,
                  { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.78 : 1 },
                ]}
              >
                <Ionicons name="film-outline" size={28} color={colors.primary} />
                <Text style={[styles.pickerLabel, { color: colors.foreground }]}>Gallery</Text>
                <Text style={[styles.pickerSub, { color: colors.mutedForeground }]}>Video or Photo</Text>
              </Pressable>

              <Pressable
                onPress={() => void captureWithCamera()}
                style={({ pressed }) => [
                  styles.pickerCard,
                  { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.78 : 1 },
                ]}
              >
                <Ionicons name="videocam-outline" size={28} color={colors.primary} />
                <Text style={[styles.pickerLabel, { color: colors.foreground }]}>Camera</Text>
                <Text style={[styles.pickerSub, { color: colors.mutedForeground }]}>Record Reel</Text>
              </Pressable>
            </View>
          )}

          {/* Caption (clean line-style input) */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>CAPTION</Text>
            <TextInput
              value={caption}
              onChangeText={setCaption}
              placeholder="Write a caption... (e.g. #food #music)"
              placeholderTextColor={colors.mutedForeground}
              multiline
              maxLength={500}
              style={[
                styles.captionInput,
                {
                  borderBottomColor: colors.border,
                  color: colors.foreground,
                },
              ]}
            />
          </View>

          {/* Topic Tags */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>TOPICS</Text>
            <View style={styles.tagsWrap}>
              {STORY_TOPICS.map((topic) => {
                const active = selectedTags.includes(topic.id);
                return (
                  <Pressable
                    key={topic.id}
                    onPress={() => toggleTag(topic.id)}
                    style={[
                      styles.tagChip,
                      {
                        backgroundColor: active ? colors.primary : 'transparent',
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.tagChipText, { color: active ? '#FFFFFF' : colors.foreground }]}>
                      {topic.emoji} {topic.label}
                    </Text>
                  </Pressable>
                );
              })}
              {selectedTags
                .filter((tag) => !STORY_TOPICS.some((t) => t.id === tag))
                .map((tag) => (
                  <Pressable
                    key={`custom-${tag}`}
                    onPress={() => toggleTag(tag)}
                    style={[
                      styles.tagChip,
                      {
                        backgroundColor: colors.primary,
                        borderColor: colors.primary,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                      },
                    ]}
                  >
                    <Text style={[styles.tagChipText, { color: '#FFFFFF' }]}>#{tag}</Text>
                    <Ionicons name="close" size={12} color="#FFFFFF" />
                  </Pressable>
                ))}
            </View>

            {/* Add custom topic (line-style input) */}
            <View style={[styles.customTopicRow, { borderBottomColor: colors.border }]}>
              <TextInput
                value={customTopic}
                onChangeText={setCustomTopic}
                placeholder="Add a custom topic... (e.g. afrobeats)"
                placeholderTextColor={colors.mutedForeground}
                maxLength={32}
                returnKeyType="done"
                onSubmitEditing={() => {
                  const clean = customTopic.trim().replace(/^#+/, '').replace(/\s+/g, ' ').toLowerCase();
                  if (!clean) return;
                  Haptics.selectionAsync();
                  setSelectedTags((prev) => (prev.includes(clean) ? prev : [...prev, clean].slice(0, 6)));
                  setCustomTopic('');
                }}
                style={[styles.customTopicInput, { color: colors.foreground }]}
              />
              <Pressable
                onPress={() => {
                  const clean = customTopic.trim().replace(/^#+/, '').replace(/\s+/g, ' ').toLowerCase();
                  if (!clean) return;
                  Haptics.selectionAsync();
                  setSelectedTags((prev) => (prev.includes(clean) ? prev : [...prev, clean].slice(0, 6)));
                  setCustomTopic('');
                }}
                disabled={!customTopic.trim()}
                hitSlop={8}
                accessibilityLabel="Add topic"
                style={({ pressed }) => ({
                  padding: 4,
                  opacity: !customTopic.trim() ? 0.35 : pressed ? 0.65 : 1,
                })}
              >
                <Ionicons name="add-circle-outline" size={20} color={colors.primary} />
              </Pressable>
            </View>
          </View>

          {/* Allow Comments Toggle (flat hairline row) */}
          <View style={[styles.toggleRow, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.toggleTitle, { color: colors.foreground }]}>Allow Comments</Text>
              <Text style={[styles.toggleSub, { color: colors.mutedForeground }]}>
                Let viewers comment on this Reel
              </Text>
            </View>
            <AppSwitch
              value={allowComments}
              onValueChange={setAllowComments}
            />
          </View>
        </ScrollView>

        <FloatingSaveButton
          onPress={() => handlePublish()}
          loading={publishing}
          disabled={!pickedUri && !caption.trim()}
          icon="cloud-upload-outline"
          accessibilityLabel="Post Reel"
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 20,
  },
  fieldGroup: {
    gap: 8,
  },
  pickerRow: {
    flexDirection: 'row',
    gap: 10,
  },
  pickerCard: {
    flex: 1,
    height: 112,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  pickerLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  pickerSub: {
    fontSize: 11.5,
  },
  previewBox: {
    width: '100%',
    aspectRatio: 9 / 12,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: '#000000',
    position: 'relative',
  },
  removeMediaBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
  },
  removeMediaText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  captionInput: {
    minHeight: 44,
    maxHeight: 110,
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderBottomWidth: 1,
    paddingHorizontal: 0,
    paddingVertical: 10,
    fontSize: 14.5,
    lineHeight: 20,
    textAlignVertical: 'top',
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  tagChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tagChipText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  customTopicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    marginTop: 4,
    gap: 8,
  },
  customTopicInput: {
    flex: 1,
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 13,
  },
  toggleTitle: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  toggleSub: {
    fontSize: 12,
    marginTop: 2,
  },
  publishBtn: {
    height: 46,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  publishBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
