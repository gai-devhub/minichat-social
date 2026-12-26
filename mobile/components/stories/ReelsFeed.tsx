import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Dimensions,
  FlatList,
  Pressable,
  Share,
  StyleSheet,
  View,
  type ViewToken,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { AppVideo as Video, ResizeMode } from '@/components/common/AppVideo';
import { UserAvatar } from '@/components/common/UserAvatar';
import { Text } from '@/context/theme-context';
import { normalizeServerMediaUrl } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import {
  addReelCommentOnBackend,
  toggleReelLikeOnBackend,
  toggleReelRepostOnBackend,
  toggleReelSaveOnBackend,
  trackReelEngagementOnBackend,
} from '@/services/reelService';
import {
  DoubleTapHeartBurst,
  SaveToHighlightModal,
} from './StoryInteractiveOverlay';
import { ReelCommentsModal } from './ReelCommentsModal';
import type { StatusStory } from './StoryViewerModal';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export interface ReelsFeedProps {
  stories: StatusStory[];
  initialStoryId?: string;
  height: number;
  bottomInset?: number;
  onUpdateStories: (updated: StatusStory[]) => void;
  onCreatePress: () => void;
}

export function ReelsFeed({
  stories,
  initialStoryId,
  height,
  bottomInset = 24,
  onUpdateStories,
  onCreatePress,
}: ReelsFeedProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const initialIndex = React.useMemo(() => {
    if (!initialStoryId) return 0;
    const found = stories.findIndex((s) => s.id === initialStoryId);
    return found >= 0 ? found : 0;
  }, [initialStoryId, stories]);
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [isMuted, setIsMuted] = useState(false);
  const [heartBurstMap, setHeartBurstMap] = useState<Record<string, number>>({});
  const [repostedMap, setRepostedMap] = useState<Record<string, boolean>>({});
  const [savedMap, setSavedMap] = useState<Record<string, boolean>>({});
  const [followedMap, setFollowedMap] = useState<Record<string, boolean>>({});
  const [commentTarget, setCommentTarget] = useState<StatusStory | null>(null);
  const [highlightTarget, setHighlightTarget] = useState<StatusStory | null>(null);

  const lastTapRef = useRef<Record<string, number>>({});
  const viewStartedAtRef = useRef<number>(Date.now());
  const activeStoryIdRef = useRef<string | null>(stories[0]?.id ?? null);

  useEffect(() => {
    return () => {
      if (activeStoryIdRef.current) {
        const watchMs = Date.now() - viewStartedAtRef.current;
        const evt = watchMs < 1300 ? 'skip' : watchMs >= 6500 ? 'watch_complete' : 'view';
        void trackReelEngagementOnBackend(activeStoryIdRef.current, evt, watchMs);
      }
    };
  }, []);

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      const top = viewableItems[0];
      if (!top || top.index === null || top.index === undefined) return;
      const nextStory = top.item as StatusStory | undefined;
      if (!nextStory) return;

      const prevId = activeStoryIdRef.current;
      const now = Date.now();
      if (prevId && prevId !== nextStory.id) {
        const watchMs = now - viewStartedAtRef.current;
        const evt = watchMs < 1300 ? 'skip' : watchMs >= 6500 ? 'watch_complete' : 'view';
        void trackReelEngagementOnBackend(prevId, evt, watchMs);
      }
      activeStoryIdRef.current = nextStory.id;
      viewStartedAtRef.current = now;
      setActiveIndex(top.index);
    },
  ).current;

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 70 }).current;

  const toggleLike = useCallback(
    async (story: StatusStory, forceLike = false) => {
      if (forceLike && story.isLiked) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const nextLiked = forceLike ? true : !story.isLiked;
      const nextCount = Math.max(0, story.likesCount + (nextLiked ? 1 : -1));
      onUpdateStories(
        stories.map((s) =>
          s.id === story.id ? { ...s, isLiked: nextLiked, likesCount: nextCount } : s,
        ),
      );
      try {
        await toggleReelLikeOnBackend(story.id);
      } catch {}
    },
    [stories, onUpdateStories],
  );

  const handleTapCard = (story: StatusStory) => {
    const now = Date.now();
    const last = lastTapRef.current[story.id] || 0;
    if (now - last < 280) {
      lastTapRef.current[story.id] = 0;
      setHeartBurstMap((prev) => ({ ...prev, [story.id]: (prev[story.id] || 0) + 1 }));
      void toggleLike(story, true);
    } else {
      lastTapRef.current[story.id] = now;
    }
  };

  if (stories.length === 0) {
    return (
      <View style={[styles.emptyWrap, { height }]}>
        <View style={styles.emptyIconCircle}>
          <Ionicons name="videocam-outline" size={32} color="#FF6B55" />
        </View>
        <Text style={styles.emptyTitle}>No Reels or Stories Yet</Text>
        <Text style={styles.emptySub}>
          Post a photo or video with a topic tag like #food or #music to start your For You feed.
        </Text>
        <Pressable onPress={onCreatePress} style={styles.emptyCta}>
          <Ionicons name="add" size={18} color="#FFFFFF" />
          <Text style={styles.emptyCtaText}>Create Story</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <>
      <FlatList
        data={stories}
        keyExtractor={(item) => item.id}
        initialScrollIndex={initialIndex > 0 && initialIndex < stories.length ? initialIndex : undefined}
        pagingEnabled
        snapToInterval={height}
        snapToAlignment="start"
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
        renderItem={({ item, index }) => {
          const isActive = index === activeIndex;
          const isVideo = item.mediaType === 'video' || Boolean(item.videoUrl);
          const isImage = !isVideo && (item.mediaType === 'image' || Boolean(item.imageUrl));
          const safeVideo = item.videoUrl ? normalizeServerMediaUrl(item.videoUrl) || item.videoUrl : undefined;
          const safeImage = item.imageUrl ? normalizeServerMediaUrl(item.imageUrl) || item.imageUrl : undefined;
          const isMine = item.userId === 'you';

          return (
            <Pressable
              onPress={() => handleTapCard(item)}
              style={[styles.reelPage, { height, width: SCREEN_WIDTH }]}
            >
              {/* Background Media */}
              {isVideo && safeVideo ? (
                <Video
                  source={{ uri: safeVideo }}
                  style={StyleSheet.absoluteFill}
                  resizeMode={ResizeMode.COVER}
                  shouldPlay={isActive}
                  isLooping
                  isMuted={isMuted}
                />
              ) : isImage && safeImage ? (
                <Image
                  source={{ uri: safeImage }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                />
              ) : (
                <LinearGradient
                  colors={[item.bgColor || '#1E293B', '#0F172A']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[StyleSheet.absoluteFill, styles.textReelCenter]}
                >
                  <Text
                    style={[
                      styles.textReelBody,
                      Boolean(item.fontFamily) && { fontFamily: item.fontFamily },
                    ]}
                  >
                    {item.text || item.audioTitle || 'Story'}
                  </Text>
                </LinearGradient>
              )}

              {/* Bottom & top readability gradients */}
              <LinearGradient
                pointerEvents="none"
                colors={['rgba(0,0,0,0.45)', 'transparent', 'rgba(0,0,0,0.78)']}
                locations={[0, 0.35, 1]}
                style={StyleSheet.absoluteFill}
              />

              {/* Double-tap heart burst */}
              <DoubleTapHeartBurst triggerKey={heartBurstMap[item.id] || 0} />

              {/* Right-side Reels Action Rail */}
              <View style={[styles.rightRail, { bottom: bottomInset + (compact ? 24 : 30), gap: compact ? 14 : 18 }]}>
                {/* Creator Avatar + Follow Toggle Badge */}
                <Pressable
                  onPress={() => {
                    if (isMine) return;
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setFollowedMap((prev) => ({ ...prev, [item.userId]: !prev[item.userId] }));
                  }}
                  style={styles.railAvatarWrap}
                >
                  <UserAvatar url={item.userAvatar} name={item.userName} size={compact ? 38 : 44} shape="squircle" showStatusDot={false} />
                  {!isMine && (
                    <View
                      style={[
                        styles.railFollowBadge,
                        { backgroundColor: followedMap[item.userId] ? '#22C55E' : colors.primary },
                      ]}
                    >
                      <Ionicons
                        name={followedMap[item.userId] ? 'checkmark' : 'add'}
                        size={11}
                        color="#FFFFFF"
                      />
                    </View>
                  )}
                </Pressable>

                {/* Like */}
                <Pressable onPress={() => void toggleLike(item)} style={styles.railBtn}>
                  <Ionicons
                    name={item.isLiked ? 'heart' : 'heart-outline'}
                    size={compact ? 25 : 29}
                    color={item.isLiked ? '#FF3B5C' : '#FFFFFF'}
                  />
                  <Text style={[styles.railCount, compact && { fontSize: 11 }]}>{item.likesCount}</Text>
                </Pressable>

                {/* Comment */}
                {item.allowComments !== false && (
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setCommentTarget(item);
                    }}
                    style={styles.railBtn}
                  >
                    <Ionicons name="chatbubble-ellipses-outline" size={compact ? 23 : 27} color="#FFFFFF" />
                    <Text style={[styles.railCount, compact && { fontSize: 11 }]}>{item.comments?.length ?? 0}</Text>
                  </Pressable>
                )}

                {/* Repost */}
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    setRepostedMap((prev) => ({ ...prev, [item.id]: !prev[item.id] }));
                    void toggleReelRepostOnBackend(item.id);
                  }}
                  style={styles.railBtn}
                >
                  <Ionicons
                    name="repeat"
                    size={compact ? 23 : 27}
                    color={repostedMap[item.id] ? '#22C55E' : '#FFFFFF'}
                  />
                  <Text style={[styles.railCount, compact && { fontSize: 11 }, repostedMap[item.id] && { color: '#22C55E' }]}>
                    {repostedMap[item.id] ? 'Reposted' : 'Repost'}
                  </Text>
                </Pressable>

                {/* Save / Bookmark (tap to save, long-press to pin to Highlight) */}
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setSavedMap((prev) => ({ ...prev, [item.id]: !prev[item.id] }));
                    void toggleReelSaveOnBackend(item.id);
                  }}
                  onLongPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    setHighlightTarget(item);
                  }}
                  style={styles.railBtn}
                >
                  <Ionicons
                    name={savedMap[item.id] ? 'bookmark' : 'bookmark-outline'}
                    size={compact ? 22 : 25}
                    color={savedMap[item.id] ? '#FBBF24' : '#FFFFFF'}
                  />
                  <Text style={[styles.railCount, compact && { fontSize: 11 }, savedMap[item.id] && { color: '#FBBF24' }]}>
                    {savedMap[item.id] ? 'Saved' : 'Save'}
                  </Text>
                </Pressable>

                {/* Share */}
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    void Share.share({
                      message: item.text
                        ? `${item.userName}: ${item.text}`
                        : `Check out ${item.userName}'s Reel on MiniChat!`,
                    }).catch(() => {
                      Alert.alert('Share', 'Could not open share sheet.');
                    });
                  }}
                  style={styles.railBtn}
                >
                  <Ionicons name="paper-plane-outline" size={compact ? 22 : 25} color="#FFFFFF" />
                  <Text style={[styles.railCount, compact && { fontSize: 11 }]}>Share</Text>
                </Pressable>

                {isVideo && (
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setIsMuted((m) => !m);
                    }}
                    style={styles.railBtn}
                  >
                    <Ionicons
                      name={isMuted ? 'volume-mute-outline' : 'volume-high-outline'}
                      size={compact ? 20 : 23}
                      color="#FFFFFF"
                    />
                  </Pressable>
                )}
              </View>

              {/* Bottom-left Metadata & Topic Tags */}
              <View style={[styles.bottomInfo, { bottom: bottomInset + 18 }]}>

                <View style={styles.authorRow}>
                  <Text style={styles.authorName}>{item.userName}</Text>
                  <Text style={styles.timeText}>· {item.timeAgo}</Text>
                </View>

                {Boolean(item.text) && (isVideo || isImage) && (
                  <Text style={styles.captionText} numberOfLines={2}>
                    {item.text}
                  </Text>
                )}

                {Array.isArray(item.tags) && item.tags.length > 0 && (
                  <View style={styles.tagsRow}>
                    {item.tags.slice(0, 4).map((tag) => (
                      <View key={tag} style={styles.tagChip}>
                        <Text style={styles.tagChipText}>#{tag}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </Pressable>
          );
        }}
      />

      {commentTarget && (
        <ReelCommentsModal
          visible={Boolean(commentTarget)}
          onClose={() => setCommentTarget(null)}
          comments={commentTarget.comments || []}
          disabled={commentTarget.allowComments === false}
          onAddComment={async (text, replyTo) => {
            const optimisticComment = {
              id: `reel-c-${Date.now()}`,
              author: 'You',
              avatar: '',
              text,
              time: 'Just now',
              replyTo,
            };
            const applyComment = (nextComment: typeof optimisticComment) => {
              const updatedList = stories.map((s) =>
                s.id === commentTarget.id
                  ? { ...s, comments: [...(s.comments || []), nextComment] }
                  : s,
              );
              onUpdateStories(updatedList);
              setCommentTarget((prev) =>
                prev ? { ...prev, comments: [...(prev.comments || []), nextComment] } : null,
              );
            };

            const saved = await addReelCommentOnBackend(commentTarget.id, text, replyTo);
            if (saved) {
              applyComment({
                id: String(saved.id),
                author: saved.author || 'You',
                avatar: saved.avatar || '',
                text: saved.text,
                time: saved.time || 'Just now',
                replyTo: saved.reply_to,
              });
              return;
            }
            applyComment(optimisticComment);
          }}
        />
      )}

      <SaveToHighlightModal
        visible={Boolean(highlightTarget)}
        story={highlightTarget}
        onClose={() => setHighlightTarget(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  reelPage: {
    position: 'relative',
    backgroundColor: '#000000',
    overflow: 'hidden',
  },
  textReelCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingBottom: 210,
  },
  textReelBody: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 34,
  },
  rightRail: {
    position: 'absolute',
    right: 14,
    bottom: 92,
    alignItems: 'center',
    gap: 18,
    zIndex: 20,
  },
  railAvatarWrap: {
    position: 'relative',
    marginBottom: 4,
  },
  railFollowBadge: {
    position: 'absolute',
    bottom: -6,
    alignSelf: 'center',
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#000000',
  },
  railBtn: {
    alignItems: 'center',
    gap: 3,
  },
  railCount: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  bottomInfo: {
    position: 'absolute',
    left: 16,
    right: 76,
    bottom: 24,
    gap: 6,
    zIndex: 20,
  },
  reasonPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15, 23, 42, 0.68)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  reasonText: {
    color: '#FDE68A',
    fontSize: 11,
    fontWeight: '700',
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  authorName: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  timeText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 13,
  },
  captionText: {
    color: '#FFFFFF',
    fontSize: 14,
    lineHeight: 20,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagChip: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  tagChipText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '600',
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 10,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255, 107, 85, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  emptySub: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
  },
  emptyCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FF6B55',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    marginTop: 6,
  },
  emptyCtaText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
