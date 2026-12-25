import React, { useState } from 'react';
import { Text, TextInput } from '@/context/theme-context';
import { View, StyleSheet, Pressable, ScrollView, Alert, Modal, KeyboardAvoidingView, Platform, Switch, Image } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  ChatDoodleBackground,
  DOODLE_PRESET_ACCENT,
  isDoodlePreset,
} from '@/components/ChatDoodleBackground';
import { StyledMessageBubble } from '@/components/chat/StyledMessageBubble';
import { useColors } from '@/hooks/useColors';
import { useFonts } from '@/hooks/useFonts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { DEFAULT_MOBILE_SYSTEM_PREFS, ThemePreference, useThemePreference } from '@/context/theme-context';
import { OCCASION_LIST, OCCASIONS, detectOccasionForDate, type SeasonalOverride } from '@/utils/occasions';
import { SeasonalHatSvg } from '@/components/SeasonalDecor';
import { APP_ICON_CATALOG, MiniChatAppIcon, resolveAppIconId, type AppIconId } from '@/components/AppIcons';
import { clearAppMediaCache, getManagedMediaCacheBytes } from '@/services/appMediaCache';
import { cacheMediaBehaviorSettings } from '@/services/dataSettingsService';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import { APP_LANGUAGES, getLanguageLabel } from '@/app/settings/language';
import { useTranslation } from '@/i18n/translations';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image as ExpoImage } from 'expo-image';

function formatCacheSize(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const SYSTEM_TABS = [
  { id: 'display', label: 'Display', icon: 'tv-outline', subtitle: 'UI font, language, OLED black & compact layout' },
  { id: 'performance', label: 'Performance', icon: 'flash-outline', subtitle: 'Motion, media playback & haptics' },
  { id: 'accessibility', label: 'Accessibility', icon: 'accessibility-outline', subtitle: 'Contrast, audio feedback & view limits' },
  { id: 'storage', label: 'Storage', icon: 'server-outline', subtitle: 'Cache, downloads & chat archive' },
] as const;

const VIEW_LIMIT_OPTIONS: { value: 0 | 1 | 2; label: string; desc: string }[] = [
  { value: 0, label: 'Off', desc: 'Messages stay visible normally without a view limit' },
  { value: 1, label: '1× View Once', desc: 'Recipients can view each message only once' },
  { value: 2, label: '2× View Twice', desc: 'Recipients can view each message up to twice' },
];

type SystemTabId = typeof SYSTEM_TABS[number]['id'];

export default function AppearanceScreen() {
  const colors = useColors();
  const { t } = useTranslation();
  const {
    theme,
    setTheme,
    accentColor,
    setAccentColor,
    chatFont,
    setChatFont,
    systemFont,
    setSystemFont,
    chatBackground,
    setChatBackground,
    trueBlackOled,
    setTrueBlackOled,
    compactBubbles,
    setCompactBubbles,
    compactUi,
    setCompactUi,
    appLanguage,
    setAppLanguage,
    systemPrefs,
    updateSystemPrefs,
  } = useThemePreference();
  const {
    fonts,
    totalCount,
    searchQuery,
    setSearchQuery,
    activeFontItem,
    activeSystemFontItem,
    activeSystemFontFamily,
  } = useFonts();
  const insets = useSafeAreaInsets();
  
  const accent = accentColor || colors.primary;

  // Font modal state (for System UI Font row)
  const [showFontModal, setShowFontModal] = useState(false);

  // Language modal state (for App Language row in Display)
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const [languageSearch, setLanguageSearch] = useState('');

  const filteredLanguages = APP_LANGUAGES.filter((l) => {
    const q = languageSearch.trim().toLowerCase();
    if (!q) return true;
    return l.label.toLowerCase().includes(q) || l.native.toLowerCase().includes(q);
  });

  const handleSelectLanguage = async (langId: string) => {
    triggerSelectionHaptic();
    setAppLanguage(langId);
    setShowLanguageModal(false);
    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      if (token) {
        await fetch(`${getApiBaseUrl()}/auth/language`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ language: langId }),
        });
      }
    } catch {}
  };

  // View-Once / Twice selection modal state
  const [showViewLimitModal, setShowViewLimitModal] = useState(false);

  // System Tabs state
  
  // Display tab states (persisted via ThemeContext)
  const autoThemeSchedule = systemPrefs.autoThemeSchedule ?? true;
  const triggerSelectionHaptic = () => {
    if (systemPrefs.hapticsEnabled) {
      Haptics.selectionAsync().catch(() => {});
    }
  };

  const currentViewLimit: 0 | 1 | 2 = systemPrefs.defaultViewLimit ?? 0;
  const currentViewLimitLabel =
    VIEW_LIMIT_OPTIONS.find((opt) => opt.value === currentViewLimit)?.label ?? 'Off';

  const selectedAppIcon: AppIconId = systemPrefs.appIcon ?? 'auto';
  const resolvedAppIcon = resolveAppIconId(selectedAppIcon);
  const appIconLabel =
    selectedAppIcon === 'auto'
      ? 'Auto'
      : APP_ICON_CATALOG.find((item) => item.id === selectedAppIcon)?.name || 'Classic';

  const themes = [
    { id: 'light', label: 'Light Mode', icon: 'sunny-outline' as const },
    { id: 'dark', label: 'Dark Mode', icon: 'moon-outline' as const },
    { id: 'system', label: 'System Default', icon: 'settings-outline' as const },
  ];

  const handleOpenSystemFontModal = () => {
    setSearchQuery('');
    setShowFontModal(true);
    Haptics.selectionAsync();
  };

  const handleClearFontCache = async () => {
    try {
      const beforeBytes = await getManagedMediaCacheBytes();
      await ExpoImage.clearMemoryCache();
      await clearAppMediaCache();
      if (systemPrefs.hapticsEnabled) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      Alert.alert(
        'Cache Cleared',
        beforeBytes > 0
          ? `Cleared ${formatCacheSize(beforeBytes)} of cached UI and typeface assets.`
          : 'Font and layout caches are already clean.',
      );
    } catch {
      Alert.alert('Cache Error', 'Could not clear font cache right now.');
    }
  };

  const handleClearMediaCache = async () => {
    try {
      const beforeBytes = await getManagedMediaCacheBytes();
      await clearAppMediaCache();
      if (systemPrefs.hapticsEnabled) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      Alert.alert(
        'Media Cache Cleared',
        beforeBytes > 0
          ? `Freed ${formatCacheSize(beforeBytes)} of cached preview images, videos, and audio.`
          : 'Media cache is already empty.',
      );
    } catch {
      Alert.alert('Cache Error', 'Could not clear media cache right now.');
    }
  };

  const handleResetDefaults = () => {
    Alert.alert(
      'Reset All Settings',
      'Are you sure you want to reset all appearance, chat style, font, icon, and theme settings to defaults?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            setTheme('system');
            setAccentColor('#f05a47');
            setChatFont('inter');
            setSystemFont('inter');
            setChatBackground('preset:doodle');
            setTrueBlackOled(false);
            setCompactBubbles(false);
            setCompactUi(false);
            updateSystemPrefs({ ...DEFAULT_MOBILE_SYSTEM_PREFS });
            void cacheMediaBehaviorSettings({
              auto_play_videos: 'Always',
              auto_play_gifs: true,
            });
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          },
        },
      ]
    );
  };

  const handleRestartUIEngine = async () => {
    if (systemPrefs.hapticsEnabled) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    try {
      await ExpoImage.clearMemoryCache();
      await clearAppMediaCache();
    } catch {
      // continue refresh
    }
    Alert.alert('UI Engine Refreshed', 'Layout buffers, images, and cached assets have been reloaded.', [
      {
        text: 'OK',
        onPress: () => router.replace('/(tabs)/messages' as any),
      },
    ]);
  };

  const params = useLocalSearchParams<{ section?: string }>();
  const activeSystemSection: SystemTabId | null =
    params.section === 'display' ||
    params.section === 'performance' ||
    params.section === 'accessibility' ||
    params.section === 'storage'
      ? params.section
      : null;
  const activeSystemTabMeta = activeSystemSection
    ? SYSTEM_TABS.find((t) => t.id === activeSystemSection)
    : null;
  const selectedSystemTab: SystemTabId = activeSystemSection ?? 'display';

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: activeSystemTabMeta
            ? t(`appearance.${activeSystemTabMeta.id}` as any)
            : t('appearance.title'),
          headerTitleStyle: { fontFamily: colors.systemFontFamilyBold },
        }}
      />
      
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          colors.compactUi && { paddingTop: 10 },
          { paddingBottom: insets.bottom + 40 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        
        {!activeSystemSection && (
          <>
        {/* Chat Preview */}
        <View style={[styles.sectionWrap, styles.previewSection]}>
          <View style={styles.previewHeader}>
            <Text style={[styles.sectionTitle, { color: colors.primary, fontFamily: colors.systemFontFamilyBold }]}>
              {t('appearance.chatPreview')}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              router.push('/settings/chat-style' as any);
            }}
            style={[styles.previewBox, colors.compactUi && { padding: 10, gap: 6 }, { backgroundColor: colors.card, borderColor: colors.border, overflow: 'hidden', position: 'relative' }]}
          >
            {isDoodlePreset(chatBackground) ? (
              <ChatDoodleBackground
                variant={chatBackground === DOODLE_PRESET_ACCENT ? 'accent' : 'default'}
              />
            ) : Boolean(chatBackground) ? (
              <>
                <Image source={{ uri: chatBackground }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background, opacity: 0.7 }]} pointerEvents="none" />
              </>
            ) : null}
            {(() => {
              const previewStyle = systemPrefs.chatBubbleStyle ?? 'line';
              const previewFontSize = systemPrefs.chatFontSize ?? 15;
              const previewTickStyle = systemPrefs.chatTickStyle ?? 'classic';
              const previewMessages = [
                { id: '1', mine: false, text: 'Hello Gilbert, how are you doing?', time: '11:21 AM' },
                { id: '2', mine: true, text: 'hello there, boss', time: '12:04 PM' },
                { id: '3', mine: false, text: 'Typography looks crisp and smooth, which font is it?', time: '12:05 PM' },
                { id: '4', mine: true, text: `Please the font is ${activeFontItem.name}`, time: '12:04 PM' },
              ];

              return previewMessages.map((msg) => (
                <StyledMessageBubble
                  key={msg.id}
                  bubbleStyle={previewStyle}
                  mine={msg.mine}
                  text={msg.text}
                  time={msg.time}
                  accentColor={accent}
                  fontFamily={colors.chatFontFamily}
                  fontSize={previewFontSize}
                  tickStyle={previewTickStyle}
                />
              ));
            })()}
          </Pressable>
        </View>

        {/* Personalize Navigation Rows (Chat Style & App Icon) */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary, fontFamily: colors.systemFontFamilyBold, marginBottom: 8 }]}>
            PERSONALIZE
          </Text>
          <View style={styles.listContainer}>
            <Pressable
              style={({ pressed }) => [styles.listRow, pressed && { opacity: 0.7 }]}
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/settings/chat-style' as any);
              }}
            >
              <View style={[styles.rowLeft, { flex: 1, paddingRight: 10 }]}>
                <Ionicons
                  name="color-palette-outline"
                  size={20}
                  color={colors.primary}
                  style={{ marginRight: 14, width: 22, textAlign: 'center' }}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowLabel, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                    Chat Style
                  </Text>
                  <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                    Wallpaper, accent color &amp; fonts
                  </Text>
                </View>
              </View>
              <View style={styles.navRightMeta}>
                <View style={[styles.accentDot, { backgroundColor: accent }]} />
                <Text style={[styles.navMetaText, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]} numberOfLines={1}>
                  {activeFontItem.name}
                </Text>
                <Ionicons name="chevron-forward" size={17} color={colors.mutedForeground} />
              </View>
            </Pressable>

            <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 56 }]} />

            <Pressable
              style={({ pressed }) => [styles.listRow, pressed && { opacity: 0.7 }]}
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/settings/app-icon' as any);
              }}
            >
              <View style={[styles.rowLeft, { flex: 1, paddingRight: 10 }]}>
                <Ionicons
                  name="apps-outline"
                  size={20}
                  color={colors.primary}
                  style={{ marginRight: 14, width: 22, textAlign: 'center' }}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowLabel, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                    App Icon
                  </Text>
                  <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                    {APP_ICON_CATALOG.length} styles &amp; seasonal auto-switch
                  </Text>
                </View>
              </View>
              <View style={styles.navRightMeta}>
                <MiniChatAppIcon iconId={resolvedAppIcon} size={24} />
                <Text style={[styles.navMetaText, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]} numberOfLines={1}>
                  {appIconLabel}
                </Text>
                <Ionicons name="chevron-forward" size={17} color={colors.mutedForeground} />
              </View>
            </Pressable>
          </View>
        </View>

        {/* Color Theme Section */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary, fontFamily: colors.systemFontFamilyBold }]}>
            COLOR THEME
          </Text>
          <View style={styles.listContainer}>
            {themes.map((item, index) => {
              const isSelected = theme === item.id;
              return (
                <React.Fragment key={item.id}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.listRow,
                      pressed && { opacity: 0.7 },
                    ]}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setTheme(item.id as ThemePreference);
                    }}
                  >
                    <View style={styles.rowLeft}>
                      <Ionicons
                        name={item.icon}
                        size={20}
                        color={colors.mutedForeground}
                        style={{ marginRight: 14, width: 22, textAlign: 'center' }}
                      />
                      <Text style={[styles.rowLabel, { color: colors.foreground, fontFamily: colors.systemFontFamily }]}>
                        {item.label}
                      </Text>
                    </View>
                    {isSelected && (
                      <Ionicons name="checkmark" size={20} color={colors.primary} />
                    )}
                  </Pressable>
                  {index < themes.length - 1 && (
                    <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 56 }]} />
                  )}
                </React.Fragment>
              );
            })}
          </View>
          <Text style={[styles.helperText, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
            Select your preferred display mode. &quot;System Default&quot; will automatically follow your device&apos;s light or dark setting.
          </Text>
        </View>

        {/* System Preferences Vertical List (Navigates to Dedicated Sub-Pages) */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary, fontFamily: colors.systemFontFamilyBold, marginBottom: 8 }]}>
            {t('appearance.systemPreferences')}
          </Text>
          <View style={styles.listContainer}>
            {SYSTEM_TABS.map((tab, idx) => (
              <React.Fragment key={tab.id}>
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    router.push({ pathname: '/settings/appearance', params: { section: tab.id } } as any);
                  }}
                  style={({ pressed }) => [styles.listRow, pressed && { opacity: 0.7 }]}
                >
                  <View style={[styles.rowLeft, { flex: 1, paddingRight: 10 }]}>
                    <Ionicons
                      name={tab.icon as any}
                      size={20}
                      color={colors.mutedForeground}
                      style={{ marginRight: 14, width: 22, textAlign: 'center' }}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowLabel, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        {t(`appearance.${tab.id}` as any)}
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]} numberOfLines={1}>
                        {t(`appearance.${tab.id}Sub` as any)}
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
                </Pressable>
                {idx < SYSTEM_TABS.length - 1 && (
                  <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
                )}
              </React.Fragment>
            ))}
          </View>
        </View>
          </>
        )}

        {/* Dedicated System Preference Sub-Page Content */}
        {Boolean(activeSystemSection) && (
        <View style={styles.sectionWrap}>
          <View style={styles.systemActionsList}>
            {selectedSystemTab === 'display' && (
              <>
                <Pressable
                  style={({ pressed }) => [styles.systemActionRow, pressed && { opacity: 0.7 }]}
                  onPress={handleOpenSystemFontModal}
                >
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="text-outline" size={20} color={colors.primary} style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        {t('appearance.systemUiFont')}
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        {t('appearance.systemUiFontSub')}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.systemFontBadge, { backgroundColor: colors.muted }]}>
                    <Text
                      {...({ preserveFont: true } as any)}
                      style={[styles.systemFontBadgeText, { color: colors.primary, fontFamily: activeSystemFontFamily }]}
                    >
                      {activeSystemFontItem.name}
                    </Text>
                    <Ionicons name="chevron-forward" size={15} color={colors.mutedForeground} style={{ marginLeft: 4 }} />
                  </View>
                </Pressable>
                <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 52 }]} />

                <Pressable
                  style={({ pressed }) => [styles.systemActionRow, pressed && { opacity: 0.7 }]}
                  onPress={() => {
                    setLanguageSearch('');
                    setShowLanguageModal(true);
                    triggerSelectionHaptic();
                  }}
                >
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="language-outline" size={20} color={colors.mutedForeground} style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        {t('appearance.language')}
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        {t('appearance.languageSub')}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.systemFontBadge, { backgroundColor: colors.muted }]}>
                    <Text
                      style={[styles.systemFontBadgeText, { color: colors.primary, fontFamily: colors.systemFontFamilyBold }]}
                    >
                      {getLanguageLabel(appLanguage)}
                    </Text>
                    <Ionicons name="chevron-forward" size={15} color={colors.mutedForeground} style={{ marginLeft: 4 }} />
                  </View>
                </Pressable>
                <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 52 }]} />

                <View style={styles.systemActionRow}>
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="time-outline" size={20} color={colors.mutedForeground} style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        {t('appearance.followSchedule')}
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        {t('appearance.followScheduleSub')}
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={autoThemeSchedule}
                    onValueChange={(val) => {
                      updateSystemPrefs({ autoThemeSchedule: val });
                      if (val) setTheme('system');
                      triggerSelectionHaptic();
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>
                <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 52 }]} />

                <View style={styles.systemActionRow}>
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="contrast-outline" size={20} color={colors.mutedForeground} style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        {t('appearance.trueBlackOled')}
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        {t('appearance.trueBlackOledSub')}
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={trueBlackOled}
                    onValueChange={(val) => {
                      setTrueBlackOled(val);
                      Haptics.selectionAsync();
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>
                <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 52 }]} />

                <View style={styles.systemActionRow}>
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="phone-portrait-outline" size={20} color={colors.mutedForeground} style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        {t('appearance.compactBubbles')}
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        {t('appearance.compactBubblesSub')}
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={compactBubbles}
                    onValueChange={(val) => {
                      setCompactBubbles(val);
                      Haptics.selectionAsync();
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>
                <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 52 }]} />

                <View style={styles.systemActionRow}>
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="contract-outline" size={20} color={colors.mutedForeground} style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        Compact UI
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Tighter spacing, cards, and controls across the app
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={compactUi}
                    onValueChange={(val) => {
                      setCompactUi(val);
                      Haptics.selectionAsync();
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>
                <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 52 }]} />

                <View style={styles.systemActionRow}>
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="sparkles-outline" size={20} color={colors.primary} style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        Seasonal Animations
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Festive app icon hats &amp; subtle ambient holiday effects
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={systemPrefs.seasonalAnimations ?? true}
                    onValueChange={(val) => {
                      updateSystemPrefs({ seasonalAnimations: val });
                      Haptics.selectionAsync();
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>

                {(systemPrefs.seasonalAnimations ?? true) && (() => {
                  const autoId = detectOccasionForDate();
                  const currentOverride: SeasonalOverride = systemPrefs.seasonalOverride ?? 'auto';
                  const autoLabel = autoId ? `Auto (${OCCASIONS[autoId].shortLabel})` : 'Auto (by date)';
                  return (
                    <View style={styles.seasonalChipsSection}>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.seasonalChipsScroll}
                      >
                        <Pressable
                          onPress={() => {
                            Haptics.selectionAsync();
                            updateSystemPrefs({ seasonalOverride: 'auto' });
                          }}
                          style={[
                            styles.seasonalChip,
                            {
                              backgroundColor: currentOverride === 'auto' ? colors.primary + '20' : colors.card,
                              borderColor: currentOverride === 'auto' ? colors.primary : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.seasonalChipText,
                              {
                                color: currentOverride === 'auto' ? colors.primary : colors.foreground,
                                fontFamily: currentOverride === 'auto' ? colors.systemFontFamilyBold : colors.systemFontFamily,
                              },
                            ]}
                          >
                            {autoLabel}
                          </Text>
                        </Pressable>
                        {OCCASION_LIST.map((item) => {
                          const active = currentOverride === item.id;
                          return (
                            <Pressable
                              key={item.id}
                              onPress={() => {
                                Haptics.selectionAsync();
                                updateSystemPrefs({ seasonalOverride: item.id });
                              }}
                              style={[
                                styles.seasonalChip,
                                {
                                  backgroundColor: active ? colors.primary + '20' : colors.card,
                                  borderColor: active ? colors.primary : colors.border,
                                },
                              ]}
                            >
                              <SeasonalHatSvg occasion={item.id} size={18} />
                              <Text
                                style={[
                                  styles.seasonalChipText,
                                  {
                                    color: active ? colors.primary : colors.foreground,
                                    fontFamily: active ? colors.systemFontFamilyBold : colors.systemFontFamily,
                                  },
                                ]}
                              >
                                {item.shortLabel}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </View>
                  );
                })()}

                <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 52 }]} />

                <View style={styles.systemActionRow}>
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="link-outline" size={20} color="#3B82F6" style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        Rich Link Previews
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Show rich preview cards for web links
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={systemPrefs.linkPreviews ?? true}
                    onValueChange={(val) => {
                      updateSystemPrefs({ linkPreviews: val });
                      Haptics.selectionAsync();
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>
                <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 52 }]} />

                <View style={styles.systemActionRow}>
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="flame-outline" size={20} color="#F97316" style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        Chat Streaks (🔥)
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Display Snap-style daily streak badges on active chats
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={systemPrefs.showStreaks ?? true}
                    onValueChange={(val) => {
                      updateSystemPrefs({ showStreaks: val });
                      Haptics.selectionAsync();
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>
                <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 52 }]} />

                <View style={styles.systemActionRow}>
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="hourglass-outline" size={20} color="#EAB308" style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        Streak Expiry Reminders
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Show ⏳ before a daily streak resets
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={systemPrefs.streakReminders ?? true}
                    onValueChange={(val) => {
                      updateSystemPrefs({ streakReminders: val });
                      Haptics.selectionAsync();
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>
                <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 52 }]} />

                <View style={styles.systemActionRow}>
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="archive-outline" size={20} color="#10B981" style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        Keep Chats Archived
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Archived chats stay archived when new messages arrive
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={systemPrefs.keepChatsArchived ?? false}
                    onValueChange={(val) => {
                      updateSystemPrefs({ keepChatsArchived: val });
                      Haptics.selectionAsync();
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>
                <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 52 }]} />

                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setShowViewLimitModal(true);
                  }}
                  style={({ pressed }) => [
                    styles.systemActionRow,
                    { backgroundColor: pressed ? colors.card : 'transparent' },
                  ]}
                >
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="eye-outline" size={20} color="#8B5CF6" style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        Default View-Once / Twice Mode
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Default ephemeral view limit for new messages
                      </Text>
                    </View>
                  </View>
                  <View style={styles.rowRight}>
                    <Text style={[styles.rowValue, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                      {currentViewLimitLabel}
                    </Text>
                    <Ionicons name="chevron-forward" size={17} color={colors.mutedForeground} />
                  </View>
                </Pressable>
              </>
            )}

            {selectedSystemTab === 'performance' && (
              <>
                <View style={styles.systemActionRow}>
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="speedometer-outline" size={20} color={colors.mutedForeground} style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        Reduce Animations & Blur
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Simplifies transition effects for maximum speed
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={systemPrefs.reduceMotion}
                    onValueChange={(val) => {
                      updateSystemPrefs({ reduceMotion: val });
                      Haptics.selectionAsync();
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>
                <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 52 }]} />

                <View style={styles.systemActionRow}>
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="play-circle-outline" size={20} color={colors.mutedForeground} style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        Auto-Play Media & GIFs
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Play animated stickers and GIFs automatically
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={systemPrefs.autoPlayMedia}
                    onValueChange={(val) => {
                      updateSystemPrefs({ autoPlayMedia: val });
                      void cacheMediaBehaviorSettings({
                        auto_play_videos: val ? 'Always' : 'Never',
                        auto_play_gifs: val,
                      });
                      triggerSelectionHaptic();
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>
                <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 52 }]} />

                <Pressable
                  style={({ pressed }) => [styles.systemActionRow, pressed && { opacity: 0.7 }]}
                  onPress={handleRestartUIEngine}
                >
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="refresh-circle-outline" size={20} color={colors.primary} style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.primary, fontFamily: colors.systemFontFamilyBold }]}>
                        Restart Rendering Engine
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Reload font buffers and layout cache
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
                </Pressable>
              </>
            )}

            {selectedSystemTab === 'accessibility' && (
              <>
                <View style={styles.systemActionRow}>
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="body-outline" size={20} color={colors.mutedForeground} style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        Haptic Feedback
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Vibrations for taps, messages, and calls
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={systemPrefs.hapticsEnabled}
                    onValueChange={(val) => {
                      updateSystemPrefs({ hapticsEnabled: val });
                      if (val) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>
                <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 52 }]} />

                <View style={styles.systemActionRow}>
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="text-outline" size={20} color={colors.mutedForeground} style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        High Contrast Typography
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Enhanced stroke contrast for text legibility
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={systemPrefs.highContrast}
                    onValueChange={(val) => {
                      updateSystemPrefs({ highContrast: val });
                      Haptics.selectionAsync();
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>
                <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 52 }]} />

                <View style={styles.systemActionRow}>
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="volume-medium-outline" size={20} color={colors.mutedForeground} style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        In-App Audio Feedback
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Play subtle audio chimes on message send
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={systemPrefs.audioFeedback}
                    onValueChange={(val) => {
                      updateSystemPrefs({ audioFeedback: val });
                      Haptics.selectionAsync();
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>
              </>
            )}

            {selectedSystemTab === 'storage' && (
              <>
                <Pressable
                  style={({ pressed }) => [styles.systemActionRow, pressed && { opacity: 0.7 }]}
                  onPress={handleClearFontCache}
                >
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="file-tray-full-outline" size={20} color={colors.mutedForeground} style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        Clear Font Cache
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Clear downloaded typeface and layout cache
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.actionBadge, { backgroundColor: colors.muted }]}>
                    <Text style={[styles.actionBadgeText, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                      Clear
                    </Text>
                  </View>
                </Pressable>
                <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 52 }]} />

                <Pressable
                  style={({ pressed }) => [styles.systemActionRow, pressed && { opacity: 0.7 }]}
                  onPress={handleClearMediaCache}
                >
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="images-outline" size={20} color={colors.mutedForeground} style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        Clear Media & Thumbnails
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Clear cached chat previews, images, and thumbnails
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.actionBadge, { backgroundColor: colors.muted }]}>
                    <Text style={[styles.actionBadgeText, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                      Clear
                    </Text>
                  </View>
                </Pressable>
                <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 52 }]} />

                <Pressable
                  style={({ pressed }) => [styles.systemActionRow, pressed && { opacity: 0.7 }]}
                  onPress={handleResetDefaults}
                >
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="trash-outline" size={20} color="#EF4444" style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: '#EF4444', fontFamily: colors.systemFontFamilyBold }]}>
                        Reset All to System Defaults
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Restore default font, theme, and accent color
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
                </Pressable>
              </>
            )}
          </View>
        </View>
        )}
      </ScrollView>

      {/* Language Selector Modal (Bottom Sheet Style) */}
      <Modal
        visible={showLanguageModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowLanguageModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setShowLanguageModal(false)}
          />
          <View style={[styles.bottomSheet, { backgroundColor: colors.background, borderColor: colors.border, paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.sheetHeader}>
              <View>
                <Text style={[styles.sheetTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                  {t('appearance.selectLanguage')}
                </Text>
                <Text style={[styles.sheetSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                  {t('appearance.selectLanguageSub')}
                </Text>
              </View>
              <ModalCloseButton onPress={() => setShowLanguageModal(false)} />
            </View>

            <View style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name="search-outline" size={17} color={colors.mutedForeground} style={styles.searchIcon} />
              <TextInput
                value={languageSearch}
                onChangeText={setLanguageSearch}
                placeholder={t('appearance.searchLanguages')}
                placeholderTextColor={colors.mutedForeground}
                style={[styles.searchInput, { color: colors.foreground, fontFamily: colors.systemFontFamily }]}
                autoCapitalize="none"
                autoCorrect={false}
                clearButtonMode="while-editing"
              />
              {languageSearch.length > 0 && (
                <Pressable onPress={() => setLanguageSearch('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={16} color={colors.mutedForeground} />
                </Pressable>
              )}
            </View>

            <ScrollView
              style={styles.fontsScrollList}
              contentContainerStyle={styles.fontsScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {filteredLanguages.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <Text style={[styles.emptyText, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                    No languages found
                  </Text>
                </View>
              ) : (
                filteredLanguages.map((lang, index) => {
                  const isSelected = appLanguage === lang.id;
                  return (
                    <React.Fragment key={lang.id}>
                      <Pressable
                        onPress={() => void handleSelectLanguage(lang.id)}
                        style={({ pressed }) => [
                          {
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            paddingVertical: 13,
                            paddingHorizontal: 4,
                          },
                          pressed && { opacity: 0.7 },
                        ]}
                      >
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text
                            style={[
                              styles.fontModalItemName,
                              {
                                color: isSelected ? colors.primary : colors.foreground,
                                fontFamily: isSelected ? colors.systemFontFamilyBold : colors.systemFontFamily,
                              },
                            ]}
                          >
                            {lang.label}
                          </Text>
                          <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                            {lang.native}
                          </Text>
                        </View>
                        {isSelected && (
                          <Ionicons name="checkmark" size={20} color={colors.primary} style={{ marginLeft: 12 }} />
                        )}
                      </Pressable>
                      {index < filteredLanguages.length - 1 && (
                        <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 4 }]} />
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Font Selector Modal (Bottom Sheet Style) */}
      <Modal
        visible={showFontModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowFontModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setShowFontModal(false)}
          />
          <View style={[styles.bottomSheet, { backgroundColor: colors.background, borderColor: colors.border, paddingBottom: Math.max(insets.bottom, 16) }]}>
            {/* Modal Header */}
            <View style={styles.sheetHeader}>
              <View>
                <Text style={[styles.sheetTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                  Select System Font
                </Text>
                <Text style={[styles.sheetSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                  Applied to entire app &amp; system UI
                </Text>
              </View>
              <ModalCloseButton onPress={() => setShowFontModal(false)} />
            </View>

            {/* Clean Search Input */}
            <View style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name="search-outline" size={17} color={colors.mutedForeground} style={styles.searchIcon} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search fonts (Arial, Tahoma...)"
                placeholderTextColor={colors.mutedForeground}
                style={[styles.searchInput, { color: colors.foreground, fontFamily: colors.systemFontFamily }]}
                autoCapitalize="none"
                autoCorrect={false}
                clearButtonMode="while-editing"
              />
              {searchQuery.length > 0 && (
                <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={16} color={colors.mutedForeground} />
                </Pressable>
              )}
            </View>

            {/* Just List the Fonts (Clean, Direct on Modal Background, No Card) */}
            <ScrollView
              style={styles.fontsScrollList}
              contentContainerStyle={styles.fontsScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {fonts.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <Text style={[styles.emptyText, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                    No fonts found
                  </Text>
                </View>
              ) : (
                fonts.map((item, index) => {
                  const isSelected = systemFont === item.id;
                  return (
                    <React.Fragment key={item.id}>
                      <Pressable
                        style={({ pressed }) => [
                          styles.fontListItem,
                          isSelected && { backgroundColor: colors.primary + '10' },
                          pressed && { opacity: 0.7 },
                        ]}
                        onPress={() => {
                          setSystemFont(item.id);
                          Haptics.selectionAsync();
                        }}
                      >
                        <Text
                          {...({ preserveFont: true } as any)}
                          style={[
                            styles.fontListItemText,
                            {
                              color: colors.foreground,
                              fontFamily: item.fontFamily,
                            },
                          ]}
                        >
                          {item.name}
                        </Text>

                        {isSelected && (
                          <Ionicons name="checkmark" size={20} color={colors.primary} />
                        )}
                      </Pressable>
                      {index < fonts.length - 1 && (
                        <View style={[styles.listDivider, { backgroundColor: colors.border, marginHorizontal: 12 }]} />
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Default View-Once / Twice Mode Selection Modal */}
      <Modal
        visible={showViewLimitModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowViewLimitModal(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setShowViewLimitModal(false)}>
          <Pressable
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.background,
                paddingBottom: Math.max(insets.bottom + 16, 36),
              },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                Default View-Once / Twice Mode
              </Text>
              <ModalCloseButton onPress={() => setShowViewLimitModal(false)} />
            </View>

            <View style={styles.modalBody}>
              <View style={styles.optionsList}>
                {VIEW_LIMIT_OPTIONS.map((opt, idx) => (
                  <React.Fragment key={opt.value}>
                    <Pressable
                      style={({ pressed }) => [styles.modalOptionRow, pressed && { opacity: 0.7 }]}
                      onPress={() => {
                        Haptics.selectionAsync();
                        updateSystemPrefs({ defaultViewLimit: opt.value });
                        setShowViewLimitModal(false);
                      }}
                    >
                      <View style={styles.modalOptionTextWrap}>
                        <Text style={[styles.modalOptionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                          {opt.label}
                        </Text>
                        <Text style={[styles.modalOptionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                          {opt.desc}
                        </Text>
                      </View>
                      {currentViewLimit === opt.value && (
                        <Ionicons name="checkmark" size={20} color={colors.primary} />
                      )}
                    </Pressable>
                    {idx < VIEW_LIMIT_OPTIONS.length - 1 && (
                      <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
                    )}
                  </React.Fragment>
                ))}
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingTop: 20 },
  sectionWrap: { marginBottom: 28 },
  previewSection: { position: 'relative', zIndex: 20, elevation: 20 },
  sectionTitle: { fontSize: 11, letterSpacing: 1.2, paddingHorizontal: 20, marginBottom: 0 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 12 },
  previewHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 12 },
  helperText: { fontSize: 13, lineHeight: 18, marginTop: 10, paddingHorizontal: 20 },
  previewBox: { marginHorizontal: 16, padding: 16, borderRadius: 16, borderWidth: 1, gap: 14 },
  navRightMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: 150 },
  accentDot: { width: 16, height: 16, borderRadius: 8 },
  navMetaText: { fontSize: 13 },
  msgReceived: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  msgBody: { flex: 1 },
  leftBar: { width: 3, borderRadius: 2, alignSelf: 'stretch', minHeight: 36 },
  msgSentWrap: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'flex-end', gap: 10 },
  msgSent: { alignItems: 'flex-end' },
  rightBar: { width: 3, borderRadius: 2, alignSelf: 'stretch', minHeight: 36 },
  msgText: { fontSize: 15, lineHeight: 22 },
  msgTime: { fontSize: 11, marginTop: 3 },
  msgTimeSentRow: { flexDirection: 'row', justifyContent: 'flex-end' },

  // Themes list
  listContainer: {},
  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 20 },
  listDivider: { height: StyleSheet.hairlineWidth },
  rowLeft: { flexDirection: 'row', alignItems: 'center' },
  rowLabel: { fontSize: 15 },

  // System Tabs & Actions Styles
  systemTabsScroll: { paddingHorizontal: 20, gap: 8, marginTop: 12, marginBottom: 10 },
  systemTabChip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  systemTabChipText: { fontSize: 12.5 },
  systemActionsList: { marginTop: 4 },
  systemActionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13, paddingHorizontal: 20 },
  systemActionLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 12 },
  actionIcon: { marginRight: 14, width: 22, textAlign: 'center' },
  actionTextWrap: { flex: 1 },
  actionTitle: { fontSize: 14.5, marginBottom: 2 },
  actionSubtitle: { fontSize: 12, lineHeight: 16 },
  actionBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  actionBadgeText: { fontSize: 12 },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowValue: { fontSize: 15 },
  systemFontBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  systemFontBadgeText: { fontSize: 13 },

  // Selection Modal Styles (Matching Status Privacy Modal Pattern)
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.6)', justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 16, paddingBottom: 36, paddingHorizontal: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 18, letterSpacing: -0.2 },
  modalBody: { gap: 8 },
  optionsList: { borderRadius: 16, overflow: 'hidden' },
  modalOptionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 4 },
  modalOptionTextWrap: { flex: 1, paddingRight: 10 },
  modalOptionTitle: { fontSize: 15.5 },
  modalOptionSubtitle: { fontSize: 12.5, marginTop: 2 },

  // Bottom Sheet Modal Styles (Matching Screenshot)
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  bottomSheet: { maxHeight: '82%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 10 },
  sheetHandle: { width: 38, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 12 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, marginBottom: 12 },
  sheetTitle: { fontSize: 18 },
  sheetSubtitle: { fontSize: 12, marginTop: 2 },
  
  searchBox: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, height: 40, borderRadius: 12, marginBottom: 8 },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, fontSize: 13.5, height: '100%' },

  fontsScrollList: { maxHeight: 480 },
  fontsScrollContent: { paddingBottom: 16 },
  fontListItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 12, borderRadius: 10 },
  fontListItemText: { fontSize: 16 },

  emptyWrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 30 },
  emptyText: { fontSize: 13 },

  // Seasonal occasion chips
  seasonalChipsSection: { paddingBottom: 12 },
  seasonalChipsScroll: { paddingHorizontal: 20, gap: 8 },
  seasonalChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  seasonalChipText: { fontSize: 12.5 },
  iconGallerySection: { paddingVertical: 12, gap: 10 },
  iconGalleryHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20 },
});


