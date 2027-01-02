import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { Image, ImageStyle } from 'expo-image';
import React, { useEffect, useState } from 'react';
import {
  Pressable, StyleProp, StyleSheet, TextStyle, View, ViewStyle } from 'react-native';
import { Conversation, normalizeServerMediaUrl } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { isImagePreloaded, markImageLoaded } from '@/services/mediaPreload';

export type AvatarShape = 'squircle' | 'square';
export type AvatarTone = 'coral' | 'mint' | 'gold' | 'blue' | 'purple' | 'primary' | 'muted';

export interface UserAvatarProps {
  url?: string | null;
  name?: string;
  initials?: string;
  conversation?: Conversation;
  size?: number;
  shape?: AvatarShape;
  borderRadius?: number;
  tone?: AvatarTone;
  isOnline?: boolean;
  showStatusDot?: boolean;
  isBlocked?: boolean;
  borderWidth?: number;
  borderColor?: string;
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
  textStyle?: StyleProp<TextStyle>;
  badge?: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
}

export function UserAvatar({
  url,
  name,
  initials: explicitInitials,
  conversation,
  size = 40,
  shape = 'squircle',
  borderRadius: customRadius,
  tone,
  isOnline,
  showStatusDot = true,
  isBlocked,
  borderWidth = 0,
  borderColor,
  style,
  imageStyle,
  textStyle,
  badge,
  onPress,
  accessibilityLabel,
}: UserAvatarProps) {
  const colors = useColors();
  const [imageError, setImageError] = useState(false);

  // Extract properties from conversation if provided
  const targetUrl = normalizeServerMediaUrl(url !== undefined ? url : conversation?.avatarUrl);
  const targetName = name || conversation?.name || '';
  const onlineStatus = isOnline !== undefined ? isOnline : conversation?.online;
  const blockedStatus = isBlocked !== undefined ? isBlocked : conversation?.isBlocked;
  const targetTone = tone || conversation?.avatarTone || 'primary';

  useEffect(() => {
    setImageError(false);
  }, [targetUrl]);

  // Compute initials
  let initials = explicitInitials || conversation?.initials;
  if (!initials && targetName) {
    const parts = targetName.trim().split(/\s+/);
    if (parts.length >= 2) {
      initials = `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
    } else if (parts.length === 1 && parts[0].length > 0) {
      initials = parts[0].slice(0, 2).toUpperCase();
    }
  }
  if (!initials) {
    initials = 'U';
  }

  // Determine radius based on shape (Strictly squircle, never circle - border radius set to 10)
  let computedRadius: number;
  if (customRadius !== undefined) {
    computedRadius = customRadius;
  } else if (shape === 'square') {
    computedRadius = 0;
  } else {
    // Default avatar border radius: 10
    computedRadius = 10;
  }

  // Determine background fallback color based on tone
  let fallbackBg: string;
  switch (targetTone) {
    case 'mint':
      fallbackBg = colors.accent || '#2DD4BF';
      break;
    case 'gold':
      fallbackBg = colors.secondary || '#F59E0B';
      break;
    case 'coral':
      fallbackBg = colors.primary || '#FF6B55';
      break;
    case 'blue':
      fallbackBg = '#38BDF8';
      break;
    case 'purple':
      fallbackBg = '#A855F7';
      break;
    case 'muted':
      fallbackBg = colors.muted;
      break;
    default:
      fallbackBg = colors.primary || '#FF6B55';
  }

  const hasValidImage = Boolean(targetUrl && targetUrl.trim()) && !imageError;

  // ── Team stacked avatar (when conversation is a team without a custom group photo) ──
  if (conversation?.isTeam && !hasValidImage) {
    const members = conversation.teamMembers ?? [];
    const avatarMembers = members.filter((m) => Boolean(m.avatarUrl)).slice(0, 3);
    const miniSize = Math.round(size * 0.58);
    const offset = Math.round(size * 0.34);
    const miniBorderW = Math.max(1.5, Math.round(size * 0.04));

    if (avatarMembers.length === 1) {
      const content = (
        <View style={[{ width: size, height: size, position: 'relative' }, style]}>
          <Image
            source={{ uri: avatarMembers[0].avatarUrl! }}
            style={{ width: size, height: size, borderRadius: computedRadius }}
            contentFit="cover"
            cachePolicy="memory-disk"
            onLoad={() => markImageLoaded(avatarMembers[0].avatarUrl)}
          />
          {badge}
        </View>
      );

      if (onPress) {
        return (
          <Pressable onPress={onPress} accessibilityLabel={accessibilityLabel || targetName}>
            {content}
          </Pressable>
        );
      }
      return content;
    }

    if (avatarMembers.length >= 2) {
      const positions =
        avatarMembers.length === 2
          ? [
              { top: Math.round(size * 0.1), left: 0 },
              { top: Math.round(size * 0.1), left: offset },
            ]
          : [
              { top: 0, left: 0 },
              { top: 0, left: offset },
              { top: offset - 2, left: Math.round(offset / 2) },
            ];

      const content = (
        <View style={[{ width: size, height: size, position: 'relative' }, style]}>
          {avatarMembers.map((m, idx) => (
            <Image
              key={m.id || idx}
              source={{ uri: m.avatarUrl }}
              style={{
                position: 'absolute',
                width: miniSize,
                height: miniSize,
                borderRadius: 8,
                borderWidth: miniBorderW,
                borderColor: colors.background,
                top: positions[idx]?.top ?? 0,
                left: positions[idx]?.left ?? 0,
              }}
              contentFit="cover"
              cachePolicy="memory-disk"
              onLoad={() => markImageLoaded(m.avatarUrl)}
            />
          ))}
          {badge}
        </View>
      );

      if (onPress) {
        return (
          <Pressable onPress={onPress} accessibilityLabel={accessibilityLabel || targetName}>
            {content}
          </Pressable>
        );
      }
      return content;
    }
  }

  const avatarContent = (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: computedRadius,
          borderWidth: borderWidth,
          borderColor: borderColor || 'transparent',
        },
        style,
      ]}
    >
      {hasValidImage ? (
        <Image
          source={{ uri: targetUrl! }}
          style={[
            styles.image,
            {
              width: size - borderWidth * 2,
              height: size - borderWidth * 2,
              borderRadius: Math.max(0, computedRadius - borderWidth),
              backgroundColor: colors.muted,
            },
            imageStyle,
          ]}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={isImagePreloaded(targetUrl) ? 0 : 120}
          onLoad={() => markImageLoaded(targetUrl)}
          onError={() => setImageError(true)}
        />
      ) : (
        <View
          style={[
            styles.fallbackWrap,
            {
              width: size - borderWidth * 2,
              height: size - borderWidth * 2,
              borderRadius: Math.max(0, computedRadius - borderWidth),
              backgroundColor: fallbackBg,
            },
          ]}
        >
          <Text
            style={[
              styles.initialsText,
              {
                fontSize: Math.round(size * 0.38),
                color: targetTone === 'coral' || targetTone === 'primary' ? colors.primaryForeground : colors.foreground,
              },
              textStyle,
            ]}
          >
            {initials}
          </Text>
        </View>
      )}

      {/* Online / Availability Status Dot Indicator */}
      {showStatusDot && !blockedStatus && (() => {
        const avail = (conversation?.availabilityStatus || '').trim().toLowerCase();
        const convUser = (conversation?.username || '').replace(/^@/, '').trim().toLowerCase();
        const convName = (conversation?.name || name || '').trim().toLowerCase();
        if (
          avail === 'appear offline' ||
          avail === 'official' ||
          convUser === 'minichat' ||
          (convName === 'minichat' && conversation?.teamPolicies?.membersCanMessage === false)
        ) {
          return null;
        }
        const dotBg = !onlineStatus
          ? colors.mutedForeground
          : avail === 'do not disturb'
            ? '#EF4444'
            : avail === 'away'
              ? '#F59E0B'
              : avail === 'busy'
                ? '#F97316'
                : '#22C55E';
        return (
          <View
            style={[
              styles.statusDot,
              {
                width: Math.max(8, Math.round(size * 0.24)),
                height: Math.max(8, Math.round(size * 0.24)),
                borderRadius: Math.max(4, Math.round(size * 0.12)),
                backgroundColor: dotBg,
                borderColor: colors.background,
                borderWidth: Math.max(1.5, Math.round(size * 0.04)),
                bottom: 0,
                right: 0,
              },
            ]}
          />
        );
      })()}

      {/* Blocked Ban Badge */}
      {blockedStatus && (
        <View
          style={[
            styles.blockedDot,
            {
              width: Math.max(12, Math.round(size * 0.3)),
              height: Math.max(12, Math.round(size * 0.3)),
              borderRadius: Math.max(6, Math.round(size * 0.15)),
              borderColor: colors.background,
              borderWidth: Math.max(1.5, Math.round(size * 0.04)),
              bottom: -1,
              right: -1,
            },
          ]}
        >
          <Ionicons name="ban" size={Math.max(7, Math.round(size * 0.18))} color="#FFFFFF" />
        </View>
      )}

      {/* Custom badge overlay (e.g. camera, icon, count) */}
      {badge}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityLabel={accessibilityLabel || targetName}
        style={({ pressed }) => pressed && { opacity: 0.8 }}
      >
        {avatarContent}
      </Pressable>
    );
  }

  return avatarContent;
}

// Named alias for backward compatibility across modules
export const Avatar = UserAvatar;
export default UserAvatar;

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'visible',
  },
  image: {
    overflow: 'hidden',
  },
  fallbackWrap: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  initialsText: {
    fontFamily: 'Inter_700Bold',
    letterSpacing: -0.3,
  },
  statusDot: {
    position: 'absolute',
    backgroundColor: '#2DD4BF',
  },
  blockedDot: {
    position: 'absolute',
    backgroundColor: '#EF4444',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
