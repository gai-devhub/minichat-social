import { Text, useThemePreference } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MiniChatAppIcon, resolveAppIconId } from '@/components/common/AppIcons';
import { useActiveOccasion } from '@/components/common/SeasonalDecor';
import { UserAvatar } from '@/components/common/UserAvatar';
import { type Conversation } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { profileStyles as styles } from './profileStyles';

interface ProfileCommunitiesSectionProps {
  communities: Conversation[];
}

export function ProfileCommunitiesSection({
  communities,
}: ProfileCommunitiesSectionProps) {
  const colors = useColors();
  const { systemPrefs } = useThemePreference();
  const activeOccasion = useActiveOccasion();

  return (
    <View style={styles.flatSectionNoBorder}>
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionEyebrow, { color: colors.primary, marginBottom: 0 }]}>
          GROUPS &amp; CHANNELS
        </Text>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            router.push('/(tabs)/channels' as any);
          }}
          hitSlop={8}
        >
          <Text style={[styles.sectionAction, { color: colors.primary }]}>Explore</Text>
        </Pressable>
      </View>

      {communities.length > 0 ? (
        <View style={styles.flatList}>
          {communities.map((item, idx) => {
            const isChannel = item.conversationType === 'channel';
            const isOfficialMiniChat = Boolean(
              isChannel &&
                (item.username?.replace(/^@/, '').toLowerCase() === 'minichat' ||
                  item.name?.trim().toLowerCase() === 'minichat updates'),
            );
            const memberCount = item.teamMembers?.length ?? 0;
            return (
              <Pressable
                key={item.id}
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push(`/chat/${item.id}` as any);
                }}
                style={({ pressed }) => [
                  styles.flatRow,
                  idx < communities.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.border,
                  },
                  { opacity: pressed ? 0.7 : 1 },
                ]}
              >
                {isOfficialMiniChat ? (
                  <MiniChatAppIcon
                    iconId={resolveAppIconId(systemPrefs.appIcon ?? 'auto', activeOccasion?.id ?? null)}
                    size={40}
                  />
                ) : isChannel && !item.avatarUrl ? (
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 10,
                      backgroundColor: colors.primary + '1C',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="megaphone" size={19} color={colors.primary} />
                  </View>
                ) : (
                  <UserAvatar
                    url={item.avatarUrl}
                    name={item.name}
                    size={40}
                    shape="squircle"
                    showStatusDot={false}
                  />
                )}
                <View style={{ flex: 1 }}>
                  <View style={styles.communityTitleRow}>
                    <Text style={[styles.flatRowTitle, { color: colors.foreground }]} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Ionicons
                      name={isChannel ? 'megaphone-outline' : 'people-outline'}
                      size={13}
                      color={colors.primary}
                    />
                  </View>
                  <Text style={[styles.flatRowSub, { color: colors.mutedForeground }]} numberOfLines={1}>
                    {isChannel ? 'Channel' : 'Group'}
                    {memberCount > 0
                      ? ` · ${memberCount} ${isChannel ? 'subscribers' : 'members'}`
                      : ''}
                    {item.username ? ` · ${item.username}` : ''}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            router.push('/(tabs)/channels' as any);
          }}
          style={styles.emptyFlatRow}
        >
          <Ionicons name="megaphone-outline" size={18} color={colors.mutedForeground} />
          <Text style={[styles.emptyFlatText, { color: colors.mutedForeground }]}>
            Join or create groups and channels
          </Text>
          <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
        </Pressable>
      )}
    </View>
  );
}
