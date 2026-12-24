import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CurvedCardBackground } from '@/components/CurvedCardBackground';
import { CreateStatusModal, StatusStory, StoryViewerModal } from '@/components/status';
import { MinimizedCallPill } from '@/components/call';
import { useAuth } from '@/context/auth-context';
import { useChat } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import { preloadStoryMedia } from '@/services/mediaPreload';
import { UserAvatar } from '@/components/UserAvatar';

export default function StatusScreen() {
  const colors = useColors();
  const { user } = useAuth();
  const { registerStatusListener, conversations } = useChat();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 58);
  const bottomInset = Math.max(insets.bottom, 34);

  const getInitials = (name?: string) => {
    if (!name) return 'U';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const currentUserAvatar =
    user?.avatarUrl ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.fullName || 'User')}&background=FF6B55&color=fff&size=200`;

  const isCurrentUserId = useCallback(
    (userId: string) =>
      userId === 'you' ||
      Boolean(user?.id && userId.toLowerCase() === String(user.id).toLowerCase()),
    [user?.id],
  );

  const [statuses, setStatuses] = useState<StatusStory[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [viewerVisible, setViewerVisible] = useState(false);
  const [activeStoryIndex, setActiveStoryIndex] = useState(0);

  // New Status Creation Modal Visibility
  const [newStatusModalVisible, setNewStatusModalVisible] = useState(false);

  const [activeUserStories, setActiveUserStories] = useState<StatusStory[]>([]);

  // Fetch status stories directly from PostgreSQL database (no dummy data)
  const fetchStatusStories = useCallback(async (queryText?: string) => {
    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const qParam = queryText ? `?q=${encodeURIComponent(queryText.trim())}` : '';
      const res = await fetch(`${getApiBaseUrl()}/status${qParam}`, { headers });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          const mapped: StatusStory[] = data.map((item: any) => ({
            id: item.id,
            userId: !item.user_id || isCurrentUserId(String(item.user_id)) ? 'you' : String(item.user_id),
            userName: item.user_name || 'You',
            userAvatar: item.user_avatar || currentUserAvatar,
            timeAgo: item.time_ago || 'Just now',
            timestamp: item.timestamp || 'Today, Just now',
            text: item.text,
            imageUrl: item.image_url,
            videoUrl: item.video_url,
            audioUrl: item.audio_url,
            audioTitle: item.audio_title,
            audioDuration: item.audio_duration,
            mediaType: item.media_type || 'text',
            bgColor: item.bg_color || '#1E293B',
            fontFamily: item.font_family || 'Inter_600SemiBold',
            viewed: Boolean(item.viewed),
            likesCount: item.likes_count || 0,
            isLiked: Boolean(item.is_liked),
            viewsCount: item.views_count || 0,
            comments: (item.comments || []).map((c: any) => ({
              id: c.id,
              author: c.author,
              avatar: c.avatar || currentUserAvatar,
              text: c.text,
              time: c.time,
              replyTo: c.reply_to,
            })),
            viewers: item.viewers || [],
            likers: item.likers || [],
            allowComments: Boolean(item.allow_comments),
          }));

          setStatuses(mapped);
          preloadStoryMedia(mapped);
        }
      }
    } catch (err) {
      console.warn('Failed to load status stories from backend:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [currentUserAvatar, isCurrentUserId]);

  useFocusEffect(useCallback(() => {
    void fetchStatusStories();
  }, [fetchStatusStories]));

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await fetchStatusStories();
  };

  // Keep user avatar in sync whenever auth user changes
  useEffect(() => {
    if (user?.avatarUrl) {
      setStatuses((prev) =>
        prev.map((s) => (s.userId === 'you' ? { ...s, userAvatar: user.avatarUrl! } : s))
      );
    }
  }, [user?.avatarUrl]);

  // Real-time status sync via WebSocket
  useEffect(() => {
    if (!registerStatusListener) return;

    const unsubscribe = registerStatusListener((data) => {
      if (!data || !data.type) return;

      if (data.type === 'status_like_update') {
        const { status_id, likes_count, is_liked, likers, user_id: senderUserId } = data;
        const currentUserId = user?.id || 'you';
        setStatuses((prev) =>
          prev.map((s) => {
            if (s.id === status_id) {
              const myIsLiked = senderUserId === currentUserId ? is_liked : s.isLiked;
              return {
                ...s,
                likesCount: typeof likes_count === 'number' ? likes_count : s.likesCount,
                isLiked: myIsLiked,
                likers: Array.isArray(likers) ? likers : s.likers,
              };
            }
            return s;
          })
        );
        setActiveUserStories((prev) => prev.map((story) => story.id === status_id
          ? {
              ...story,
              likesCount: typeof likes_count === 'number' ? likes_count : story.likesCount,
              isLiked: senderUserId === currentUserId ? Boolean(is_liked) : story.isLiked,
              likers: Array.isArray(likers) ? likers : story.likers,
            }
          : story));
      } else if (data.type === 'status_comment_added') {
        const { status_id, comment } = data;
        if (!comment) return;
        const currentUserId = user?.id || 'you';
        const isFromMe = comment.user_id === currentUserId || comment.author === 'You';
        const formattedComment = {
          id: comment.id || `c-${Date.now()}`,
          author: isFromMe ? 'You' : (comment.author || 'User'),
          avatar: comment.avatar || (isFromMe ? user?.avatarUrl : undefined),
          text: comment.text || '',
          time: comment.time || 'Just now',
          replyTo: comment.reply_to,
        };

        setStatuses((prev) =>
          prev.map((s) => {
            if (s.id === status_id) {
              const existingList = s.comments || [];
              const exists = existingList.some(
                (c) =>
                  c.id === formattedComment.id ||
                  (c.id.startsWith('c-') && c.text.trim() === formattedComment.text.trim() && isFromMe)
              );
              if (exists) {
                return {
                  ...s,
                  comments: existingList.map((c) =>
                    c.id.startsWith('c-') && c.text.trim() === formattedComment.text.trim() && isFromMe
                      ? { ...c, id: formattedComment.id, time: formattedComment.time }
                      : c
                  ),
                };
              }
              return {
                ...s,
                comments: [...existingList, formattedComment],
              };
            }
            return s;
          })
        );
        setActiveUserStories((prev) => prev.map((story) => {
          if (story.id !== status_id) return story;
          const existing = story.comments || [];
          if (existing.some((item) => item.id === formattedComment.id)) return story;
          return { ...story, comments: [...existing, formattedComment] };
        }));
      } else if (data.type === 'status_view_update') {
        const { status_id, views_count, viewers, viewer_id } = data;
        const wasViewedByCurrentUser = String(viewer_id || '').toLowerCase() === String(user?.id || '').toLowerCase();
        setStatuses((prev) =>
          prev.map((s) => {
            if (s.id === status_id) {
              return {
                ...s,
                viewed: s.viewed || wasViewedByCurrentUser,
                viewsCount: typeof views_count === 'number' ? views_count : s.viewsCount,
                viewers: Array.isArray(viewers) ? viewers : s.viewers,
              };
            }
            return s;
          })
        );
        setActiveUserStories((prev) => prev.map((story) => story.id === status_id
          ? {
              ...story,
              viewed: story.viewed || wasViewedByCurrentUser,
              viewsCount: typeof views_count === 'number' ? views_count : story.viewsCount,
              viewers: Array.isArray(viewers) ? viewers : story.viewers,
            }
          : story));
      } else if (data.type === 'status_created') {
        fetchStatusStories();
      } else if (data.type === 'status_deleted') {
        const { status_id } = data;
        setStatuses((prev) => prev.filter((s) => s.id !== status_id));
      } else if (data.type === 'status_updated') {
        const { status_id } = data;
        setStatuses((prev) =>
          prev.map((story) =>
            story.id === status_id
              ? {
                  ...story,
                  text: data.text,
                  imageUrl: data.image_url,
                  videoUrl: data.video_url,
                  audioUrl: data.audio_url,
                  audioTitle: data.audio_title,
                  audioDuration: data.audio_duration,
                  mediaType: data.media_type || story.mediaType,
                  bgColor: data.bg_color || story.bgColor,
                  fontFamily: data.font_family || story.fontFamily,
                }
              : story,
          ),
        );
      }
    });

    return () => {
      unsubscribe();
    };
  }, [registerStatusListener, user?.id, fetchStatusStories]);

  // Group multiple status stories by user
  const groupedUserStatuses = useMemo(() => {
    const map: { [userId: string]: { user: StatusStory; stories: StatusStory[] } } = {};
    const order: string[] = [];

    for (const story of statuses) {
      if (!map[story.userId]) {
        map[story.userId] = { user: story, stories: [] };
        order.push(story.userId);
      }
      map[story.userId].stories.push(story);
    }

    return order.map((userId) => {
      const group = map[userId];
      const allViewed = group.stories.every((s) => s.viewed);
      const latestStory = group.stories[0];

      return {
        userId,
        userName: latestStory.userName,
        userAvatar:
          isCurrentUserId(latestStory.userId)
            ? latestStory.userAvatar || currentUserAvatar
            : latestStory.userAvatar,
        timeAgo: latestStory.timeAgo,
        viewed: allViewed,
        storiesCount: group.stories.length,
        stories: group.stories,
      };
    });
  }, [statuses, currentUserAvatar, isCurrentUserId]);

  // "You" status group placed on top hero card
  const myStatusGroup = useMemo(() => {
    const myStories = statuses.filter((s) => isCurrentUserId(s.userId));
    if (myStories.length === 0) return null;
    const allViewed = myStories.every((s) => s.viewed);
    const latestStory = myStories[0];
    return {
      userId: 'you',
      userName: 'You',
      userAvatar: latestStory.userAvatar || currentUserAvatar,
      timeAgo: latestStory.timeAgo,
      viewed: allViewed,
      storiesCount: myStories.length,
      stories: myStories,
    };
  }, [statuses, currentUserAvatar, isCurrentUserId]);

  // Other users' statuses for the Recent Statuses list below
  const otherUserStatuses = useMemo(() => {
    return groupedUserStatuses.filter((g) => !isCurrentUserId(g.userId));
  }, [groupedUserStatuses, isCurrentUserId]);

  const handleOpenUserStories = (group: { userId: string; stories: StatusStory[] }) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const firstUnviewedIdx = group.stories.findIndex((s) => !s.viewed);
    const startIdx = firstUnviewedIdx >= 0 ? firstUnviewedIdx : 0;

    setActiveUserStories(group.stories);
    setActiveStoryIndex(startIdx);
    setViewerVisible(true);

    // Mark all stories in this group as viewed
    setStatuses((prev) =>
      prev.map((s) => (s.userId === group.userId ? { ...s, viewed: true } : s))
    );
  };

  const handleCreateNewStatus = (newStories: StatusStory[]) => {
    setStatuses((prev) => [...newStories, ...prev]);
    // Refresh statuses from backend
    fetchStatusStories();
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: topInset + 6,
          paddingBottom: bottomInset + 28,
          flexGrow: 1,
        }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {/* Header with Plus Button matching Messages screen */}
        <View style={[styles.header, colors.compactUi && { paddingHorizontal: 14, marginBottom: 12 }]}>
          <View>
            <Text style={[styles.eyebrow, { color: colors.primary }]}>YOUR SPACE</Text>
            <Text style={[styles.title, colors.compactUi && { fontSize: 24 }, { color: colors.foreground }]}>Status</Text>
          </View>

          <View style={styles.headerRight}>
            <MinimizedCallPill>
              <Pressable
                testID="new-status-button"
                accessibilityLabel="Add new status"
                onPress={() => {
                  Haptics.selectionAsync();
                  setNewStatusModalVisible(true);
                }}
                style={({ pressed }) => [
                  styles.addBtn,
                  colors.compactUi && { width: 34, height: 34, borderRadius: 11 },
                  { backgroundColor: colors.card, opacity: pressed ? 0.75 : 1 },
                ]}
              >
                <Ionicons name="add" size={colors.compactUi ? 18 : 22} color={colors.foreground} />
              </Pressable>
            </MinimizedCallPill>
          </View>
        </View>

        {/* Compact Top Card - "You" Status */}
        <Pressable
          onPress={() => {
            if (myStatusGroup) {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              router.push('/status-management');
            } else {
              Haptics.selectionAsync();
              setNewStatusModalVisible(true);
            }
          }}
          style={({ pressed }) => [
            styles.heroCard,
            colors.compactUi && { marginHorizontal: 14, borderRadius: 16, padding: 11, marginBottom: 16 },
            { borderColor: colors.border, backgroundColor: colors.card, opacity: pressed ? 0.92 : 1 },
          ]}
        >
          <LinearGradient
            colors={[colors.card, colors.secondary]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <CurvedCardBackground borderRadius={colors.compactUi ? 16 : 20} />

          <View style={[styles.heroContentRow, colors.compactUi && { gap: 10 }]}>
            <UserAvatar
              url={myStatusGroup?.userAvatar || user?.avatarUrl || currentUserAvatar}
              name={user?.fullName || 'You'}
              size={colors.compactUi ? 38 : 46}
              shape="squircle"
              showStatusDot={false}
              borderWidth={2}
              borderColor={myStatusGroup ? (myStatusGroup.viewed ? colors.border : colors.primary) : colors.border}
              badge={
                !myStatusGroup ? (
                  <View style={[styles.addBadge, { backgroundColor: colors.primary }]}>
                    <Ionicons name="add" size={13} color="#FFF" />
                  </View>
                ) : undefined
              }
            />

            <View style={styles.heroCopyWrap}>
              <View style={styles.heroTitleRow}>
                <Text style={[styles.heroTitle, { color: colors.foreground }]} numberOfLines={1}>
                  {myStatusGroup ? (myStatusGroup.stories[0].text || 'My Status') : 'My Status'}
                </Text>
                {myStatusGroup && (
                  <View style={[styles.heroCountBadge, { backgroundColor: colors.primary }]}>
                    <Text style={[styles.heroCountBadgeText, { color: colors.primaryForeground }]}>
                      {myStatusGroup.storiesCount} {myStatusGroup.storiesCount === 1 ? 'update' : 'updates'}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={[styles.heroCopy, { color: colors.mutedForeground }]}>
                {myStatusGroup
                  ? `${myStatusGroup.timeAgo} • Tap to manage`
                  : 'Tap to add your status update'}
              </Text>
            </View>

            <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
          </View>
        </Pressable>

        {/* User Statuses List - Only other users, since "You" is on the top card */}
        <Text style={[styles.sectionLabel, colors.compactUi && { marginHorizontal: 14, marginBottom: 2 }, { color: colors.mutedForeground }]}>RECENT STATUSES</Text>
        <View style={[styles.statusesListWrap, colors.compactUi && { paddingHorizontal: 14 }]}>
          {isLoading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          ) : otherUserStatuses.length > 0 ? (
            otherUserStatuses.map((group) => (
              <Pressable
                key={group.userId}
                onPress={() => handleOpenUserStories(group)}
                style={({ pressed }) => [
                  styles.statusRow,
                  colors.compactUi && { gap: 10 },
                  {
                    backgroundColor: pressed ? colors.card : 'transparent',
                  },
                ]}
              >
                {/* Status avatar with story ring */}
                <UserAvatar
                  url={group.userAvatar}
                  name={group.userName}
                  isOnline={conversations.find((conversation) => conversation.userId === group.userId)?.online ?? false}
                  size={colors.compactUi ? 38 : 44}
                  shape="squircle"
                  showStatusDot={false}
                  borderWidth={1.8}
                  borderColor={group.viewed ? colors.border : colors.primary}
                />

                <View style={[styles.statusCopy, colors.compactUi && { paddingVertical: 8, gap: 2 }, { borderBottomColor: colors.border }]}>
                  <View style={styles.statusNameRow}>
                    <Text style={[styles.statusName, { color: colors.foreground }]}>{group.userName}</Text>
                    {group.storiesCount > 1 && (
                      <View style={[styles.statusCountBadge, { backgroundColor: group.viewed ? colors.muted : colors.primary }]}>
                        <Text style={[styles.statusCountBadgeText, { color: group.viewed ? colors.mutedForeground : colors.primaryForeground }]}>
                          {group.storiesCount}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.statusTime, { color: group.viewed ? colors.mutedForeground : colors.primary }]}>
                    {group.storiesCount > 1 ? `${group.storiesCount} updates • ${group.timeAgo}` : group.timeAgo}
                  </Text>
                </View>
              </Pressable>
            ))
          ) : (
            <View style={styles.emptyStatusWrap}>
              <View style={[styles.emptyIconCircle, { backgroundColor: colors.card }]}>
                <Ionicons name="radio-outline" size={44} color={colors.primary} />
              </View>
              <Text style={[styles.emptyStatusTitle, { color: colors.foreground }]}>
                No Status Updates Found
              </Text>
              <Text style={[styles.emptyStatusSubtitle, { color: colors.mutedForeground }]}>
                Share a status update with your team
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Reusable Story Viewer Modal Component */}
      <StoryViewerModal
        visible={viewerVisible}
        initialIndex={activeStoryIndex}
        stories={activeUserStories.length > 0 ? activeUserStories : statuses}
        onClose={() => {
          setViewerVisible(false);
          void fetchStatusStories();
        }}
        onUpdateStories={(updatedStories) => {
          setActiveUserStories(updatedStories);
          setStatuses((prev) => {
            const map = new Map(updatedStories.map((s) => [s.id, s]));
            return prev.map((s) => map.get(s.id) || s);
          });
        }}
      />

      {/* Create Status Modal Component */}
      <CreateStatusModal
        visible={newStatusModalVisible}
        onClose={() => setNewStatusModalVisible(false)}
        onCreateStatus={handleCreateNewStatus}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    marginBottom: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  headerTextWrap: {
    flex: 1,
  },
  eyebrow: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10.5,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 28,
    letterSpacing: -0.5,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroCard: {
    marginHorizontal: 20,
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    marginBottom: 28,
    position: 'relative',
    overflow: 'hidden',
  },
  heroContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heroAvatarRing: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 2,
    padding: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroAvatar: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
  },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroCopyWrap: {
    flex: 1,
    gap: 3,
  },
  heroTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
    flexShrink: 1,
  },
  heroCountBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  heroCountBadgeText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10.5,
  },
  heroCopy: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
  },
  sectionLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1.4,
    marginHorizontal: 20,
    marginBottom: 6,
  },
  statusesListWrap: {
    paddingHorizontal: 20,
    flex: 1,
  },
  loadingBox: {
    flex: 1,
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    gap: 13,
  },
  statusRing: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1.8,
    padding: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusAvatar: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
  },
  statusCopy: {
    flex: 1,
    paddingVertical: 12,
    gap: 3,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  statusNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusName: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
  },
  statusCountBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
  },
  statusCountBadgeText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 9.5,
  },
  statusTime: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
  },
  emptyStatusWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: 40,
    gap: 8,
    width: '100%',
    minHeight: 280,
  },
  emptyIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emptyStatusTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    textAlign: 'center',
  },
  emptyStatusSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 290,
  },
  heroAvatarInitials: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroAvatarInitialsText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
  },
  addBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFF',
  },
});
