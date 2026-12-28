import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { type EducationEntry } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import { profileStyles as styles } from './profileStyles';

interface ProfileEducationSectionProps {
  education: EducationEntry[];
  onOpenEdit: () => void;
}

export function ProfileEducationSection({
  education,
  onOpenEdit,
}: ProfileEducationSectionProps) {
  const colors = useColors();

  return (
    <View style={[styles.flatSection, { borderBottomColor: colors.border }]}>
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionEyebrow, { color: colors.primary, marginBottom: 0 }]}>EDUCATION</Text>
        <Pressable onPress={onOpenEdit} hitSlop={8}>
          <Text style={[styles.sectionAction, { color: colors.primary }]}>
            {education.length > 0 ? 'Edit' : '+ Add'}
          </Text>
        </Pressable>
      </View>

      {education.length > 0 ? (
        <View style={styles.flatList}>
          {education.map((edu, idx) => (
            <View
              key={`${edu.school}-${idx}`}
              style={[
                styles.flatRow,
                idx < education.length - 1 && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.border,
                },
              ]}
            >
              <Ionicons name="school-outline" size={19} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.flatRowTitle, { color: colors.foreground }]}>
                  {edu.school}
                </Text>
                {(edu.degree || edu.year) && (
                  <Text style={[styles.flatRowSub, { color: colors.mutedForeground }]}>
                    {[edu.degree, edu.year].filter(Boolean).join(' · ')}
                  </Text>
                )}
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Pressable onPress={onOpenEdit} style={styles.emptyFlatRow}>
          <Ionicons name="school-outline" size={18} color={colors.mutedForeground} />
          <Text style={[styles.emptyFlatText, { color: colors.mutedForeground }]}>
            Add your school, university, or degree
          </Text>
          <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
        </Pressable>
      )}
    </View>
  );
}
