import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { AvailabilityPopover } from '@/components/AvailabilityPopover';
import { FloatingSaveButton } from '@/components/FloatingSaveButton';
import { UserAvatar } from '@/components/common/UserAvatar';
import { normalizeServerMediaUrl } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import {
  detectSocialPlatform,
  formatSocialDisplayHost,
  getSocialPlatformMeta,
  normalizeSocialUrl,
  SOCIAL_PLATFORMS,
} from '@/utils/socialLinks';
import { SUGGESTED_INTERESTS, type ProfileState } from './profileConstants';
import { profileStyles as styles } from './profileStyles';

interface ProfileEditModalProps {
  visible: boolean;
  bottomInset: number;
  editForm: ProfileState;
  setEditForm: React.Dispatch<React.SetStateAction<ProfileState>>;
  savingProfile: boolean;
  uploadingCover: boolean;
  uploadingAvatar: boolean;
  detectingLocation: boolean;
  onClose: () => void;
  onSave: () => void;
  onPickCover: () => void;
  onPickAvatar: () => void;
  onDetectLocation: () => void;
}

export function ProfileEditModal({
  visible,
  bottomInset,
  editForm,
  setEditForm,
  savingProfile,
  uploadingCover,
  uploadingAvatar,
  detectingLocation,
  onClose,
  onSave,
  onPickCover,
  onPickAvatar,
  onDetectLocation,
}: ProfileEditModalProps) {
  const colors = useColors();
  const isDark = colors.scheme === 'dark';

  // Education draft inputs inside Edit Modal
  const [showEduForm, setShowEduForm] = useState(false);
  const [eduSchool, setEduSchool] = useState('');
  const [eduDegree, setEduDegree] = useState('');
  const [eduYear, setEduYear] = useState('');

  // Social link draft inputs inside Edit Modal
  const [showSocialForm, setShowSocialForm] = useState(false);
  const [socialUrlDraft, setSocialUrlDraft] = useState('');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('instagram');

  // Interest draft inside Edit Modal
  const [editInterestDraft, setEditInterestDraft] = useState('');

  useEffect(() => {
    if (visible) {
      setEditInterestDraft('');
      setShowEduForm(false);
      setEduSchool('');
      setEduDegree('');
      setEduYear('');
      setShowSocialForm(false);
      setSocialUrlDraft('');
      setSelectedPlatform('instagram');
    }
  }, [visible]);

  const availableEditSuggestions = useMemo(
    () =>
      SUGGESTED_INTERESTS.filter(
        (topic) => !editForm.interests.some((existing) => existing.toLowerCase() === topic.toLowerCase()),
      ),
    [editForm.interests],
  );

  const handleAddEditInterest = (rawValue?: string) => {
    const cleaned = (rawValue ?? editInterestDraft).trim();
    if (!cleaned) return;
    if (editForm.interests.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
      setEditInterestDraft('');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditForm((prev) => ({ ...prev, interests: [...prev.interests, cleaned] }));
    if (rawValue === undefined) setEditInterestDraft('');
  };

  const handleRemoveEditInterest = (interestToRemove: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditForm((prev) => ({
      ...prev,
      interests: prev.interests.filter((item) => item !== interestToRemove),
    }));
  };

  const handleAddEducation = () => {
    const school = eduSchool.trim();
    if (!school) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditForm((prev) => ({
      ...prev,
      education: [
        ...prev.education,
        {
          school,
          degree: eduDegree.trim() || undefined,
          year: eduYear.trim() || undefined,
        },
      ],
    }));
    setEduSchool('');
    setEduDegree('');
    setEduYear('');
    setShowEduForm(false);
  };

  const handleRemoveEducation = (index: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditForm((prev) => ({
      ...prev,
      education: prev.education.filter((_, idx) => idx !== index),
    }));
  };

  const handleSocialUrlChange = (text: string) => {
    setSocialUrlDraft(text);
    const detected = detectSocialPlatform(text);
    if (detected !== 'website' || text.includes('.')) {
      setSelectedPlatform(detected);
    }
  };

  const handleAddSocialLink = () => {
    const normalized = normalizeSocialUrl(socialUrlDraft);
    if (!normalized) return;
    const detected = detectSocialPlatform(normalized);
    const platform = detected !== 'website' ? detected : selectedPlatform;
    const meta = getSocialPlatformMeta(platform, normalized);

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditForm((prev) => {
      const next = prev.socialLinks.filter(
        (item) => item.url.toLowerCase() !== normalized.toLowerCase(),
      );
      return {
        ...prev,
        socialLinks: [...next, { platform: meta.id, url: normalized, label: meta.label }],
      };
    });
    setSocialUrlDraft('');
    setShowSocialForm(false);
  };

  const handleRemoveSocialLink = (index: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditForm((prev) => ({
      ...prev,
      socialLinks: prev.socialLinks.filter((_, idx) => idx !== index),
    }));
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: colors.background }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: bottomInset + 96 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Full-Bleed Cover to the Very Top + Floating Header + Borderless Squircle Avatar */}
          <View style={styles.editMediaPreview}>
            <Pressable
              onPress={onPickCover}
              style={styles.editCoverBox}
            >
              {editForm.coverUrl ? (
                <Image
                  source={{ uri: normalizeServerMediaUrl(editForm.coverUrl) || editForm.coverUrl }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={0}
                />
              ) : (
                <LinearGradient
                  colors={isDark ? ['#1E293B', '#334155'] : ['#1F2937', '#374151']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
              )}
              <LinearGradient
                colors={['rgba(0,0,0,0.42)', 'rgba(0,0,0,0.08)', 'rgba(0,0,0,0.38)']}
                locations={[0, 0.5, 1]}
                style={StyleSheet.absoluteFill}
              />

              {/* Floating Title & Close Button on Top of Cover */}
              <View style={styles.editFloatingHeader}>
                <Text style={styles.editFloatingTitle}>Edit Profile</Text>
                <View style={styles.floatingRightGroup}>
                  {Boolean(editForm.coverUrl) && (
                    <Pressable
                      onPress={() => setEditForm((p) => ({ ...p, coverUrl: '' }))}
                      style={styles.glassCircleBtn}
                      hitSlop={8}
                    >
                      <Ionicons name="trash-outline" size={16} color={colors.primary} />
                    </Pressable>
                  )}
                  <Pressable
                    onPress={onClose}
                    style={({ pressed }) => [styles.glassCircleBtn, { opacity: pressed ? 0.7 : 1 }]}
                    hitSlop={8}
                    accessibilityLabel="Close"
                  >
                    <Ionicons name="close" size={20} color={colors.primary} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.editCoverOverlay}>
                {uploadingCover ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="image-outline" size={17} color="#FFFFFF" />
                    <Text style={styles.editCoverOverlayText}>
                      {editForm.coverUrl ? 'Change background image' : 'Add background image'}
                    </Text>
                  </>
                )}
              </View>
            </Pressable>

            <Pressable
              onPress={onPickAvatar}
              style={styles.editSquircleAvatarWrap}
            >
              <View
                style={[
                  styles.squircleAvatarFrame,
                  { borderColor: colors.background, backgroundColor: colors.card },
                ]}
              >
                <UserAvatar
                  url={editForm.avatarUrl}
                  name={editForm.name || 'User'}
                  size={84}
                  shape="squircle"
                  borderRadius={18}
                  showStatusDot={false}
                />
              </View>
              <View style={[styles.avatarCameraBadge, { backgroundColor: colors.primary, borderColor: colors.background }]}>
                {uploadingAvatar ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="camera" size={13} color="#FFFFFF" />
                )}
              </View>
            </Pressable>
          </View>

          {/* Basic Identity Fields */}
          <View style={styles.formSection}>
            <Text style={[styles.formSectionTitle, { color: colors.mutedForeground }]}>
              PROFILE DETAILS
            </Text>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Full Name</Text>
              <TextInput
                style={[styles.lineInput, { borderBottomColor: colors.border, color: colors.foreground }]}
                value={editForm.name}
                onChangeText={(name) => setEditForm((p) => ({ ...p, name }))}
                placeholder="Your full name"
                placeholderTextColor={colors.mutedForeground}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Username</Text>
              <TextInput
                style={[styles.lineInput, { borderBottomColor: colors.border, color: colors.foreground }]}
                value={editForm.handle}
                onChangeText={(handle) => setEditForm((p) => ({ ...p, handle }))}
                placeholder="@username"
                autoCapitalize="none"
                placeholderTextColor={colors.mutedForeground}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Bio</Text>
              <View style={[styles.bioInputWrap, { borderBottomColor: colors.border }]}>
                <TextInput
                  style={[styles.lineInputNoBorder, styles.textArea, { color: colors.foreground }]}
                  value={editForm.bio}
                  onChangeText={(bio) => setEditForm((p) => ({ ...p, bio: bio.slice(0, 200) }))}
                  placeholder="Write a short bio about yourself"
                  placeholderTextColor={colors.mutedForeground}
                  multiline
                  maxLength={200}
                />
                <Text style={[styles.bioCounter, { color: colors.mutedForeground }]}>
                  {editForm.bio.length}/200
                </Text>
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Phone Number</Text>
              <TextInput
                style={[styles.lineInput, { borderBottomColor: colors.border, color: colors.foreground }]}
                value={editForm.phone}
                onChangeText={(phone) => setEditForm((p) => ({ ...p, phone }))}
                placeholder="+233 ..."
                keyboardType="phone-pad"
                placeholderTextColor={colors.mutedForeground}
              />
            </View>

            <View style={styles.fieldGroup}>
              <View style={styles.fieldLabelRow}>
                <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Location</Text>
                <Pressable
                  onPress={onDetectLocation}
                  disabled={detectingLocation}
                  style={styles.detectLocationBtn}
                  hitSlop={8}
                >
                  {detectingLocation ? (
                    <ActivityIndicator size="small" color={colors.primary} style={{ transform: [{ scale: 0.75 }] }} />
                  ) : (
                    <Ionicons name="locate-outline" size={14} color={colors.mutedForeground} />
                  )}
                  <Text style={[styles.detectLocationBtnText, { color: colors.primary }]}>
                    {detectingLocation ? 'Detecting…' : 'Use current'}
                  </Text>
                </Pressable>
              </View>
              <TextInput
                style={[styles.lineInput, { borderBottomColor: colors.border, color: colors.foreground }]}
                value={editForm.location}
                onChangeText={(location) => setEditForm((p) => ({ ...p, location }))}
                placeholder="City, Country"
                placeholderTextColor={colors.mutedForeground}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Website</Text>
              <TextInput
                style={[styles.lineInput, { borderBottomColor: colors.border, color: colors.foreground }]}
                value={editForm.website}
                onChangeText={(website) => setEditForm((p) => ({ ...p, website }))}
                placeholder="https://yoursite.com"
                autoCapitalize="none"
                keyboardType="url"
                placeholderTextColor={colors.mutedForeground}
              />
            </View>

            <View style={styles.fieldGroup}>
              <View style={[styles.dropdownTriggerRow, { borderBottomColor: colors.border }]}>
                <Text style={[styles.fieldLabel, { color: colors.mutedForeground, marginBottom: 0 }]}>
                  Availability
                </Text>
                <AvailabilityPopover
                  value={editForm.availabilityStatus}
                  onChange={(next) => setEditForm((p) => ({ ...p, availabilityStatus: next }))}
                  align="right"
                />
              </View>
            </View>
          </View>

          {/* Interests & Topics Editor */}
          <View style={styles.formSection}>
            <Text style={[styles.formSectionTitle, { color: colors.mutedForeground }]}>
              INTERESTS &amp; TOPICS
            </Text>

            {editForm.interests.length > 0 && (
              <View style={styles.interestsWrap}>
                {editForm.interests.map((topic) => (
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
                    <Pressable onPress={() => handleRemoveEditInterest(topic)} hitSlop={6}>
                      <Ionicons name="close" size={13} color={colors.mutedForeground} />
                    </Pressable>
                  </View>
                ))}
              </View>
            )}

            <View style={[styles.interestInputRow, { borderBottomColor: colors.border }]}>
              <Ionicons name="rocket-outline" size={16} color={colors.primary} />
              <TextInput
                style={[styles.interestInput, { color: colors.foreground }]}
                value={editInterestDraft}
                onChangeText={setEditInterestDraft}
                placeholder="Add an interest or topic"
                placeholderTextColor={colors.mutedForeground}
                returnKeyType="done"
                onSubmitEditing={() => handleAddEditInterest()}
              />
              <Pressable
                onPress={() => handleAddEditInterest()}
                disabled={!editInterestDraft.trim()}
                style={[
                  styles.inlineAddBtn,
                  {
                    backgroundColor: editInterestDraft.trim() ? colors.primary : colors.border,
                    marginBottom: 0,
                  },
                ]}
              >
                <Ionicons name="checkmark" size={15} color="#FFFFFF" />
              </Pressable>
            </View>

            {availableEditSuggestions.length > 0 && (
              <View style={styles.suggestedInterestsWrap}>
                {availableEditSuggestions.slice(0, 8).map((topic) => (
                  <Pressable
                    key={topic}
                    onPress={() => handleAddEditInterest(topic)}
                    style={[styles.suggestedChip, { borderColor: colors.border }]}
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

          {/* Education Editor */}
          <View style={styles.formSection}>
            <View style={styles.formSectionHeaderRow}>
              <Text style={[styles.formSectionTitle, { color: colors.mutedForeground }]}>
                EDUCATION
              </Text>
              {!showEduForm && (
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setShowEduForm(true);
                  }}
                  style={styles.addToggleBtn}
                  hitSlop={8}
                >
                  <Ionicons name="add" size={18} color={colors.primary} />
                  <Text style={[styles.addToggleText, { color: colors.primary }]}>Add</Text>
                </Pressable>
              )}
            </View>

            {editForm.education.map((edu, idx) => (
              <View
                key={`${edu.school}-${idx}`}
                style={[styles.addedChipRow, { borderBottomColor: colors.border }]}
              >
                <Ionicons name="school-outline" size={18} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.flatRowTitle, { color: colors.foreground }]}>{edu.school}</Text>
                  {(edu.degree || edu.year) && (
                    <Text style={[styles.flatRowSub, { color: colors.mutedForeground }]}>
                      {[edu.degree, edu.year].filter(Boolean).join(' · ')}
                    </Text>
                  )}
                </View>
                <Pressable onPress={() => handleRemoveEducation(idx)} hitSlop={8}>
                  <Ionicons name="close-circle" size={20} color={colors.mutedForeground} />
                </Pressable>
              </View>
            ))}

            {showEduForm && (
              <View style={styles.subFormWrap}>
                <TextInput
                  style={[styles.lineInput, { borderBottomColor: colors.border, color: colors.foreground }]}
                  value={eduSchool}
                  onChangeText={setEduSchool}
                  placeholder="School or University"
                  placeholderTextColor={colors.mutedForeground}
                  autoFocus
                />
                <TextInput
                  style={[styles.lineInput, { borderBottomColor: colors.border, color: colors.foreground }]}
                  value={eduDegree}
                  onChangeText={setEduDegree}
                  placeholder="Degree or Field of Study (optional)"
                  placeholderTextColor={colors.mutedForeground}
                />
                <View style={[styles.subInputRow, { borderBottomColor: colors.border }]}>
                  <TextInput
                    style={[styles.lineInputNoBorder, { flex: 1, color: colors.foreground }]}
                    value={eduYear}
                    onChangeText={setEduYear}
                    placeholder="Year (e.g. 2021 – 2025)"
                    placeholderTextColor={colors.mutedForeground}
                  />
                  <Pressable
                    onPress={() => {
                      setShowEduForm(false);
                      setEduSchool('');
                      setEduDegree('');
                      setEduYear('');
                    }}
                    hitSlop={8}
                    style={{ paddingHorizontal: 6, marginBottom: 4 }}
                  >
                    <Ionicons name="close" size={18} color={colors.mutedForeground} />
                  </Pressable>
                  <Pressable
                    onPress={handleAddEducation}
                    disabled={!eduSchool.trim()}
                    style={[
                      styles.inlineAddBtn,
                      { backgroundColor: eduSchool.trim() ? colors.primary : colors.border },
                    ]}
                  >
                    <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                  </Pressable>
                </View>
              </View>
            )}
          </View>

          {/* Social Accounts Editor */}
          <View style={styles.formSection}>
            <View style={styles.formSectionHeaderRow}>
              <Text style={[styles.formSectionTitle, { color: colors.mutedForeground }]}>
                SOCIAL ACCOUNTS
              </Text>
              {!showSocialForm && (
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setShowSocialForm(true);
                  }}
                  style={styles.addToggleBtn}
                  hitSlop={8}
                >
                  <Ionicons name="add" size={18} color={colors.primary} />
                  <Text style={[styles.addToggleText, { color: colors.primary }]}>Add</Text>
                </Pressable>
              )}
            </View>

            {editForm.socialLinks.map((item, idx) => {
              const meta = getSocialPlatformMeta(item.platform, item.url);
              const iconColor =
                isDark && (meta.color === '#111827' || meta.color === '#24292F')
                  ? '#F8FAFC'
                  : meta.color;
              return (
                <View
                  key={`${item.platform}-${idx}`}
                  style={[styles.addedChipRow, { borderBottomColor: colors.border }]}
                >
                  <Ionicons name={meta.icon} size={20} color={iconColor} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.flatRowTitle, { color: colors.foreground }]}>{meta.label}</Text>
                    <Text style={[styles.flatRowSub, { color: colors.mutedForeground }]} numberOfLines={1}>
                      {formatSocialDisplayHost(item.url)}
                    </Text>
                  </View>
                  <Pressable onPress={() => handleRemoveSocialLink(idx)} hitSlop={8}>
                    <Ionicons name="close-circle" size={20} color={colors.mutedForeground} />
                  </Pressable>
                </View>
              );
            })}

            {showSocialForm && (
              <>
                <Text style={[styles.helperHint, { color: colors.mutedForeground }]}>
                  Paste any social profile link — only the app icon appears on your profile.
                </Text>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.platformChipsRow}
                >
                  {SOCIAL_PLATFORMS.map((plat) => {
                    const active = selectedPlatform === plat.id;
                    const iconColor =
                      active
                        ? '#FFFFFF'
                        : isDark && (plat.color === '#111827' || plat.color === '#24292F')
                          ? '#F8FAFC'
                          : plat.color;
                    return (
                      <Pressable
                        key={plat.id}
                        onPress={() => {
                          Haptics.selectionAsync();
                          setSelectedPlatform(plat.id);
                        }}
                        style={[
                          styles.platformChip,
                          {
                            backgroundColor: active ? colors.primary : colors.card,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Ionicons name={plat.icon} size={15} color={iconColor} />
                        <Text
                          style={[
                            styles.platformChipText,
                            { color: active ? '#FFFFFF' : colors.foreground },
                          ]}
                        >
                          {plat.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View style={[styles.socialInputRow, { borderBottomColor: colors.border }]}>
                  <Ionicons
                    name={getSocialPlatformMeta(selectedPlatform, socialUrlDraft).icon}
                    size={18}
                    color={colors.primary}
                  />
                  <TextInput
                    style={[styles.socialInput, { color: colors.foreground }]}
                    value={socialUrlDraft}
                    onChangeText={handleSocialUrlChange}
                    placeholder={getSocialPlatformMeta(selectedPlatform).placeholder}
                    placeholderTextColor={colors.mutedForeground}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    returnKeyType="done"
                    onSubmitEditing={handleAddSocialLink}
                    autoFocus
                  />
                  <Pressable
                    onPress={() => {
                      setShowSocialForm(false);
                      setSocialUrlDraft('');
                    }}
                    hitSlop={8}
                    style={{ paddingHorizontal: 4 }}
                  >
                    <Ionicons name="close" size={18} color={colors.mutedForeground} />
                  </Pressable>
                  <Pressable
                    onPress={handleAddSocialLink}
                    disabled={!socialUrlDraft.trim()}
                    style={[
                      styles.inlineAddBtn,
                      { backgroundColor: socialUrlDraft.trim() ? colors.primary : colors.border },
                    ]}
                  >
                    <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </ScrollView>

        {/* Floating Bottom-Right Checkmark Save Button */}
        <FloatingSaveButton
          loading={savingProfile}
          onPress={onSave}
          accessibilityLabel="Save profile"
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}
