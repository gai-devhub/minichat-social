import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Text, TextInput } from '@/context/theme-context';
import { UserAvatar } from '@/components/common/UserAvatar';
import { useChat } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import type { StatusStory } from './StoryViewerModal';

export interface FollowPersonItem {
  id: string;
  name: string;
  handle: string;
  avatarUrl?: string;
  bio?: string;
  online?: boolean;
  isFollowing: boolean;
  followsYou?: boolean;
  conversationId?: string;
}

export function FollowPeopleView({
  mode,
  stories,
  onOpenUserStories,
  bottomPadding = 80,
}: {
  mode: 'following' | 'followers';
  stories: StatusStory[];
  onOpenUserStories: (userStories: StatusStory[]) => void;
  bottomPadding?: number;
}) {
  const colors = useColors();
  const compact = colors.compactUi;
  const { conversations, createConversation } = useChat();
  const [search, setSearch] = useState('');
  const [followOverrides, setFollowOverrides] = useState<Record<string, boolean>>({});

  const basePeople = useMemo<FollowPersonItem[]>(() => {
    const realContacts: FollowPersonItem[] = conversations
      .filter(
        (c) =>
          c.conversationType !== 'group' &&
          c.conversationType !== 'channel' &&
          !c.isTeam &&
          !c.isBlocked &&
          Boolean(c.name) &&
          c.name.toLowerCase() !== 'saved messages',
      )
      .map((c) => ({
        id: String(c.userId || c.id),
        name: c.name,
        handle: c.username ? (c.username.startsWith('@') ? c.username : `@${c.username}`) : `@${c.name.toLowerCase().replace(/\s+/g, '')}`,
        avatarUrl: c.avatarUrl,
        bio: c.online ? 'Active now' : 'On MiniChat',
        online: Boolean(c.online),
        isFollowing: true,
        followsYou: true,
        conversationId: c.id,
      }));

    return realContacts;
  }, [conversations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return basePeople;
    return basePeople.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.handle.toLowerCase().includes(q) ||
        (p.bio || '').toLowerCase().includes(q),
    );
  }, [basePeople, search]);

  const toggleFollow = (person: FollowPersonItem) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setFollowOverrides((prev) => {
      const current = prev[person.id] ?? person.isFollowing;
      return { ...prev, [person.id]: !current };
    });
  };

  const openMessage = (person: FollowPersonItem) => {
    Haptics.selectionAsync();
    if (person.conversationId) {
      router.push(`/chat/${person.conversationId}` as any);
      return;
    }
    const created = createConversation(person.name, person.avatarUrl, person.handle);
    router.push(`/chat/${created.id}` as any);
  };

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottomPadding, paddingTop: 6 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Search Bar */}
      <View style={[styles.searchBox, compact && { height: 34, marginBottom: 10 }, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Ionicons name="search-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
        <TextInput
          style={[styles.searchInput, compact && { fontSize: 13 }, { color: colors.foreground }]}
          value={search}
          onChangeText={setSearch}
          placeholder={mode === 'following' ? 'Search people you follow...' : 'Search your followers...'}
          placeholderTextColor={colors.mutedForeground}
        />
        {Boolean(search) && (
          <Pressable onPress={() => setSearch('')} hitSlop={8}>
            <Ionicons name="close-circle" size={compact ? 14 : 16} color={colors.mutedForeground} />
          </Pressable>
        )}
      </View>

      {/* Section Count Header */}
      <Text style={[styles.countLabel, compact && { fontSize: 10, marginBottom: 4 }, { color: colors.primary }]}>
        {mode === 'following'
          ? `FOLLOWING · ${filtered.length}`
          : `FOLLOWERS · ${filtered.length}`}
      </Text>

      {/* People List */}
      <View>
        {filtered.map((person, idx) => {
          const isFollowingNow = followOverrides[person.id] ?? person.isFollowing;
          const personStories = stories.filter(
            (s) => s.userId === person.id || s.userName.toLowerCase() === person.name.toLowerCase(),
          );
          const hasStory = personStories.length > 0;

          return (
            <View
              key={person.id}
              style={[
                styles.personRow,
                compact && { paddingVertical: 8, gap: 9 },
                idx < filtered.length - 1 && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.border,
                },
              ]}
            >
              <Pressable
                onPress={() => {
                  if (hasStory) {
                    Haptics.selectionAsync();
                    onOpenUserStories(personStories);
                  } else {
                    openMessage(person);
                  }
                }}
              >
                {hasStory ? (
                  <LinearGradient
                    colors={[colors.primary, '#F59E0B', '#EC4899']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.miniStoryRing, compact && { width: 46, height: 46, borderRadius: 12 }]}
                  >
                    <View style={[styles.miniRingGap, compact && { width: 42, height: 42, borderRadius: 10 }, { backgroundColor: colors.background }]}>
                      <UserAvatar url={person.avatarUrl} name={person.name} size={compact ? 38 : 46} shape="squircle" showStatusDot={false} />
                    </View>
                  </LinearGradient>
                ) : (
                  <UserAvatar
                    url={person.avatarUrl}
                    name={person.name}
                    size={compact ? 42 : 50}
                    shape="squircle"
                    isOnline={person.online}
                    showStatusDot={Boolean(person.online)}
                  />
                )}
              </Pressable>

              <Pressable onPress={() => openMessage(person)} style={styles.personMeta}>
                <Text style={[styles.personName, compact && { fontSize: 13.5 }, { color: colors.foreground }]} numberOfLines={1}>
                  {person.name}
                </Text>
                <Text style={[styles.personHandle, compact && { fontSize: 11.5 }, { color: colors.primary }]} numberOfLines={1}>
                  {person.handle}
                </Text>
                {Boolean(person.bio) && (
                  <Text style={[styles.personBio, compact && { fontSize: 11 }, { color: colors.mutedForeground }]} numberOfLines={1}>
                    {person.bio}
                  </Text>
                )}
              </Pressable>

              <View style={[styles.rowActions, compact && { gap: 10 }]}>
                <Pressable
                  onPress={() => toggleFollow(person)}
                  hitSlop={8}
                  style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1, paddingVertical: 4 })}
                >
                  <Text
                    style={[
                      styles.followActionText,
                      compact && { fontSize: 12.5 },
                      { color: isFollowingNow ? colors.mutedForeground : colors.primary },
                    ]}
                  >
                    {isFollowingNow ? 'Following' : mode === 'followers' ? 'Follow Back' : 'Follow'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => openMessage(person)}
                  hitSlop={8}
                  style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1, padding: 4 })}
                  accessibilityLabel={`Message ${person.name}`}
                >
                  <Ionicons name="chatbubble-outline" size={compact ? 16 : 18} color={colors.primary} />
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    height: 40,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  countLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  personRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  miniStoryRing: {
    width: 54,
    height: 54,
    borderRadius: 14,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniRingGap: {
    width: 50,
    height: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  personMeta: {
    flex: 1,
    gap: 1,
  },
  personName: {
    fontSize: 15,
    fontWeight: '700',
  },
  personHandle: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  personBio: {
    fontSize: 12,
    marginTop: 1,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  followActionText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});
