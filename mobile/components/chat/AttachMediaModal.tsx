import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as Contacts from 'expo-contacts/legacy';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library/legacy';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, Dimensions, FlatList, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { ModalSheetHandle } from '@/components/common/ModalSheetHeader';
import { useColors } from '@/hooks/useColors';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export interface DeviceMediaItem {
  id: string;
  uri: string;
  label: string;
  mediaType?: 'image' | 'video';
}

import { SelectedMediaItem } from './MediaPreviewModal';

export interface AttachMediaModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenAgenda?: () => void;
  onDismiss?: () => void;
  onSelectMedia: (uri: string, type: 'image' | 'video' | 'audio' | 'document' | 'contact', name?: string) => void;
  onSelectMediaBatch?: (items: SelectedMediaItem[]) => void;
  activeAccent?: string;
  alreadySelectedCount?: number;
}

export function AttachMediaModal({
  visible,
  onClose,
  onOpenAgenda,
  onDismiss,
  onSelectMedia,
  onSelectMediaBatch,
  activeAccent,
  alreadySelectedCount = 0,
}: AttachMediaModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const accentColor = activeAccent || colors.primary;
  const [devicePhotos, setDevicePhotos] = useState<DeviceMediaItem[]>([]);
  const [selectedQuickPicks, setSelectedQuickPicks] = useState<DeviceMediaItem[]>([]);
  const [isLoadingMedia, setIsLoadingMedia] = useState(false);
  const [isBrowsingAll, setIsBrowsingAll] = useState(false);
  const [galleryPhotos, setGalleryPhotos] = useState<DeviceMediaItem[]>([]);
  const [galleryCursor, setGalleryCursor] = useState<string | undefined>();
  const [hasMoreGalleryPhotos, setHasMoreGalleryPhotos] = useState(false);
  const [isLoadingMoreGalleryPhotos, setIsLoadingMoreGalleryPhotos] = useState(false);

  const maxSlots = Math.max(0, 10 - alreadySelectedCount);
  const loadDeviceMedia = async () => {
    if (Platform.OS === 'web') return;
    setIsLoadingMedia(true);
    try {
      const permission = await MediaLibrary.requestPermissionsAsync(false, ['photo', 'video']);
      if (!permission.granted && permission.accessPrivileges !== 'limited') {
        setDevicePhotos([]);
        setGalleryPhotos([]);
        setHasMoreGalleryPhotos(false);
        return;
      }

      const result = await MediaLibrary.getAssetsAsync({
        first: 30,
        mediaType: [MediaLibrary.MediaType.photo, MediaLibrary.MediaType.video],
        sortBy: [MediaLibrary.SortBy.creationTime],
      });
      const assets = result.assets.map((asset) => ({
        id: asset.id,
        uri: asset.uri,
        label: asset.filename || (asset.mediaType === 'video' ? 'Video' : 'Photo'),
        mediaType: asset.mediaType === 'video' ? 'video' as const : 'image' as const,
      }));
      setDevicePhotos(assets);
      setGalleryPhotos(assets);
      setGalleryCursor(result.endCursor);
      setHasMoreGalleryPhotos(result.hasNextPage);
    } catch (err) {
      console.warn('Could not load device media:', err);
    } finally {
      setIsLoadingMedia(false);
    }
  };

  useEffect(() => {
    if (visible) {
      setSelectedQuickPicks([]);
      setIsBrowsingAll(false);
      loadDeviceMedia();
    }
  }, [visible]);

  const loadMoreGalleryPhotos = async () => {
    if (
      Platform.OS === 'web' ||
      isLoadingMoreGalleryPhotos ||
      !hasMoreGalleryPhotos ||
      !galleryCursor
    ) {
      return;
    }

    setIsLoadingMoreGalleryPhotos(true);
    try {
      const result = await MediaLibrary.getAssetsAsync({
        first: 30,
        after: galleryCursor,
        mediaType: [MediaLibrary.MediaType.photo, MediaLibrary.MediaType.video],
        sortBy: [MediaLibrary.SortBy.creationTime],
      });
      const nextPage = result.assets.map((asset) => ({
        id: asset.id,
        uri: asset.uri,
        label: asset.filename || (asset.mediaType === 'video' ? 'Video' : 'Photo'),
        mediaType: asset.mediaType === 'video' ? 'video' as const : 'image' as const,
      }));
      setGalleryPhotos((current) => [...current, ...nextPage]);
      setGalleryCursor(result.endCursor);
      setHasMoreGalleryPhotos(result.hasNextPage);
    } catch (err) {
      console.warn('Could not load more device media:', err);
      Alert.alert('Gallery', 'Could not load more files from your device.');
    } finally {
      setIsLoadingMoreGalleryPhotos(false);
    }
  };

  const openGalleryBrowser = () => {
    Haptics.selectionAsync();
    if (maxSlots === 0) {
      Alert.alert('Selection limit reached', 'You can attach up to 10 files at a time.');
      return;
    }
    if (Platform.OS === 'web') {
      void handlePickPhotos();
      return;
    }
    if (devicePhotos.length === 0) {
      Alert.alert('Photo Library', 'Allow access to your photos and videos to browse files here.');
      return;
    }
    setIsBrowsingAll(true);
  };

  const handlePickPhotos = async () => {
    Haptics.selectionAsync();
    if (maxSlots === 0) {
      Alert.alert('Selection limit reached', 'You can attach up to 10 files at a time.');
      return;
    }
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        quality: 0.85,
        allowsEditing: false,
        allowsMultipleSelection: true,
        selectionLimit: maxSlots,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const batch: SelectedMediaItem[] = result.assets.slice(0, maxSlots).map((asset, idx) => {
          const isVideo = asset.type === 'video' || /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(asset.uri);
          return {
            id: `pick_${Date.now()}_${idx}_${Math.random()}`,
            uri: asset.uri,
            type: isVideo ? 'video' : 'image',
            name: asset.fileName || (isVideo ? 'Video' : 'Photo'),
          };
        });

        if (onSelectMediaBatch) {
          onSelectMediaBatch(batch);
        } else if (batch[0]) {
          onSelectMedia(batch[0].uri, batch[0].type, batch[0].name);
        }
        onClose();
      }
    } catch {
      Alert.alert('Photos', 'Could not open photo library.');
    }
  };

  const handleLaunchCamera = async () => {
    Haptics.selectionAsync();
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Camera Permission', 'Camera permission is required to capture photos.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images', 'videos'],
        quality: 0.85,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const isVideo = asset.type === 'video' || /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(asset.uri);
        const label = asset.fileName || (isVideo ? 'Camera Video' : 'Camera Photo');
        const item: SelectedMediaItem = {
          id: `cam_${Date.now()}`,
          uri: asset.uri,
          type: isVideo ? 'video' : 'image',
          name: label,
        };
        if (onSelectMediaBatch) {
          onSelectMediaBatch([item]);
        } else {
          onSelectMedia(asset.uri, isVideo ? 'video' : 'image', label);
        }
        onClose();
      }
    } catch {
      Alert.alert('Camera', 'Could not access camera.');
    }
  };

  const handlePickDocument = async () => {
    Haptics.selectionAsync();
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'text/plain',
          'text/csv',
          'application/rtf',
          'application/zip',
          'application/*',
        ],
        copyToCacheDirectory: true,
        multiple: true,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const batch: SelectedMediaItem[] = result.assets.slice(0, maxSlots).map((asset, idx) => ({
          id: `doc_${Date.now()}_${idx}_${Math.random()}`,
          uri: asset.uri,
          type: 'document',
          name: asset.name || 'Document',
        }));
        if (onSelectMediaBatch) {
          onSelectMediaBatch(batch);
        } else if (batch[0]) {
          onSelectMedia(batch[0].uri, 'document', batch[0].name);
        }
        onClose();
      }
    } catch {
      Alert.alert('Document', 'Could not open document picker.');
    }
  };

  const handlePickContact = async () => {
    Haptics.selectionAsync();
    try {
      if (Platform.OS !== 'ios') {
        const { status } = await Contacts.requestPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Contacts Permission', 'Permission is required to choose and share a contact.');
          return;
        }
      }

      const contact = await Contacts.presentContactPickerAsync();
      if (contact) {
        let details = contact;
        if ((!details.phoneNumbers?.length || !details.emails?.length) && contact.id) {
          try {
            const lookedUpContact = await Contacts.getContactByIdAsync(contact.id, [
              Contacts.Fields.PhoneNumbers,
              Contacts.Fields.Emails,
            ]);
            if (lookedUpContact) {
              details = {
                ...contact,
                ...lookedUpContact,
                phoneNumbers: lookedUpContact.phoneNumbers?.length
                  ? lookedUpContact.phoneNumbers
                  : contact.phoneNumbers,
                emails: lookedUpContact.emails?.length ? lookedUpContact.emails : contact.emails,
              };
            }
          } catch (error) {
            console.warn('Could not load additional details for selected contact:', error);
          }
        }

        const name = details.name || `${details.firstName || ''} ${details.lastName || ''}`.trim() || 'Contact';
        const phone = details.phoneNumbers?.find((entry) => entry.number?.trim() || entry.digits?.trim());
        const email = details.emails?.find((entry) => entry.email?.trim());
        const item: SelectedMediaItem = {
          id: `contact_${Date.now()}`,
          uri: 'contact-card',
          type: 'contact',
          name,
          contact: {
            name,
            phone: phone?.number?.trim() || phone?.digits?.trim(),
            email: email?.email?.trim(),
          },
        };
        if (onSelectMediaBatch) {
          onSelectMediaBatch([item]);
        } else {
          onSelectMedia(item.uri, 'contact', name);
        }
        onClose();
      }
    } catch (err) {
      console.warn('Contacts error:', err);
      Alert.alert('Contacts', 'Could not open contact list.');
    }
  };

  const toggleQuickPickItem = (photo: DeviceMediaItem) => {
    Haptics.selectionAsync();
    const isSelected = selectedQuickPicks.some((p) => p.uri === photo.uri);
    if (isSelected) {
      setSelectedQuickPicks((prev) => prev.filter((p) => p.uri !== photo.uri));
    } else {
      if (selectedQuickPicks.length >= maxSlots) {
        Alert.alert('Limit Reached', `You can select up to 10 files at a time.`);
        return;
      }
      setSelectedQuickPicks((prev) => [...prev, photo]);
    }
  };

  const handleConfirmQuickPicks = async () => {
    if (selectedQuickPicks.length === 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const batch = await Promise.all(selectedQuickPicks.map(async (photo, idx): Promise<SelectedMediaItem> => {
        let uri = photo.uri;
        if (photo.mediaType === 'video' && uri.startsWith('ph://')) {
          const assetInfo = await MediaLibrary.getAssetInfoAsync(photo.id, {
            shouldDownloadFromNetwork: true,
          });
          const playableUri = assetInfo.localUri ||
            (assetInfo.uri && !assetInfo.uri.startsWith('ph://') ? assetInfo.uri : undefined);
          if (!playableUri) {
            throw new Error(`Could not access a playable file for ${photo.label}.`);
          }
          uri = playableUri;
        }

        return {
          id: `quick_${Date.now()}_${idx}`,
          uri,
          type: photo.mediaType || 'image',
          name: photo.label,
        };
      }));
      if (onSelectMediaBatch) {
        onSelectMediaBatch(batch);
      } else if (batch[0]) {
        onSelectMedia(batch[0].uri, batch[0].type, batch[0].name);
      }
      onClose();
    } catch (error) {
      console.warn('Could not prepare selected media:', error);
      const selectedVideos = selectedQuickPicks.filter((photo) => photo.mediaType === 'video');
      if (selectedVideos.length > 0) {
        try {
          // PhotoKit can expose a video as a ph:// asset that MediaLibrary
          // cannot export in some simulator/iCloud permission states. The iOS
          // picker returns a temporary playable file URI instead.
          const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['videos'],
            quality: 1,
            allowsEditing: false,
            allowsMultipleSelection: true,
            selectionLimit: Math.min(maxSlots, selectedVideos.length),
          });
          if (result.canceled) return;
          if (!result.canceled && result.assets.length > 0) {
            const videos: SelectedMediaItem[] = result.assets.map((asset, index) => ({
              id: `video_pick_${Date.now()}_${index}_${Math.random().toString(36).slice(2)}`,
              uri: asset.uri,
              type: 'video',
              name: asset.fileName || 'Video',
            }));
            const photos: SelectedMediaItem[] = selectedQuickPicks
              .filter((photo) => photo.mediaType !== 'video')
              .map((photo, index) => ({
                id: `photo_pick_${Date.now()}_${index}_${Math.random().toString(36).slice(2)}`,
                uri: photo.uri,
                type: 'image',
                name: photo.label,
              }));
            const batch = [...photos, ...videos].slice(0, maxSlots);
            if (onSelectMediaBatch) onSelectMediaBatch(batch);
            else if (batch[0]) onSelectMedia(batch[0].uri, batch[0].type, batch[0].name);
            onClose();
            return;
          }
        } catch (fallbackError) {
          console.warn('Could not open the system video picker:', fallbackError);
        }
      }
      Alert.alert('Video', 'Could not load this video for preview. Please try another video.');
    }
  };

  const handleOpenAgenda = () => {
    Haptics.selectionAsync();
    onClose();
    if (onOpenAgenda) onOpenAgenda();
    else router.push('/agenda' as never);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onDismiss={onDismiss}
    >
      <Pressable
        style={[styles.mediaModalOverlay, { backgroundColor: 'rgba(17, 32, 42, 0.55)' }]}
        onPress={onClose}
      >
        <Pressable
          style={[
            styles.mediaModalSheet,
            compact && styles.mediaModalSheetCompact,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderWidth: 1,
              borderBottomWidth: 0,
              paddingBottom: 0,
              height: isBrowsingAll ? SCREEN_HEIGHT * 0.92 : SCREEN_HEIGHT * 0.6,
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <ModalSheetHandle />
          {/* Modal Header */}
          <View style={[styles.mediaSheetHeader, compact && styles.mediaSheetHeaderCompact]}>
            {isBrowsingAll ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Back to attachment options"
                  onPress={() => setIsBrowsingAll(false)}
                  style={[styles.galleryBackButton, compact && styles.galleryBackButtonCompact]}
                >
                  <Ionicons name="chevron-back" size={compact ? 19 : 22} color={colors.foreground} />
                </Pressable>
                <View style={styles.galleryBrowserTitleWrap}>
                  <Text style={[styles.mediaSheetTitle, compact && styles.mediaSheetTitleCompact, { color: colors.foreground }]}>Photos & Videos</Text>
                  <Text style={[styles.gallerySelectionCount, compact && styles.gallerySelectionCountCompact, { color: colors.mutedForeground }]}>
                    {selectedQuickPicks.length} selected · up to {maxSlots}
                  </Text>
                </View>
              </>
            ) : (
              <View>
                <Text style={[styles.mediaSheetEyebrow, compact && styles.mediaSheetEyebrowCompact, { color: accentColor }]}>ATTACH</Text>
                <Text style={[styles.mediaSheetTitle, compact && styles.mediaSheetTitleCompact, { color: colors.foreground }]}>
                  Share Media & Content
                </Text>
              </View>
            )}
            <ModalCloseButton
              onPress={onClose}
            />
          </View>

          {isBrowsingAll ? (
            <View style={styles.galleryBrowserContent}>
              <FlatList
                key="gallery-4-columns"
                data={galleryPhotos}
                keyExtractor={(item) => item.id}
                numColumns={4}
                style={styles.galleryBrowserList}
                columnWrapperStyle={[styles.galleryGridRow, compact && styles.galleryGridRowCompact]}
                contentContainerStyle={[styles.galleryGridContent, compact && styles.galleryGridContentCompact]}
                onEndReached={() => void loadMoreGalleryPhotos()}
                onEndReachedThreshold={0.5}
                ListFooterComponent={
                  isLoadingMoreGalleryPhotos ? (
                    <ActivityIndicator style={styles.galleryLoadingMore} color={colors.primary} />
                  ) : undefined
                }
                renderItem={({ item }) => {
                  const selectIdx = selectedQuickPicks.findIndex((photo) => photo.id === item.id);
                  const isSelected = selectIdx >= 0;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${item.mediaType === 'video' ? 'Video' : 'Photo'}${isSelected ? `, selected ${selectIdx + 1}` : ''}`}
                      onPress={() => toggleQuickPickItem(item)}
                      style={({ pressed }) => [
                        styles.galleryGridTile,
                        compact && styles.galleryGridTileCompact,
                        {
                          borderColor: isSelected ? accentColor : colors.border,
                          borderWidth: isSelected ? 2 : StyleSheet.hairlineWidth,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      <Image
                        source={{ uri: item.uri }}
                        style={styles.galleryGridImage}
                        contentFit="cover"
                      />
                      {item.mediaType === 'video' ? (
                        <View style={[styles.videoBadge, compact && styles.videoBadgeCompact]}>
                          <Ionicons name="play" size={compact ? 10 : 12} color="#FFFFFF" />
                        </View>
                      ) : null}
                      {isSelected ? (
                        <View style={[styles.selectionCheckBadge, compact && styles.selectionCheckBadgeCompact, { backgroundColor: accentColor }]}>
                          <Text style={[styles.selectionCheckNumber, compact && styles.selectionCheckNumberCompact]}>{selectIdx + 1}</Text>
                        </View>
                      ) : null}
                    </Pressable>
                  );
                }}
              />
              {selectedQuickPicks.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Send ${selectedQuickPicks.length} selected items`}
                  onPress={handleConfirmQuickPicks}
                  style={[styles.quickPickConfirmBtn, compact && styles.quickPickConfirmBtnCompact, { backgroundColor: colors.background }]}
                >
                  <BlurView
                    intensity={12}
                    tint={colors.scheme === 'dark' ? 'dark' : 'light'}
                    style={StyleSheet.absoluteFill}
                  />
                  <View style={styles.quickPickConfirmGlass}>
                    <Ionicons name="send" size={compact ? 20 : 24} color={accentColor} />
                  </View>
                </Pressable>
              ) : null}
            </View>
          ) : (
          <>
          {/* Quick Action Grid */}
          <View style={[styles.mediaActionGrid, compact && styles.mediaActionGridCompact]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open camera"
              onPress={handleLaunchCamera}
              style={({ pressed }) => [
                styles.mediaActionButton,
                compact && styles.mediaActionButtonCompact,
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <Ionicons name="camera-outline" size={compact ? 20 : 23} color={accentColor} />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Choose photos"
              onPress={handlePickPhotos}
              style={({ pressed }) => [
                styles.mediaActionButton,
                compact && styles.mediaActionButtonCompact,
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <Ionicons name="images-outline" size={compact ? 20 : 23} color={accentColor} />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Choose document"
              onPress={handlePickDocument}
              style={({ pressed }) => [
                styles.mediaActionButton,
                compact && styles.mediaActionButtonCompact,
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <Ionicons name="document-text-outline" size={compact ? 20 : 23} color={accentColor} />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Choose contact"
              onPress={handlePickContact}
              style={({ pressed }) => [
                styles.mediaActionButton,
                compact && styles.mediaActionButtonCompact,
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <Ionicons name="person-outline" size={compact ? 20 : 23} color={accentColor} />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open events"
              onPress={handleOpenAgenda}
              style={({ pressed }) => [
                styles.mediaActionButton,
                compact && styles.mediaActionButtonCompact,
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <Ionicons name="calendar-outline" size={compact ? 20 : 23} color={accentColor} />
            </Pressable>
          </View>

          {/* Quick Gallery Picks from Device */}
          <View style={[styles.galleryHeaderRow, compact && styles.galleryHeaderRowCompact]}>
            <Text style={[styles.gallerySectionLabel, compact && styles.gallerySectionLabelCompact, { color: colors.mutedForeground }]}>
              QUICK GALLERY
            </Text>
            {devicePhotos.length > 0 && (
              <Pressable onPress={openGalleryBrowser} hitSlop={8}>
                <Text style={[styles.seeAllText, compact && styles.seeAllTextCompact, { color: colors.primary }]}>Browse All</Text>
              </Pressable>
            )}
          </View>

          {isLoadingMedia ? (
            <View style={[styles.samplePhotoEmptyCard, compact && styles.samplePhotoEmptyCardCompact, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={[styles.samplePhotoEmptyText, compact && styles.samplePhotoEmptyTextCompact, { color: colors.mutedForeground }]}>
                Loading device media...
              </Text>
            </View>
          ) : devicePhotos.length > 0 ? (
            <View style={styles.quickGalleryContainer}>
              <FlatList
                key="quick-gallery-4-columns"
                data={devicePhotos}
                keyExtractor={(item) => item.id}
                numColumns={4}
                columnWrapperStyle={[styles.galleryGridRow, compact && styles.galleryGridRowCompact]}
                contentContainerStyle={[styles.galleryGridContent, compact && styles.galleryGridContentCompact]}
                style={styles.quickGalleryGrid}
                showsVerticalScrollIndicator={false}
                renderItem={({ item: photo }) => {
                  const selectIdx = selectedQuickPicks.findIndex((p) => p.uri === photo.uri);
                  const isSelected = selectIdx >= 0;

                  return (
                    <Pressable
                      onPress={() => toggleQuickPickItem(photo)}
                      style={({ pressed }) => [
                        styles.quickGalleryTile,
                        compact && styles.quickGalleryTileCompact,
                        { borderColor: isSelected ? accentColor : colors.border, borderWidth: isSelected ? 2 : StyleSheet.hairlineWidth, opacity: pressed ? 0.8 : 1 },
                      ]}
                    >
                      <Image source={{ uri: photo.uri }} style={styles.samplePhotoImg} contentFit="cover" />
                      {photo.mediaType === 'video' && (
                        <View style={[styles.videoBadge, compact && styles.videoBadgeCompact]}>
                          <Ionicons name="play" size={compact ? 10 : 12} color="#FFFFFF" />
                        </View>
                      )}
                      {isSelected && (
                        <View style={[styles.selectionCheckBadge, compact && styles.selectionCheckBadgeCompact, { backgroundColor: accentColor }]}>
                          <Text style={[styles.selectionCheckNumber, compact && styles.selectionCheckNumberCompact]}>{selectIdx + 1}</Text>
                        </View>
                      )}
                    </Pressable>
                  );
                }}
              />

              {/* Action Bar when Quick Picks are selected */}
              {selectedQuickPicks.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Send ${selectedQuickPicks.length} selected items`}
                  onPress={handleConfirmQuickPicks}
                  style={[styles.quickPickConfirmBtn, compact && styles.quickPickConfirmBtnCompact, { backgroundColor: colors.background }]}
                >
                  <BlurView
                    intensity={12}
                    tint={colors.scheme === 'dark' ? 'dark' : 'light'}
                    style={StyleSheet.absoluteFill}
                  />
                  <View style={styles.quickPickConfirmGlass}>
                    <Ionicons name="send" size={compact ? 20 : 24} color={accentColor} />
                  </View>
                </Pressable>
              )}
            </View>
          ) : (
            <Pressable
              onPress={handlePickPhotos}
              style={({ pressed }) => [
                styles.emptyGalleryContainer,
                compact && styles.emptyGalleryContainerCompact,
                { borderColor: colors.border, backgroundColor: colors.card, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <View style={[styles.emptyIconCircle, compact && styles.emptyIconCircleCompact, { backgroundColor: accentColor + '18' }]}>
                <Ionicons name="images-outline" size={compact ? 22 : 26} color={accentColor} />
              </View>
              <Text style={[styles.emptyGalleryTitle, compact && styles.emptyGalleryTitleCompact, { color: colors.foreground }]}>
                Browse Photos & Media
              </Text>
              <Text style={[styles.emptyGallerySubtext, compact && styles.emptyGallerySubtextCompact, { color: colors.mutedForeground }]}>
                Select up to 10 PNGs, JPEGs, or videos from your device
              </Text>
              <View style={[styles.emptyBrowseBtn, compact && styles.emptyBrowseBtnCompact, { backgroundColor: colors.background, borderColor: colors.border }]}>
                <Ionicons name="folder-open-outline" size={compact ? 13 : 14} color={accentColor} style={{ marginRight: compact ? 5 : 6 }} />
                <Text style={[styles.emptyBrowseBtnText, compact && styles.emptyBrowseBtnTextCompact, { color: colors.foreground }]}>Open Photo Library</Text>
              </View>
            </Pressable>
          )}
          </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  mediaModalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  mediaModalSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 14,
    flexShrink: 0,
  },
  handleWrap: {
    alignItems: 'center',
    marginBottom: 14,
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  mediaSheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  galleryBackButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryBrowserTitleWrap: {
    flex: 1,
    marginLeft: 4,
  },
  gallerySelectionCount: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    marginTop: 2,
  },
  galleryGridContent: {
    paddingBottom: 76,
  },
  galleryBrowserContent: {
    flex: 1,
    position: 'relative',
  },
  galleryBrowserList: {
    flex: 1,
  },
  galleryGridRow: {
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  galleryGridTile: {
    width: '24%',
    aspectRatio: 1,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  galleryGridImage: {
    ...StyleSheet.absoluteFill,
  },
  galleryLoadingMore: {
    marginVertical: 16,
  },
  mediaSheetEyebrow: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 1.5,
    marginBottom: 4,
  },
  mediaSheetTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 20,
  },
  mediaActionGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  mediaActionButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
  },
  galleryHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  gallerySectionLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10.5,
    letterSpacing: 1.3,
  },
  seeAllText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  quickGalleryContainer: {
    flex: 1,
    position: 'relative',
  },
  quickGalleryGrid: {
    flex: 1,
  },
  quickGalleryTile: {
    width: '24%',
    aspectRatio: 1.3,
    borderRadius: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  samplePhotoImg: {
    width: '100%',
    height: '100%',
  },
  videoBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(0,0,0,0.65)',
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectionCheckBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
  },
  selectionCheckNumber: {
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
  },
  quickPickConfirmBtn: {
    position: 'absolute',
    bottom: 22,
    right: 12,
    zIndex: 20,
    width: 50,
    height: 50,
    borderRadius: 25,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 8,
  },
  quickPickConfirmGlass: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  samplePhotoEmptyCard: {
    flex: 1,
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  samplePhotoEmptyText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13.5,
  },
  emptyGalleryContainer: {
    flex: 1,
    paddingVertical: 18,
    paddingHorizontal: 20,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyGalleryTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    textAlign: 'center',
  },
  emptyGallerySubtext: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 6,
  },
  emptyBrowseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  emptyBrowseBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  mediaModalSheetCompact: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  mediaSheetHeaderCompact: {
    marginBottom: 12,
  },
  galleryBackButtonCompact: {
    width: 30,
    height: 30,
  },
  gallerySelectionCountCompact: {
    fontSize: 11,
    marginTop: 1,
  },
  galleryGridContentCompact: {
    paddingBottom: 66,
  },
  galleryGridRowCompact: {
    marginBottom: 6,
  },
  galleryGridTileCompact: {
    borderRadius: 9,
  },
  mediaSheetEyebrowCompact: {
    fontSize: 10,
    marginBottom: 2,
  },
  mediaSheetTitleCompact: {
    fontSize: 17,
  },
  mediaActionGridCompact: {
    gap: 6,
    marginBottom: 10,
  },
  mediaActionButtonCompact: {
    height: 36,
  },
  galleryHeaderRowCompact: {
    marginBottom: 8,
  },
  gallerySectionLabelCompact: {
    fontSize: 10,
  },
  seeAllTextCompact: {
    fontSize: 11.5,
  },
  quickGalleryTileCompact: {
    borderRadius: 8,
  },
  videoBadgeCompact: {
    top: 4,
    right: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  selectionCheckBadgeCompact: {
    top: 4,
    left: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  selectionCheckNumberCompact: {
    fontSize: 10,
  },
  quickPickConfirmBtnCompact: {
    bottom: 18,
    right: 10,
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  samplePhotoEmptyCardCompact: {
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    gap: 10,
  },
  samplePhotoEmptyTextCompact: {
    fontSize: 12.5,
  },
  emptyGalleryContainerCompact: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 15,
    gap: 4,
  },
  emptyIconCircleCompact: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginBottom: 2,
  },
  emptyGalleryTitleCompact: {
    fontSize: 13,
  },
  emptyGallerySubtextCompact: {
    fontSize: 11.5,
    marginBottom: 4,
  },
  emptyBrowseBtnCompact: {
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 11,
  },
  emptyBrowseBtnTextCompact: {
    fontSize: 11.5,
  },
});
