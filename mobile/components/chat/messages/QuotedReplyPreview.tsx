import React from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Text } from '@/context/theme-context';
import { Message, normalizeServerMediaUrl } from '@/context/chat-context';
import { AppVideo as Video, ResizeMode } from '@/components/common/AppVideo';
import { styles } from '@/components/chat/chat-thread-styles';
import { useColors } from '@/hooks/useColors';
import { markImageLoaded } from '@/services/mediaPreload';
import { getReplyPreviewLabel, type MediaLoadingPolicy } from '@/components/chat/chat-helpers/messageUtils';

export interface QuotedReplyPreviewProps {
  replyTo: NonNullable<Message['replyTo']>;
  accentColor: string;
  onPress?: (replyTo: NonNullable<Message['replyTo']>) => void;
  autoDownloadMedia: boolean;
  mediaLoadingPolicy: MediaLoadingPolicy;
}

export function QuotedReplyPreview({
  replyTo,
  accentColor,
  onPress,
  autoDownloadMedia,
  mediaLoadingPolicy,
}: QuotedReplyPreviewProps) {
  const colors = useColors();
  const rawName = replyTo.senderName?.trim() || '';
  const displaySender = rawName || 'Contact';
  const labelText = getReplyPreviewLabel(replyTo);
  const isAudio = replyTo.mediaType === 'audio' || /\.(mp3|m4a|wav|aac|ogg)(\?.*)?$/i.test(replyTo.mediaUrl || '');
  const isVideo =
    !isAudio &&
    (replyTo.mediaType === 'video' ||
      (Boolean(replyTo.mediaUrl) && /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(replyTo.mediaUrl!)));
  const resolvedReplyUri = normalizeServerMediaUrl(replyTo.mediaUrl);
  const canLoadReplyPreview =
    autoDownloadMedia && (isVideo ? mediaLoadingPolicy.videos : mediaLoadingPolicy.photos);

  return (
    <Pressable
      onPress={() => {
        if (onPress) {
          onPress(replyTo);
        }
      }}
      style={({ pressed }) => [
        styles.quotedReplyBox,
        {
          backgroundColor:
            colors.scheme === 'dark'
              ? pressed
                ? 'rgba(255, 255, 255, 0.14)'
                : 'rgba(255, 255, 255, 0.09)'
              : pressed
                ? 'rgba(17, 32, 42, 0.14)'
                : 'rgba(17, 32, 42, 0.08)',
          borderWidth: 0,
          borderColor: 'transparent',
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={styles.quotedReplyContent}>
        <Text style={[styles.quotedReplySender, { color: accentColor }]} numberOfLines={1}>
          {displaySender}
        </Text>
        <Text style={[styles.quotedReplyText, { color: colors.mutedForeground }]} numberOfLines={1}>
          {labelText}
        </Text>
      </View>
      {Boolean(resolvedReplyUri && canLoadReplyPreview) && (
        <View style={styles.quotedReplyThumbWrap}>
          {isVideo ? (
            <View style={styles.quotedReplyThumb}>
              <Video
                source={{
                  uri: (resolvedReplyUri || '').includes('#t=')
                    ? resolvedReplyUri || ''
                    : `${resolvedReplyUri || ''}#t=0.001`,
                }}
                style={styles.quotedReplyVideoInner}
                videoStyle={{ objectFit: 'cover', width: '100%', height: '100%' } as any}
                resizeMode={ResizeMode.COVER}
                useNativeControls={false}
                isLooping={false}
                shouldPlay={false}
                positionMillis={100}
              />
              <View style={styles.quotedVideoBadge}>
                <Ionicons name="play" size={10} color="#FFFFFF" />
              </View>
            </View>
          ) : (
            <Image
              source={{ uri: resolvedReplyUri }}
              style={styles.quotedReplyThumb}
              contentFit="cover"
              cachePolicy="memory-disk"
              autoplay={mediaLoadingPolicy.autoplayGifs}
              onLoad={() => markImageLoaded(resolvedReplyUri)}
            />
          )}
        </View>
      )}
    </Pressable>
  );
}
