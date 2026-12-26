import React, { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackButton } from '@/components/common/BackButton';
import { FollowPeopleView } from '@/components/stories/FollowPeopleView';
import { StatusStory, StoryViewerModal } from '@/components/stories';
import { Text } from '@/context/theme-context';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import { fetchPersonalizedFeed } from '@/services/storyService';

export default function FollowingPage() {
  const colors = useColors();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 48);
  const bottomInset = Math.max(insets.bottom, 24);

  const [stories, setStories] = useState<StatusStory[]>([]);
  const [viewerStories, setViewerStories] = useState<StatusStory[]>([]);
  const [viewerOpen, setViewerOpen] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void fetchPersonalizedFeed('following', user?.avatarUrl || '', user?.id)
        .then((list) => setStories(list))
        .catch(() => setStories([]));
    }, [user?.avatarUrl, user?.id]),
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={[styles.header, { paddingTop: topInset, paddingBottom: colors.compactUi ? 6 : 10 }]}>
        <BackButton />
        <Text style={[styles.headerTitle, { color: colors.foreground }, colors.compactUi && { fontSize: 16 }]}>Following</Text>
        <View style={{ width: colors.compactUi ? 32 : 38 }} />
      </View>

      <FollowPeopleView
        mode="following"
        stories={stories}
        bottomPadding={bottomInset + 24}
        onOpenUserStories={(userStories) => {
          setViewerStories(userStories);
          setViewerOpen(true);
        }}
      />

      <StoryViewerModal
        visible={viewerOpen}
        stories={viewerStories}
        initialIndex={0}
        onClose={() => setViewerOpen(false)}
        onUpdateStories={setViewerStories}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
});
