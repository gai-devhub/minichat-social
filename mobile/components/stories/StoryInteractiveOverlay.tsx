import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Text, TextInput } from '@/context/theme-context';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import {
  createOrAppendHighlight,
  QUICK_STORY_REACTIONS,
  reactToStory,
  voteOnStoryPoll,
  type StorySticker,
} from '@/services/storyService';
import type { StatusStory } from './StoryViewerModal';

interface FloatingParticle {
  id: number;
  emoji: string;
  xOffset: number;
  anim: Animated.Value;
}

/**
 * Animated heart burst triggered when double-tapping a story or reel.
 */
export function DoubleTapHeartBurst({ triggerKey }: { triggerKey: number }) {
  const scale = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!triggerKey) return;
    scale.setValue(0.3);
    opacity.setValue(1);
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1.25,
        friction: 4,
        tension: 120,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(350),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 320,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [triggerKey, scale, opacity]);

  if (!triggerKey) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.heartBurstWrap,
        {
          opacity,
          transform: [{ scale }],
        },
      ]}
    >
      <Ionicons name="heart" size={92} color="#FF3B5C" />
    </Animated.View>
  );
}

/**
 * Renders interactive Poll, Location, and @Mention stickers on top of a story/reel.
 */
export function StoryStickersOverlay({
  story,
  onStickersUpdated,
  bottomOffset = 150,
}: {
  story: StatusStory;
  onStickersUpdated?: (stickers: StorySticker[]) => void;
  bottomOffset?: number;
}) {
  const { user } = useAuth();
  const [localStickers, setLocalStickers] = useState<StorySticker[]>(
    (story.stickers as StorySticker[]) || [],
  );

  useEffect(() => {
    setLocalStickers((story.stickers as StorySticker[]) || []);
  }, [story.id, story.stickers]);

  if (!localStickers.length) return null;

  const myUid = user?.id ? String(user.id) : '';

  const handleVote = async (stickerId: string, optionIndex: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    // Optimistic update
    const nextOptimistic = localStickers.map((st) => {
      if (st.id !== stickerId || st.type !== 'poll' || !st.options) return st;
      return {
        ...st,
        options: st.options.map((opt, idx) => {
          const cleaned = (opt.votes || []).filter((v) => v !== myUid);
          return {
            ...opt,
            votes: idx === optionIndex && myUid ? [...cleaned, myUid] : cleaned,
          };
        }),
      };
    });
    setLocalStickers(nextOptimistic);
    onStickersUpdated?.(nextOptimistic);

    const serverStickers = await voteOnStoryPoll(story.id, stickerId, optionIndex);
    if (serverStickers) {
      setLocalStickers(serverStickers);
      onStickersUpdated?.(serverStickers);
    }
  };

  return (
    <View style={[styles.stickersContainer, { bottom: bottomOffset }]} pointerEvents="box-none">
      {localStickers.map((st) => {
        if (st.type === 'poll' && st.options && st.options.length > 0) {
          const totalVotes = st.options.reduce((sum, o) => sum + (o.votes?.length || 0), 0);
          const hasVoted = myUid
            ? st.options.some((o) => (o.votes || []).includes(myUid))
            : false;

          return (
            <View key={st.id} style={styles.pollCard}>
              <Text style={styles.pollQuestion}>{st.question || 'Poll'}</Text>
              <View style={{ gap: 7 }}>
                {st.options.map((opt, idx) => {
                  const count = opt.votes?.length || 0;
                  const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                  const chosen = myUid ? (opt.votes || []).includes(myUid) : false;
                  return (
                    <Pressable
                      key={`${st.id}-opt-${idx}`}
                      onPress={() => void handleVote(st.id, idx)}
                      style={[
                        styles.pollOptionBtn,
                        chosen && { borderColor: '#FFFFFF', borderWidth: 1.5 },
                      ]}
                    >
                      {hasVoted && (
                        <View
                          style={[
                            styles.pollFillBar,
                            {
                              width: `${Math.max(pct, 4)}%`,
                              backgroundColor: chosen
                                ? 'rgba(255, 107, 85, 0.55)'
                                : 'rgba(255, 255, 255, 0.22)',
                            },
                          ]}
                        />
                      )}
                      <Text style={styles.pollOptionText} numberOfLines={1}>
                        {opt.text}
                      </Text>
                      {hasVoted && <Text style={styles.pollPctText}>{pct}%</Text>}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        }

        if (st.type === 'location' && st.location) {
          return (
            <View key={st.id} style={styles.tagStickerPill}>
              <Ionicons name="location" size={14} color="#FF6B55" />
              <Text style={styles.tagStickerText}>{st.location}</Text>
            </View>
          );
        }

        if (st.type === 'mention' && st.handle) {
          return (
            <View key={st.id} style={styles.tagStickerPill}>
              <Text style={styles.tagStickerText}>{st.handle}</Text>
            </View>
          );
        }

        return null;
      })}
    </View>
  );
}

/**
 * Quick floating emoji reactions bar (🔥 😂 😍 👏 😮 ❤️) with upward float animation.
 */
export function FloatingReactionsBar({
  storyId,
  onReacted,
}: {
  storyId: string;
  onReacted?: (emoji: string, reactions: Record<string, number>) => void;
}) {
  const [particles, setParticles] = useState<FloatingParticle[]>([]);
  const nextIdRef = useRef(1);

  const triggerEmoji = (emoji: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const id = nextIdRef.current++;
    const anim = new Animated.Value(0);
    const xOffset = (Math.random() - 0.5) * 140;

    setParticles((prev) => [...prev.slice(-10), { id, emoji, xOffset, anim }]);
    Animated.timing(anim, {
      toValue: 1,
      duration: 1100,
      useNativeDriver: true,
    }).start(() => {
      setParticles((prev) => prev.filter((p) => p.id !== id));
    });

    void reactToStory(storyId, emoji).then((updated) => {
      if (updated) onReacted?.(emoji, updated);
    });
  };

  return (
    <View style={styles.reactionsWrap} pointerEvents="box-none">
      {/* Floating animated emoji particles */}
      <View style={styles.particlesLayer} pointerEvents="none">
        {particles.map((p) => (
          <Animated.Text
            key={p.id}
            style={[
              styles.floatingEmoji,
              {
                transform: [
                  { translateX: p.xOffset },
                  {
                    translateY: p.anim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, -220],
                    }),
                  },
                  {
                    scale: p.anim.interpolate({
                      inputRange: [0, 0.25, 1],
                      outputRange: [0.6, 1.35, 0.9],
                    }),
                  },
                ],
                opacity: p.anim.interpolate({
                  inputRange: [0, 0.7, 1],
                  outputRange: [1, 0.9, 0],
                }),
              },
            ]}
          >
            {p.emoji}
          </Animated.Text>
        ))}
      </View>

      {/* Tap bar */}
      <View style={styles.reactionsPill}>
        {QUICK_STORY_REACTIONS.map((emoji) => (
          <Pressable
            key={emoji}
            onPress={() => triggerEmoji(emoji)}
            style={({ pressed }) => [
              styles.reactionBtn,
              { transform: [{ scale: pressed ? 1.35 : 1 }] },
            ]}
            hitSlop={6}
          >
            <Text style={styles.reactionEmoji}>{emoji}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/**
 * Modal to pin a story into a named Story Highlight on My Profile.
 */
export function SaveToHighlightModal({
  visible,
  story,
  onClose,
}: {
  visible: boolean;
  story: StatusStory | null;
  onClose: () => void;
}) {
  const colors = useColors();
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);

  const presets = ['Favorites', 'Food', 'Travel', 'Music', 'Vibes'];

  const handleSave = async (chosenTitle?: string) => {
    const clean = (chosenTitle ?? title).trim();
    if (!clean || !story || saving) return;
    setSaving(true);
    try {
      const ok = await createOrAppendHighlight(
        clean,
        [story.id],
        story.imageUrl || story.userAvatar,
      );
      if (ok) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setTitle('');
        onClose();
        Alert.alert('Added to Highlight', `Saved to "${clean}" on your profile.`);
      } else {
        Alert.alert('Could not save highlight', 'Please try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.highlightBackdrop} onPress={onClose}>
        <Pressable
          style={[styles.highlightCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.highlightHeader}>
            <Text style={[styles.highlightTitle, { color: colors.foreground }]}>Add to Highlight</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={20} color={colors.mutedForeground} />
            </Pressable>
          </View>
          <View style={styles.presetRow}>
            {presets.map((p) => (
              <Pressable
                key={p}
                onPress={() => void handleSave(p)}
                disabled={saving}
                style={[styles.presetChip, { borderColor: colors.border, backgroundColor: colors.background }]}
              >
                <Text style={[styles.presetChipText, { color: colors.foreground }]}>{p}</Text>
              </Pressable>
            ))}
          </View>
          <View style={[styles.highlightInputRow, { borderColor: colors.border }]}>
            <TextInput
              style={[styles.highlightInput, { color: colors.foreground }]}
              value={title}
              onChangeText={setTitle}
              placeholder="Or type a new highlight name..."
              placeholderTextColor={colors.mutedForeground}
              returnKeyType="done"
              onSubmitEditing={() => void handleSave()}
            />
            <Pressable
              onPress={() => void handleSave()}
              disabled={!title.trim() || saving}
              style={[
                styles.highlightSaveBtn,
                { backgroundColor: title.trim() ? colors.primary : colors.border },
              ]}
            >
              <Ionicons name="checkmark" size={16} color="#FFFFFF" />
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  heartBurstWrap: {
    position: 'absolute',
    alignSelf: 'center',
    top: '42%',
    zIndex: 40,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
  },
  stickersContainer: {
    position: 'absolute',
    left: 20,
    right: 72,
    bottom: 150,
    zIndex: 25,
    gap: 8,
    alignItems: 'flex-start',
  },
  pollCard: {
    width: '100%',
    maxWidth: 270,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    padding: 12,
    gap: 8,
  },
  pollQuestion: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  pollOptionBtn: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.25)',
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  pollFillBar: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
  pollOptionText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
    paddingRight: 8,
  },
  pollPctText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  tagStickerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.25)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  tagStickerText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  reactionsWrap: {
    alignItems: 'center',
    position: 'relative',
  },
  particlesLayer: {
    position: 'absolute',
    bottom: 36,
    alignItems: 'center',
    justifyContent: 'center',
    width: 220,
    height: 240,
  },
  floatingEmoji: {
    position: 'absolute',
    bottom: 0,
    fontSize: 30,
  },
  reactionsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  reactionBtn: {
    paddingHorizontal: 2,
  },
  reactionEmoji: {
    fontSize: 21,
  },
  highlightBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  highlightCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 12,
  },
  highlightHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  highlightTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  presetChipText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  highlightInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 6,
  },
  highlightInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 4,
  },
  highlightSaveBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
