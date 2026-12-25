import {
  Text,
  TextInput,
  useThemePreference,
  type ChatBubbleStyle,
  type ChatTickStyle,
} from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { FloatingSaveButton } from '@/components/FloatingSaveButton';
import {
  BubbleStyleMiniPreview,
  CHAT_BUBBLE_STYLES,
  getBubbleStyleLabel,
  StyledMessageBubble,
} from '@/components/chat/StyledMessageBubble';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ColorPicker, { HueSlider, Panel1 } from 'reanimated-color-picker';

import {
  ChatDoodleBackground,
  DOODLE_PRESET_ACCENT,
  DOODLE_PRESET_DEFAULT,
  DOODLE_PRESET_FOREST,
  DOODLE_PRESET_OCEAN,
  DOODLE_PRESET_SUNSET,
  WALLPAPER_TINTS,
  isDoodlePreset,
} from '@/components/ChatDoodleBackground';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { CHAT_TICK_OPTIONS, MessageTick } from '@/components/chat/MessageTick';
import { useColors } from '@/hooks/useColors';
import { getFontFamilyById, useFonts } from '@/hooks/useFonts';

type StyleTab = 'wallpaper' | 'style' | 'color' | 'fonts' | 'ticks';

const ACCENT_PRESETS = [
  '#F05A47',
  '#3B82F6',
  '#10B981',
  '#8B5CF6',
  '#EC4899',
  '#F59E0B',
  '#06B6D4',
  '#6366F1',
  '#EF4444',
  '#64748B',
];

const RADIUS_OPTIONS = [
  { label: 'Sharp', value: 6 },
  { label: 'Soft', value: 12 },
  { label: 'Rounded', value: 18 },
  { label: 'Pill', value: 24 },
];

const WALLPAPER_GALLERY = [
  { id: DOODLE_PRESET_DEFAULT, label: 'System', kind: 'default' as const },
  { id: DOODLE_PRESET_ACCENT, label: 'Accent', kind: 'accent' as const },
  { id: 'none', label: 'Minimal', kind: 'solid' as const },
  { id: DOODLE_PRESET_SUNSET, label: 'Sunset', kind: 'tint' as const },
  { id: DOODLE_PRESET_OCEAN, label: 'Ocean', kind: 'tint' as const },
  { id: DOODLE_PRESET_FOREST, label: 'Forest', kind: 'tint' as const },
];

export default function ChatStyleScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const isDark = colors.scheme === 'dark';

  const {
    accentColor,
    setAccentColor,
    chatFont,
    setChatFont,
    systemFont,
    setSystemFont,
    chatBackground,
    setChatBackground,
    systemPrefs,
    updateSystemPrefs,
  } = useThemePreference();

  const { fonts, searchQuery, setSearchQuery } = useFonts();

  // Staged draft state — previewed live, committed on top-right ✓ Save
  const [draftBg, setDraftBg] = useState<string>(chatBackground ?? DOODLE_PRESET_DEFAULT);
  const [draftAccent, setDraftAccent] = useState<string>((accentColor || colors.primary).toUpperCase());
  const [draftChatFont, setDraftChatFont] = useState<string>(chatFont || 'inter');
  const [draftSystemFont, setDraftSystemFont] = useState<string>(systemFont || 'inter');
  const [draftTickStyle, setDraftTickStyle] = useState<ChatTickStyle>(systemPrefs.chatTickStyle ?? 'classic');
  const [draftBubbleStyle, setDraftBubbleStyle] = useState<ChatBubbleStyle>(systemPrefs.chatBubbleStyle ?? 'line');
  const [draftRadius, setDraftRadius] = useState<number>(systemPrefs.chatBubbleRadius ?? 16);
  const [draftFontSize, setDraftFontSize] = useState<number>(systemPrefs.chatFontSize ?? 15);
  const [draftDim, setDraftDim] = useState<boolean>(systemPrefs.wallpaperDim ?? false);

  const params = useLocalSearchParams<{ section?: string }>();
  const activeSection: StyleTab | null =
    params.section === 'wallpaper' ||
    params.section === 'style' ||
    params.section === 'color' ||
    params.section === 'fonts' ||
    params.section === 'ticks'
      ? params.section
      : null;

  // Sync preview & labels when returning from a sub-page
  useEffect(() => {
    if (activeSection === 'ticks') return;
    setDraftTickStyle(systemPrefs.chatTickStyle ?? 'classic');
    if (activeSection) return;
    setDraftBg(chatBackground ?? DOODLE_PRESET_DEFAULT);
    setDraftAccent((accentColor || colors.primary).toUpperCase());
    setDraftChatFont(chatFont || 'inter');
    setDraftSystemFont(systemFont || 'inter');
    setDraftBubbleStyle(systemPrefs.chatBubbleStyle ?? 'line');
    setDraftRadius(systemPrefs.chatBubbleRadius ?? 16);
    setDraftFontSize(systemPrefs.chatFontSize ?? 15);
    setDraftDim(systemPrefs.wallpaperDim ?? false);
  }, [
    activeSection,
    chatBackground,
    accentColor,
    colors.primary,
    chatFont,
    systemFont,
    systemPrefs.chatTickStyle,
    systemPrefs.chatBubbleStyle,
    systemPrefs.chatBubbleRadius,
    systemPrefs.chatFontSize,
    systemPrefs.wallpaperDim,
  ]);

  const openSectionPage = (tab: StyleTab) => {
    Haptics.selectionAsync();
    router.push({ pathname: '/settings/chat-style', params: { section: tab } } as any);
  };

  const pageTitle =
    activeSection === 'wallpaper'
      ? 'Wallpaper'
      : activeSection === 'style'
        ? 'Style'
        : activeSection === 'color'
          ? 'Color'
          : activeSection === 'fonts'
            ? 'Fonts'
            : activeSection === 'ticks'
              ? 'Read Receipts'
              : 'Chat Style';
  const [showFontSearch, setShowFontSearch] = useState(false);

  // Native bottom-sheet modals
  const [showTickModal, setShowTickModal] = useState(false);
  const [showColorModal, setShowColorModal] = useState(false);
  const [hexInput, setHexInput] = useState((accentColor || colors.primary).toUpperCase());

  const draftChatFontFamily = useMemo(() => getFontFamilyById(draftChatFont), [draftChatFont]);
  const draftChatFontLabel = useMemo(
    () => fonts.find((f) => f.id === draftChatFont)?.name || draftChatFont,
    [fonts, draftChatFont],
  );
  const activeTickMeta = useMemo(
    () => CHAT_TICK_OPTIONS.find((t) => t.id === draftTickStyle) ?? CHAT_TICK_OPTIONS[0],
    [draftTickStyle],
  );

  const isPlainBg = draftBg === 'none' || draftBg === '';
  const isCustomPhoto = !isPlainBg && !isDoodlePreset(draftBg);
  const activeTint = WALLPAPER_TINTS[draftBg];

  const previewCanvasBg = activeTint
    ? isDark
      ? activeTint.darkBg
      : activeTint.lightBg
    : isDark
      ? '#0B0F14'
      : '#F4F1EC';

  const handleSave = () => {
    setChatBackground(draftBg);
    setAccentColor(draftAccent);
    setChatFont(draftChatFont);
    setSystemFont(draftSystemFont);
    updateSystemPrefs({
      chatTickStyle: draftTickStyle,
      chatBubbleStyle: draftBubbleStyle,
      chatBubbleRadius: draftRadius,
      chatFontSize: draftFontSize,
      wallpaperDim: draftDim,
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
  };

  const handlePickPhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission needed', 'Allow photo library access to pick a chat wallpaper.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (!res.canceled && res.assets[0]?.uri) {
        setDraftBg(res.assets[0].uri);
        Haptics.selectionAsync();
      }
    } catch {
      Alert.alert('Error', 'Could not pick wallpaper image.');
    }
  };

  const handleApplyHex = () => {
    let hex = hexInput.trim();
    if (!hex) return;
    if (!hex.startsWith('#')) hex = `#${hex}`;
    if (/^#([0-9A-F]{3}){1,2}$/i.test(hex)) {
      const upper = hex.toUpperCase();
      setDraftAccent(upper);
      setHexInput(upper);
      setShowColorModal(false);
      Haptics.selectionAsync();
    } else {
      Alert.alert('Invalid Color', 'Enter a valid hex code such as #F05A47.');
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: pageTitle,
        }}
      />

      {/* Full-Bleed Live Chat Preview Stage */}
      <View
        style={[
          styles.previewStage,
          {
            backgroundColor: previewCanvasBg,
            borderBottomColor: colors.border,
          },
        ]}
      >
        {isDoodlePreset(draftBg) ? (
          <ChatDoodleBackground
            transparent
            variant={draftBg === DOODLE_PRESET_ACCENT ? 'accent' : 'default'}
            opacity={isDark ? 0.14 : 0.12}
          />
        ) : isCustomPhoto ? (
          <>
            <Image source={{ uri: draftBg }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: colors.background, opacity: draftDim ? 0.72 : 0.42 },
              ]}
              pointerEvents="none"
            />
          </>
        ) : null}

        {draftDim && !isCustomPhoto && (
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: isDark ? '#000000' : '#0F172A', opacity: isDark ? 0.35 : 0.08 },
            ]}
            pointerEvents="none"
          />
        )}

        <View
          style={[
            styles.datePill,
            { backgroundColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.07)' },
          ]}
        >
          <Text style={[styles.datePillText, { color: colors.mutedForeground }]}>Today</Text>
        </View>

        {/* Received Preview Message */}
        <StyledMessageBubble
          bubbleStyle={draftBubbleStyle}
          mine={false}
          text="Hey! How does the new chat style feel?"
          time="11:21 AM"
          accentColor={draftAccent}
          fontFamily={draftChatFontFamily}
          fontSize={draftFontSize}
          tickStyle={draftTickStyle}
        />

        {/* Sent Preview Message */}
        <StyledMessageBubble
          bubbleStyle={draftBubbleStyle}
          mine
          text={`Super crisp with ${draftChatFontLabel}!`}
          time="11:22 AM"
          accentColor={draftAccent}
          fontFamily={draftChatFontFamily}
          fontSize={draftFontSize}
          tickStyle={draftTickStyle}
        />
      </View>

      {/* Solid Controls Panel — Index Page (List) or Dedicated Sub-Page */}
      <View style={[styles.controlsPanel, { backgroundColor: colors.background }]}>
        <ScrollView
          style={styles.controlsScroll}
          contentContainerStyle={[
            styles.controlsContent,
            { paddingBottom: Math.max(insets.bottom, 20) + 72 },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {!activeSection && (
            <>
              <Text style={[styles.listEyebrow, { color: colors.primary }]}>CUSTOMIZE</Text>

              <Pressable
                onPress={() => openSectionPage('wallpaper')}
                style={({ pressed }) => [
                  styles.accordionHeaderRow,
                  {
                    borderBottomColor: colors.border,
                    backgroundColor: pressed ? colors.card : 'transparent',
                  },
                ]}
              >
                <View style={styles.rowLeft}>
                  <Ionicons name="image-outline" size={20} color={colors.mutedForeground} />
                  <Text style={[styles.accordionTitle, { color: colors.foreground }]}>Wallpaper</Text>
                </View>
                <View style={styles.accordionRight}>
                  <Text style={[styles.accordionValue, { color: colors.mutedForeground }]} numberOfLines={1}>
                    {isCustomPhoto
                      ? 'Custom'
                      : isPlainBg
                        ? 'Plain'
                        : WALLPAPER_GALLERY.find((w) => w.id === draftBg)?.label || 'Classic'}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
                </View>
              </Pressable>

              <Pressable
                onPress={() => openSectionPage('style')}
                style={({ pressed }) => [
                  styles.accordionHeaderRow,
                  {
                    borderBottomColor: colors.border,
                    backgroundColor: pressed ? colors.card : 'transparent',
                  },
                ]}
              >
                <View style={styles.rowLeft}>
                  <Ionicons name="chatbubbles-outline" size={20} color={colors.mutedForeground} />
                  <Text style={[styles.accordionTitle, { color: colors.foreground }]}>Style</Text>
                </View>
                <View style={styles.accordionRight}>
                  <Text style={[styles.accordionValue, { color: colors.mutedForeground }]}>
                    {getBubbleStyleLabel(draftBubbleStyle)}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
                </View>
              </Pressable>

              <Pressable
                onPress={() => openSectionPage('color')}
                style={({ pressed }) => [
                  styles.accordionHeaderRow,
                  {
                    borderBottomColor: colors.border,
                    backgroundColor: pressed ? colors.card : 'transparent',
                  },
                ]}
              >
                <View style={styles.rowLeft}>
                  <Ionicons name="color-palette-outline" size={20} color={colors.mutedForeground} />
                  <Text style={[styles.accordionTitle, { color: colors.foreground }]}>Color</Text>
                </View>
                <View style={styles.accordionRight}>
                  <View style={[styles.accordionColorDot, { backgroundColor: draftAccent }]} />
                  <Text style={[styles.accordionValue, { color: colors.mutedForeground }]}>
                    {draftAccent}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
                </View>
              </Pressable>

              <Pressable
                onPress={() => openSectionPage('fonts')}
                style={({ pressed }) => [
                  styles.accordionHeaderRow,
                  {
                    borderBottomColor: colors.border,
                    backgroundColor: pressed ? colors.card : 'transparent',
                  },
                ]}
              >
                <View style={styles.rowLeft}>
                  <Ionicons name="text-outline" size={20} color={colors.mutedForeground} />
                  <Text style={[styles.accordionTitle, { color: colors.foreground }]}>Fonts</Text>
                </View>
                <View style={styles.accordionRight}>
                  <Text style={[styles.accordionValue, { color: colors.mutedForeground }]} numberOfLines={1}>
                    {draftChatFontLabel}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
                </View>
              </Pressable>
            </>
          )}

          {/* PAGE: WALLPAPER */}
          {activeSection === 'wallpaper' && (
            <View style={styles.sectionStack}>
              <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
                BUILT-IN WALLPAPERS
              </Text>

              <View style={styles.wallpaperGrid}>
                {WALLPAPER_GALLERY.map((opt) => {
                  const selected =
                    opt.id === 'none' ? isPlainBg : draftBg === opt.id;
                  const tint = WALLPAPER_TINTS[opt.id];
                  const thumbBg = tint
                    ? isDark
                      ? tint.darkBg
                      : tint.lightBg
                    : isDark
                      ? '#121820'
                      : '#F4F1EC';

                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setDraftBg(opt.id === 'none' ? '' : opt.id);
                      }}
                      style={styles.wallpaperCol}
                    >
                      <View
                        style={[
                          styles.wallpaperThumb,
                          {
                            backgroundColor: thumbBg,
                            borderColor: selected ? draftAccent : colors.border,
                            borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
                          },
                        ]}
                      >
                        {opt.kind !== 'solid' && (
                          <ChatDoodleBackground
                            transparent
                            variant={opt.kind === 'accent' ? 'accent' : 'default'}
                            opacity={opt.kind === 'accent' ? 0.28 : 0.22}
                          />
                        )}
                        <View style={styles.mockMsgStack}>
                          <View style={styles.mockLeftRow}>
                            <View style={[styles.mockBar, { backgroundColor: colors.foreground }]} />
                            <View
                              style={[
                                styles.mockLine,
                                {
                                  width: '62%',
                                  backgroundColor: isDark
                                    ? 'rgba(255,255,255,0.28)'
                                    : 'rgba(15,23,42,0.22)',
                                },
                              ]}
                            />
                          </View>
                          <View style={styles.mockRightRow}>
                            <View
                              style={[
                                styles.mockLine,
                                {
                                  width: '50%',
                                  backgroundColor: isDark
                                    ? 'rgba(255,255,255,0.28)'
                                    : 'rgba(15,23,42,0.22)',
                                },
                              ]}
                            />
                            <View style={[styles.mockBar, { backgroundColor: draftAccent }]} />
                          </View>
                        </View>
                        {selected && (
                          <View style={[styles.thumbCheck, { backgroundColor: draftAccent }]}>
                            <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                          </View>
                        )}
                      </View>
                      <Text
                        style={[
                          styles.wallpaperLabel,
                          {
                            color: selected ? draftAccent : colors.foreground,
                            fontFamily: selected ? 'Inter_600SemiBold' : 'Inter_500Medium',
                          },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={[styles.divider, { backgroundColor: colors.border }]} />

              <Pressable
                onPress={() => void handlePickPhoto()}
                style={({ pressed }) => [
                  styles.listRow,
                  { borderBottomColor: colors.border, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <View style={styles.rowLeft}>
                  <Ionicons name="images-outline" size={20} color={draftAccent} />
                  <Text style={[styles.rowTitle, { color: colors.foreground }]}>
                    Choose from Photo Library
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color={colors.mutedForeground} />
              </Pressable>

              <View style={[styles.listRow, { borderBottomColor: 'transparent' }]}>
                <View style={styles.rowLeft}>
                  <Ionicons name="contrast-outline" size={20} color={colors.mutedForeground} />
                  <View>
                    <Text style={[styles.rowTitle, { color: colors.foreground }]}>
                      Dim Wallpaper
                    </Text>
                    <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                      Improve message contrast over busy backgrounds
                    </Text>
                  </View>
                </View>
                <Switch
                  value={draftDim}
                  onValueChange={(v) => {
                    Haptics.selectionAsync();
                    setDraftDim(v);
                  }}
                  trackColor={{ false: colors.border, true: draftAccent }}
                />
              </View>

              {isCustomPhoto && (
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setDraftBg(DOODLE_PRESET_DEFAULT);
                  }}
                  style={styles.resetLink}
                >
                  <Text style={styles.resetLinkText}>Remove custom photo</Text>
                </Pressable>
              )}
            </View>
          )}

          {/* PAGE: STYLE */}
          {activeSection === 'style' && (
            <View style={styles.sectionStack}>
              <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
                MESSAGE LAYOUT
              </Text>

              <View style={styles.bubbleStyleGrid}>
                {CHAT_BUBBLE_STYLES.map((item) => {
                  const selected = draftBubbleStyle === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setDraftBubbleStyle(item.id);
                      }}
                      style={[
                        styles.bubbleStyleGridCard,
                        {
                          backgroundColor: colors.card,
                          borderColor: selected ? draftAccent : colors.border,
                          borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
                        },
                      ]}
                    >
                      <BubbleStyleMiniPreview styleId={item.id} accentColor={draftAccent} />
                      <Text
                        style={[
                          styles.wallpaperLabel,
                          {
                            color: selected ? draftAccent : colors.foreground,
                            fontFamily: selected ? 'Inter_600SemiBold' : 'Inter_500Medium',
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={[styles.divider, { backgroundColor: colors.border }]} />

              {/* Read Receipt Ticks Selector (Navigates to Dedicated 24-Sample Page) */}
              <Pressable
                onPress={() => openSectionPage('ticks')}
                style={({ pressed }) => [
                  styles.listRow,
                  { borderBottomColor: colors.border, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <View style={styles.rowLeft}>
                  <Ionicons name="checkmark-done-outline" size={20} color={draftAccent} />
                  <View>
                    <Text style={[styles.rowTitle, { color: colors.foreground }]}>
                      Read Receipt Ticks
                    </Text>
                    <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                      {activeTickMeta.label}
                    </Text>
                  </View>
                </View>
                <View style={styles.tickPreviewBadge}>
                  <MessageTick
                    status="read"
                    tickStyle={draftTickStyle}
                    accentColor={draftAccent}
                    mutedColor={colors.mutedForeground}
                    size={15}
                  />
                  <Ionicons name="chevron-forward" size={17} color={colors.mutedForeground} />
                </View>
              </Pressable>

              {/* Text Size Stepper */}
              <View style={[styles.listRow, { borderBottomColor: colors.border }]}>
                <View style={styles.rowLeft}>
                  <Ionicons name="text-outline" size={20} color={colors.mutedForeground} />
                  <View>
                    <Text style={[styles.rowTitle, { color: colors.foreground }]}>
                      Message Text Size
                    </Text>
                    <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                      {draftFontSize} pt
                    </Text>
                  </View>
                </View>
                <View style={[styles.stepperWrap, { backgroundColor: colors.secondary }]}>
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setDraftFontSize((s) => Math.max(13, s - 1));
                    }}
                    style={styles.stepperBtn}
                  >
                    <Text style={[styles.stepperText, { color: colors.foreground, fontSize: 13 }]}>
                      A-
                    </Text>
                  </Pressable>
                  <View style={[styles.stepperDiv, { backgroundColor: colors.border }]} />
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setDraftFontSize((s) => Math.min(19, s + 1));
                    }}
                    style={styles.stepperBtn}
                  >
                    <Text style={[styles.stepperText, { color: colors.foreground, fontSize: 16 }]}>
                      A+
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          )}

          {/* PAGE: COLOR */}
          {activeSection === 'color' && (
            <View style={styles.sectionStack}>
              <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
                ACCENT PRESETS
              </Text>

              <View style={styles.swatchGrid}>
                {ACCENT_PRESETS.map((hex) => {
                  const active = draftAccent.toLowerCase() === hex.toLowerCase();
                  return (
                    <Pressable
                      key={hex}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setDraftAccent(hex);
                        setHexInput(hex);
                      }}
                      style={styles.swatchCell}
                    >
                      <View
                        style={[
                          styles.swatchRing,
                          { borderColor: active ? hex : 'transparent' },
                        ]}
                      >
                        <View style={[styles.swatchDot, { backgroundColor: hex }]}>
                          {active && <Ionicons name="checkmark" size={15} color="#FFFFFF" />}
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              <View style={[styles.divider, { backgroundColor: colors.border }]} />

              {/* Inline Custom Color Picker Popover right under the row */}
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setHexInput(draftAccent);
                  setShowColorModal((prev) => !prev);
                }}
                style={({ pressed }) => [
                  styles.listRow,
                  { borderBottomColor: 'transparent', opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <View style={styles.rowLeft}>
                  <View style={[styles.customColorPreview, { backgroundColor: draftAccent }]} />
                  <View>
                    <Text style={[styles.rowTitle, { color: colors.foreground }]}>
                      Custom Color Picker
                    </Text>
                    <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                      Fine-tune spectrum &amp; hex ({draftAccent})
                    </Text>
                  </View>
                </View>
                <Ionicons
                  name={showColorModal ? 'chevron-up' : 'chevron-down'}
                  size={17}
                  color={colors.mutedForeground}
                />
              </Pressable>

              {showColorModal && (
                <View
                  style={[
                    styles.inlineColorPopover,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <ColorPicker
                    value={draftAccent}
                    thumbSize={18}
                    onCompleteJS={({ hex }) => {
                      const upper = hex.toUpperCase();
                      setDraftAccent(upper);
                      setHexInput(upper);
                    }}
                    style={{ gap: 8 }}
                  >
                    <Panel1 style={styles.compactColorPanel} />
                    <HueSlider style={styles.compactHueSlider} />
                  </ColorPicker>

                  <View style={[styles.inlineHexRow, { borderBottomColor: colors.border }]}>
                    <View style={[styles.compactHexDot, { backgroundColor: draftAccent }]} />
                    <TextInput
                      value={hexInput}
                      onChangeText={setHexInput}
                      placeholder="#F05A47"
                      placeholderTextColor={colors.mutedForeground}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      style={[styles.inlineHexInput, { color: colors.foreground, fontFamily: 'Inter_600SemiBold' }]}
                    />
                    <Pressable
                      onPress={handleApplyHex}
                      style={[styles.compactDoneBtn, { backgroundColor: draftAccent }]}
                    >
                      <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
          )}

          {/* PAGE: FONTS */}
          {activeSection === 'fonts' && (
            <View style={styles.sectionStack}>
              <View style={styles.fontHeaderRow}>
                {showFontSearch ? (
                  <View style={[styles.fontSearchInline, { borderBottomColor: colors.border }]}>
                    <Ionicons name="search-outline" size={16} color={colors.mutedForeground} />
                    <TextInput
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                      placeholder="Search typefaces..."
                      placeholderTextColor={colors.mutedForeground}
                      style={[styles.searchInput, { color: colors.foreground }]}
                      autoFocus
                    />
                    <Pressable
                      onPress={() => {
                        Haptics.selectionAsync();
                        setSearchQuery('');
                        setShowFontSearch(false);
                      }}
                      hitSlop={8}
                    >
                      <Ionicons name="close" size={18} color={colors.mutedForeground} />
                    </Pressable>
                  </View>
                ) : (
                  <>
                    <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
                      TYPEFACES
                    </Text>
                    <Pressable
                      onPress={() => {
                        Haptics.selectionAsync();
                        setShowFontSearch(true);
                      }}
                      hitSlop={8}
                      accessibilityLabel="Search typefaces"
                      style={({ pressed }) => [
                        styles.fontSearchIconBtn,
                        { backgroundColor: colors.card, opacity: pressed ? 0.7 : 1 },
                      ]}
                    >
                      <Ionicons name="search-outline" size={18} color={colors.primary} />
                    </Pressable>
                  </>
                )}
              </View>

              <View style={styles.fontList}>
                {fonts.map((f, idx) => {
                  const selected = draftChatFont === f.id;
                  return (
                    <React.Fragment key={f.id}>
                      <Pressable
                        onPress={() => {
                          Haptics.selectionAsync();
                          setDraftChatFont(f.id);
                          setDraftSystemFont(f.id);
                        }}
                        style={({ pressed }) => [
                          styles.fontRow,
                          pressed && { opacity: 0.65 },
                        ]}
                      >
                        <Text
                          {...({ preserveFont: true } as any)}
                          style={[
                            styles.fontName,
                            {
                              color: selected ? draftAccent : colors.foreground,
                              fontFamily: f.fontFamily,
                            },
                          ]}
                        >
                          {f.name}
                        </Text>
                        <View style={styles.fontRight}>
                          <Text
                            {...({ preserveFont: true } as any)}
                            style={[
                              styles.fontSample,
                              {
                                color: selected ? draftAccent : colors.mutedForeground,
                                fontFamily: f.fontFamily,
                              },
                            ]}
                          >
                            Aa
                          </Text>
                          {selected && (
                            <Ionicons name="checkmark" size={18} color={draftAccent} />
                          )}
                        </View>
                      </Pressable>
                      {idx < fonts.length - 1 && (
                        <View style={[styles.divider, { backgroundColor: colors.border }]} />
                      )}
                    </React.Fragment>
                  );
                })}
              </View>
            </View>
          )}

          {/* PAGE: READ RECEIPTS (24 Samples — 4 per row) */}
          {activeSection === 'ticks' && (
            <View style={styles.sectionStack}>
              <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
                READ RECEIPT STYLES (24)
              </Text>

              <View style={styles.tickGrid}>
                {CHAT_TICK_OPTIONS.map((opt) => {
                  const selected = draftTickStyle === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setDraftTickStyle(opt.id);
                      }}
                      style={[
                        styles.tickGridCell,
                        {
                          backgroundColor: colors.card,
                          borderColor: selected ? draftAccent : colors.border,
                          borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
                        },
                      ]}
                    >
                      <View style={styles.tickGridIcons}>
                        <MessageTick
                          status="sent"
                          tickStyle={opt.id}
                          accentColor={draftAccent}
                          mutedColor={colors.mutedForeground}
                          size={14}
                        />
                        <MessageTick
                          status="read"
                          tickStyle={opt.id}
                          accentColor={draftAccent}
                          mutedColor={colors.mutedForeground}
                          size={14}
                        />
                      </View>
                      <Text
                        style={[
                          styles.tickGridLabel,
                          {
                            color: selected ? draftAccent : colors.foreground,
                            fontFamily: selected ? 'Inter_600SemiBold' : 'Inter_500Medium',
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </ScrollView>
      </View>

      <FloatingSaveButton
        visible={Boolean(activeSection)}
        onPress={handleSave}
        accessibilityLabel="Save chat style"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  saveHeaderBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Top full-bleed chat preview
  previewStage: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 18,
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  datePill: {
    alignSelf: 'center',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    marginBottom: 2,
  },
  datePillText: { fontFamily: 'Inter_500Medium', fontSize: 11 },
  msgReceived: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, maxWidth: '84%' },
  msgBody: { flex: 1 },
  leftBar: { width: 3, borderRadius: 2, alignSelf: 'stretch', minHeight: 34 },
  msgSentWrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'flex-end',
    gap: 10,
    alignSelf: 'flex-end',
    maxWidth: '84%',
  },
  msgSent: { alignItems: 'flex-end' },
  rightBar: { width: 3, borderRadius: 2, alignSelf: 'stretch', minHeight: 34 },
  bubbleReceived: {
    alignSelf: 'flex-start',
    maxWidth: '84%',
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  bubbleSent: {
    alignSelf: 'flex-end',
    maxWidth: '84%',
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  msgText: { fontSize: 15, lineHeight: 21 },
  msgTime: { fontSize: 11, marginTop: 3 },
  metaSentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 5,
    marginTop: 3,
  },

  tgBubbleOuterLeft: {
    alignSelf: 'flex-start',
    paddingLeft: 9,
    maxWidth: '86%',
  },
  tgBubbleOuterRight: {
    alignSelf: 'flex-end',
    paddingRight: 9,
    maxWidth: '86%',
  },
  tgInlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    columnGap: 7,
    rowGap: 1,
  },
  tgInlineMetaSent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginBottom: 0.5,
  },
  tgInlineTime: {
    fontSize: 10.5,
    marginBottom: 0.5,
  },
  bubbleCardShadow: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.09,
    shadowRadius: 3,
    elevation: 2,
  },

  // Bottom solid panel — vertical settings list
  controlsPanel: { flex: 1 },
  listEyebrow: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 1,
    marginBottom: 6,
  },
  accordionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  accordionTitle: {
    fontFamily: 'Inter_500Medium',
    fontSize: 15.5,
  },
  accordionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '48%',
  },
  accordionValue: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13.5,
  },
  accordionColorDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  accordionBody: {
    paddingTop: 14,
    paddingBottom: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  inlineColorPopover: {
    width: 248,
    alignSelf: 'flex-end',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    gap: 8,
    marginTop: -6,
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
    elevation: 5,
  },
  compactColorPanel: {
    height: 82,
    borderRadius: 8,
  },
  compactHueSlider: {
    height: 16,
    borderRadius: 8,
  },
  compactHexDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  inlineHexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: 1,
    paddingBottom: 4,
  },
  inlineHexInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 2,
  },
  compactDoneBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },

  controlsScroll: { flex: 1 },
  controlsContent: { paddingHorizontal: 18, paddingTop: 14 },
  sectionStack: { gap: 14 },
  sectionLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    letterSpacing: 0.8,
  },
  divider: { height: StyleSheet.hairlineWidth },

  // Wallpaper 3-col gallery
  wallpaperGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
    rowGap: 14,
  },
  wallpaperCol: {
    width: '33.33%',
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 6,
  },
  wallpaperThumb: {
    width: '100%',
    aspectRatio: 0.86,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    paddingHorizontal: 9,
  },
  mockMsgStack: { gap: 9 },
  mockLeftRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  mockRightRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 5 },
  mockBar: { width: 2.5, height: 13, borderRadius: 2 },
  mockLine: { height: 6.5, borderRadius: 4 },
  thumbCheck: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wallpaperLabel: { fontSize: 12 },

  // Bubble layout 3x3 grid
  bubbleStyleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  bubbleStyleGridCard: {
    width: '31%',
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 6,
  },
  // Read Receipt 4-column grid (24 samples)
  tickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tickGridCell: {
    width: '23.2%',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tickGridIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 20,
  },
  tickGridLabel: {
    fontSize: 10.5,
    textAlign: 'center',
  },
  miniBubbleStage: { width: '100%', gap: 7, paddingVertical: 6 },
  miniPillLeft: {
    width: '68%',
    height: 16,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    borderBottomRightRadius: 10,
    borderBottomLeftRadius: 3,
    alignSelf: 'flex-start',
  },
  miniPillRight: {
    width: '60%',
    height: 16,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 3,
    alignSelf: 'flex-end',
  },

  // List rows
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, paddingRight: 10 },
  rowTitle: { fontFamily: 'Inter_500Medium', fontSize: 15 },
  rowSub: { fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 2 },
  tickPreviewBadge: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepperWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    overflow: 'hidden',
  },
  stepperBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperDiv: { width: StyleSheet.hairlineWidth, height: 18 },
  stepperText: { fontFamily: 'Inter_600SemiBold' },

  radiusRow: { flexDirection: 'row', gap: 8 },
  radiusPill: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radiusPillText: { fontFamily: 'Inter_600SemiBold', fontSize: 12.5 },

  resetLink: { alignSelf: 'center', paddingVertical: 6 },
  resetLinkText: { color: '#EF4444', fontFamily: 'Inter_500Medium', fontSize: 13.5 },

  // Swatch grid (2x5)
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 12,
  },
  swatchCell: { width: '20%', alignItems: 'center' },
  swatchRing: { padding: 3, borderRadius: 24, borderWidth: 2 },
  swatchDot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customColorPreview: { width: 24, height: 24, borderRadius: 12 },

  // Fonts tab
  fontHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 36,
  },
  fontSearchIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fontSearchInline: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 36,
    borderBottomWidth: 1.5,
  },
  searchInput: { flex: 1, fontSize: 14, height: '100%' },
  fontList: { marginTop: 2 },
  fontRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
  },
  fontName: { fontSize: 16 },
  fontRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fontSample: { fontSize: 14 },

  // Bottom sheet modals
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  bottomSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
    maxHeight: '78%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sheetTitle: { fontFamily: 'Inter_700Bold', fontSize: 17 },
  sheetSub: { fontFamily: 'Inter_400Regular', fontSize: 12.5, marginTop: 2 },
  tickOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
  },
  tickSamplePair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  colorPanel: { height: 150, borderRadius: 14 },
  hueSlider: { height: 24, borderRadius: 12 },
  pillInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingLeft: 12,
    paddingRight: 5,
    height: 44,
    gap: 8,
  },
  hexPreviewDot: { width: 22, height: 22, borderRadius: 11 },
  pillInput: { flex: 1, fontSize: 14, height: '100%' },
  inlineBtn: {
    paddingHorizontal: 16,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
});
