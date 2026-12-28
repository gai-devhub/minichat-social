import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AvailabilityPopover } from '@/components/AvailabilityPopover';
import { UserAvatar } from '@/components/common/UserAvatar';
import { normalizeServerMediaUrl } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { type ProfileState } from './profileConstants';
import { profileStyles as styles } from './profileStyles';

interface ProfileCoverHeaderProps {
  profile: ProfileState;
  topInset: number;
  uploadingCover: boolean;
  uploadingAvatar: boolean;
  onPickCover: () => void;
  onPickAvatar: () => void;
  onShareProfile: () => void;
  onOpenEdit: () => void;
  onOpenMenu: () => void;
  onSelectAvailability: (val: string) => void;
}

export function ProfileCoverHeader({
  profile,
  topInset,
  uploadingCover,
  uploadingAvatar,
  onPickCover,
  onPickAvatar,
  onShareProfile,
  onOpenEdit,
  onOpenMenu,
  onSelectAvailability,
}: ProfileCoverHeaderProps) {
  const colors = useColors();
  const isDark = colors.scheme === 'dark';
  const coverHeight = topInset + 156;

  return (
    <>
      {/* 1. Full-bleed Cover / Background Image */}
      <View style={[styles.coverContainer, { height: coverHeight }]}>
        {profile.coverUrl ? (
          <Image
            source={{ uri: normalizeServerMediaUrl(profile.coverUrl) || profile.coverUrl }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={0}
          />
        ) : (
          <LinearGradient
            colors={
              isDark
                ? ['#1E293B', '#334155', '#0F172A']
                : ['#1F2937', '#374151', '#111827']
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        )}

        <LinearGradient
          colors={['rgba(0,0,0,0.36)', 'rgba(0,0,0,0.05)', 'rgba(0,0,0,0.52)']}
          locations={[0, 0.45, 1]}
          style={StyleSheet.absoluteFill}
        />

        {/* Floating Top Controls */}
        <View style={[styles.floatingTopBar, { paddingTop: topInset }]}>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              router.back();
            }}
            style={({ pressed }) => [styles.glassCircleBtn, { opacity: pressed ? 0.7 : 1 }]}
            hitSlop={8}
          >
            <Ionicons name="chevron-back" size={22} color={colors.primary} />
          </Pressable>

          <View style={styles.floatingRightGroup}>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/account/qr-code' as any);
              }}
              style={({ pressed }) => [styles.glassCircleBtn, { opacity: pressed ? 0.7 : 1 }]}
              hitSlop={6}
            >
              <Ionicons name="qr-code-outline" size={18} color={colors.primary} />
            </Pressable>

            <Pressable
              onPress={onShareProfile}
              style={({ pressed }) => [styles.glassCircleBtn, { opacity: pressed ? 0.7 : 1 }]}
              hitSlop={6}
            >
              <Ionicons name="share-outline" size={18} color={colors.primary} />
            </Pressable>

            <Pressable
              onPress={onOpenEdit}
              style={({ pressed }) => [styles.glassCircleBtn, { opacity: pressed ? 0.7 : 1 }]}
              hitSlop={6}
              accessibilityLabel="Edit profile"
            >
              <Ionicons name="pencil" size={18} color={colors.primary} />
            </Pressable>

            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                onOpenMenu();
              }}
              style={({ pressed }) => [styles.glassCircleBtn, { opacity: pressed ? 0.7 : 1 }]}
              hitSlop={6}
            >
              <Ionicons name="ellipsis-horizontal" size={18} color={colors.primary} />
            </Pressable>
          </View>
        </View>

        {/* Cover Upload Pill */}
        <Pressable
          onPress={onPickCover}
          disabled={uploadingCover}
          style={({ pressed }) => [
            styles.changeCoverBtn,
            { opacity: pressed ? 0.75 : 1 },
          ]}
        >
          {uploadingCover ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="camera-outline" size={13} color="#FFFFFF" />
              <Text style={styles.changeCoverText}>
                {profile.coverUrl ? 'Edit cover' : 'Add cover'}
              </Text>
            </>
          )}
        </Pressable>
      </View>

      {/* 2. Squircle Profile Picture & Identity (No Cards) */}
      <View style={styles.contentPad}>
        <View style={styles.avatarRow}>
          <Pressable
            onPress={onPickAvatar}
            disabled={uploadingAvatar}
            style={styles.squircleAvatarRing}
          >
            <View
              style={[
                styles.squircleAvatarFrame,
                { borderColor: colors.background, backgroundColor: colors.card },
              ]}
            >
              <UserAvatar
                url={profile.avatarUrl}
                name={profile.name || 'User'}
                size={84}
                shape="squircle"
                borderRadius={18}
                showStatusDot={false}
              />
            </View>
            <View style={[styles.avatarCameraBadge, { backgroundColor: colors.primary, borderColor: colors.background }]}>
              {uploadingAvatar ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="camera" size={13} color="#FFFFFF" />
              )}
            </View>
          </Pressable>

          <View style={styles.availabilityUnderCover}>
            <AvailabilityPopover
              value={profile.availabilityStatus}
              onChange={onSelectAvailability}
              align="right"
            />
          </View>
        </View>

        <View style={styles.nameBlock}>
          <Text style={[styles.displayName, { color: colors.foreground }]}>
            {profile.name || 'Your Name'}
          </Text>
          <View style={styles.metaInlineRow}>
            <Text style={[styles.handleText, { color: colors.primary }]} numberOfLines={1}>
              {profile.handle || '@username'}
            </Text>
            {Boolean(profile.location) && (
              <>
                <Text style={[styles.dotSep, { color: colors.mutedForeground }]}>·</Text>
                <View style={styles.metaLocationWrap}>
                  <Ionicons name="location-outline" size={13} color={colors.mutedForeground} />
                  <Text
                    style={[styles.metaInlineText, { color: colors.mutedForeground }]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {profile.location}
                  </Text>
                </View>
              </>
            )}
          </View>
        </View>
      </View>
    </>
  );
}
