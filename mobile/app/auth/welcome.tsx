import { Text, useThemePreference } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MiniChatAppIcon, resolveAppIconId } from '@/components/common/AppIcons';
import { LanguagePickerModal } from '@/components/common/LanguagePickerModal';
import { useActiveOccasion } from '@/components/common/SeasonalDecor';
import { useColors } from '@/hooks/useColors';
import { getLanguageById, useTranslation } from '@/i18n/translations';

export default function WelcomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { systemPrefs, appLanguage, setAppLanguage } = useThemePreference();
  const { t } = useTranslation();
  const activeOccasion = useActiveOccasion();
  const resolvedIcon = resolveAppIconId(systemPrefs.appIcon ?? 'auto', activeOccasion?.id ?? null);

  const isSmallScreen = height < 720;
  const isCompactWidth = width < 360;

  const selectedLang = getLanguageById(appLanguage);
  const [langModalVisible, setLangModalVisible] = useState(false);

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
          paddingTop: Math.max(insets.top, isSmallScreen ? 10 : 20),
          paddingBottom: Math.max(insets.bottom, isSmallScreen ? 12 : 20),
          paddingHorizontal: isCompactWidth ? 16 : 22,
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
          <Text preserveTranslation style={[styles.langText, { color: colors.foreground }]}>
            {selectedLang.native}
          </Text>
          <Ionicons name="chevron-down" size={14} color={colors.mutedForeground} />
        </Pressable>
      </View>

      {/* Scrollable Hero & Feature Highlights (never overlaps bottom CTA on small screens) */}
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={[
          styles.centerWrap,
          isSmallScreen && styles.centerWrapSmall,
        ]}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={{ marginBottom: isSmallScreen ? 10 : 18 }}>
          <MiniChatAppIcon iconId={resolvedIcon} size={isSmallScreen ? 64 : 82} />
        </View>

        <Text
          style={[
            styles.title,
            isSmallScreen && styles.titleSmall,
            { color: colors.foreground },
          ]}
        >
          {t('welcome.title')}
        </Text>
        <Text
          style={[
            styles.subtitle,
            isSmallScreen && styles.subtitleSmall,
            { color: colors.mutedForeground },
          ]}
        >
          {t('welcome.subtitle')}
        </Text>

        <View style={[styles.highlightsWrap, isSmallScreen && styles.highlightsWrapSmall]}>
          {highlights.map((item, idx) => (
            <React.Fragment key={item.icon}>
              <View style={[styles.highlightRow, isSmallScreen && styles.highlightRowSmall]}>
                <Ionicons
                  name={item.icon}
                  size={isSmallScreen ? 19 : 21}
                  color={colors.primary}
                  style={styles.highlightIcon}
                />
                <View style={styles.highlightTextWrap}>
                  <Text
                    style={[
                      styles.highlightTitle,
                      isSmallScreen && styles.highlightTitleSmall,
                      { color: colors.foreground },
                    ]}
                  >
                    {item.title}
                  </Text>
                  <Text
                    style={[
                      styles.highlightDesc,
                      isSmallScreen && styles.highlightDescSmall,
                      { color: colors.mutedForeground },
                    ]}
                  >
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
      </ScrollView>

      {/* Bottom Action Area */}
      <View style={[styles.bottomWrap, isSmallScreen && styles.bottomWrapSmall]}>
        <Pressable
          onPress={handleOpenTermsToAgree}
          style={({ pressed }) => [
            styles.primaryBtn,
            isSmallScreen && styles.primaryBtnSmall,
            { opacity: pressed ? 0.86 : 1 },
          ]}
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

        <Text
          style={[
            styles.legalText,
            isSmallScreen && styles.legalTextSmall,
            { color: colors.mutedForeground },
          ]}
        >
          {t('welcome.legalPrefix')}{' '}
          <Text
            onPress={() => {
              Haptics.selectionAsync();
              router.push('/auth/privacy' as any);
            }}
            style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}
          >
            {t('welcome.privacyPolicy')}
          </Text>
          {t('welcome.legalTap')} &ldquo;{t('welcome.agreeContinue')}&rdquo;{' '}
          {t('welcome.legalAccept')}{' '}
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

      {/* Language Picker Bottom Sheet (Identical to Settings -> Language) */}
      <LanguagePickerModal
        visible={langModalVisible}
        selectedLanguageId={selectedLang.id}
        onSelect={(langId) => {
          Haptics.selectionAsync();
          setAppLanguage(langId);
          setLangModalVisible(false);
        }}
        onClose={() => setLangModalVisible(false)}
        eyebrow="LANGUAGE"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  topRow: {
    alignItems: 'flex-end',
    marginBottom: 4,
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
  scrollArea: {
    flex: 1,
    width: '100%',
  },
  centerWrap: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    alignItems: 'center',
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 14,
  },
  centerWrapSmall: {
    paddingVertical: 6,
  },
  highlightsWrap: {
    width: '100%',
    marginTop: 24,
    paddingHorizontal: 4,
  },
  highlightsWrapSmall: {
    marginTop: 14,
  },
  highlightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
  },
  highlightRowSmall: {
    gap: 12,
    paddingVertical: 8,
  },
  highlightIcon: {
    width: 24,
    textAlign: 'center',
  },
  highlightTextWrap: {
    flex: 1,
  },
  highlightTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14.5,
  },
  highlightTitleSmall: {
    fontSize: 13.5,
  },
  highlightDesc: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 2,
  },
  highlightDescSmall: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 1,
  },
  highlightDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 38,
  },
  title: {
    width: '100%',
    fontFamily: 'Outfit_700Bold',
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.4,
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  titleSmall: {
    fontSize: 22,
    lineHeight: 28,
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 300,
    paddingHorizontal: 4,
  },
  subtitleSmall: {
    fontSize: 12.5,
    lineHeight: 17.5,
    marginTop: 4,
  },
  bottomWrap: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    alignItems: 'center',
    gap: 11,
    paddingTop: 12,
    paddingBottom: 4,
  },
  bottomWrapSmall: {
    gap: 8,
    paddingTop: 8,
    paddingBottom: 2,
  },
  legalText: {
    width: '100%',
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    lineHeight: 18.5,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  legalTextSmall: {
    fontSize: 11.5,
    lineHeight: 16.5,
  },
  primaryBtn: {
    width: '100%',
    height: 50,
    borderRadius: 14,
    overflow: 'hidden',
  },
  primaryBtnSmall: {
    height: 46,
  },
  btnGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  primaryBtnText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    color: '#FFFFFF',
  },
  altLinkBtn: {
    paddingVertical: 4,
    paddingHorizontal: 12,
  },
  altLinkText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    textAlign: 'center',
  },
});
