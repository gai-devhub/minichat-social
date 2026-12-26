import { Text, useThemePreference } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MiniChatAppIcon, resolveAppIconId } from '@/components/common/AppIcons';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { useActiveOccasion } from '@/components/common/SeasonalDecor';
import { useColors } from '@/hooks/useColors';

const LANGUAGES = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'pt', label: 'Portuguese', native: 'Português' },
  { code: 'de', label: 'German', native: 'Deutsch' },
  { code: 'ar', label: 'Arabic', native: 'العربية' },
];

const HIGHLIGHTS: Array<{
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  desc: string;
}> = [
  {
    icon: 'chatbubbles-outline',
    title: 'Private Chats & Groups',
    desc: 'Instant messaging, voice notes, polls & channels',
  },
  {
    icon: 'videocam-outline',
    title: 'Voice & Video Calls',
    desc: 'Clear 1-on-1 and group calls across devices',
  },
  {
    icon: 'sparkles-outline',
    title: 'Custom Status Stories',
    desc: 'Share photos, videos & moments with your own expiry duration',
  },
  {
    icon: 'cloud-done-outline',
    title: 'Encrypted Cloud Backups',
    desc: 'Save & restore chats via iCloud or Google Drive',
  },
];

export default function WelcomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { systemPrefs } = useThemePreference();
  const activeOccasion = useActiveOccasion();
  const resolvedIcon = resolveAppIconId(systemPrefs.appIcon ?? 'auto', activeOccasion?.id ?? null);

  const [selectedLang, setSelectedLang] = useState(LANGUAGES[0]);
  const [langModalVisible, setLangModalVisible] = useState(false);

  const handleOpenTermsToAgree = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({ pathname: '/auth/terms' as any, params: { agree: '1' } });
  };

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: colors.background,
          paddingTop: Math.max(insets.top, 24),
          paddingBottom: Math.max(insets.bottom, 24),
        },
      ]}
    >
      {/* Top Language Selector */}
      <View style={styles.topRow}>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            setLangModalVisible(true);
          }}
          style={({ pressed }) => [styles.langBtn, { opacity: pressed ? 0.65 : 1 }]}
        >
          <Ionicons name="globe-outline" size={15} color={colors.mutedForeground} />
          <Text style={[styles.langText, { color: colors.foreground }]}>
            {selectedLang.native}
          </Text>
          <Ionicons name="chevron-down" size={14} color={colors.mutedForeground} />
        </Pressable>
      </View>

      {/* Clean Top-Aligned Hero */}
      <View style={styles.centerWrap}>
        <View style={{ marginBottom: 18 }}>
          <MiniChatAppIcon iconId={resolvedIcon} size={82} />
        </View>

        <Text style={[styles.title, { color: colors.foreground }]}>
          Welcome to MiniChat
        </Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          Fast, private messaging with friends, groups &amp; channels
        </Text>

        <View style={styles.highlightsWrap}>
          {HIGHLIGHTS.map((item, idx) => (
            <React.Fragment key={item.title}>
              <View style={styles.highlightRow}>
                <Ionicons name={item.icon} size={21} color={colors.primary} style={styles.highlightIcon} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.highlightTitle, { color: colors.foreground }]}>
                    {item.title}
                  </Text>
                  <Text style={[styles.highlightDesc, { color: colors.mutedForeground }]}>
                    {item.desc}
                  </Text>
                </View>
              </View>
              {idx < HIGHLIGHTS.length - 1 && (
                <View style={[styles.highlightDivider, { backgroundColor: colors.border }]} />
              )}
            </React.Fragment>
          ))}
        </View>
      </View>

      {/* Bottom Action Area */}
      <View style={styles.bottomWrap}>
        <Pressable
          onPress={handleOpenTermsToAgree}
          style={({ pressed }) => [styles.primaryBtn, { opacity: pressed ? 0.86 : 1 }]}
        >
          <LinearGradient
            colors={[colors.primary, '#f05a47']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.btnGradient}
          >
            <Text style={styles.primaryBtnText}>Agree and continue</Text>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </LinearGradient>
        </Pressable>

        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            router.push('/auth/login' as any);
          }}
          style={styles.altLinkBtn}
        >
          <Text style={[styles.altLinkText, { color: colors.mutedForeground }]}>
            Sign in with password instead
          </Text>
        </Pressable>

        <Text style={[styles.legalText, { color: colors.mutedForeground }]}>
          Read our{' '}
          <Text
            onPress={() => {
              Haptics.selectionAsync();
              router.push('/auth/privacy' as any);
            }}
            style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}
          >
            Privacy Policy
          </Text>
          . Tap &ldquo;Agree and continue&rdquo; to accept the{' '}
          <Text
            onPress={() => {
              Haptics.selectionAsync();
              router.push('/auth/terms' as any);
            }}
            style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}
          >
            Terms of Service
          </Text>
          .
        </Text>
      </View>

      {/* Language Picker Bottom Drawer (Matches System Sheet) */}
      <Modal
        visible={langModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setLangModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setLangModalVisible(false)} />
          <View
            style={[
              styles.modalContent,
              { backgroundColor: colors.background },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>
                Choose Language
              </Text>
              <ModalCloseButton onPress={() => setLangModalVisible(false)} />
            </View>
            <ScrollView
              style={{ maxHeight: 360 }}
              contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 12 }}
              showsVerticalScrollIndicator={false}
            >
              <View style={[styles.optionsContainer, { borderTopColor: colors.border }]}>
                {LANGUAGES.map((lang, idx) => {
                  const active = lang.code === selectedLang.code;
                  return (
                    <React.Fragment key={lang.code}>
                      <Pressable
                        onPress={() => {
                          Haptics.selectionAsync();
                          setSelectedLang(lang);
                          setLangModalVisible(false);
                        }}
                        style={({ pressed }) => [
                          styles.optionRow,
                          { backgroundColor: pressed ? colors.card : 'transparent' },
                        ]}
                      >
                        <View>
                          <Text style={[styles.langRowNative, { color: colors.foreground }]}>
                            {lang.native}
                          </Text>
                          <Text style={[styles.langRowSub, { color: colors.mutedForeground }]}>
                            {lang.label}
                          </Text>
                        </View>
                        {active && <Ionicons name="checkmark" size={22} color={colors.primary} />}
                      </Pressable>
                      {idx < LANGUAGES.length - 1 && (
                        <View style={[styles.optionDivider, { backgroundColor: colors.border }]} />
                      )}
                    </React.Fragment>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 22,
    justifyContent: 'space-between',
  },
  topRow: {
    alignItems: 'flex-end',
  },
  langBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  langText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
  },
  centerWrap: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    alignItems: 'center',
    flex: 1,
    justifyContent: 'flex-start',
    paddingTop: 32,
  },
  highlightsWrap: {
    width: '100%',
    marginTop: 28,
    paddingHorizontal: 4,
  },
  highlightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 13,
  },
  highlightIcon: {
    width: 24,
    textAlign: 'center',
  },
  highlightTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14.5,
  },
  highlightDesc: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    marginTop: 2,
  },
  highlightDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 38,
  },
  title: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 26,
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 290,
  },
  bottomWrap: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 6,
  },
  legalText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    lineHeight: 19,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  primaryBtn: {
    width: '100%',
    height: 50,
    borderRadius: 14,
    overflow: 'hidden',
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
    fontSize: 15,
    color: '#FFFFFF',
  },
  altLinkBtn: {
    paddingVertical: 4,
  },
  altLinkText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  modalTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
  },
  modalBody: {
    paddingHorizontal: 16,
  },
  optionsContainer: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 20,
  },
  optionDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 20,
  },
  langRowNative: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
  },
  langRowSub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    marginTop: 2,
  },
});
