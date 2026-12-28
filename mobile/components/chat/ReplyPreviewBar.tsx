import { Text } from '@/context/theme-context';
import { AppVideo as Video, ResizeMode } from '@/components/common/AppVideo';
import { UserAvatar } from '@/components/common/UserAvatar';
import { useColors } from '@/hooks/useColors';
import { normalizeServerMediaUrl, type ReplyTarget } from '@/context/chat-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

export interface ReplyPreviewBarProps {
  replyingTo: ReplyTarget;
  avatarUrl?: string | null;
  avatarName: string;
  senderLabel: string;
  previewText: string;
  accentColor: string;
  onClose: () => void;
}

export function ReplyPreviewBar({
  replyingTo,
  avatarUrl,
  avatarName,
  senderLabel,
  previewText,
  accentColor,
  onClose,
}: ReplyPreviewBarProps) {
  const colors = useColors();
  const isDark = colors.scheme === 'dark';

  const resolvedMediaUri = replyingTo.mediaUrl
    ? normalizeServerMediaUrl(replyingTo.mediaUrl)
    : undefined;
  const isVideo =
    replyingTo.mediaType === 'video' ||
    (Boolean(replyingTo.mediaUrl) &&
      /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(replyingTo.mediaUrl!));

  const surfaceZero = isDark ? 'rgba(24, 28, 34, 0)' : 'rgba(255, 255, 255, 0)';
  const surfaceMid = isDark ? 'rgba(24, 28, 34, 0.52)' : 'rgba(255, 255, 255, 0.54)';
  const surfaceCenter = isDark ? 'rgba(24, 28, 34, 0.80)' : 'rgba(255, 255, 255, 0.82)';

  return (
    <View pointerEvents="box-none" style={styles.outerWrap}>
      <View style={styles.container}>
        <LinearGradient
          colors={[
            surfaceZero,
            surfaceMid,
            surfaceCenter,
            surfaceCenter,
            surfaceMid,
            surfaceZero,
          ]}
          locations={[0, 0.14, 0.26, 0.74, 0.86, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
      <UserAvatar
        name={avatarName}
        url={avatarUrl}
        size={30}
        showStatusDot={false}
      />

      <View style={styles.textCol}>
        <Text
          style={[styles.title, { color: accentColor }]}
          numberOfLines={1}
        >
          Replying to {senderLabel}
        </Text>
        <Text
          style={[styles.preview, { color: colors.mutedForeground }]}
          numberOfLines={1}
        >
          {previewText}
        </Text>
      </View>

      {Boolean(resolvedMediaUri) && (
        <View style={styles.thumbWrap}>
          {isVideo ? (
            <View style={styles.thumb}>
              <Video
                source={{
                  uri: (resolvedMediaUri || '').includes('#t=')
                    ? resolvedMediaUri || ''
                    : `${resolvedMediaUri || ''}#t=0.001`,
                }}
                style={styles.videoInner}
                videoStyle={{ objectFit: 'cover', width: '100%', height: '100%' } as any}
                resizeMode={ResizeMode.COVER}
                useNativeControls={false}
                isLooping={false}
                shouldPlay={false}
                positionMillis={100}
              />
              <View style={styles.playBadge}>
                <Ionicons name="play" size={9} color="#FFFFFF" />
              </View>
            </View>
          ) : (
            <Image
              source={{ uri: resolvedMediaUri || '' }}
              style={styles.thumb}
              contentFit="cover"
            />
          )}
        </View>
      )}

      <Pressable
        onPress={() => {
          Haptics.selectionAsync();
          onClose();
        }}
        hitSlop={10}
        accessibilityLabel="Cancel reply"
        style={({ pressed }) => [
          styles.closeBtn,
          { opacity: pressed ? 0.55 : 1 },
        ]}
      >
        <Ionicons name="close" size={16} color={colors.mutedForeground} />
      </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 10,
    alignItems: 'center',
    zIndex: 25,
  },
  container: {
    width: '76%',
    minWidth: 230,
    maxWidth: 296,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
    paddingHorizontal: 26,
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  title: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  preview: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
  },
  thumbWrap: {
    borderRadius: 8,
    overflow: 'hidden',
  },
  thumb: {
    width: 34,
    height: 34,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: 'rgba(0,0,0,0.08)',
  },
  videoInner: {
    width: '100%',
    height: '100%',
  },
  playBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
