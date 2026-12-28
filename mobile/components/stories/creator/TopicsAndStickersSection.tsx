import { Text, TextInput } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import { STORY_TOPICS } from '@/services/storyService';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

export interface TopicsAndStickersSectionProps {
  selectedTopics: string[];
  showPollEditor: boolean;
  pollQuestion: string;
  pollOptA: string;
  pollOptB: string;
  showLocationSticker: boolean;
  locationStickerText: string;
  showMentionSticker: boolean;
  mentionStickerHandle: string;
  userLocation?: string;
  onToggleTopic: (topicId: string) => void;
  onTogglePollEditor: () => void;
  onChangePollQuestion: (v: string) => void;
  onChangePollOptA: (v: string) => void;
  onChangePollOptB: (v: string) => void;
  onToggleLocationSticker: () => void;
  onChangeLocationStickerText: (v: string) => void;
  onToggleMentionSticker: () => void;
  onChangeMentionStickerHandle: (v: string) => void;
}

export function TopicsAndStickersSection({
  selectedTopics,
  showPollEditor,
  pollQuestion,
  pollOptA,
  pollOptB,
  showLocationSticker,
  locationStickerText,
  showMentionSticker,
  mentionStickerHandle,
  userLocation,
  onToggleTopic,
  onTogglePollEditor,
  onChangePollQuestion,
  onChangePollOptA,
  onChangePollOptB,
  onToggleLocationSticker,
  onChangeLocationStickerText,
  onToggleMentionSticker,
  onChangeMentionStickerHandle,
}: TopicsAndStickersSectionProps) {
  const colors = useColors();

  return (
    <View style={{ marginTop: 14, gap: 10, paddingBottom: 72 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 11.5, fontWeight: '700', letterSpacing: 0.9, color: colors.mutedForeground }}>
          TOPICS &amp; STICKERS
        </Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              onTogglePollEditor();
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 9,
              paddingVertical: 4,
              borderRadius: 999,
              backgroundColor: showPollEditor ? `${colors.primary}22` : colors.card,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: showPollEditor ? colors.primary : colors.border,
            }}
          >
            <Ionicons name="stats-chart-outline" size={12} color={showPollEditor ? colors.primary : colors.foreground} />
            <Text style={{ fontSize: 11.5, fontWeight: '600', color: showPollEditor ? colors.primary : colors.foreground }}>
              Poll
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              if (!showLocationSticker && !locationStickerText && userLocation) {
                onChangeLocationStickerText(userLocation);
              }
              onToggleLocationSticker();
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 9,
              paddingVertical: 4,
              borderRadius: 999,
              backgroundColor: showLocationSticker ? `${colors.primary}22` : colors.card,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: showLocationSticker ? colors.primary : colors.border,
            }}
          >
            <Ionicons
              name="location-outline"
              size={12}
              color={showLocationSticker ? colors.primary : colors.foreground}
            />
            <Text
              style={{ fontSize: 11.5, fontWeight: '600', color: showLocationSticker ? colors.primary : colors.foreground }}
            >
              Place
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              onToggleMentionSticker();
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 9,
              paddingVertical: 4,
              borderRadius: 999,
              backgroundColor: showMentionSticker ? `${colors.primary}22` : colors.card,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: showMentionSticker ? colors.primary : colors.border,
            }}
          >
            <Ionicons name="at-outline" size={12} color={showMentionSticker ? colors.primary : colors.foreground} />
            <Text
              style={{ fontSize: 11.5, fontWeight: '600', color: showMentionSticker ? colors.primary : colors.foreground }}
            >
              Tag
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
        {STORY_TOPICS.map((t) => {
          const active = selectedTopics.includes(t.id);
          return (
            <Pressable
              key={t.id}
              onPress={() => {
                Haptics.selectionAsync();
                onToggleTopic(t.id);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: active ? colors.primary : colors.card,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: active ? colors.primary : colors.border,
              }}
            >
              <Text style={{ fontSize: 12 }}>{t.emoji}</Text>
              <Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#FFFFFF' : colors.foreground }}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {showPollEditor && (
        <View
          style={{
            backgroundColor: colors.card,
            borderRadius: 12,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.border,
            padding: 10,
            gap: 8,
          }}
        >
          <TextInput
            style={{
              fontSize: 13.5,
              fontWeight: '600',
              color: colors.foreground,
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: colors.border,
              paddingBottom: 6,
            }}
            value={pollQuestion}
            onChangeText={onChangePollQuestion}
            placeholder="Ask a poll question (e.g. Jollof or Waakye?)"
            placeholderTextColor={colors.mutedForeground}
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              style={{
                flex: 1,
                fontSize: 13,
                color: colors.foreground,
                backgroundColor: colors.background,
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 6,
              }}
              value={pollOptA}
              onChangeText={onChangePollOptA}
              placeholder="Option 1"
              placeholderTextColor={colors.mutedForeground}
            />
            <TextInput
              style={{
                flex: 1,
                fontSize: 13,
                color: colors.foreground,
                backgroundColor: colors.background,
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 6,
              }}
              value={pollOptB}
              onChangeText={onChangePollOptB}
              placeholder="Option 2"
              placeholderTextColor={colors.mutedForeground}
            />
          </View>
        </View>
      )}

      {showLocationSticker && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: colors.card,
            borderRadius: 10,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.border,
            paddingHorizontal: 10,
            paddingVertical: 7,
          }}
        >
          <Ionicons name="location" size={15} color={colors.primary} />
          <TextInput
            style={{ flex: 1, fontSize: 13.5, color: colors.foreground }}
            value={locationStickerText}
            onChangeText={onChangeLocationStickerText}
            placeholder="Add location sticker (e.g. Accra, Ghana)"
            placeholderTextColor={colors.mutedForeground}
          />
        </View>
      )}

      {showMentionSticker && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: colors.card,
            borderRadius: 10,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.border,
            paddingHorizontal: 10,
            paddingVertical: 7,
          }}
        >
          <Ionicons name="at" size={15} color={colors.primary} />
          <TextInput
            style={{ flex: 1, fontSize: 13.5, color: colors.foreground }}
            value={mentionStickerHandle}
            onChangeText={onChangeMentionStickerHandle}
            placeholder="Mention someone (@username)"
            placeholderTextColor={colors.mutedForeground}
            autoCapitalize="none"
          />
        </View>
      )}
    </View>
  );
}

