import { Text, TextInput, useThemePreference } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Modal,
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
import { APP_LANGUAGES, getLanguageById, useTranslation } from '@/i18n/translations';

export default function WelcomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { systemPrefs, appLanguage, setAppLanguage } = useThemePreference();
  const { t } = useTranslation();
  const activeOccasion = useActiveOccasion();
  const resolvedIcon = resolveAppIconId(systemPrefs.appIcon ?? 'auto', activeOccasion?.id ?? null);

  const selectedLang = getLanguageById(appLanguage);
  const [langModalVisible, setLangModalVisible] = useState(false);
  const [langSearch, setLangSearch] = useState('');

  const filteredLanguages = useMemo(() => {
    const q = langSearch.trim().toLowerCase();
    if (!q) return APP_LANGUAGES;
    return APP_LANGUAGES.filter(
      (l) =>
        l.label.toLowerCase().includes(q) ||
        l.native.toLowerCase().includes(q) ||
        l.region.toLowerCase().includes(q),
    );
  }, [langSearch]);

  const highlights: Array<{
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    desc: string;
  }> = [
    {
      icon: 'chatbubbles-outline',
      title: t('welcome.feature1Title'),
      desc: t('welcome.feature1Desc'),
    },
    {
      icon: 'videocam-outline',
      title: t('welcome.feature2Title'),
      desc: t('welcome.feature2Desc'),
    },
    {
      icon: 'sparkles-outline',
      title: t('welcome.feature3Title'),
      desc: t('welcome.feature3Desc'),
    },
    {
      icon: 'cloud-done-outline',
      title: t('welcome.feature4Title'),
      desc: t('welcome.feature4Desc'),
    },
  ];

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
            setLangSearch('');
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
          {t('welcome.title')}
        </Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          {t('welcome.subtitle')}
        </Text>

        <View style={styles.highlightsWrap}>
          {highlights.map((item, idx) => (
            <React.Fragment key={item.icon}>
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
              {idx < highlights.length - 1 && (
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
            <Text style={styles.primaryBtnText}>{t('welcome.agreeContinue')}</Text>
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
            {t('welcome.signInPassword')}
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
            {t('welcome.privacyPolicy')}
          </Text>
          . Tap &ldquo;{t('welcome.agreeContinue')}&rdquo; to accept the{' '}
          <Text
            onPress={() => {
              Haptics.selectionAsync();
              router.push('/auth/terms' as any);
            }}
            style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}
          >
            {t('welcome.termsOfService')}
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
                {t('welcome.chooseLanguage')}
              </Text>
              <ModalCloseButton onPress={() => setLangModalVisible(false)} />
            </View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                marginHorizontal: 16,
                marginBottom: 10,
                paddingHorizontal: 12,
                height: 40,
                borderRadius: 12,
                borderWidth: StyleSheet.hairlineWidth,
                backgroundColor: colors.card,
                borderColor: colors.border,
              }}
            >
              <Ionicons name="search-outline" size={16} color={colors.mutedForeground} />
              <TextInput
                value={langSearch}
                onChangeText={setLangSearch}
                placeholder={t('appearance.searchLanguages')}
                placeholderTextColor={colors.mutedForeground}
                style={{ flex: 1, fontSize: 14, color: colors.foreground }}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {langSearch.length > 0 && (
                <Pressable onPress={() => setLangSearch('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={16} color={colors.mutedForeground} />
                </Pressable>
              )}
            </View>
            <ScrollView
              style={{ maxHeight: 420 }}
              contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 12 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={[styles.optionsContainer, { borderTopColor: colors.border }]}>
                {filteredLanguages.map((lang, idx) => {
                  const active = lang.id === selectedLang.id;
                  return (
                    <React.Fragment key={lang.id}>
                      <Pressable
                        onPress={() => {
                          Haptics.selectionAsync();
                          setAppLanguage(lang.id);
                          setLangModalVisible(false);
                        }}
                        style={({ pressed }) => [
                          styles.optionRow,
                          { backgroundColor: pressed ? colors.card : 'transparent' },
                        ]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[
                              styles.langRowNative,
                              { color: active ? colors.primary : colors.foreground },
                            ]}
                          >
                            {lang.native}
                          </Text>
                          <Text style={[styles.langRowSub, { color: colors.mutedForeground }]}>
                            {lang.label} · {lang.region}
                          </Text>
                        </View>
                        {active && <Ionicons name="checkmark" size={22} color={colors.primary} />}
                      </Pressable>
                      {idx < filteredLanguages.length - 1 && (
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
