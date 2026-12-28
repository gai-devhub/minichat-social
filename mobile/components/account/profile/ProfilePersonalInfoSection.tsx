import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { formatSocialDisplayHost } from '@/utils/socialLinks';
import { type ProfileState } from './profileConstants';
import { profileStyles as styles } from './profileStyles';

interface ProfilePersonalInfoSectionProps {
  profile: ProfileState;
  detectingLocation: boolean;
  showPhoneCheck: boolean;
  editingPhoneInline: boolean;
  inlinePhoneDraft: string;
  savingInlinePhone: boolean;
  onDetectLocation: () => void;
  onOpenWebsite: (url: string) => void;
  onChangeInlinePhoneDraft: (val: string) => void;
  onStartEditPhoneInline: () => void;
  onCancelEditPhoneInline: () => void;
  onConfirmPhoneYes: () => void;
  onSaveInlinePhone: () => void;
}

export function ProfilePersonalInfoSection({
  profile,
  detectingLocation,
  showPhoneCheck,
  editingPhoneInline,
  inlinePhoneDraft,
  savingInlinePhone,
  onDetectLocation,
  onOpenWebsite,
  onChangeInlinePhoneDraft,
  onStartEditPhoneInline,
  onCancelEditPhoneInline,
  onConfirmPhoneYes,
  onSaveInlinePhone,
}: ProfilePersonalInfoSectionProps) {
  const colors = useColors();

  return (
    <View style={[styles.flatSection, { borderBottomColor: colors.border }]}>
      <Text style={[styles.sectionEyebrow, { color: colors.primary }]}>PERSONAL INFO</Text>
      <View style={styles.flexGrid}>
        <View style={styles.flexGridRow}>
          {Boolean(profile.phone) && (
            <View style={styles.flexGridItemLeft}>
              <View style={styles.flexItemHeader}>
                <Ionicons name="call-outline" size={14} color={colors.mutedForeground} />
                <Text style={[styles.flexItemLabel, { color: colors.mutedForeground }]}>Mobile</Text>
              </View>
              <Text style={[styles.flexItemValue, { color: colors.foreground }]} numberOfLines={1}>
                {profile.phone}
              </Text>
            </View>
          )}

          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              router.push('/account/qr-code' as any);
            }}
            style={profile.phone ? styles.flexGridItemRight : styles.flexGridItemLeft}
          >
            <View style={styles.flexItemHeader}>
              <Ionicons name="at-outline" size={14} color={colors.mutedForeground} />
              <Text style={[styles.flexItemLabel, { color: colors.mutedForeground }]}>Username</Text>
              <Ionicons name="qr-code-outline" size={13} color={colors.mutedForeground} style={{ marginLeft: 4 }} />
            </View>
            <Text
              style={[
                styles.flexItemValue,
                { color: colors.foreground },
              ]}
              numberOfLines={1}
            >
              {profile.handle || '@username'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.flexGridRow}>
          {Boolean(profile.email) && (
            <View style={styles.flexGridItemLeft}>
              <View style={styles.flexItemHeader}>
                <Ionicons name="mail-outline" size={14} color={colors.mutedForeground} />
                <Text style={[styles.flexItemLabel, { color: colors.mutedForeground }]}>Email</Text>
              </View>
              <Text style={[styles.flexItemValue, { color: colors.foreground }]} numberOfLines={1}>
                {profile.email}
              </Text>
            </View>
          )}

          <Pressable
            onPress={onDetectLocation}
            disabled={detectingLocation}
            style={profile.email ? styles.flexGridItemRight : styles.flexGridItemLeft}
            accessibilityLabel="Detect current location"
          >
            <View style={styles.flexItemHeader}>
              <Ionicons name="location-outline" size={14} color={colors.mutedForeground} />
              <Text style={[styles.flexItemLabel, { color: colors.mutedForeground }]}>Location</Text>
              {detectingLocation ? (
                <ActivityIndicator size="small" color={colors.primary} style={{ marginLeft: 4, transform: [{ scale: 0.7 }] }} />
              ) : (
                <Ionicons name="locate-outline" size={13} color={colors.mutedForeground} style={{ marginLeft: 4 }} />
              )}
            </View>
            <Text
              style={[
                styles.flexItemValue,
                { color: profile.location ? colors.foreground : colors.primary },
              ]}
              numberOfLines={1}
            >
              {detectingLocation ? 'Detecting…' : profile.location || 'Use current location'}
            </Text>
          </Pressable>
        </View>

        {Boolean(profile.website) && (
          <Pressable
            onPress={() => onOpenWebsite(profile.website)}
            style={styles.flexGridItemFull}
          >
            <View style={styles.flexItemHeader}>
              <Ionicons name="globe-outline" size={14} color={colors.mutedForeground} />
              <Text style={[styles.flexItemLabel, { color: colors.mutedForeground }]}>Website</Text>
            </View>
            <Text style={[styles.flexItemValue, { color: colors.primary }]} numberOfLines={1}>
              {formatSocialDisplayHost(profile.website)}
            </Text>
          </Pressable>
        )}
      </View>

      {/* Monthly Phone Number Check-in */}
      {showPhoneCheck && Boolean(profile.phone) && (
        <View style={[styles.phoneCheckStrip, { borderTopColor: colors.border }]}>
          {editingPhoneInline ? (
            <View style={[styles.phoneInlineEditRow, { borderBottomColor: colors.border }]}>
              <Ionicons name="call-outline" size={16} color={colors.primary} />
              <TextInput
                style={[styles.phoneInlineInput, { color: colors.foreground }]}
                value={inlinePhoneDraft}
                onChangeText={onChangeInlinePhoneDraft}
                placeholder="Enter new phone number"
                placeholderTextColor={colors.mutedForeground}
                keyboardType="phone-pad"
                autoFocus
              />
              <Pressable
                onPress={onCancelEditPhoneInline}
                hitSlop={8}
                style={{ paddingHorizontal: 4 }}
              >
                <Ionicons name="close" size={18} color={colors.mutedForeground} />
              </Pressable>
              <Pressable
                onPress={onSaveInlinePhone}
                disabled={savingInlinePhone || !inlinePhoneDraft.trim()}
                style={[
                  styles.inlineAddBtn,
                  {
                    backgroundColor: inlinePhoneDraft.trim() ? colors.primary : colors.border,
                    marginBottom: 0,
                  },
                ]}
              >
                {savingInlinePhone ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                )}
              </Pressable>
            </View>
          ) : (
            <View style={styles.phoneCheckRow}>
              <Text style={[styles.phoneCheckText, { color: colors.mutedForeground }]}>
                Still using <Text style={{ color: colors.foreground, fontWeight: '600' }}>{profile.phone}</Text>?
              </Text>
              <View style={styles.phoneCheckActions}>
                <Pressable onPress={onConfirmPhoneYes} hitSlop={8}>
                  <Text style={[styles.phoneCheckYes, { color: colors.primary }]}>Yes</Text>
                </Pressable>
                <Text style={{ color: colors.border }}>·</Text>
                <Pressable
                  onPress={onStartEditPhoneInline}
                  hitSlop={8}
                >
                  <Text style={[styles.phoneCheckNo, { color: colors.mutedForeground }]}>Update</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      )}
    </View>
  );
}
