import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { SUGGESTED_INTERESTS } from './profileConstants';
import { profileStyles as styles } from './profileStyles';

interface ProfileInterestsSectionProps {
  interests: string[];
  onAddInterest: (rawValue: string) => void;
  onRemoveInterest: (interest: string) => void;
}

export function ProfileInterestsSection({
  interests,
  onAddInterest,
  onRemoveInterest,
}: ProfileInterestsSectionProps) {
  const colors = useColors();
  const [showInlineInterestInput, setShowInlineInterestInput] = useState(false);
  const [inlineInterestDraft, setInlineInterestDraft] = useState('');

  const availableSuggestions = useMemo(
    () =>
      SUGGESTED_INTERESTS.filter(
        (topic) => !interests.some((existing) => existing.toLowerCase() === topic.toLowerCase()),
      ),
    [interests],
  );

  const handleSubmitDraft = () => {
    const cleaned = inlineInterestDraft.trim();
    if (!cleaned) return;
    onAddInterest(cleaned);
    setInlineInterestDraft('');
  };

  return (
    <View style={[styles.flatSection, { borderBottomColor: colors.border }]}>
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionEyebrow, { color: colors.primary, marginBottom: 0 }]}>
          INTERESTS &amp; TOPICS
        </Text>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            setShowInlineInterestInput((prev) => !prev);
          }}
          hitSlop={8}
        >
          <Text style={[styles.sectionAction, { color: colors.primary }]}>
            {showInlineInterestInput ? 'Done' : '+ Add'}
          </Text>
        </Pressable>
      </View>

      {interests.length > 0 ? (
        <View style={styles.interestsWrap}>
          {interests.map((topic) => (
            <View
              key={topic}
              style={[
                styles.interestChip,
                {
                  backgroundColor: `${colors.primary}14`,
                  borderColor: `${colors.primary}30`,
                },
              ]}
            >
              <Text style={[styles.interestChipText, { color: colors.foreground }]}>{topic}</Text>
              <Pressable
                onPress={() => onRemoveInterest(topic)}
                hitSlop={6}
                accessibilityLabel={`Remove ${topic}`}
              >
                <Ionicons name="close" size={13} color={colors.mutedForeground} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : !showInlineInterestInput ? (
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            setShowInlineInterestInput(true);
          }}
          style={styles.emptyFlatRow}
        >
          <Ionicons name="rocket-outline" size={18} color={colors.mutedForeground} />
          <Text style={[styles.emptyFlatText, { color: colors.mutedForeground }]}>
            Add your interests &amp; topics
          </Text>
          <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
        </Pressable>
      ) : null}

      {showInlineInterestInput && (
        <View style={styles.interestEditorBox}>
          <View style={[styles.interestInputRow, { borderBottomColor: colors.border }]}>
            <Ionicons name="rocket-outline" size={16} color={colors.primary} />
            <TextInput
              style={[styles.interestInput, { color: colors.foreground }]}
              value={inlineInterestDraft}
              onChangeText={setInlineInterestDraft}
              placeholder="Type an interest (e.g. Music, Tech, Travel)"
              placeholderTextColor={colors.mutedForeground}
              returnKeyType="done"
              onSubmitEditing={handleSubmitDraft}
            />
            <Pressable
              onPress={handleSubmitDraft}
              disabled={!inlineInterestDraft.trim()}
              style={[
                styles.inlineAddBtn,
                {
                  backgroundColor: inlineInterestDraft.trim() ? colors.primary : colors.border,
                  marginBottom: 0,
                },
              ]}
            >
              <Ionicons name="checkmark" size={15} color="#FFFFFF" />
            </Pressable>
          </View>

          {availableSuggestions.length > 0 && (
            <View style={styles.suggestedInterestsWrap}>
              {availableSuggestions.slice(0, 8).map((topic) => (
                <Pressable
                  key={topic}
                  onPress={() => onAddInterest(topic)}
                  style={({ pressed }) => [
                    styles.suggestedChip,
                    {
                      borderColor: colors.border,
                      backgroundColor: pressed ? colors.card : 'transparent',
                    },
                  ]}
                >
                  <Ionicons name="add" size={13} color={colors.primary} />
                  <Text style={[styles.suggestedChipText, { color: colors.mutedForeground }]}>
                    {topic}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      )}
    </View>
  );
}
