import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';

import { UserAvatar } from '@/components/common/UserAvatar';
import { useColors } from '@/hooks/useColors';
import { type StoryHighlightItem } from '@/services/storyService';
import { profileStyles as styles } from './profileStyles';

interface ProfileHighlightsSectionProps {
  highlights: StoryHighlightItem[];
  fallbackAvatarUrl: string;
  onOpenHighlight: (highlight: StoryHighlightItem) => void;
  onDeleteHighlight: (highlightId: string) => void;
}

export function ProfileHighlightsSection({
  highlights,
  fallbackAvatarUrl,
  onOpenHighlight,
  onDeleteHighlight,
}: ProfileHighlightsSectionProps) {
  const colors = useColors();

  return (
    <View style={[styles.flatSection, { borderBottomColor: colors.border }]}>
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionEyebrow, { color: colors.primary, marginBottom: 0 }]}>
          STORY HIGHLIGHTS
        </Text>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            router.push('/(tabs)/stories' as any);
          }}
          hitSlop={8}
        >
          <Text style={[styles.sectionAction, { color: colors.primary }]}>+ New</Text>
        </Pressable>
      </View>

      {highlights.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 14, paddingVertical: 2 }}
        >
          {highlights.map((h) => (
            <Pressable
              key={h.id}
              onPress={() => {
                if (h.stories.length > 0) {
                  Haptics.selectionAsync();
                  onOpenHighlight(h);
                } else {
                  Alert.alert(h.title, 'No active stories in this highlight yet.');
                }
              }}
              onLongPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                Alert.alert('Delete Highlight', `Remove "${h.title}" from your profile?`, [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => onDeleteHighlight(h.id),
                  },
                ]);
              }}
              style={{ width: 68, alignItems: 'center', gap: 5 }}
            >
              <View
                style={{
                  width: 62,
                  height: 62,
                  borderRadius: 14,
                  borderWidth: 1.5,
                  borderColor: colors.primary,
                  padding: 2,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <UserAvatar
                  url={h.coverUrl || fallbackAvatarUrl}
                  name={h.title}
                  size={54}
                  shape="squircle"
                  showStatusDot={false}
                />
              </View>
              <Text style={{ fontSize: 11.5, fontWeight: '600', color: colors.foreground }} numberOfLines={1}>
                {h.title}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            router.push('/(tabs)/stories' as any);
          }}
          style={styles.emptyFlatRow}
        >
          <Ionicons name="bookmark-outline" size={18} color={colors.mutedForeground} />
          <Text style={[styles.emptyFlatText, { color: colors.mutedForeground }]}>
            Pin favorite stories as Highlights on your profile
          </Text>
          <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
        </Pressable>
      )}
    </View>
  );
}
