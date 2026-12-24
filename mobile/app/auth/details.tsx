import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';

export default function ProfileDetailsPage() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 24);
  const { user, updateProfileDetails } = useAuth();

  const [aboutMe, setAboutMe] = useState(user?.aboutMe || '');

  const PRESET_SKILLS = [
    'Leadership',
    'Product',
    'Communication',
    'Strategy',
    'Technology',
    'Team Building',
    'React Native',
    'System Design',
    'Agile Management',
    'Mentorship',
    'UI/UX',
    'Cloud Architecture',
  ];

  const [selectedSkills, setSelectedSkills] = useState<string[]>(
    user?.skills && user.skills.length > 0 ? user.skills : []
  );

  const [availableSkills, setAvailableSkills] = useState<string[]>(() => {
    const base = [...PRESET_SKILLS];
    if (user?.skills && Array.isArray(user.skills)) {
      for (const s of user.skills) {
        if (s && !base.some((b) => b.toLowerCase() === s.toLowerCase())) {
          base.push(s);
        }
      }
    }
    return base;
  });

  const [newSkill, setNewSkill] = useState('');
  const [isFinishing, setIsFinishing] = useState(false);

  const toggleSkill = (skill: string) => {
    Haptics.selectionAsync();
    if (selectedSkills.includes(skill)) {
      setSelectedSkills(selectedSkills.filter((s) => s !== skill));
    } else {
      setSelectedSkills([...selectedSkills, skill]);
    }
  };

  const handleAddCustomSkill = () => {
    const trimmed = newSkill.trim();
    if (!trimmed) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    // Add to availableSkills list if not present
    setAvailableSkills((prev) => {
      if (prev.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
        return prev;
      }
      return [...prev, trimmed];
    });

    // Add to selectedSkills if not present
    setSelectedSkills((prev) => {
      if (prev.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
        return prev;
      }
      return [...prev, trimmed];
    });

    setNewSkill('');
  };

  const handleFinish = async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setIsFinishing(true);

    await updateProfileDetails({
      aboutMe: aboutMe.trim(),
      skills: selectedSkills,
    });

    setIsFinishing(false);
    router.replace('/(tabs)');
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: topInset + 10, paddingBottom: insets.bottom + 20 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.centerContainer}>
          {/* Brand App Icon & Header */}
          <View style={styles.brandSection}>
            <View style={[styles.iconContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Image
                source={require('@/assets/images/icon.png')}
                style={styles.appIcon}
                resizeMode="contain"
              />
            </View>

            <Text style={[styles.title, { color: colors.foreground }]}>About You & Skills</Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              Complete your team bio and highlight your core skills
            </Text>
          </View>

          <View style={styles.formContainer}>
            {/* 1. About Me Section (Image 3) */}
            <View style={styles.inputGroup}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>ABOUT ME</Text>
                <Text style={[styles.charCount, { color: colors.mutedForeground }]}>
                  {aboutMe.length}/300
                </Text>
              </View>
              <View
                style={[
                  styles.textAreaWrap,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <TextInput
                  value={aboutMe}
                  onChangeText={setAboutMe}
                  placeholder="Share a short bio about what you do..."
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.textArea, { color: colors.foreground }]}
                  multiline
                  numberOfLines={4}
                  maxLength={300}
                  textAlignVertical="top"
                />
              </View>
            </View>

            {/* 2. Skills Section (Image 4) */}
            <View style={styles.inputGroup}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>SKILLS</Text>
                <Text style={[styles.selectedCount, { color: colors.primary }]}>
                  {selectedSkills.length} selected
                </Text>
              </View>

              {/* Skills Pills Grid */}
              <View style={styles.skillsWrap}>
                {availableSkills.map((skill) => {
                  const isSelected = selectedSkills.includes(skill);
                  return (
                    <Pressable
                      key={skill}
                      onPress={() => toggleSkill(skill)}
                      style={({ pressed }) => [
                        styles.skillPill,
                        {
                          backgroundColor: isSelected ? colors.primary : colors.card,
                          borderColor: isSelected ? colors.primary : colors.border,
                          opacity: pressed ? 0.85 : 1,
                        },
                      ]}
                    >
                      {isSelected && (
                        <Ionicons name="checkmark" size={13} color="#FFFFFF" style={{ marginRight: 4 }} />
                      )}
                      <Text
                        style={[
                          styles.skillPillText,
                          {
                            color: isSelected ? '#FFFFFF' : colors.foreground,
                            fontFamily: isSelected ? 'Inter_600SemiBold' : 'Inter_500Medium',
                          },
                        ]}
                      >
                        {skill}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Add Custom Skill Tag Input */}
              <View
                style={[
                  styles.addSkillWrap,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Ionicons name="add-circle-outline" size={18} color={colors.primary} />
                <TextInput
                  value={newSkill}
                  onChangeText={setNewSkill}
                  placeholder="Add another skill..."
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.addSkillInput, { color: colors.foreground }]}
                  onSubmitEditing={handleAddCustomSkill}
                  returnKeyType="done"
                />
                {newSkill.trim().length > 0 && (
                  <Pressable
                    onPress={handleAddCustomSkill}
                    style={[styles.addBtn, { backgroundColor: colors.primary }]}
                  >
                    <Text style={styles.addBtnText}>Add</Text>
                  </Pressable>
                )}
              </View>
            </View>

            {/* Complete Setup & Launch Button */}
            <Pressable
              onPress={handleFinish}
              disabled={isFinishing}
              style={({ pressed }) => [
                styles.primaryBtn,
                { opacity: pressed || isFinishing ? 0.85 : 1 },
              ]}
            >
              <LinearGradient
                colors={[colors.primary, '#f05a47']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.btnGradient}
              >
                <Text style={styles.primaryBtnText}>
                  {isFinishing ? 'Launching Workspace...' : 'Launch MiniChat'}
                </Text>
                <Ionicons name="rocket-outline" size={18} color="#FFFFFF" />
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  centerContainer: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  brandSection: {
    alignItems: 'center',
    marginBottom: 20,
  },
  iconContainer: {
    width: 68,
    height: 68,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
    marginBottom: 12,
  },
  appIcon: {
    width: 50,
    height: 50,
    borderRadius: 14,
  },
  title: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 24,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 310,
    lineHeight: 18,
  },
  formContainer: {
    gap: 18,
  },
  inputGroup: {
    gap: 8,
  },
  avatarCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 16,
  },
  squircleAvatarWrap: {
    width: 82,
    height: 82,
    borderRadius: 22,
    borderWidth: 1.5,
    overflow: 'hidden',
    position: 'relative',
  },
  squircleImage: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
  },
  squirclePlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 24,
    height: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 4,
  },
  avatarActionsCol: {
    flex: 1,
    justifyContent: 'center',
    gap: 4,
  },
  avatarHintTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    letterSpacing: -0.2,
  },
  avatarHintSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginBottom: 6,
  },
  avatarBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  photoActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  photoActionBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inputLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 1.1,
  },
  charCount: {
    fontFamily: 'RobotoMono_600SemiBold',
    fontSize: 11,
  },
  selectedCount: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11.5,
  },
  textAreaWrap: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    minHeight: 110,
  },
  textArea: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 21,
    height: 90,
  },
  skillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  skillPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  skillPillText: {
    fontSize: 13,
  },
  addSkillWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    gap: 10,
    marginTop: 4,
  },
  addSkillInput: {
    flex: 1,
    height: '100%',
    fontFamily: 'Inter_400Regular',
    fontSize: 13.5,
  },
  addBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  addBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    color: '#FFFFFF',
  },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 8,
  },
  btnGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
});
