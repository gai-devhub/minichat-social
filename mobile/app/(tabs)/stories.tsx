import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, TextInput } from '@/context/theme-context';
import { CreateStatusModal, StatusStory, StoryViewerModal } from '@/components/stories';
import { MinimizedCallPill } from '@/components/call';
import { EmojiKeyboardDrawer, KeyboardGlyphIcon } from '@/components/common/EmojiKeyboardDrawer';
import { ModalSheetHeader } from '@/components/common/ModalSheetHeader';
import { SegmentedFilter } from '@/components/common/SegmentedFilter';
import { UserAvatar } from '@/components/common/UserAvatar';
import { useAuth } from '@/context/auth-context';
import { normalizeServerMediaUrl, useChat } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { useTranslation } from '@/i18n/translations';
import { preloadStoryMedia } from '@/services/mediaPreload';
import { fetchReels } from '@/services/reelService';
import {
  deleteMyNote,
  fetchActiveNotes,
  fetchMyInterestProfile,
  fetchPersonalizedFeed,
  postMyNote,
  type UserNoteItem,
} from '@/services/storyService';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

type FeedTab = 'for_you' | 'following' | 'followers' | 'reels';

export default function StoriesScreen() {
  const colors = useColors();
  const { t } = useTranslation();
  const compact = colors.compactUi;
  const { user } = useAuth();
  const { registerStatusListener, conversations } = useChat();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 54);
  const bottomInset = Math.max(insets.bottom, 34);

  const currentUserAvatar =
    user?.avatarUrl ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.fullName || 'User')}&background=FF6B55&color=fff&size=200`;

  const [feedTab, setFeedTab] = useState<FeedTab>('for_you');
  const [statuses, setStatuses] = useState<StatusStory[]>([]);
  const [notes, setNotes] = useState<UserNoteItem[]>([]);
  const [topTopics, setTopTopics] = useState<string[]>([]);
  const [storySearch, setStorySearch] = useState('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Story Viewer
  const [viewerVisible, setViewerVisible] = useState(false);
  const [activeStoryIndex, setActiveStoryIndex] = useState(0);
  const [activeUserStories, setActiveUserStories] = useState<StatusStory[]>([]);

  // Create Story Modal + 1-tap mode shortcut
  const [newStatusModalVisible, setNewStatusModalVisible] = useState(false);
  const [createInitialMode, setCreateInitialMode] = useState<'text' | 'media' | 'audio'>('text');

  // Instagram 24h Note Composer Modal
  const [noteModalVisible, setNoteModalVisible] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteEmoji, setNoteEmoji] = useState('');
  const [noteEmojiOpen, setNoteEmojiOpen] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [viewingNote, setViewingNote] = useState<UserNoteItem | null>(null);
  const [reels, setReels] = useState<StatusStory[]>([]);

  const loadAll = useCallback(
    async (tab: FeedTab = feedTab) => {
      try {
        const mode = tab === 'following' ? 'following' : tab === 'followers' ? 'followers' : 'for_you';
        const [feedStories, dbReels, activeNotes, interestProfile] = await Promise.all([
          fetchPersonalizedFeed(mode, currentUserAvatar, user?.id),
          fetchReels(currentUserAvatar, user?.id),
          fetchActiveNotes(),
          fetchMyInterestProfile(),
        ]);
        setStatuses(feedStories);
        setReels(dbReels);
        preloadStoryMedia([...feedStories, ...dbReels]);
        setNotes(activeNotes);
        setTopTopics(interestProfile?.topTopics || []);
      } catch (err) {
        console.warn('Failed to load stories feed:', err);
        setStatuses([]);
        setReels([]);
        setNotes([]);
        setTopTopics([]);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [feedTab, currentUserAvatar, user?.id],
  );

  useFocusEffect(
    useCallback(() => {
      void loadAll(feedTab);
    }, [loadAll, feedTab]),
  );

  // Real-time WebSocket updates for likes, views, comments, new stories, reactions
  useEffect(() => {
    const unsubscribe = registerStatusListener((data: any) => {
      if (!data) return;
      if (data.type === 'status_like_update') {
        const { status_id, likes_count, likers, user_id: senderUserId, is_liked } = data;
        const currentUserId = user?.id || 'you';
        setStatuses((prev) =>
          prev.map((s) =>
            s.id === status_id
              ? {
                  ...s,
                  likesCount: typeof likes_count === 'number' ? likes_count : s.likesCount,
                  isLiked: senderUserId === currentUserId ? Boolean(is_liked) : s.isLiked,
                  likers: Array.isArray(likers) ? likers : s.likers,
                }
              : s,
          ),
        );
        setActiveUserStories((prev) =>
          prev.map((s) =>
            s.id === status_id
              ? {
                  ...s,
                  likesCount: typeof likes_count === 'number' ? likes_count : s.likesCount,
                  isLiked: senderUserId === currentUserId ? Boolean(is_liked) : s.isLiked,
                  likers: Array.isArray(likers) ? likers : s.likers,
                }
              : s,
          ),
        );
      } else if (data.type === 'status_comment_added') {
        const { status_id, comment } = data;
        if (!comment) return;
        const currentUserId = user?.id || 'you';
        const isFromMe = comment.user_id === currentUserId || comment.author === 'You';
        const formatted = {
          id: comment.id || `c-${Date.now()}`,
          author: isFromMe ? 'You' : comment.author || 'User',
          avatar: comment.avatar || (isFromMe ? user?.avatarUrl : undefined),
          text: comment.text || '',
          time: comment.time || 'Just now',
          replyTo: comment.reply_to,
        };
        const appendComment = (list: StatusStory[]) =>
          list.map((s) => {
            if (s.id !== status_id) return s;
            const existing = s.comments || [];
            if (existing.some((c) => c.id === formatted.id)) return s;
            return { ...s, comments: [...existing, formatted] };
          });
        setStatuses(appendComment);
        setActiveUserStories(appendComment);
      } else if (data.type === 'status_view_update') {
        const { status_id, views_count, viewers, viewer_id } = data;
        const wasMe = String(viewer_id || '').toLowerCase() === String(user?.id || '').toLowerCase();
        const updateView = (list: StatusStory[]) =>
          list.map((s) =>
            s.id === status_id
              ? {
                  ...s,
                  viewed: s.viewed || wasMe,
                  viewsCount: typeof views_count === 'number' ? views_count : s.viewsCount,
                  viewers: Array.isArray(viewers) ? viewers : s.viewers,
                }
              : s,
          );
        setStatuses(updateView);
        setActiveUserStories(updateView);
      } else if (data.type === 'status_reaction') {
        const { status_id, reactions } = data;
        if (reactions) {
          setStatuses((prev) => prev.map((s) => (s.id === status_id ? { ...s, reactions } : s)));
        }
      } else if (data.type === 'status_created') {
        void loadAll(feedTab);
      } else if (data.type === 'status_deleted') {
        const { status_id } = data;
        setStatuses((prev) => prev.filter((s) => s.id !== status_id));
        setActiveUserStories((prev) => prev.filter((s) => s.id !== status_id));
      }
    });
    return unsubscribe;
  }, [registerStatusListener, user?.id, user?.avatarUrl, loadAll, feedTab]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    void loadAll(feedTab);
  };

  const myStories = useMemo(() => statuses.filter((s) => s.userId === 'you'), [statuses]);
  const otherStories = useMemo(() => statuses.filter((s) => s.userId !== 'you'), [statuses]);

  // "For you" feed shows Reels only (never 24h Status Stories)
  const filteredGridStories = useMemo(() => {
    const q = storySearch.trim().toLowerCase().replace(/^#/, '');
    if (!q) return reels;
    return reels.filter(
      (s) =>
        (s.userName || '').toLowerCase().includes(q) ||
        (s.text || '').toLowerCase().includes(q) ||
        (s.tags || []).some((t) => t.toLowerCase().includes(q)),
    );
  }, [reels, storySearch]);

  // Group stories by creator for Instagram Story Rings
  const storyRings = useMemo(() => {
    const map = new Map<string, { userId: string; userName: string; userAvatar: string; stories: StatusStory[]; hasUnseen: boolean }>();
    for (const s of otherStories) {
      const existing = map.get(s.userId);
      if (existing) {
        existing.stories.push(s);
        if (!s.viewed) existing.hasUnseen = true;
      } else {
        map.set(s.userId, {
          userId: s.userId,
          userName: s.userName,
          userAvatar: s.userAvatar,
          stories: [s],
          hasUnseen: !s.viewed,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => Number(b.hasUnseen) - Number(a.hasUnseen));
  }, [otherStories]);

  const myNote = useMemo(() => notes.find((n) => n.isMine) || null, [notes]);
  const otherNotes = useMemo(() => notes.filter((n) => !n.isMine), [notes]);

  const openCreator = (mode: 'text' | 'media' | 'audio') => {
    Haptics.selectionAsync();
    setCreateInitialMode(mode);
    setNewStatusModalVisible(true);
  };

  const openStoryList = (list: StatusStory[], startIndex = 0) => {
    if (!list.length) return;
    Haptics.selectionAsync();
    setActiveUserStories(list);
    setActiveStoryIndex(startIndex);
    setViewerVisible(true);
  };

  const handleSaveNote = async () => {
    if (!noteDraft.trim() || savingNote) return;
    setSavingNote(true);
    try {
      const saved = await postMyNote(noteDraft, '');
      if (saved) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setNotes((prev) => [saved, ...prev.filter((n) => !n.isMine)]);
        setNoteModalVisible(false);
      }
    } catch {
      Alert.alert('Could not post note', 'Please try again.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async () => {
    Haptics.selectionAsync();
    await deleteMyNote();
    setNotes((prev) => prev.filter((n) => !n.isMine));
    setNoteModalVisible(false);
  };

  const reelsHeight = Math.max(460, SCREEN_HEIGHT - topInset - 122 - bottomInset);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {/* Top Header with 4-Bar SegmentedFilter + Create Button */}
      <View style={[styles.header, { paddingTop: topInset + (compact ? 6 : 12), paddingBottom: compact ? 2 : 4 }]}>
        <View>
          <Text style={[styles.eyebrow, { color: colors.primary }, compact && { fontSize: 9.5 }]}>{t('stories.eyebrow')}</Text>
          <Text style={[styles.headerTitle, { color: colors.foreground }, compact && { fontSize: 23 }]}>{t('stories.title')}</Text>
        </View>
        <MinimizedCallPill />
        <View style={[styles.headerRight, compact && { gap: 8 }]}>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              router.push('/manage-stories' as any);
            }}
            style={({ pressed }) => [
              styles.headerAddBtn,
              compact && { width: 32, height: 32, borderRadius: 16 },
              { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.72 : 1 },
            ]}
            accessibilityLabel="Manage my statuses"
          >
            <Ionicons name="albums-outline" size={compact ? 17 : 20} color={colors.foreground} />
          </Pressable>
          <Pressable
            onPress={() => openCreator('media')}
            style={({ pressed }) => [
              styles.headerAddBtn,
              compact && { width: 32, height: 32, borderRadius: 16 },
              { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.72 : 1 },
            ]}
            accessibilityLabel="Create story"
          >
            <Ionicons name="add" size={compact ? 19 : 22} color={colors.primary} />
          </Pressable>
        </View>
      </View>

      {isLoading ? (
        <View style={styles.centerLoader}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: bottomInset + 84 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
            />
          }
        >
          {/* 1. Unified Stories & 24h Notes Tray (Single Clean Row, No Duplicate Avatars) */}
          <View style={styles.sectionBlock}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[styles.unifiedTrayRow, compact && { gap: 10, paddingHorizontal: 12 }]}
            >
              {/* Your Story + Your Floating 24h Note Bubble */}
              <View style={[styles.trayItem, compact && { width: 70 }]}>
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setNoteDraft(myNote?.text || '');
                    setNoteEmoji('');
                    setNoteModalVisible(true);
                  }}
                  style={({ pressed }) => [
                    styles.thoughtBubbleWrap,
                    { opacity: pressed ? 0.78 : 1 },
                  ]}
                >
                  <View
                    style={[
                      styles.floatingNoteBubble,
                      {
                        backgroundColor: colors.card,
                        borderColor: myNote ? `${colors.primary}55` : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.floatingNoteText,
                        { color: myNote ? colors.foreground : colors.mutedForeground },
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                    >
                      {myNote ? `${myNote.emoji ? `${myNote.emoji} ` : ''}${myNote.text}` : t('stories.dropNote')}
                    </Text>
                  </View>
                  <View style={styles.thoughtDotsCol}>
                    <View
                      style={[
                        styles.thoughtDotBig,
                        { backgroundColor: colors.card, borderColor: myNote ? `${colors.primary}55` : colors.border },
                      ]}
                    />
                    <View
                      style={[
                        styles.thoughtDotMed,
                        { backgroundColor: colors.card, borderColor: myNote ? `${colors.primary}55` : colors.border },
                      ]}
                    />
                    <View
                      style={[
                        styles.thoughtDotSmall,
                        { backgroundColor: colors.card, borderColor: myNote ? `${colors.primary}55` : colors.border },
                      ]}
                    />
                  </View>
                </Pressable>

                <Pressable
                  onPress={() => {
                    if (myStories.length > 0) {
                      openStoryList(myStories, 0);
                    } else {
                      openCreator('media');
                    }
                  }}
                  style={styles.trayAvatarWrap}
                >
                  {myStories.length > 0 ? (
                    <LinearGradient
                      colors={[colors.primary, '#F59E0B', '#EC4899']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={[styles.circleGradientRing, compact && { width: 56, height: 56, borderRadius: 13 }]}
                    >
                      <View style={[styles.circleRingGap, compact && { width: 52, height: 52, borderRadius: 11 }, { backgroundColor: colors.background }]}>
                        <UserAvatar url={currentUserAvatar} name={user?.fullName || 'You'} size={compact ? 48 : 56} shape="squircle" showStatusDot={false} />
                      </View>
                    </LinearGradient>
                  ) : (
                    <View style={[styles.circleEmptyRing, compact && { width: 56, height: 56, borderRadius: 13 }, { borderColor: colors.border }]}>
                      <View style={[styles.circleRingGap, compact && { width: 52, height: 52, borderRadius: 11 }, { backgroundColor: colors.background }]}>
                        <UserAvatar url={currentUserAvatar} name={user?.fullName || 'You'} size={compact ? 48 : 56} shape="squircle" showStatusDot={false} />
                      </View>
                    </View>
                  )}
                  <Pressable
                    onPress={() => openCreator('media')}
                    style={[styles.ringAddBadge, { backgroundColor: colors.primary, borderColor: colors.background }]}
                    hitSlop={6}
                  >
                    <Ionicons name="add" size={13} color="#FFFFFF" />
                  </Pressable>
                </Pressable>

                <Text style={[styles.ringLabel, { color: colors.foreground }]} numberOfLines={1}>
                  {t('stories.yourStory')}
                </Text>
              </View>

              {/* Contacts: Story Rings (with their 24h Note bubble floating above if they have one) */}
              {storyRings.map((ring) => {
                const contactNote = otherNotes.find((n) => n.userId === ring.userId);
                return (
                  <View key={ring.userId} style={[styles.trayItem, compact && { width: 70 }]}>
                    {contactNote ? (
                      <Pressable
                        onPress={() => {
                          Haptics.selectionAsync();
                          setViewingNote(contactNote);
                        }}
                        style={styles.thoughtBubbleWrap}
                      >
                        <View
                          style={[
                            styles.floatingNoteBubble,
                            { backgroundColor: colors.card, borderColor: `${colors.primary}45` },
                          ]}
                        >
                          <Text style={[styles.floatingNoteText, { color: colors.foreground }]} numberOfLines={1}>
                            {contactNote.emoji ? `${contactNote.emoji} ` : ''}{contactNote.text}
                          </Text>
                        </View>
                        <View style={styles.thoughtDotsCol}>
                          <View style={[styles.thoughtDotBig, { backgroundColor: colors.card, borderColor: `${colors.primary}45` }]} />
                          <View style={[styles.thoughtDotMed, { backgroundColor: colors.card, borderColor: `${colors.primary}45` }]} />
                          <View style={[styles.thoughtDotSmall, { backgroundColor: colors.card, borderColor: `${colors.primary}45` }]} />
                        </View>
                      </Pressable>
                    ) : (
                      <View style={styles.noteSpacer} />
                    )}

                    <Pressable onPress={() => openStoryList(ring.stories, 0)} style={styles.trayAvatarWrap}>
                      {ring.hasUnseen ? (
                        <LinearGradient
                          colors={[colors.primary, '#F59E0B', '#EC4899']}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={[styles.circleGradientRing, compact && { width: 56, height: 56, borderRadius: 13 }]}
                        >
                          <View style={[styles.circleRingGap, compact && { width: 52, height: 52, borderRadius: 11 }, { backgroundColor: colors.background }]}>
                            <UserAvatar url={ring.userAvatar} name={ring.userName} size={compact ? 48 : 56} shape="squircle" showStatusDot={false} />
                          </View>
                        </LinearGradient>
                      ) : (
                        <View style={[styles.circleEmptyRing, compact && { width: 56, height: 56, borderRadius: 13 }, { borderColor: colors.border }]}>
                          <View style={[styles.circleRingGap, compact && { width: 52, height: 52, borderRadius: 11 }, { backgroundColor: colors.background }]}>
                            <UserAvatar url={ring.userAvatar} name={ring.userName} size={compact ? 48 : 56} shape="squircle" showStatusDot={false} />
                          </View>
                        </View>
                      )}
                    </Pressable>

                    <Text style={[styles.ringLabel, { color: colors.foreground }]} numberOfLines={1}>
                      {ring.userName.split(' ')[0]}
                    </Text>
                  </View>
                );
              })}

              {/* Contacts who posted a 24h Note but don't have a story yet */}
              {otherNotes
                .filter((n) => !storyRings.some((r) => r.userId === n.userId))
                .map((n) => (
                  <Pressable
                    key={`note-only-${n.id}`}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setViewingNote(n);
                    }}
                    style={styles.trayItem}
                  >
                    <View style={styles.thoughtBubbleWrap}>
                      <View
                        style={[
                          styles.floatingNoteBubble,
                          { backgroundColor: colors.card, borderColor: `${colors.primary}45` },
                        ]}
                      >
                        <Text style={[styles.floatingNoteText, { color: colors.foreground }]} numberOfLines={1}>
                          {n.emoji ? `${n.emoji} ` : ''}{n.text}
                        </Text>
                      </View>
                      <View style={styles.thoughtDotsCol}>
                        <View style={[styles.thoughtDotBig, { backgroundColor: colors.card, borderColor: `${colors.primary}45` }]} />
                        <View style={[styles.thoughtDotMed, { backgroundColor: colors.card, borderColor: `${colors.primary}45` }]} />
                        <View style={[styles.thoughtDotSmall, { backgroundColor: colors.card, borderColor: `${colors.primary}45` }]} />
                      </View>
                    </View>
                    <View style={[styles.circleEmptyRing, { borderColor: colors.border }]}>
                      <View style={[styles.circleRingGap, { backgroundColor: colors.background }]}>
                        <UserAvatar url={n.userAvatar} name={n.userName} size={56} shape="squircle" showStatusDot={false} />
                      </View>
                    </View>
                    <Text style={[styles.ringLabel, { color: colors.foreground }]} numberOfLines={1}>
                      {n.userName.split(' ')[0]}
                    </Text>
                  </Pressable>
                ))}
            </ScrollView>
          </View>

          <View style={[styles.tunedSearchRow, compact && { paddingVertical: 5, paddingHorizontal: 12 }]}>
            <View style={styles.tunedLeft}>
              <Text style={[styles.tunedText, { color: colors.mutedForeground }, compact && { fontSize: 10.5 }]} numberOfLines={1}>
                {topTopics.length > 0
                  ? topTopics.slice(0, 3).map((topic) => `#${topic}`).join(' ')
                  : t('stories.forYou')}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={[styles.inlineSearchBar, compact && { height: 28, width: 134, borderRadius: 9 }, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Ionicons name="search-outline" size={compact ? 12 : 14} color={colors.mutedForeground} />
                <TextInput
                  style={[styles.inlineSearchInput, { color: colors.foreground }, compact && { fontSize: 11.5 }]}
                  value={storySearch}
                  onChangeText={setStorySearch}
                  placeholder={t('common.search')}
                  placeholderTextColor={colors.mutedForeground}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="search"
                />
                {Boolean(storySearch) && (
                  <Pressable onPress={() => setStorySearch('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={compact ? 12 : 14} color={colors.mutedForeground} />
                  </Pressable>
                )}
              </View>
              <SegmentedFilter<FeedTab>
                options={[
                  { label: t('stories.forYou'), key: 'for_you' },
                  { label: t('stories.following'), key: 'following' },
                  { label: t('stories.followers'), key: 'followers' },
                  { label: t('stories.reels'), key: 'reels' },
                ]}
                value={feedTab}
                align="right"
                onChange={(next) => {
                  Haptics.selectionAsync();
                  if (next === 'following') {
                    router.push('/following' as any);
                    return;
                  }
                  if (next === 'followers') {
                    router.push('/followers' as any);
                    return;
                  }
                  if (next === 'reels') {
                    router.push('/reels' as any);
                    return;
                  }
                  setFeedTab(next);
                  void loadAll(next);
                }}
              />
            </View>
          </View>

          {/* 3. Sleek 3-Column Visual Stories Grid */}
          {filteredGridStories.length > 0 ? (
            <View style={[styles.cardsGrid, compact && { gap: 4, paddingHorizontal: 10 }]}>
              {filteredGridStories.map((story, idx) => {
                const isVideo = story.mediaType === 'video' || Boolean(story.videoUrl);
                const isImage = !isVideo && (story.mediaType === 'image' || Boolean(story.imageUrl));
                const thumbUri = story.imageUrl
                  ? normalizeServerMediaUrl(story.imageUrl) || story.imageUrl
                  : undefined;

                return (
                  <Pressable
                    key={story.id}
                    onPress={() => {
                      Haptics.selectionAsync();
                      router.push({ pathname: '/reels', params: { startId: story.id } } as any);
                    }}
                    style={({ pressed }) => [
                      styles.storyCard,
                      compact && { borderRadius: 10, padding: 5, width: '32.3%' },
                      { opacity: pressed ? 0.86 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
                    ]}
                  >
                    {isImage && thumbUri ? (
                      <Image source={{ uri: thumbUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                    ) : (
                      <LinearGradient
                        colors={[story.bgColor || '#1E293B', '#0F172A']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={StyleSheet.absoluteFill}
                      />
                    )}

                    <LinearGradient
                      colors={['rgba(0,0,0,0.28)', 'transparent', 'rgba(0,0,0,0.78)']}
                      locations={[0, 0.48, 1]}
                      style={StyleSheet.absoluteFill}
                    />

                    {/* Subtle top-left tag or video icon */}
                    <View style={styles.cardTopRow}>
                      {isVideo ? (
                        <View style={styles.cardBadge}>
                          <Ionicons name="play" size={9} color="#FFFFFF" />
                        </View>
                      ) : Array.isArray(story.tags) && story.tags[0] ? (
                        <View style={styles.cardBadge}>
                          <Text style={styles.cardBadgeText} numberOfLines={1}>#{story.tags[0]}</Text>
                        </View>
                      ) : (
                        <View />
                      )}
                    </View>

                    {/* Center preview for text/audio/video */}
                    {!isImage && (
                      <View style={styles.cardCenterText}>
                        {isVideo ? (
                          <View style={styles.videoPlayCircle}>
                            <Ionicons name="play" size={16} color="#FFFFFF" style={{ marginLeft: 2 }} />
                          </View>
                        ) : (
                          <Text style={styles.cardTextPreview} numberOfLines={3}>
                            {story.text || story.audioTitle || 'Story'}
                          </Text>
                        )}
                      </View>
                    )}

                    {/* Clean minimal bottom footer: avatar + first name + like count */}
                    <View style={styles.cardBottom}>
                      <View style={styles.cardAuthorRow}>
                        <UserAvatar url={story.userAvatar} name={story.userName} size={18} shape="squircle" showStatusDot={false} />
                        <Text style={styles.cardAuthorName} numberOfLines={1}>
                          {story.userName.split(' ')[0]}
                        </Text>
                        {story.likesCount > 0 && (
                          <View style={styles.cardLikeInline}>
                            <Ionicons name="heart" size={9} color="#FF3B5C" />
                            <Text style={styles.cardLikeText}>{story.likesCount}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View style={styles.emptyCardWrap}>
              <View style={[styles.emptyIconCircle, { backgroundColor: colors.card }]}>
                <Ionicons name="videocam-outline" size={28} color={colors.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
                No Reels Yet
              </Text>
              <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
                Post a Reel with a topic tag like #food or #music to start your For You feed.
              </Text>
            </View>
          )}
        </ScrollView>
      )}

      {/* Story Creator Modal */}
      <CreateStatusModal
        visible={newStatusModalVisible}
        initialMode={createInitialMode}
        onClose={() => setNewStatusModalVisible(false)}
        onCreateStatus={(newStories) => {
          setStatuses((prev) => [...newStories, ...prev]);
        }}
      />

      {/* Fullscreen Story Viewer Modal */}
      <StoryViewerModal
        visible={viewerVisible}
        stories={activeUserStories}
        initialIndex={activeStoryIndex}
        onClose={() => setViewerVisible(false)}
        onUpdateStories={(updated) => {
          setActiveUserStories(updated);
          setStatuses((prev) =>
            prev.map((s) => updated.find((u) => u.id === s.id) || s),
          );
        }}
      />

      {/* Post / Edit 24h Note Bottom Sheet */}
      <Modal
        visible={noteModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setNoteEmojiOpen(false);
          setNoteModalVisible(false);
        }}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            style={styles.noteSheetOverlay}
            onPress={() => {
              setNoteEmojiOpen(false);
              setNoteModalVisible(false);
            }}
          >
            <Pressable
              style={[
                styles.noteSheetCard,
                {
                  backgroundColor: colors.background,
                  borderTopColor: colors.border,
                  paddingBottom: noteEmojiOpen ? 0 : Math.max(bottomInset, 20),
                },
              ]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={{ marginHorizontal: -20, marginTop: -10 }}>
                <ModalSheetHeader
                  eyebrow="24H NOTE"
                  title="Share a Note"
                  onClose={() => {
                    setNoteEmojiOpen(false);
                    setNoteModalVisible(false);
                  }}
                />
              </View>

              <View>
                <View style={[styles.noteInputRow, { borderBottomColor: colors.border }]}>
                  <TextInput
                    style={[styles.noteInput, { color: colors.foreground }]}
                    value={noteDraft}
                    onChangeText={setNoteDraft}
                    onFocus={() => setNoteEmojiOpen(false)}
                    placeholder="Drop a quick thought..."
                    placeholderTextColor={colors.mutedForeground}
                    maxLength={120}
                    multiline
                    autoFocus
                  />
                  <Text style={[styles.noteCharCountInline, { color: colors.mutedForeground }]}>
                    {noteDraft.length}/120
                  </Text>
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      if (!noteEmojiOpen) {
                        Keyboard.dismiss();
                      }
                      setNoteEmojiOpen((prev) => !prev);
                    }}
                    hitSlop={8}
                    accessibilityLabel={noteEmojiOpen ? 'Show keyboard' : 'Add emoji'}
                    style={({ pressed }) => ({
                      padding: 4,
                      opacity: pressed ? 0.65 : 1,
                    })}
                  >
                    {noteEmojiOpen ? (
                      <KeyboardGlyphIcon size={19} color={colors.primary} />
                    ) : (
                      <Ionicons name="happy-outline" size={20} color={colors.mutedForeground} />
                    )}
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setNoteEmojiOpen(false);
                      void handleSaveNote();
                    }}
                    disabled={!noteDraft.trim() || savingNote}
                    hitSlop={8}
                    accessibilityLabel="Share note"
                    style={({ pressed }) => ({
                      padding: 4,
                      opacity: !noteDraft.trim() || savingNote ? 0.35 : pressed ? 0.65 : 1,
                    })}
                  >
                    {savingNote ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <Ionicons name="checkmark" size={22} color={colors.primary} />
                    )}
                  </Pressable>
                </View>

                {myNote && (
                  <View style={styles.noteMetaRow}>
                    <Pressable onPress={() => void handleDeleteNote()} style={styles.deleteNoteBtn} hitSlop={8}>
                      <Ionicons name="trash-outline" size={14} color="#EF4444" />
                      <Text style={{ color: '#EF4444', fontWeight: '600', fontSize: 12.5 }}>Remove</Text>
                    </Pressable>
                  </View>
                )}
              </View>

              {noteEmojiOpen && (
                <View style={{ marginHorizontal: -16 }}>
                  <EmojiKeyboardDrawer
                    visible={noteEmojiOpen}
                    activeAccent={colors.primary}
                    onInsertEmoji={(emoji) =>
                      setNoteDraft((prev) => (prev.length + emoji.length <= 120 ? prev + emoji : prev))
                    }
                    onBackspace={() =>
                      setNoteDraft((prev) => {
                        const chars = Array.from(prev);
                        chars.pop();
                        return chars.join('');
                      })
                    }
                  />
                </View>
              )}
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* View Contact's Note Modal */}
      <Modal visible={Boolean(viewingNote)} transparent animationType="fade" onRequestClose={() => setViewingNote(null)}>
        <Pressable style={styles.modalOverlay} onPress={() => setViewingNote(null)}>
          {viewingNote && (
            <Pressable
              style={[styles.noteModalCard, { backgroundColor: colors.card, borderColor: colors.border, alignItems: 'center' }]}
              onPress={(e) => e.stopPropagation()}
            >
              <UserAvatar url={viewingNote.userAvatar} name={viewingNote.userName} size={64} shape="squircle" showStatusDot={false} />
              <Text style={[styles.noteModalTitle, { color: colors.foreground }]}>{viewingNote.userName}</Text>
              <Text style={{ fontSize: 16, color: colors.foreground, textAlign: 'center', lineHeight: 22 }}>
                {viewingNote.emoji ? `${viewingNote.emoji} ` : ''}{viewingNote.text}
              </Text>
              <Text style={{ fontSize: 12, color: colors.mutedForeground }}>{viewingNote.timeAgo}</Text>
            </Pressable>
          )}
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 4,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginBottom: 2,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerAddBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLoader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionBlock: {
    marginTop: 2,
  },
  unifiedTrayRow: {
    paddingHorizontal: 16,
    gap: 14,
    paddingBottom: 6,
    alignItems: 'flex-end',
  },
  trayItem: {
    width: 82,
    alignItems: 'center',
  },
  thoughtBubbleWrap: {
    alignItems: 'center',
    marginBottom: -14,
    zIndex: 5,
  },
  floatingNoteBubble: {
    minWidth: 70,
    maxWidth: 88,
    height: 22,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.22,
    shadowRadius: 5,
    elevation: 4,
  },
  floatingNoteText: {
    fontSize: 9.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  thoughtDotsCol: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
    gap: 2,
    marginTop: 1,
    marginLeft: 10,
  },
  thoughtDotBig: {
    width: 6,
    height: 6,
    borderRadius: 3,
    borderWidth: StyleSheet.hairlineWidth,
    marginLeft: 0,
  },
  thoughtDotMed: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
    borderWidth: StyleSheet.hairlineWidth,
    marginLeft: 3,
  },
  thoughtDotSmall: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    borderWidth: StyleSheet.hairlineWidth,
    marginLeft: 6,
  },
  noteSpacer: {
    height: 25,
  },
  trayAvatarWrap: {
    position: 'relative',
  },
  circleGradientRing: {
    width: 66,
    height: 66,
    borderRadius: 15,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleEmptyRing: {
    width: 66,
    height: 66,
    borderRadius: 15,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleRingGap: {
    width: 62,
    height: 62,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringAddBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 22,
    height: 22,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 4,
  },
  ringLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 6,
  },
  tunedSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  tunedLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
  },
  tunedText: {
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
  },
  inlineSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    width: 152,
    height: 32,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
  },
  inlineSearchInput: {
    flex: 1,
    fontSize: 12,
    paddingVertical: 0,
  },
  cardsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    gap: 6,
    marginTop: 2,
  },
  storyCard: {
    width: '31.9%',
    aspectRatio: 0.68,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'space-between',
    padding: 7,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 2,
  },
  cardBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(0,0,0,0.48)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  cardBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '700',
  },
  cardCenterText: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    zIndex: 2,
  },
  cardTextPreview: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 15,
  },
  videoPlayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.48)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBottom: {
    zIndex: 2,
  },
  cardAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  cardAuthorName: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700',
    flex: 1,
  },
  cardLikeInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  cardLikeText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 9.5,
    fontWeight: '700',
  },
  emptyCardWrap: {
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingTop: 150,
    gap: 10,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
  },
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 999,
    marginTop: 6,
  },
  emptyBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  noteSheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  noteSheetCard: {
    width: '100%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 16,
  },
  noteSheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  noteModalCard: {
    width: '100%',
    maxWidth: 344,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingVertical: 18,
    gap: 16,
  },
  noteModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  noteModalEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginBottom: 1,
  },
  noteModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  emojiPickBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteComposerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  noteInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    gap: 8,
  },
  noteMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  noteInput: {
    flex: 1,
    backgroundColor: 'transparent',
    borderWidth: 0,
    paddingHorizontal: 0,
    paddingVertical: 8,
    fontSize: 15,
    lineHeight: 21,
    minHeight: 40,
    maxHeight: 96,
    textAlignVertical: 'top',
  },
  noteCharCountInline: {
    fontSize: 11,
  },
  noteCharCount: {
    fontSize: 11,
    textAlign: 'right',
    marginTop: 5,
  },
  noteModalActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  deleteNoteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  postNoteBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 3,
  },
});
