import { Text, useThemePreference } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MiniChatAppIcon, resolveAppIconId } from '@/components/AppIcons';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { useActiveOccasion } from '@/components/SeasonalDecor';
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

const TERMS_SECTIONS: Array<{ title: string; body: string }> = [
  {
    title: '1. Account & Verification',
    body: 'MiniChat verifies your identity using a 6-digit one-time code sent to your phone number or email address. You are responsible for keeping your verification codes, two-step PIN, and device access secure.',
  },
  {
    title: '2. Messaging & Encryption',
    body: 'Your direct messages, group chats, voice notes, and media are encrypted at rest. MiniChat does not sell your private conversations or personal contact list to third-party advertisers.',
  },
  {
    title: '3. Personal Cloud Backups',
    body: 'You control where your chat backups are stored—including iCloud Drive, Google Drive, OneDrive, or your device. When you enable End-to-End Encrypted Backup with a 6-digit passcode or password, MiniChat cannot read or recover your backup password.',
  },
  {
    title: '4. Status Stories & Media',
    body: 'Status stories expire automatically based on the duration you choose in Status Settings. Media you delete or allow to expire is removed from active storage.',
  },
  {
    title: '5. Acceptable Use',
    body: 'You agree not to use MiniChat for spam, harassment, impersonation, illegal activity, or distributing harmful software. Accounts violating these terms may be suspended.',
  },
  {
    title: '6. Data Control & Account Deletion',
    body: 'You can export your data, manage privacy visibility, configure automatic inactivity deletion, or permanently delete your account at any time from Settings.',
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
  const [policyModal, setPolicyModal] = useState<'privacy' | 'terms' | null>(null);
  const [hasReachedBottom, setHasReachedBottom] = useState(false);

  const openTermsModal = (mode: 'privacy' | 'terms' = 'terms') => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setHasReachedBottom(false);
    setPolicyModal(mode);
  };

  const handleTermsScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (hasReachedBottom) return;
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 24) {
      setHasReachedBottom(true);
      Haptics.selectionAsync();
    }
  };

  const handleConfirmAgree = () => {
    if (!hasReachedBottom) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setPolicyModal(null);
    router.push('/auth/phone-verify' as any);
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
          onPress={() => openTermsModal('terms')}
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
            onPress={() => openTermsModal('privacy')}
            style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}
          >
            Privacy Policy
          </Text>
          . Tap &ldquo;Agree and continue&rdquo; to accept the{' '}
          <Text
            onPress={() => openTermsModal('terms')}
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
              { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 16) + 16 },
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

      {/* Terms & Privacy Bottom Drawer (Must Scroll to Last Section to Agree) */}
      <Modal
        visible={policyModal !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setPolicyModal(null)}
      >
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPolicyModal(null)} />
          <View
            style={[
              styles.modalContent,
              {
                backgroundColor: colors.background,
                paddingBottom: Math.max(insets.bottom, 16) + 12,
                maxHeight: '82%',
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>
                {policyModal === 'privacy'
                  ? 'Privacy Policy & Terms'
                  : 'Terms of Service & Privacy'}
              </Text>
              <ModalCloseButton onPress={() => setPolicyModal(null)} />
            </View>

            <ScrollView
              style={[styles.termsScroll, { borderTopColor: colors.border, borderBottomColor: colors.border }]}
              contentContainerStyle={styles.termsScrollContent}
              showsVerticalScrollIndicator={false}
              nestedScrollEnabled
              scrollEventThrottle={16}
              onScroll={handleTermsScroll}
            >
              {TERMS_SECTIONS.map((sec, idx) => (
                <React.Fragment key={sec.title}>
                  <View style={styles.termBlock}>
                    <Text style={[styles.termTitle, { color: colors.foreground }]}>
                      {sec.title}
                    </Text>
                    <Text style={[styles.policyBody, { color: colors.mutedForeground }]}>
                      {sec.body}
                    </Text>
                  </View>
                  {idx < TERMS_SECTIONS.length - 1 && (
                    <View style={[styles.termDivider, { backgroundColor: colors.border }]} />
                  )}
                </React.Fragment>
              ))}
            </ScrollView>

            <View style={styles.termsFooter}>
              <Pressable
                onPress={handleConfirmAgree}
                disabled={!hasReachedBottom}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { opacity: !hasReachedBottom ? 0.45 : pressed ? 0.86 : 1 },
                ]}
              >
                <LinearGradient
                  colors={[colors.primary, '#f05a47']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.btnGradient}
                >
                  <Text style={styles.primaryBtnText}>
                    {hasReachedBottom ? 'Agree and continue' : 'Scroll to bottom to agree'}
                  </Text>
                  <Ionicons
                    name={hasReachedBottom ? 'arrow-forward' : 'arrow-down'}
                    size={17}
                    color="#FFFFFF"
                  />
                </LinearGradient>
              </Pressable>
            </View>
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
  termsScroll: {
    maxHeight: 380,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  termsScrollContent: {
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  termBlock: {
    paddingVertical: 14,
    gap: 6,
  },
  termTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14.5,
  },
  termDivider: {
    height: StyleSheet.hairlineWidth,
  },
  termsFooter: {
    paddingHorizontal: 20,
    paddingTop: 14,
  },
  policyBody: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13.5,
    lineHeight: 20,
  },
});
