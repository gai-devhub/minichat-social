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
import { ModalCloseButton } from '@/components/ModalCloseButton';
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
          contentContainerStyle={[styles.body, { paddingBottom: Math.max(insets.bottom, 24) + 16 }]}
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

          {/* Caption */}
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
                backgroundColor: colors.card,
                borderColor: colors.border,
                color: colors.foreground,
              },
            ]}
          />

          {/* Topic Tags */}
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
                      backgroundColor: active ? colors.primary : colors.card,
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
          </View>

          {/* Allow Comments Toggle */}
          <View style={[styles.toggleRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.toggleTitle, { color: colors.foreground }]}>Allow Comments</Text>
              <Text style={[styles.toggleSub, { color: colors.mutedForeground }]}>
                Let viewers comment on this Reel
              </Text>
            </View>
            <Switch
              value={allowComments}
              onValueChange={setAllowComments}
              trackColor={{ false: colors.border, true: colors.primary }}
            />
          </View>

          {/* Publish Button */}
          <Pressable
            onPress={() => void handlePublish()}
            disabled={publishing || (!pickedUri && !caption.trim())}
            style={({ pressed }) => [
              styles.publishBtn,
              {
                backgroundColor: colors.primary,
                opacity: publishing || (!pickedUri && !caption.trim()) ? 0.5 : pressed ? 0.85 : 1,
              },
            ]}
          >
            {publishing ? (
              <>
                <ActivityIndicator size="small" color="#FFFFFF" />
                <Text style={styles.publishBtnText}>Uploading Reel...</Text>
              </>
            ) : (
              <>
                <Ionicons name="cloud-upload-outline" size={19} color="#FFFFFF" />
                <Text style={styles.publishBtnText}>Post Reel</Text>
              </>
            )}
          </Pressable>
        </ScrollView>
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
    paddingHorizontal: 18,
    paddingTop: 16,
    gap: 14,
  },
  pickerRow: {
    flexDirection: 'row',
    gap: 12,
  },
  pickerCard: {
    flex: 1,
    height: 150,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pickerLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  pickerSub: {
    fontSize: 12,
  },
  previewBox: {
    width: '100%',
    aspectRatio: 9 / 12,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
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
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  removeMediaText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    marginTop: 4,
  },
  captionInput: {
    minHeight: 88,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14.5,
    textAlignVertical: 'top',
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tagChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  tagChipText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 4,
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
    height: 50,
    borderRadius: 25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  publishBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
  },
});
