import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { Image as ExpoImage } from 'expo-image';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import ColorPicker, { HueSlider, Panel1 } from 'reanimated-color-picker';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppVideo as Video, ResizeMode } from '@/components/common/AppVideo';
import { EmojiKeyboardDrawer, KeyboardGlyphIcon } from '@/components/common/EmojiKeyboardDrawer';
import Constants from 'expo-constants';
import { useAuth } from '@/context/auth-context';
import { normalizeServerMediaUrl } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { FONTS_LIST } from '@/hooks/useFonts';
import { uploadMediaFile } from '@/services/uploadService';
import { isImagePreloaded, markImageLoaded, preloadStoryMedia } from '@/services/mediaPreload';
import { StoryViewerModal, StatusStory } from '@/components/stories/StoryViewerModal';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';

const PRIMARY_STATUS_COLORS = [
  { name: 'Sea Blue', hex: '#0E7490' },
  { name: 'Sky Blue', hex: '#38BDF8' },
  { name: 'Gray', hex: '#4B5563' },
  { name: 'Black', hex: '#111827' },
  { name: 'Light Green', hex: '#22C55E' },
];

const DEFAULT_STATUS_FONT = FONTS_LIST.find((f) => f.id === 'inter')?.fontFamilyBold || 'Inter_600SemiBold';

type StatusMediaType = 'text' | 'image' | 'video' | 'audio' | 'music_link';

interface ManagedStatus {
  id: string;
  user_id: string;
  text?: string | null;
  image_url?: string | null;
  video_url?: string | null;
  audio_url?: string | null;
  audio_title?: string | null;
  audio_duration?: string | null;
  media_type: StatusMediaType;
  likes_count?: number;
  is_liked?: boolean;
  comments?: Array<{
    id: string;
    author: string;
    avatar?: string | null;
    text: string;
    time: string;
    reply_to?: { author: string; text: string } | null;
  }>;
  likers?: Array<{
    id: string;
    name: string;
    avatar?: string | null;
    time: string;
    reaction?: string;
  }>;
  views_count?: number;
  viewers?: Array<{ id: string; name: string; avatar?: string | null; time: string }>;
  allow_comments?: boolean;
  bg_color?: string | null;
  font_family?: string | null;
  time_ago?: string;
  created_at?: string;
  expires_at?: string | null;
}

interface PendingMedia {
  uri: string;
  type: Exclude<StatusMediaType, 'text' | 'music_link'>;
  name?: string;
  mimeType?: string;
}

const getApiBaseUrl = () => {
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost ||
    (Constants as any).manifest?.debuggerHost;
  if (hostUri) return `http://${hostUri.split(':')[0]}:8000/api`;
  if (Platform.OS === 'android') return 'http://10.0.2.2:8000/api';
  return 'http://127.0.0.1:8000/api';
};

const getMediaUrl = (status: ManagedStatus) =>
  normalizeServerMediaUrl(status.video_url || status.image_url || status.audio_url) || null;

function StatusRowPreview({ status, imageUri, videoUri, compact = false }: {
  status: ManagedStatus;
  imageUri: string | null | undefined;
  videoUri: string | null | undefined;
  compact?: boolean;
}) {
  const [loadedUri, setLoadedUri] = useState<string | null>(() =>
    imageUri && isImagePreloaded(imageUri) ? imageUri : null,
  );
  const mediaUri = imageUri || videoUri;
  const isLoaded = Boolean(
    mediaUri && (loadedUri === mediaUri || (imageUri && isImagePreloaded(imageUri))),
  );

  return (
    <View style={[styles.preview, compact && { width: 36, height: 40, borderRadius: 8 }, { backgroundColor: '#17232B' }]}>
      {imageUri ? (
        <ExpoImage
          key={imageUri}
          source={{ uri: imageUri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={isImagePreloaded(imageUri) ? 0 : 120}
          onLoad={() => {
            markImageLoaded(imageUri);
            setLoadedUri(imageUri);
          }}
        />
      ) : videoUri ? (
        <Video
          key={videoUri}
          source={{ uri: videoUri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          shouldPlay={false}
          muted
          onReadyForDisplay={() => setLoadedUri(videoUri)}
        />
      ) : (
        <Ionicons
          name={status.video_url ? 'videocam' : status.audio_url ? 'musical-notes' : 'chatbubble'}
          size={compact ? 20 : 25}
          color="#FFFFFF"
        />
      )}
      {mediaUri && !isLoaded && (
        <View style={[StyleSheet.absoluteFill, styles.previewLoading]}>
          <ActivityIndicator size="small" color="#FFFFFF" />
        </View>
      )}
      {status.video_url && (
        <View style={styles.videoBadge}>
          <Ionicons name="play" size={11} color="#FFFFFF" />
        </View>
      )}
    </View>
  );
}

const getErrorMessage = async (response: Response) => {
  const body = await response.json().catch(() => null);
  return body?.detail || `Request failed (${response.status})`;
};

const getMediaPickerErrorMessage = (error: unknown) => {
  const details = error instanceof Error ? error.message : String(error ?? '');
  if (/3164|networkaccessrequired|icloud|cloud.*(download|unavailable)|not downloaded/i.test(details)) {
    return 'This file isn’t downloaded to your device yet. Open it in iCloud, Google Drive, or another cloud app, wait for it to download, then try again.';
  }
  return 'We couldn’t open that file. Please download it to your device and try again.';
};

export default function StatusManagementScreen() {
  const colors = useColors();
  const isDark = colors.scheme === 'dark';
  const canvasBackground = colors.canvasBackground || (isDark ? '#0D161C' : '#E6E1D7');
  const { user } = useAuth();
  const [statuses, setStatuses] = useState<ManagedStatus[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (statuses.length > 0) {
      preloadStoryMedia(statuses);
    }
  }, [statuses]);
  const [saving, setSaving] = useState(false);
  const [editingStatus, setEditingStatus] = useState<ManagedStatus | null>(null);
  const [viewingStatus, setViewingStatus] = useState<ManagedStatus | null>(null);
  const [editText, setEditText] = useState('');
  const [editBgColor, setEditBgColor] = useState(PRIMARY_STATUS_COLORS[0].hex);
  const [editFont, setEditFont] = useState(DEFAULT_STATUS_FONT);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showFontDropdown, setShowFontDropdown] = useState(false);
  const [fontSearchQuery, setFontSearchQuery] = useState('');
  const textInputRef = useRef<TextInput>(null);
  const editVideoRef = useRef<any>(null);
  const [pendingMedia, setPendingMedia] = useState<PendingMedia | null>(null);
  const [editVideoThumbnail, setEditVideoThumbnail] = useState<any>(null);
  const [editMediaDimensions, setEditMediaDimensions] = useState({ width: 0, height: 0 });
  const [editPreviewBounds, setEditPreviewBounds] = useState({ width: 0, height: 0 });
  const [editBackdropReady, setEditBackdropReady] = useState(false);
  const [editMediaReady, setEditMediaReady] = useState(false);
  const [editMediaError, setEditMediaError] = useState(false);
  const [editVideoPlaying, setEditVideoPlaying] = useState(false);
  const editVideoPlayingRef = useRef(false);
  editVideoPlayingRef.current = editVideoPlaying;
  const editVideoEndedRef = useRef(false);
  const generatedEditThumbUriRef = useRef<string | null>(null);
  const [removeMedia, setRemoveMedia] = useState(false);
  const [emojiVisible, setEmojiVisible] = useState(false);

  const filteredFonts = useMemo(() => {
    if (!fontSearchQuery.trim()) return FONTS_LIST;
    const q = fontSearchQuery.toLowerCase().trim();
    return FONTS_LIST.filter(
      (f) => f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q),
    );
  }, [fontSearchQuery]);

  const requestHeaders = useCallback(async () => {
    const token = await AsyncStorage.getItem('@minichat_access_token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }, []);

  const loadStatuses = useCallback(async () => {
    try {
      const response = await fetch(`${getApiBaseUrl()}/status`, {
        headers: await requestHeaders(),
      });
      if (!response.ok) throw new Error(await getErrorMessage(response));
      const result = (await response.json()) as ManagedStatus[];
      const ownStatuses = result.filter(
        (status) =>
          status.user_id === 'you' ||
          Boolean(user?.id && status.user_id.toLowerCase() === String(user.id).toLowerCase()),
      );
      setStatuses(ownStatuses);
    } catch (error) {
      console.warn('Failed to load your status updates:', error);
      Alert.alert('Could not load statuses', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [requestHeaders, user?.id]);

  useFocusEffect(
    useCallback(() => {
      void loadStatuses();
    }, [loadStatuses]),
  );

  const openEditor = (status: ManagedStatus) => {
    // Never leave the story tap zones active beneath the editor. A tap on the
    // editor's media thumbnail should only toggle removal, not advance a story.
    const mediaUrl = getMediaUrl(status);
    const isVideoStatus = status.media_type === 'video' && Boolean(mediaUrl);
    setViewingStatus(null);
    generatedEditThumbUriRef.current = null;
    editVideoEndedRef.current = false;
    setEditVideoThumbnail(null);
    setEditMediaDimensions({ width: 0, height: 0 });
    setEditBackdropReady(false);
    setEditMediaReady(false);
    setEditMediaError(false);
    setEditingStatus(status);
    setEditText(status.text || '');
    setEditBgColor(status.bg_color || PRIMARY_STATUS_COLORS[0].hex);
    setEditFont(status.font_family || DEFAULT_STATUS_FONT);
    setShowColorPicker(false);
    setShowFontDropdown(false);
    setFontSearchQuery('');
    setPendingMedia(null);
    setRemoveMedia(false);
    setEmojiVisible(false);
    setEditVideoPlaying(isVideoStatus);
  };

  const pickReplacementMedia = async () => {
    try {
      if (editingStatus?.media_type === 'audio') {
        const result = await DocumentPicker.getDocumentAsync({
          type: ['audio/*'],
          copyToCacheDirectory: true,
        });
        if (!result.canceled && result.assets[0]) {
          const asset = result.assets[0];
          setPendingMedia({
            uri: asset.uri,
            type: 'audio',
            name: asset.name,
            mimeType: asset.mimeType,
          });
          setRemoveMedia(false);
        }
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: false,
        quality: 0.9,
        ...(Platform.OS === 'ios' && {
          preferredAssetRepresentationMode:
            ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        }),
      });
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        const isVideo = asset.type === 'video' || /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(asset.uri);
        generatedEditThumbUriRef.current = null;
        editVideoEndedRef.current = false;
        setEditVideoThumbnail(null);
        setEditMediaDimensions({ width: 0, height: 0 });
        setEditBackdropReady(false);
        setEditMediaReady(false);
        setEditMediaError(false);
        setPendingMedia({
          uri: asset.uri,
          type: isVideo ? 'video' : 'image',
          name: asset.fileName || undefined,
          mimeType: asset.mimeType || undefined,
        });
        setRemoveMedia(false);
        setEditVideoPlaying(isVideo);
      }
    } catch (error) {
      console.warn('Could not select replacement status media:', error);
      Alert.alert('File not available', getMediaPickerErrorMessage(error));
    }
  };

  const activeMediaUri = editingStatus
    ? pendingMedia?.uri || (!removeMedia ? getMediaUrl(editingStatus) : null)
    : null;
  const activeMediaType = pendingMedia?.type || editingStatus?.media_type;

  const pauseEditVideoPlayback = () => {
    if (activeMediaType !== 'video' || !editMediaReady || !editVideoPlaying) return;
    setEditVideoPlaying(false);
    void editVideoRef.current?.pauseAsync?.();
  };

  const playEditVideoPlayback = () => {
    if (activeMediaType !== 'video' || !activeMediaUri || !editMediaReady || editMediaError) return;
    setEditVideoPlaying(true);
    if (editVideoEndedRef.current) {
      editVideoEndedRef.current = false;
      void editVideoRef.current?.replayAsync?.();
    } else {
      void editVideoRef.current?.playAsync?.();
    }
  };

  const mediaSourceWidth = editMediaDimensions.width || editPreviewBounds.width;
  const mediaSourceHeight = editMediaDimensions.height || editPreviewBounds.height;
  const mediaScale = mediaSourceWidth > 0 && mediaSourceHeight > 0 && editPreviewBounds.width > 0 && editPreviewBounds.height > 0
    ? Math.min(editPreviewBounds.width / mediaSourceWidth, editPreviewBounds.height / mediaSourceHeight)
    : 1;
  const mediaFrameWidth = mediaSourceWidth * mediaScale;
  const mediaFrameHeight = mediaSourceHeight * mediaScale;
  const editMediaFrameStyle = {
    width: mediaFrameWidth,
    height: mediaFrameHeight,
    left: (editPreviewBounds.width - mediaFrameWidth) / 2,
    top: (editPreviewBounds.height - mediaFrameHeight) / 2,
  };
  const editMediaBackdropSource = activeMediaType === 'video'
    ? editVideoThumbnail
    : activeMediaType === 'image' && activeMediaUri
      ? { uri: activeMediaUri }
      : null;
  const isEditingTextStatus = Boolean(
    editingStatus &&
    !pendingMedia &&
    (removeMedia || (!editingStatus.image_url && !editingStatus.video_url && !editingStatus.audio_url && editingStatus.media_type === 'text'))
  );

  const saveEdit = async () => {
    if (!editingStatus) return;
    setSaving(true);
    try {
      const headers = await requestHeaders();
      const body: Record<string, string | null> = { text: editText.trim() || null };
      if (isEditingTextStatus) {
        body.bg_color = editBgColor;
        body.font_family = editFont;
        body.media_type = 'text';
      }
      if (pendingMedia) {
        const uploadedUrl = await uploadMediaFile(pendingMedia.uri, {
          filename: pendingMedia.name,
          folder: 'stories',
          mimeType: pendingMedia.mimeType || (pendingMedia.type === 'video' ? 'video/mp4' : undefined),
        });
        if (uploadedUrl === pendingMedia.uri || !/^https?:\/\//i.test(uploadedUrl)) {
          throw new Error('The selected file could not be uploaded. Please try again.');
        }
        body.image_url = pendingMedia.type === 'image' ? uploadedUrl : null;
        body.video_url = pendingMedia.type === 'video' ? uploadedUrl : null;
        body.audio_url = pendingMedia.type === 'audio' ? uploadedUrl : null;
        body.audio_title = pendingMedia.type === 'audio' ? pendingMedia.name || 'Audio' : null;
        body.audio_duration = null;
        body.media_type = pendingMedia.type;
      } else if (removeMedia) {
        body.image_url = null;
        body.video_url = null;
        body.audio_url = null;
        body.audio_title = null;
        body.audio_duration = null;
        body.media_type = 'text';
        body.bg_color = editBgColor;
        body.font_family = editFont;
      }

      const response = await fetch(`${getApiBaseUrl()}/status/${editingStatus.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(await getErrorMessage(response));
      setEditingStatus(null);
      await loadStatuses();
    } catch (error) {
      console.warn('Failed to update status:', error);
      Alert.alert('Could not save changes', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const deleteStatus = (status: ManagedStatus) => {
    Alert.alert('Delete status?', 'This update will be removed for everyone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              const response = await fetch(`${getApiBaseUrl()}/status/${status.id}`, {
                method: 'DELETE',
                headers: await requestHeaders(),
              });
              if (!response.ok) throw new Error(await getErrorMessage(response));
              setStatuses((current) => current.filter((item) => item.id !== status.id));
            } catch (error) {
              console.warn('Failed to delete status:', error);
              Alert.alert('Could not delete status', error instanceof Error ? error.message : 'Please try again.');
            }
          })();
        },
      },
    ]);
  };

  const viewerStories: StatusStory[] = viewingStatus ? [{
    id: viewingStatus.id,
    userId: 'you',
    userName: user?.fullName || 'You',
    userAvatar: user?.avatarUrl || '',
    timeAgo: viewingStatus.time_ago || 'Just now',
    timestamp: viewingStatus.created_at ? new Date(viewingStatus.created_at).toLocaleString() : viewingStatus.time_ago || 'Just now',
    text: viewingStatus.text || undefined,
    imageUrl: viewingStatus.image_url || undefined,
    videoUrl: viewingStatus.video_url || undefined,
    audioUrl: viewingStatus.audio_url || undefined,
    audioTitle: viewingStatus.audio_title || undefined,
    audioDuration: viewingStatus.audio_duration || undefined,
    mediaType: viewingStatus.media_type,
    bgColor: viewingStatus.bg_color || undefined,
    fontFamily: viewingStatus.font_family || undefined,
    viewed: false,
    likesCount: viewingStatus.likes_count || 0,
    isLiked: viewingStatus.is_liked || false,
    comments: (viewingStatus.comments || []).map((comment) => ({
      id: String(comment.id),
      author: comment.author,
      avatar: comment.avatar || '',
      text: comment.text,
      time: comment.time,
      replyTo: comment.reply_to || undefined,
    })),
    likers: (viewingStatus.likers || []).map((liker) => ({
      ...liker,
      avatar: liker.avatar || '',
    })),
    viewsCount: viewingStatus.views_count || 0,
    viewers: (viewingStatus.viewers || []).map((viewer) => ({
      ...viewer,
      avatar: viewer.avatar || '',
    })),
    allowComments: viewingStatus.allow_comments,
  }] : [];

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      <View style={[styles.header, colors.compactUi && { paddingHorizontal: 14, paddingTop: 6, paddingBottom: 12, gap: 10 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.back()}
          style={[
            styles.backButton,
            colors.compactUi && { width: 34, height: 34, borderRadius: 11 },
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Ionicons name="chevron-back" size={colors.compactUi ? 18 : 21} color={colors.foreground} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={[styles.title, colors.compactUi && { fontSize: 19 }, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
            My Status
          </Text>
          <Text style={[styles.subtitle, colors.compactUi && { fontSize: 11.5, marginTop: 1 }, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
            Edit or remove your current status posts
          </Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : statuses.length === 0 ? (
        <View style={styles.emptyState}>
          <View style={[styles.emptyIcon, colors.compactUi && { width: 52, height: 52, borderRadius: 18, marginBottom: 12 }, { backgroundColor: colors.card }]}>
            <Ionicons name="albums-outline" size={colors.compactUi ? 24 : 28} color={colors.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
            No active updates
          </Text>
          <Text style={[styles.emptyCopy, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
            Your current status posts will show up here.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.list, colors.compactUi && { paddingHorizontal: 14, paddingBottom: 14 }]}
          showsVerticalScrollIndicator={false}
        >
          {statuses.map((status) => {
            const mediaUri = getMediaUrl(status);
            const previewImageUri = normalizeServerMediaUrl(status.image_url);
            const previewVideoUri = normalizeServerMediaUrl(status.video_url);
            return (
              <View
                key={status.id}
                style={[styles.statusRow, colors.compactUi && { minHeight: 58, paddingVertical: 5 }]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`View your status: ${status.text?.trim() || 'Media status'}`}
                  onPress={() => setViewingStatus(status)}
                  style={[styles.rowContent, colors.compactUi && { paddingVertical: 4, gap: 8 }]}
                >
                  <StatusRowPreview
                    status={status}
                    imageUri={previewImageUri}
                    videoUri={previewVideoUri}
                    compact={colors.compactUi}
                  />
                  <View style={[styles.statusCopy, colors.compactUi && { minHeight: 30, gap: 1 }]}>
                    <Text
                      numberOfLines={1}
                      style={[styles.statusText, { color: colors.foreground, fontFamily: colors.systemFontFamily }]}
                    >
                      {status.text?.trim() || (mediaUri ? 'Media status' : 'Text status')}
                    </Text>
                    <Text style={[styles.statusMeta, { color: colors.mutedForeground }]}>
                      {status.time_ago || 'Just now'}
                    </Text>
                  </View>
                </Pressable>
                <View style={[styles.rowActions, colors.compactUi && { gap: 4, paddingLeft: 6 }]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Edit status"
                    onPress={() => openEditor(status)}
                    hitSlop={10}
                    style={[styles.iconButton, colors.compactUi && { width: 22, height: 26 }]}
                  >
                    <Ionicons name="create-outline" size={colors.compactUi ? 15 : 17} color={colors.primary} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Delete status"
                    onPress={() => deleteStatus(status)}
                    hitSlop={10}
                    style={[styles.iconButton, colors.compactUi && { width: 22, height: 26 }]}
                  >
                    <Ionicons name="trash-outline" size={colors.compactUi ? 15 : 17} color="#E5484D" />
                  </Pressable>
                </View>
                <View style={[styles.statusRowDivider, colors.compactUi && { left: 44 }, { backgroundColor: colors.border }]} />
              </View>
            );
          })}
        </ScrollView>
      )}

      <Modal
        visible={Boolean(editingStatus)}
        animationType="slide"
        presentationStyle="pageSheet"
        onShow={() => {
          if (editVideoPlayingRef.current) {
            void editVideoRef.current?.playAsync?.();
          }
        }}
        onRequestClose={() => !saving && setEditingStatus(null)}
      >
        <SafeAreaView
          style={[styles.modalScreen, { backgroundColor: canvasBackground }]}
          edges={['top', 'bottom']}
        >
          {isEditingTextStatus ? (
            /* ================= EDIT TEXT STATUS (LIKE CREATE STATUS) ================= */
            <View style={styles.textEditContainer}>
              {/* Header */}
              <View style={styles.textEditHeader}>
                <View style={styles.editHeading}>
                  <Text style={[styles.modalTitle, { color: '#FFFFFF', fontFamily: colors.systemFontFamilyBold }]}>
                    Edit status
                  </Text>
                  <Text style={[styles.editSubtitle, { fontFamily: colors.systemFontFamily }]}>
                    Update your text
                  </Text>
                </View>

                <ModalCloseButton
                  onPress={() => {
                    if (saving) return;
                    setShowColorPicker(false);
                    setShowFontDropdown(false);
                    setFontSearchQuery('');
                    setEditingStatus(null);
                  }}
                />
              </View>

              {/* Toolbar: [Aa Font Picker Button] ---------- [Color Palette Button] */}
              <View style={styles.textToolbarRow}>
                {/* LEFT: Font Picker Trigger */}
                <View style={styles.toolbarSide}>
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setShowFontDropdown((v) => !v);
                      setShowColorPicker(false);
                    }}
                    style={[
                      styles.fontDropdownTrigger,
                      colors.compactUi && { width: 32, height: 32, borderRadius: 10 },
                      {
                        backgroundColor: showFontDropdown ? colors.primary : colors.card,
                        borderColor: showFontDropdown ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      {...({ preserveFont: true } as any)}
                      style={[
                        styles.fontDropdownLabel,
                        colors.compactUi && { fontSize: 13 },
                        {
                          fontFamily: editFont,
                          color: showFontDropdown ? colors.primaryForeground : colors.primary,
                        },
                      ]}
                    >
                      Aa
                    </Text>
                  </Pressable>
                </View>

                {/* RIGHT: Color Picker Trigger */}
                <View style={[styles.toolbarSide, { alignItems: 'flex-end' }]}>
                  <View style={styles.colorPickerWrapper}>
                    {/* Floating color picker popover anchored below this button */}
                    {showColorPicker && (
                      <View style={[styles.miniPopoverCard, { backgroundColor: colors.background, borderColor: colors.border }]}>
                        {/* Header */}
                        <View style={styles.miniPopoverHeader}>
                          <View style={styles.miniPopoverTitleRow}>
                            <View style={[styles.miniColorPreviewCircle, { backgroundColor: editBgColor }]} />
                            <Text style={[styles.miniPopoverTitle, { color: colors.foreground }]}>
                              {editBgColor.toUpperCase()}
                            </Text>
                          </View>
                          <Pressable
                            onPress={() => setShowColorPicker(false)}
                            hitSlop={8}
                            style={styles.miniPopoverCloseBtn}
                          >
                            <Ionicons name="close" size={15} color={colors.mutedForeground} />
                          </Pressable>
                        </View>

                        {/* Interactive Reanimated Color Picker */}
                        <ColorPicker
                          value={editBgColor}
                          onChangeJS={({ hex }: { hex: string }) => {
                            setEditBgColor(hex);
                          }}
                          onCompleteJS={({ hex }: { hex: string }) => {
                            setEditBgColor(hex);
                          }}
                          style={styles.reanimatedPickerCompact}
                        >
                          <Panel1 style={styles.colorPickerPanelCompact} />
                          <HueSlider style={styles.colorPickerHueCompact} />
                        </ColorPicker>
                      </View>
                    )}

                    <Pressable
                      onPress={() => {
                        Haptics.selectionAsync();
                        setShowColorPicker((v) => !v);
                        setShowFontDropdown(false);
                      }}
                      style={[
                        styles.colorPickerTrigger,
                        colors.compactUi && { width: 32, height: 32, borderRadius: 10 },
                        {
                          backgroundColor: showColorPicker ? colors.primary : colors.card,
                          borderColor: showColorPicker ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Ionicons
                        name="color-palette-outline"
                        size={colors.compactUi ? 16 : 20}
                        color={showColorPicker ? colors.primaryForeground : colors.primary}
                      />
                    </Pressable>
                  </View>
                </View>
              </View>

              {/* Font Dropdown Overlay */}
              {showFontDropdown && (
                <View style={[styles.fontDropdownOverlay, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={[styles.fontDropdownSearchRow, { backgroundColor: colors.background, borderColor: colors.border }]}>
                    <Ionicons name="search-outline" size={13} color={colors.mutedForeground} />
                    <TextInput
                      value={fontSearchQuery}
                      onChangeText={setFontSearchQuery}
                      placeholder="Search fonts..."
                      placeholderTextColor={colors.mutedForeground}
                      style={[styles.fontSearchInput, { color: colors.foreground }]}
                      autoFocus
                    />
                    {fontSearchQuery.length > 0 && (
                      <Pressable onPress={() => setFontSearchQuery('')} hitSlop={6}>
                        <Ionicons name="close-circle" size={13} color={colors.mutedForeground} />
                      </Pressable>
                    )}
                  </View>
                  <ScrollView
                    style={styles.fontDropdownScroll}
                    contentContainerStyle={styles.fontDropdownScrollContent}
                    showsVerticalScrollIndicator={true}
                    nestedScrollEnabled={true}
                    keyboardShouldPersistTaps="handled"
                  >
                    {filteredFonts.length > 0 ? (
                      filteredFonts.map((f) => {
                        const targetFont = f.fontFamilyBold || f.fontFamily;
                        const isSelected = editFont === targetFont || editFont === f.fontFamily;
                        return (
                          <Pressable
                            key={f.id}
                            onPress={() => {
                              Haptics.selectionAsync();
                              setEditFont(targetFont);
                              setShowFontDropdown(false);
                              setFontSearchQuery('');
                            }}
                            style={[
                              styles.fontDropdownItem,
                              isSelected && { backgroundColor: colors.primary + '22' },
                            ]}
                          >
                            <Text
                              {...({ preserveFont: true } as any)}
                              style={[
                                styles.fontDropdownItemText,
                                { fontFamily: f.fontFamily, color: isSelected ? colors.primary : colors.foreground },
                              ]}
                              numberOfLines={1}
                            >
                              {f.name}
                            </Text>
                            {isSelected && (
                              <Ionicons name="checkmark" size={15} color={colors.primary} />
                            )}
                          </Pressable>
                        );
                      })
                    ) : (
                      <Text style={[styles.noFontText, { color: colors.mutedForeground }]}>
                        No fonts matching "{fontSearchQuery}"
                      </Text>
                    )}
                  </ScrollView>
                </View>
              )}

              {/* Text Status Interactive Card (type directly in the card) */}
              <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={styles.textCardFlex}
              >
                <View
                  style={[
                    styles.textStatusEditCard,
                    { backgroundColor: editBgColor },
                  ]}
                >
                  <Pressable
                    style={styles.textInputWrapper}
                    onPress={() => textInputRef.current?.focus()}
                    accessibilityRole="button"
                    accessibilityLabel="Enter status text"
                  >
                    {(() => {
                      const len = editText.length;
                      const rawLines = (editText.match(/\n/g) || []).length + 1;

                      let fontSize = 28;
                      if (len === 0) {
                        fontSize = 22;
                      } else if (rawLines >= 8 || len > 280) {
                        fontSize = 15;
                      } else if (rawLines >= 6 || len > 180) {
                        fontSize = 17;
                      } else if (rawLines >= 5 || len > 120) {
                        fontSize = 19;
                      } else if (rawLines >= 4 || len > 80) {
                        fontSize = 22;
                      } else if (rawLines >= 3 || len > 45) {
                        fontSize = 25;
                      } else if (rawLines >= 2 || len > 20) {
                        fontSize = 27;
                      } else {
                        fontSize = 29;
                      }
                      const lineHeight = Math.round(fontSize * 1.38);

                      const paragraphs = (editText || '').split('\n');
                      const charsPerLine = fontSize >= 26 ? 18 : fontSize >= 22 ? 22 : fontSize >= 18 ? 28 : 34;
                      let totalVisualLines = 0;
                      for (const p of paragraphs) {
                        totalVisualLines += Math.max(1, Math.ceil((p.length || 1) / charsPerLine));
                      }
                      const rows = Math.max(1, totalVisualLines);

                      return (
                        <TextInput
                          {...({ preserveFont: true } as any)}
                          ref={textInputRef}
                          value={editText}
                          onChangeText={setEditText}
                          placeholder="Type a status..."
                          placeholderTextColor="rgba(255,255,255,0.65)"
                          multiline
                          scrollEnabled={false}
                          textAlignVertical="center"
                          numberOfLines={rows}
                          maxLength={600}
                          style={[
                            styles.textStatusInput,
                            {
                              fontFamily: editFont,
                              fontSize,
                              lineHeight,
                              height: lineHeight * rows,
                              maxHeight: '90%',
                            },
                          ]}
                        />
                      );
                    })()}
                  </Pressable>
                </View>

                {/* Floating Save Button at bottom-right */}
                <View pointerEvents="box-none" style={styles.textStatusActions}>
                  <Pressable
                    onPress={() => void saveEdit()}
                    disabled={saving || !editText.trim()}
                    style={({ pressed }) => [
                      styles.textStatusSaveBtn,
                      {
                        opacity: saving ? 0.75 : !editText.trim() ? 0.45 : pressed ? 0.7 : 1,
                        backgroundColor: colors.background,
                        borderColor: `${colors.foreground}99`,
                      },
                    ]}
                    accessibilityLabel="Save status changes"
                  >
                    {saving ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <Ionicons
                        name={editText.trim() ? 'send' : 'paper-plane-outline'}
                        size={21}
                        color={editText.trim() ? colors.primary : colors.mutedForeground}
                      />
                    )}
                  </Pressable>
                </View>
              </KeyboardAvoidingView>
            </View>
          ) : (
            /* ================= EDIT MEDIA STATUS (UNTOUCHED) ================= */
            <>
              <View
                style={styles.editPreview}
                onLayout={({ nativeEvent }) => {
                  const { width, height } = nativeEvent.layout;
                  setEditPreviewBounds((current) => current.width === width && current.height === height ? current : { width, height });
                }}
              >
                {editMediaBackdropSource && (
                  <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                    <ExpoImage
                      source={editMediaBackdropSource}
                      style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.15 }] }]}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      priority="high"
                      blurRadius={Platform.OS === 'ios' ? undefined : 24}
                      onLoad={() => setEditBackdropReady(true)}
                      onError={() => setEditBackdropReady(true)}
                    />
                    <BlurView intensity={Platform.OS === 'ios' ? 85 : 65} tint="dark" style={StyleSheet.absoluteFill} />
                    <View style={[StyleSheet.absoluteFill, styles.editMediaBackdropShade]} />
                  </View>
                )}
                {activeMediaType === 'video' && activeMediaUri ? (
                  <View style={[StyleSheet.absoluteFill, styles.editMediaVideoFrame]}>
                    <Video
                      key={activeMediaUri}
                      ref={editVideoRef}
                      source={{ uri: activeMediaUri }}
                      style={StyleSheet.absoluteFill}
                      contentFit="contain"
                      resizeMode={ResizeMode.CONTAIN}
                      shouldPlay={editVideoPlaying}
                      isLooping={false}
                      isMuted={false}
                      onPlaybackStatusUpdate={(status: any) => {
                        if (status?.isLoaded) {
                          setEditMediaReady(true);
                          setEditMediaError(false);
                        }
                        if (status?.didJustFinish) {
                          editVideoEndedRef.current = true;
                          setEditVideoPlaying(false);
                        }
                      }}
                      onReadyForDisplay={() => {
                        setEditMediaReady(true);
                        setEditMediaError(false);
                        if (editVideoPlayingRef.current && !editVideoEndedRef.current) {
                          void editVideoRef.current?.playAsync?.();
                        }
                        if (generatedEditThumbUriRef.current === activeMediaUri) {
                          return;
                        }
                        generatedEditThumbUriRef.current = activeMediaUri;
                        // Thumbnail work is only for the blurred backdrop; it
                        // must not delay revealing or playing the source video.
                        editVideoRef.current?.generateThumbnailAsync(0.1)
                          .then((thumbnail: any) => {
                            setEditVideoThumbnail(thumbnail);
                            if (thumbnail?.width && thumbnail?.height) {
                              setEditMediaDimensions({ width: thumbnail.width, height: thumbnail.height });
                            }
                            if (editVideoPlayingRef.current && !editVideoEndedRef.current) {
                              void editVideoRef.current?.playAsync?.();
                            }
                          })
                          .catch(() => {
                            setEditVideoThumbnail(null);
                            setEditBackdropReady(true);
                            if (editVideoPlayingRef.current && !editVideoEndedRef.current) {
                              void editVideoRef.current?.playAsync?.();
                            }
                          });
                      }}
                      onError={() => {
                        setEditMediaError(true);
                        setEditMediaReady(false);
                        setEditVideoPlaying(false);
                      }}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={editVideoPlaying ? 'Pause video preview' : 'Play video preview'}
                      onPress={() => {
                        if (editVideoPlaying) {
                          pauseEditVideoPlayback();
                        } else {
                          playEditVideoPlayback();
                        }
                      }}
                      style={StyleSheet.absoluteFill}
                    />
                  </View>
                ) : activeMediaType === 'image' && activeMediaUri ? (
                  <View style={[styles.editMediaFrame, editMediaFrameStyle]}>
                    <ExpoImage
                      source={{ uri: activeMediaUri }}
                      style={[StyleSheet.absoluteFill, { opacity: editMediaReady && editBackdropReady ? 1 : 0 }]}
                      contentFit="contain"
                      cachePolicy="memory-disk"
                      onLoad={(event) => {
                        const { width, height } = event.source;
                        if (width > 0 && height > 0) setEditMediaDimensions({ width, height });
                        setEditMediaReady(true);
                      }}
                      onError={() => setEditMediaReady(true)}
                    />
                  </View>
                ) : null}
                {activeMediaType === 'video' && editMediaReady && !editVideoPlaying && !editMediaError && (
                  <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', zIndex: 5 }]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Play video preview"
                      onPress={playEditVideoPlayback}
                      style={styles.editVideoPlaybackOverlay}
                    >
                      <Ionicons name="play" size={30} color="#FFFFFF" style={{ marginLeft: 3 }} />
                    </Pressable>
                  </View>
                )}
                {activeMediaType === 'video' && activeMediaUri && !editMediaReady && (
                  <View pointerEvents="none" style={styles.editMediaLoading}>
                    {editMediaError ? (
                      <Ionicons name="alert-circle-outline" size={28} color="#FFFFFF" />
                    ) : (
                      <ActivityIndicator size="large" color="#FFFFFF" />
                    )}
                    <Text style={[styles.editMediaLoadingText, { fontFamily: colors.systemFontFamily }]}>
                      {editMediaError ? 'Video couldn’t be played' : 'Loading video…'}
                    </Text>
                  </View>
                )}
                <LinearGradient
                  pointerEvents="none"
                  colors={['rgba(0,0,0,0.34)', 'rgba(0,0,0,0)']}
                  style={styles.editHeaderShade}
                />
                <View style={styles.modalHeader}>
                  <View style={styles.editHeading}>
                    <Text style={[styles.modalTitle, { color: '#FFFFFF', fontFamily: colors.systemFontFamilyBold }]}>
                      Edit status
                    </Text>
                    <Text style={[styles.editSubtitle, { fontFamily: colors.systemFontFamily }]}>
                      Update your media
                    </Text>
                  </View>
                  <ModalCloseButton
                    onPress={() => {
                      if (saving) return;
                      setEmojiVisible(false);
                      setEditingStatus(null);
                    }}
                  />
                </View>

                <View style={styles.editMediaTools}>
                  {activeMediaUri && (
                    <View style={styles.editThumbnailWrap}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={activeMediaType === 'video' ? (editVideoPlaying ? 'Pause video preview' : 'Play video preview') : 'Media preview'}
                        onPress={() => {
                          if (removeMedia) {
                            setRemoveMedia(false);
                          }
                        }}
                        style={[styles.editThumbnail, { borderColor: colors.border }, removeMedia && styles.removedThumbnail]}
                      >
                        {removeMedia ? (
                          <Ionicons name="arrow-undo-outline" size={20} color="#FFFFFF" />
                        ) : activeMediaType === 'image' ? (
                          <ExpoImage source={{ uri: activeMediaUri }} style={styles.editThumbnailImage} contentFit="cover" />
                        ) : activeMediaType === 'video' && editVideoThumbnail ? (
                          <>
                            <ExpoImage source={editVideoThumbnail} style={styles.editThumbnailImage} contentFit="cover" />
                            <View pointerEvents="none" style={styles.editVideoPlayBadge}>
                              <Ionicons name="play" size={13} color="#FFFFFF" />
                            </View>
                          </>
                        ) : (
                          <Ionicons name={activeMediaType === 'audio' ? 'musical-notes' : 'videocam'} size={21} color="#FFFFFF" />
                        )}
                        {!removeMedia && (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Remove attached media"
                            hitSlop={6}
                            onPress={() => {
                              setPendingMedia(null);
                              setRemoveMedia((current) => !current);
                            }}
                            style={[styles.removeThumbnailBadge, { borderColor: colors.border }]}
                          >
                            <Ionicons name="close" size={11} color="#FFFFFF" />
                          </Pressable>
                        )}
                      </Pressable>
                    </View>
                  )}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={activeMediaUri ? 'Replace attached media' : 'Add media'}
                    onPress={() => void pickReplacementMedia()}
                    style={[styles.replaceMediaTile, { borderColor: colors.border }]}
                  >
                    <Ionicons name={activeMediaUri ? 'swap-horizontal-outline' : 'add'} size={20} color="#FFFFFF" />
                    <Text style={[styles.replaceMediaText, { fontFamily: colors.systemFontFamilyBold }]}>
                      {activeMediaUri ? 'Replace' : 'Add'}
                    </Text>
                  </Pressable>
                </View>
              </View>

              <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <View style={[styles.editBottomBar, { backgroundColor: canvasBackground }]}>
                  <View style={[styles.captionWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <TextInput
                      value={editText}
                      onChangeText={setEditText}
                      placeholder="Edit caption..."
                      placeholderTextColor={colors.mutedForeground}
                      style={[styles.captionInput, { color: colors.foreground, fontFamily: colors.systemFontFamily, paddingRight: 34 }]}
                      multiline={false}
                      returnKeyType="done"
                      maxLength={700}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={emojiVisible ? 'Show keyboard' : 'Open emoji keyboard'}
                      onPress={() => {
                        if (emojiVisible) {
                          setEmojiVisible(false);
                        } else {
                          Keyboard.dismiss();
                          setEmojiVisible(true);
                        }
                      }}
                      style={styles.captionEmojiButton}
                      hitSlop={6}
                    >
                      {emojiVisible ? (
                        <KeyboardGlyphIcon size={19} color={colors.primary} />
                      ) : (
                        <Ionicons name="happy-outline" size={19} color={colors.mutedForeground} />
                      )}
                    </Pressable>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Save status changes"
                    disabled={saving}
                    onPress={() => void saveEdit()}
                    style={[styles.saveEditButton, { backgroundColor: colors.primary }]}
                  >
                    {saving ? (
                      <ActivityIndicator color={colors.primaryForeground} />
                    ) : (
                      <Ionicons name="checkmark" size={25} color={colors.primaryForeground} />
                    )}
                  </Pressable>
                </View>
                <EmojiKeyboardDrawer
                  visible={emojiVisible}
                  activeAccent={colors.primary}
                  onInsertEmoji={(emoji) => setEditText((text) => text + emoji)}
                  onBackspace={() =>
                    setEditText((text) => {
                      const characters = Array.from(text);
                      characters.pop();
                      return characters.join('');
                    })
                  }
                />
              </KeyboardAvoidingView>
            </>
          )}
        </SafeAreaView>
      </Modal>
      <StoryViewerModal
        visible={Boolean(viewingStatus) && !editingStatus}
        initialIndex={0}
        stories={viewerStories}
        onClose={() => setViewingStatus(null)}
        onUpdateStories={(updatedStories) => {
          const story = updatedStories[0];
          if (!story) return;
          const updateManagedStatus = (status: ManagedStatus): ManagedStatus => status.id === story.id ? {
            ...status,
            text: story.text,
            image_url: story.imageUrl || null,
            video_url: story.videoUrl || null,
            audio_url: story.audioUrl || null,
            media_type: story.mediaType || status.media_type,
            bg_color: story.bgColor || status.bg_color,
            font_family: story.fontFamily || status.font_family,
            likes_count: story.likesCount,
            is_liked: story.isLiked,
            likers: story.likers,
            comments: story.comments?.map((comment) => ({
              id: comment.id,
              author: comment.author,
              avatar: comment.avatar || null,
              text: comment.text,
              time: comment.time,
              reply_to: comment.replyTo || null,
            })),
            views_count: story.viewsCount,
            viewers: story.viewers,
            allow_comments: story.allowComments,
          } : status;
          setViewingStatus((current) => current ? updateManagedStatus(current) : current);
          setStatuses((current) => current.map(updateManagedStatus));
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 18, gap: 14 },
  backButton: { width: 42, height: 42, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headerCopy: { flex: 1 },
  title: { fontSize: 23, letterSpacing: -0.4 },
  subtitle: { fontSize: 13, marginTop: 3 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 },
  emptyIcon: { width: 62, height: 62, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { fontSize: 17, marginBottom: 6 },
  emptyCopy: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  list: { paddingHorizontal: 18, paddingBottom: 20 },
  statusRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', paddingVertical: 8, position: 'relative' },
  statusRowDivider: { position: 'absolute', left: 52, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
  rowContent: { flex: 1, flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', paddingVertical: 6, gap: 10 },
  preview: { width: 42, height: 46, borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  previewLoading: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#17232B' },
  videoBadge: { position: 'absolute', left: '50%', top: '50%', width: 18, height: 18, marginLeft: -9, marginTop: -9, borderRadius: 9, backgroundColor: 'rgba(0,0,0,0.58)', alignItems: 'center', justifyContent: 'center' },
  statusCopy: { flex: 1, minWidth: 0, minHeight: 36, justifyContent: 'center', gap: 2 },
  statusText: { fontSize: 12, lineHeight: 15, fontWeight: '400' },
  statusMeta: { fontSize: 10, textTransform: 'capitalize' },
  rowActions: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 8 },
  iconButton: { width: 24, height: 30, alignItems: 'center', justifyContent: 'center' },
  modalScreen: { flex: 1 },
  editPreview: { flex: 1, overflow: 'hidden', backgroundColor: '#0D161C', borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  editMediaBackdropShade: { backgroundColor: 'rgba(0,0,0,0.12)' },
  editMediaFrame: { position: 'absolute', overflow: 'hidden', zIndex: 2 },
  editMediaVideoFrame: { zIndex: 3, elevation: 3 },
  editVideoPlaybackOverlay: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', borderRadius: 32, backgroundColor: 'rgba(0,0,0,0.58)' },
  editMediaLoading: { position: 'absolute', top: '50%', left: 0, right: 0, zIndex: 4, alignItems: 'center', justifyContent: 'center', gap: 10, transform: [{ translateY: -30 }] },
  editMediaLoadingText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  editHeaderShade: { position: 'absolute', top: 0, left: 0, right: 0, height: 140, zIndex: 4 },
  modalHeader: { position: 'relative', zIndex: 5, minHeight: 70, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 6 },
  editHeading: { flex: 1, gap: 2 },
  modalTitle: { fontSize: 17 },
  editSubtitle: { color: 'rgba(255,255,255,0.78)', fontSize: 12 },
  closeEditor: { width: 38, height: 38, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(18,42,50,0.88)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  editMediaTools: { position: 'absolute', left: 0, right: 0, bottom: 12, zIndex: 6, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, gap: 8 },
  editThumbnailWrap: { position: 'relative' },
  editThumbnail: { width: 52, height: 52, borderRadius: 15, borderWidth: 2, overflow: 'visible', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  editThumbnailImage: { width: '100%', height: '100%', borderRadius: 13 },
  editVideoPlayBadge: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.18)' },
  removedThumbnail: { borderColor: '#FF4A43', borderStyle: 'dashed' },
  removeThumbnailBadge: { position: 'absolute', top: -7, right: -7, width: 21, height: 21, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#102A43', borderWidth: 1.5 },
  replaceMediaTile: { width: 52, height: 52, borderRadius: 15, borderWidth: 1.5, borderStyle: 'dashed', backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center', gap: 0 },
  replaceMediaText: { color: '#FFFFFF', fontSize: 9.5 },
  editBottomBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8, gap: 8 },
  captionWrapper: { flex: 1, height: 44, borderRadius: 22, borderWidth: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 8, position: 'relative' },
  captionInput: { flex: 1, height: '100%', paddingVertical: 0, fontSize: 13.5, textAlignVertical: 'center', includeFontPadding: false },
  captionEmojiButton: { position: 'absolute', right: 12, top: 0, bottom: 0, width: 24, alignItems: 'center', justifyContent: 'center' },
  saveEditButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  textEditContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 16,
  },
  textEditHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 70,
    paddingHorizontal: 20,
    paddingTop: 6,
    marginHorizontal: -16,
    marginBottom: 6,
  },
  textEditTitle: {
    fontSize: 20,
    letterSpacing: -0.3,
  },
  textToolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    zIndex: 100,
  },
  toolbarSide: {
    width: 60,
  },
  fontDropdownTrigger: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fontDropdownLabel: {
    fontSize: 19,
  },
  colorPickerWrapper: {
    position: 'relative',
    alignItems: 'flex-end',
  },
  colorPickerTrigger: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniPopoverCard: {
    position: 'absolute',
    top: 46,
    right: 0,
    width: 230,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    gap: 8,
    zIndex: 200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 12,
  },
  miniPopoverHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  miniPopoverTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniColorPreviewCircle: {
    width: 14,
    height: 14,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  miniPopoverTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
    letterSpacing: 0.5,
  },
  miniPopoverCloseBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reanimatedPickerCompact: {
    width: '100%',
    gap: 8,
  },
  colorPickerPanelCompact: {
    height: 58,
    borderRadius: 9,
  },
  colorPickerHueCompact: {
    height: 8,
    borderRadius: 4,
  },
  fontDropdownOverlay: {
    position: 'absolute',
    top: 50,
    left: 0,
    width: 210,
    maxHeight: 280,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    paddingBottom: 6,
    paddingHorizontal: 4,
    zIndex: 200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 12,
  },
  fontDropdownSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 32,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    gap: 5,
    marginHorizontal: 4,
    marginBottom: 6,
  },
  fontSearchInput: {
    flex: 1,
    fontSize: 12,
    paddingVertical: 0,
  },
  fontDropdownScroll: {
    maxHeight: 210,
  },
  fontDropdownScrollContent: {
    paddingBottom: 2,
  },
  fontDropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    marginHorizontal: 4,
  },
  fontDropdownItemText: {
    fontSize: 13.5,
    flex: 1,
  },
  noFontText: {
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 16,
  },
  textCardFlex: {
    flex: 1,
    position: 'relative',
  },
  textStatusEditCard: {
    flex: 1,
    minHeight: 380,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  textInputWrapper: {
    width: '100%',
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  textStatusInput: {
    width: '100%',
    color: '#FFF',
    textAlign: 'center',
    textAlignVertical: 'center',
    padding: 0,
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderColor: 'transparent',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
    ...(Platform.OS === 'web'
      ? ({
        outlineStyle: 'none',
        outlineWidth: 0,
        outlineColor: 'transparent',
        resize: 'none',
        overflow: 'visible',
        wordBreak: 'break-word',
        overflowWrap: 'anywhere',
      } as any)
      : {}),
  },
  textStatusActions: {
    position: 'absolute',
    right: 12,
    bottom: 24,
    zIndex: 300,
  },
  textStatusSaveBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 6,
  },
});
