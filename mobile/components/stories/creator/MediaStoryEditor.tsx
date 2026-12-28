import { Text } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { createStoryStyles as styles } from './createStoryStyles';
import { DeviceStatusMedia, MediaItem } from './storyCreatorConstants';

export interface MediaStoryEditorProps {
  selectedMediaItems: MediaItem[];
  activeMediaIndex: number;
  recentDeviceMedia: DeviceStatusMedia[];
  isLoadingDeviceMedia: boolean;
  onOpenPreview: () => void;
  onPickFromGallery: () => void;
  onToggleDeviceMedia: (media: DeviceStatusMedia) => void;
}

export function MediaStoryEditor({
  selectedMediaItems,
  activeMediaIndex,
  recentDeviceMedia,
  isLoadingDeviceMedia,
  onOpenPreview,
  onPickFromGallery,
  onToggleDeviceMedia,
}: MediaStoryEditorProps) {
  const colors = useColors();

  return (
    <>
      {selectedMediaItems.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Preview ${selectedMediaItems.length} selected media items`}
          onPress={onOpenPreview}
          style={[styles.selectedMediaSummary, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <Image
            source={{ uri: selectedMediaItems[activeMediaIndex]?.uri }}
            style={styles.selectedMediaSummaryImage}
            contentFit="cover"
          />
          <View style={styles.selectedMediaSummaryTextWrap}>
            <Text style={[styles.emptyMediaTitle, { color: colors.foreground }]}>
              {selectedMediaItems.length} {selectedMediaItems.length === 1 ? 'item' : 'items'} selected
            </Text>
            <Text style={[styles.emptyMediaSubtitle, { color: colors.mutedForeground, textAlign: 'left' }]}>
              Preview and edit captions
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.mutedForeground} />
        </Pressable>
      )}

      <View style={styles.deviceQuickPicksWrap}>
        <View style={styles.deviceQuickPicksHeader}>
          <Text style={[styles.smallSectionLabel, { color: colors.mutedForeground, fontSize: 12, letterSpacing: 0.4 }]}>
            Recent photos & videos
          </Text>
          <Pressable onPress={onPickFromGallery} hitSlop={8}>
            <Text style={[styles.deviceGalleryBrowseText, { color: colors.primary }]}>Browse All</Text>
          </Pressable>
        </View>
        {isLoadingDeviceMedia ? (
          <View style={styles.deviceMediaMessage}>
            <Text style={[styles.emptyMediaSubtitle, { color: colors.mutedForeground }]}>
              Loading photos and videos...
            </Text>
          </View>
        ) : recentDeviceMedia.length > 0 ? (
          <View style={styles.deviceQuickPicksGrid}>
            {recentDeviceMedia.map((media) => {
              const selectedIndex = selectedMediaItems.findIndex((item) => item.uri === media.uri);
              return (
                <Pressable
                  key={media.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${selectedIndex >= 0 ? 'Remove' : 'Add'} device ${media.type}`}
                  onPress={() => onToggleDeviceMedia(media)}
                  style={[
                    styles.deviceMediaTile,
                    {
                      borderColor: selectedIndex >= 0 ? colors.primary : colors.border,
                      borderWidth: selectedIndex >= 0 ? 2 : StyleSheet.hairlineWidth,
                    },
                  ]}
                >
                  <Image source={{ uri: media.uri }} style={styles.deviceMediaImage} contentFit="cover" />
                  {media.type === 'video' && (
                    <View style={styles.deviceVideoBadge}>
                      <Ionicons name="play" size={12} color="#FFFFFF" />
                    </View>
                  )}
                  {selectedIndex >= 0 && (
                    <View style={[styles.deviceMediaSelectionBadge, { backgroundColor: colors.primary }]}>
                      <Text style={styles.deviceMediaSelectionText}>{selectedIndex + 1}</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View style={styles.deviceMediaMessage}>
            <Text style={[styles.emptyMediaSubtitle, { color: colors.mutedForeground }]}>
              No recent device media. Browse All to choose photos or videos.
            </Text>
          </View>
        )}
      </View>
    </>
  );
}

