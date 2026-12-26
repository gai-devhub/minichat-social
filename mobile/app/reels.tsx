import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Dimensions, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackButton } from '@/components/common/BackButton';
import { CreateReelModal, ReelsFeed, StatusStory } from '@/components/stories';
import { Text, TextInput } from '@/context/theme-context';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import { fetchReels } from '@/services/reelService';
import { fetchPersonalizedFeed } from '@/services/storyService';
import { preloadStoryMedia } from '@/services/mediaPreload';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export default function ReelsPage() {
  const colors = useColors();
  const { user } = useAuth();
  const { startId } = useLocalSearchParams<{ startId?: string }>();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 48);

  const currentUserAvatar =
    user?.avatarUrl ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.fullName || 'User')}&background=FF6B55&color=fff&size=200`;

  const [reels, setReels] = useState<StatusStory[]>([]);
  const [loading, setLoading] = useState(true);
  const [createVisible, setCreateVisible] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredReels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^#/, '');
    if (!q) return reels;
    return reels.filter(
      (r) =>
        (r.userName || '').toLowerCase().includes(q) ||
        (r.text || '').toLowerCase().includes(q) ||
        (r.tags || []).some((t) => t.toLowerCase().includes(q)),
    );
  }, [reels, searchQuery]);

  const loadReels = useCallback(async () => {
    try {
      const [dbReels, storyFeed] = await Promise.all([
        fetchReels(currentUserAvatar, user?.id),
        startId ? fetchPersonalizedFeed('for_you', currentUserAvatar, user?.id) : Promise.resolve([]),
      ]);
      const seen = new Set<string>();
      const merged: StatusStory[] = [];
      for (const item of [...dbReels, ...storyFeed]) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          merged.push(item);
        }
      }
      setReels(merged);
      preloadStoryMedia(merged);
    } catch {
      setReels([]);
    } finally {
      setLoading(false);
    }
  }, [currentUserAvatar, user?.id, startId]);

  useFocusEffect(
    useCallback(() => {
      void loadReels();
    }, [loadReels]),
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />

      {loading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ReelsFeed
          stories={filteredReels}
          initialStoryId={startId}
          height={SCREEN_HEIGHT}
          bottomInset={Math.max(insets.bottom, 20)}
          onUpdateStories={setReels}
          onCreatePress={() => setCreateVisible(true)}
        />
      )}

      {/* Floating Edge-to-Edge Top Bar with Search */}
      <View pointerEvents="box-none" style={[styles.floatingHeader, { paddingTop: topInset }]}>
        <BackButton
          backgroundColor="rgba(15, 23, 42, 0.5)"
          onPress={() => router.back()}
        />

        {searchOpen ? (
          <View style={styles.reelSearchPill}>
            <Ionicons name="search-outline" size={15} color="rgba(255,255,255,0.75)" />
            <TextInput
              style={styles.reelSearchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search reels, #food, #music..."
              placeholderTextColor="rgba(255,255,255,0.6)"
              autoFocus
              returnKeyType="search"
            />
            <Pressable
              onPress={() => {
                setSearchQuery('');
                setSearchOpen(false);
              }}
              hitSlop={8}
            >
              <Ionicons name="close" size={16} color="#FFFFFF" />
            </Pressable>
          </View>
        ) : (
          <View
            pointerEvents="none"
            style={[styles.centeredTitleWrap, { top: topInset }]}
          >
            <Text style={[styles.headerTitle, colors.compactUi && { fontSize: 18 }]}>
              Reels
            </Text>
          </View>
        )}

        <View style={styles.headerRightGroup}>
          {!searchOpen && (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setSearchOpen(true);
              }}
              style={({ pressed }) => [
                styles.glassBtn,
                colors.compactUi && { width: 32, height: 32, borderRadius: 16 },
                { opacity: pressed ? 0.72 : 1 },
              ]}
              accessibilityLabel="Search reels"
            >
              <Ionicons name="search-outline" size={colors.compactUi ? 16 : 19} color="#FFFFFF" />
            </Pressable>
          )}
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              setCreateVisible(true);
            }}
            style={({ pressed }) => [
              styles.glassBtn,
              colors.compactUi && { width: 32, height: 32, borderRadius: 16 },
              { opacity: pressed ? 0.72 : 1 },
            ]}
            accessibilityLabel="Create reel"
          >
            <Ionicons name="camera-outline" size={colors.compactUi ? 17 : 20} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>

      <CreateReelModal
        visible={createVisible}
        onClose={() => setCreateVisible(false)}
        onReelCreated={(created) => {
          setReels((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#000000',
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    zIndex: 50,
  },
  centeredTitleWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.3,
    textShadowColor: 'rgba(0,0,0,0.65)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
  },
  headerRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reelSearchPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginHorizontal: 10,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(15, 23, 42, 0.68)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 12,
  },
  reelSearchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13.5,
    paddingVertical: 0,
  },
  glassBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
