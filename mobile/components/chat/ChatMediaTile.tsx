import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { BlurView } from 'expo-blur';
import { AppVideo as Video, ResizeMode } from '@/components/common/AppVideo';
import { Text } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import {
  downloadChatMediaItem,
  hydrateDownloadedMediaRegistry,
  isMediaDownloadedSync,
  markMediaDownloaded,
  subscribeDownloadedMedia,
} from '@/services/downloadServices';
import { getCachedVideoUri, isImagePreloaded, markImageLoaded } from '@/services/mediaPreload';
import { saveMediaToPhotosIfEnabled } from '@/services/saveMediaToPhotos';

export interface MediaTimestampOverlay {
  text: string;
  mine?: boolean;
  status?: 'sent' | 'read' | 'blocked';
}

interface ChatMediaTileProps {
  uri?: string;
  isVideo: boolean;
  autoDownload: boolean;
  autoplayGifs: boolean;
  width: number | `${number}%`;
  height: number | `${number}%`;
  compact?: boolean;
  moreCount?: number;
  timestampOverlay?: MediaTimestampOverlay;
  style?: any;
  onOpen: () => void;
}

export function ChatMediaTile({
  uri,
  isVideo,
  autoDownload,
  autoplayGifs,
  width,
  height,
  compact = false,
  moreCount,
  timestampOverlay,
  style,
  onOpen,
}: ChatMediaTileProps) {
  const colors = useColors();
  const [downloadedVersion, setDownloadedVersion] = useState(0);
  const [localDownloaded, setLocalDownloaded] = useState(() => isMediaDownloadedSync(uri));
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    void hydrateDownloadedMediaRegistry();
    return subscribeDownloadedMedia(() => {
      setLocalDownloaded(isMediaDownloadedSync(uri));
      setDownloadedVersion((v) => v + 1);
    });
  }, [uri]);

  useEffect(() => {
    setLocalDownloaded(isMediaDownloadedSync(uri));
  }, [uri]);

  // Persist auto-downloaded media so disabling auto-download later only affects new files.
  useEffect(() => {
    if (uri && autoDownload && !isMediaDownloadedSync(uri)) {
      setLocalDownloaded(true);
      void markMediaDownloaded(uri);
    }
  }, [uri, autoDownload]);

  // downloadedVersion forces re-evaluation when registry updates
  void downloadedVersion;
  const manuallyDownloaded = localDownloaded || isMediaDownloadedSync(uri);
  const isDownloaded = Boolean(uri && (autoDownload || manuallyDownloaded));
  const resolvedVideoUri = isVideo && uri
    ? (getCachedVideoUri(uri) || (uri.includes('#t=') ? uri : `${uri}#t=0.001`))
    : undefined;

  const handlePress = () => {
    if (!uri) return;
    if (isDownloaded) {
      onOpen();
      return;
    }
    if (downloading) return;
    setDownloading(true);
    void downloadChatMediaItem(uri, isVideo)
      .then(() => {
        setLocalDownloaded(true);
        void saveMediaToPhotosIfEnabled(uri, isVideo);
      })
      .catch((error) => {
        console.warn('Could not download chat media:', error);
        Alert.alert('Download failed', 'Please check your connection and try again.');
      })
      .finally(() => {
        setDownloading(false);
      });
  };

  const buttonSize = compact ? 38 : 48;
  const iconSize = compact ? 18 : 22;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        !uri
          ? 'Unavailable media'
          : isDownloaded
            ? (isVideo ? 'Play video' : 'View image')
            : (isVideo ? 'Download video' : 'Download image')
      }
      onPress={handlePress}
      style={[
        tileStyles.container,
        {
          width,
          height,
          backgroundColor: colors.card,
        },
        style,
      ]}
    >
      {!uri ? (
        <View style={tileStyles.unavailableWrap}>
          <Ionicons
            name={isVideo ? 'videocam-outline' : 'image-outline'}
            size={compact ? 22 : 30}
            color={colors.mutedForeground}
          />
        </View>
      ) : isDownloaded ? (
        isVideo ? (
          <View style={tileStyles.fill} pointerEvents="none">
            <Video
              source={{ uri: resolvedVideoUri! }}
              style={tileStyles.fill}
              videoStyle={{ objectFit: 'cover', width: '100%', height: '100%' } as any}
              resizeMode={ResizeMode.COVER}
              useNativeControls={false}
              isLooping={false}
              shouldPlay={false}
              positionMillis={100}
              onReadyForDisplay={() => void saveMediaToPhotosIfEnabled(uri, true)}
            />
            <View style={tileStyles.centerOverlay}>
              <View
                style={[
                  tileStyles.actionCircle,
                  {
                    width: buttonSize,
                    height: buttonSize,
                    borderRadius: buttonSize / 2,
                  },
                ]}
              >
                <Ionicons
                  name="play"
                  size={compact ? 16 : 20}
                  color="#FFFFFF"
                  style={{ marginLeft: 2 }}
                />
              </View>
            </View>
          </View>
        ) : (
          <Image
            source={{ uri }}
            style={tileStyles.fill}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={isImagePreloaded(uri) ? 0 : 140}
            autoplay={autoplayGifs}
            onLoad={() => {
              markImageLoaded(uri);
              void saveMediaToPhotosIfEnabled(uri, false);
            }}
          />
        )
      ) : (
        <View style={tileStyles.fill} pointerEvents="none">
          {isVideo ? (
            <>
              <View style={[tileStyles.fill, tileStyles.videoBlurBase]} />
              <Video
                source={{ uri: resolvedVideoUri! }}
                style={tileStyles.fill}
                videoStyle={{ objectFit: 'cover', width: '100%', height: '100%' } as any}
                resizeMode={ResizeMode.COVER}
                useNativeControls={false}
                isLooping={false}
                shouldPlay={false}
                positionMillis={100}
              />
              <BlurView intensity={80} tint="dark" style={StyleSheet.absoluteFill} />
            </>
          ) : (
            <>
              <Image
                source={{ uri }}
                style={[tileStyles.fill, { transform: [{ scale: 1.14 }] }]}
                contentFit="cover"
                blurRadius={70}
                cachePolicy="memory-disk"
              />
              <BlurView intensity={55} tint="default" style={StyleSheet.absoluteFill} />
            </>
          )}
          <View style={tileStyles.undownloadedScrim} />
          {isVideo && (
            <View style={tileStyles.videoBadge}>
              <Ionicons name="videocam" size={compact ? 11 : 13} color="#FFFFFF" />
            </View>
          )}
          <View style={tileStyles.centerOverlay}>
            <View
              style={[
                tileStyles.actionCircle,
                {
                  width: buttonSize,
                  height: buttonSize,
                  borderRadius: buttonSize / 2,
                },
              ]}
            >
              {downloading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="arrow-down" size={iconSize} color="#FFFFFF" />
              )}
            </View>
          </View>
        </View>
      )}

      {Boolean(moreCount && moreCount > 0) && (
        <View style={tileStyles.moreOverlay} pointerEvents="none">
          <Text style={[tileStyles.moreText, { fontFamily: colors.systemFontFamilyBold }]}>
            +{moreCount}
          </Text>
        </View>
      )}

      {timestampOverlay && (
        <View style={tileStyles.timestampPill} pointerEvents="none">
          <Text style={tileStyles.timestampText}>{timestampOverlay.text}</Text>
          {timestampOverlay.mine && (
            <Ionicons
              name={
                timestampOverlay.status === 'blocked'
                  ? 'ban'
                  : timestampOverlay.status === 'read'
                    ? 'checkmark-done'
                    : 'checkmark'
              }
              size={12}
              color="rgba(255, 255, 255, 0.92)"
            />
          )}
        </View>
      )}
    </Pressable>
  );
}

/**
 * Compute balanced mosaic row sizes for a bulk media album (2..9 visible tiles).
 * Matches Telegram/WhatsApp-style layouts: e.g. 8 items -> [2, 3, 3].
 */
export function getMediaMosaicRows(totalCount: number): number[] {
  const visible = Math.min(totalCount, 9);
  switch (visible) {
    case 2:
      return [2];
    case 3:
      return [1, 2];
    case 4:
      return [2, 2];
    case 5:
      return [2, 3];
    case 6:
      return [3, 3];
    case 7:
      return [2, 2, 3];
    case 8:
      return [2, 3, 3];
    default:
      return [3, 3, 3];
  }
}

const tileStyles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    position: 'relative',
  },
  fill: {
    width: '100%',
    height: '100%',
  },
  unavailableWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoBlurBase: {
    position: 'absolute',
    backgroundColor: '#1E2229',
  },
  undownloadedScrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.16)',
  },
  centerOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionCircle: {
    backgroundColor: 'rgba(28, 30, 34, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoBadge: {
    position: 'absolute',
    top: 7,
    left: 7,
    backgroundColor: 'rgba(0, 0, 0, 0.52)',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'center',
  },
  moreOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  moreText: {
    color: '#FFFFFF',
    fontSize: 22,
  },
  timestampPill: {
    position: 'absolute',
    right: 7,
    bottom: 7,
    backgroundColor: 'rgba(0, 0, 0, 0.54)',
    borderRadius: 11,
    paddingHorizontal: 7,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  timestampText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontFamily: 'Inter_500Medium',
    lineHeight: 13,
  },
});
