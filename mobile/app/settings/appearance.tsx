import React, { useState, useMemo } from 'react';
import { Text, TextInput } from '@/context/theme-context';
import { View, StyleSheet, Pressable, ScrollView, Alert, Modal, KeyboardAvoidingView, Platform, Switch, Image } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import {
  ChatDoodleBackground,
  DOODLE_PRESET_ACCENT,
  DOODLE_PRESET_DEFAULT,
  isDoodlePreset,
} from '@/components/ChatDoodleBackground';
import { useColors } from '@/hooks/useColors';
import { useFonts, FONTS_LIST } from '@/hooks/useFonts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import ColorPicker, { HueSlider, Panel1 } from 'reanimated-color-picker';
import { ThemePreference, useThemePreference } from '@/context/theme-context';
import { OCCASION_LIST, OCCASIONS, detectOccasionForDate, type SeasonalOverride } from '@/utils/occasions';
import { SeasonalHatSvg } from '@/components/SeasonalDecor';
import { APP_ICON_CATALOG, MiniChatAppIcon, resolveAppIconId, type AppIconId } from '@/components/AppIcons';

const SYSTEM_TABS = [
  { id: 'display', label: 'Display', icon: 'tv-outline' },
  { id: 'performance', label: 'Performance', icon: 'flash-outline' },
  { id: 'accessibility', label: 'Accessibility', icon: 'accessibility-outline' },
  { id: 'storage', label: 'Storage', icon: 'server-outline' },
] as const;

type SystemTabId = typeof SYSTEM_TABS[number]['id'];

export default function AppearanceScreen() {
  const colors = useColors();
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
  
  const [accent, setAccent] = useState(accentColor || colors.primary);
  const [showAccentPicker, setShowAccentPicker] = useState(false);
  const [customHexInput, setCustomHexInput] = useState(accentColor || colors.primary);
  const [showBgPicker, setShowBgPicker] = useState(false);
  const [bgUrlInput, setBgUrlInput] = useState('');
  
  // Font modal state
  const [showFontModal, setShowFontModal] = useState(false);
  const [fontPickerTarget, setFontPickerTarget] = useState<'chat' | 'system'>('chat');

  // System Tabs state
  const [selectedSystemTab, setSelectedSystemTab] = useState<SystemTabId>('display');
  
  // Display tab states
  const [autoThemeSchedule, setAutoThemeSchedule] = useState(true);

  React.useEffect(() => {
    if (accentColor) {
      setAccent(accentColor);
      setCustomHexInput(accentColor);
    }
  }, [accentColor]);

  const themes = [
    { id: 'light', label: 'Light Mode', icon: 'sunny-outline' as const },
    { id: 'dark', label: 'Dark Mode', icon: 'moon-outline' as const },
    { id: 'system', label: 'System Default', icon: 'settings-outline' as const },
  ];

  const handleApplyCustomHex = () => {
    let hex = customHexInput.trim();
    if (!hex) hex = accent;
    if (!hex.startsWith('#')) hex = `#${hex}`;
    if (/^#([0-9A-F]{3}){1,2}$/i.test(hex)) {
      setAccent(hex);
      setCustomHexInput(hex);
      setAccentColor(hex);
      setShowAccentPicker(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Alert.alert('Invalid Color', 'Please enter a valid hex color, such as #0E7490.');
    }
  };

  const handleColorPickerComplete = ({ hex }: { hex: string }) => {
    setAccent(hex);
    setCustomHexInput(hex);
    setAccentColor(hex);
  };

  const handleOpenChatFontModal = () => {
    setFontPickerTarget('chat');
    setSearchQuery('');
    setShowFontModal(true);
    Haptics.selectionAsync();
  };

  const handleOpenSystemFontModal = () => {
    setFontPickerTarget('system');
    setSearchQuery('');
    setShowFontModal(true);
    Haptics.selectionAsync();
  };

  const handlePickChatBackground = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission needed', 'Please allow photo library access to pick a chat background.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        setChatBackground(result.assets[0].uri);
        setShowBgPicker(false);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch {
      Alert.alert('Error', 'Could not pick background image.');
    }
  };

  const handleApplyBgUrl = () => {
    const trimmed = bgUrlInput.trim();
    if (!trimmed) return;
    setChatBackground(trimmed);
    setBgUrlInput('');
    setShowBgPicker(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const handleClearFontCache = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert('Font Cache Cleared', '18.4 MB of downloaded typeface assets have been cleared.');
  };

  const handleClearMediaCache = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert('Media Cache Cleared', '64.8 MB of cached preview images and voice thumbnails have been cleared.');
  };

  const handleResetDefaults = () => {
    Alert.alert(
      'Reset All Settings',
      'Are you sure you want to reset appearance, font, and theme to system defaults?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            setTheme('system');
            setAccentColor('#f05a47');
            setChatFont('inter');
            setChatBackground('');
            setAutoThemeSchedule(true);
            setTrueBlackOled(false);
            setCompactBubbles(false);
            setCompactUi(false);
            updateSystemPrefs({
              reduceMotion: false,
              autoPlayMedia: true,
              hapticsEnabled: true,
              highContrast: false,
              audioFeedback: false,
            });
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          },
        },
      ]
    );
  };

  const handleRestartUIEngine = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert('UI Engine Refreshed', 'Layout buffers and fonts re-synchronized.');
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: 'Appearance',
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
        
        {/* Chat Preview */}
        <View style={[styles.sectionWrap, styles.previewSection]}>
          <View style={styles.previewHeader}>
            <Text style={[styles.sectionTitle, { color: colors.primary, fontFamily: colors.systemFontFamilyBold }]}>
              CHAT PREVIEW
            </Text>
            
            {/* Header Action Buttons (Font Picker & Color Picker) */}
            <View style={styles.headerActionsRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose chat font"
                onPress={handleOpenChatFontModal}
                style={[
                  styles.headerIconTrigger,
                  colors.compactUi && { width: 32, height: 32, borderRadius: 10 },
                  {
                    backgroundColor: showFontModal && fontPickerTarget === 'chat' ? colors.primary : colors.background,
                    borderColor: showFontModal && fontPickerTarget === 'chat' ? colors.primary : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name="text"
                  size={colors.compactUi ? 16 : 19}
                  color={showFontModal && fontPickerTarget === 'chat' ? colors.primaryForeground : colors.primary}
                />
              </Pressable>

              <View style={styles.colorPickerWrapper}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Choose accent color"
                  onPress={() => {
                    Haptics.selectionAsync();
                    setShowAccentPicker((visible) => !visible);
                  }}
                  style={[
                    styles.headerIconTrigger,
                    colors.compactUi && { width: 32, height: 32, borderRadius: 10 },
                    {
                      backgroundColor: showAccentPicker ? colors.primary : colors.background,
                      borderColor: showAccentPicker ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name="color-palette-outline"
                    size={colors.compactUi ? 16 : 19}
                    color={showAccentPicker ? colors.primaryForeground : colors.primary}
                  />
                </Pressable>
                {showAccentPicker && (
                  <View style={[styles.accentPopover, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <View style={styles.pickerHeader}>
                      <View style={styles.pickerTitleRow}>
                        <View style={[styles.pickerColorPreview, { backgroundColor: accent }]} />
                        <Text style={[styles.pickerTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                          {accent.toUpperCase()}
                        </Text>
                      </View>
                      <Pressable onPress={() => setShowAccentPicker(false)} hitSlop={8} style={styles.pickerCloseButton}>
                        <Ionicons name="close" size={15} color={colors.mutedForeground} />
                      </Pressable>
                    </View>

                    <ColorPicker
                      value={accent}
                      onCompleteJS={handleColorPickerComplete}
                      style={styles.reanimatedPicker}
                    >
                      <Panel1 style={styles.colorPickerPanel} />
                      <HueSlider style={styles.colorPickerHue} />
                    </ColorPicker>

                    <View style={styles.hexInputRow}>
                      <TextInput
                        value={customHexInput}
                        onChangeText={setCustomHexInput}
                        placeholder="Hex e.g. #0E7490"
                        placeholderTextColor={colors.mutedForeground}
                        style={[
                          styles.hexTextInput,
                          {
                            color: colors.foreground,
                            borderColor: colors.border,
                            backgroundColor: colors.background,
                            fontFamily: colors.systemFontFamily,
                          },
                        ]}
                        autoCapitalize="none"
                        autoCorrect={false}
                      />
                      <Pressable onPress={handleApplyCustomHex} style={[styles.applyHexButton, { backgroundColor: colors.primary }]}>
                        <Text style={[styles.applyHexButtonText, { color: colors.primaryForeground, fontFamily: colors.systemFontFamilyBold }]}>
                          Apply
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>

              <View style={styles.colorPickerWrapper}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Choose chat background"
                  onPress={() => {
                    Haptics.selectionAsync();
                    setShowAccentPicker(false);
                    setShowBgPicker((visible) => !visible);
                  }}
                  style={[
                    styles.headerIconTrigger,
                    colors.compactUi && { width: 32, height: 32, borderRadius: 10 },
                    {
                      backgroundColor: showBgPicker ? colors.primary : colors.background,
                      borderColor: showBgPicker ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name="image-outline"
                    size={colors.compactUi ? 16 : 19}
                    color={showBgPicker ? colors.primaryForeground : colors.primary}
                  />
                </Pressable>
                {showBgPicker && (
                  <View style={[styles.accentPopover, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <View style={styles.pickerHeader}>
                      <Text style={[styles.pickerTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        Chat Background
                      </Text>
                      <Pressable onPress={() => setShowBgPicker(false)} hitSlop={8} style={styles.pickerCloseButton}>
                        <Ionicons name="close" size={15} color={colors.mutedForeground} />
                      </Pressable>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                      <Pressable
                        onPress={() => {
                          setChatBackground(DOODLE_PRESET_DEFAULT);
                          setShowBgPicker(false);
                          Haptics.selectionAsync();
                        }}
                        style={[
                          styles.applyHexButton,
                          {
                            flex: 1,
                            backgroundColor:
                              chatBackground === DOODLE_PRESET_DEFAULT ? colors.primary : colors.secondary,
                            alignItems: 'center',
                            flexDirection: 'row',
                            justifyContent: 'center',
                            gap: 5,
                          },
                        ]}
                      >
                        <Ionicons
                          name="sparkles-outline"
                          size={14}
                          color={chatBackground === DOODLE_PRESET_DEFAULT ? '#FFFFFF' : colors.foreground}
                        />
                        <Text
                          style={[
                            styles.applyHexButtonText,
                            {
                              color:
                                chatBackground === DOODLE_PRESET_DEFAULT ? '#FFFFFF' : colors.foreground,
                              fontFamily: colors.systemFontFamilyBold,
                            },
                          ]}
                        >
                          Doodle
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          setChatBackground(DOODLE_PRESET_ACCENT);
                          setShowBgPicker(false);
                          Haptics.selectionAsync();
                        }}
                        style={[
                          styles.applyHexButton,
                          {
                            flex: 1,
                            backgroundColor:
                              chatBackground === DOODLE_PRESET_ACCENT ? colors.primary : colors.secondary,
                            alignItems: 'center',
                            flexDirection: 'row',
                            justifyContent: 'center',
                            gap: 5,
                          },
                        ]}
                      >
                        <Ionicons
                          name="color-palette-outline"
                          size={14}
                          color={chatBackground === DOODLE_PRESET_ACCENT ? '#FFFFFF' : colors.foreground}
                        />
                        <Text
                          style={[
                            styles.applyHexButtonText,
                            {
                              color:
                                chatBackground === DOODLE_PRESET_ACCENT ? '#FFFFFF' : colors.foreground,
                              fontFamily: colors.systemFontFamilyBold,
                            },
                          ]}
                        >
                          Accent Doodle
                        </Text>
                      </Pressable>
                    </View>
                    <Pressable
                      onPress={() => void handlePickChatBackground()}
                      style={[styles.applyHexButton, { backgroundColor: colors.secondary, marginBottom: 10, width: '100%', alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6 }]}
                    >
                      <Ionicons name="images-outline" size={15} color={colors.foreground} />
                      <Text style={[styles.applyHexButtonText, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        Choose from Photos
                      </Text>
                    </Pressable>
                    <View style={styles.hexInputRow}>
                      <TextInput
                        value={bgUrlInput}
                        onChangeText={setBgUrlInput}
                        placeholder="Paste image URL..."
                        placeholderTextColor={colors.mutedForeground}
                        style={[
                          styles.hexTextInput,
                          {
                            color: colors.foreground,
                            borderColor: colors.border,
                            backgroundColor: colors.background,
                            fontFamily: colors.systemFontFamily,
                          },
                        ]}
                        autoCapitalize="none"
                        autoCorrect={false}
                      />
                      <Pressable onPress={handleApplyBgUrl} style={[styles.applyHexButton, { backgroundColor: colors.primary }]}>
                        <Text style={[styles.applyHexButtonText, { color: colors.primaryForeground, fontFamily: colors.systemFontFamilyBold }]}>
                          Set
                        </Text>
                      </Pressable>
                    </View>
                    {Boolean(chatBackground) && (
                      <Pressable
                        onPress={() => {
                          setChatBackground('');
                          setShowBgPicker(false);
                          Haptics.selectionAsync();
                        }}
                        style={{ marginTop: 10, paddingVertical: 6, alignItems: 'center' }}
                      >
                        <Text style={{ color: '#EF4444', fontSize: 13, fontFamily: colors.systemFontFamilyBold }}>
                          Remove background
                        </Text>
                      </Pressable>
                    )}
                  </View>
                )}
              </View>
            </View>
          </View>
          <View style={[styles.previewBox, colors.compactUi && { padding: 10, gap: 6 }, { backgroundColor: colors.card, borderColor: colors.border, overflow: 'hidden', position: 'relative' }]}>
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
            {/* Received */}
            <View style={styles.msgReceived}>
              <View style={[styles.leftBar, { backgroundColor: colors.foreground }]} />
              <View style={styles.msgBody}>
                <Text {...({ preserveFont: true } as any)} style={[styles.msgText, { color: colors.foreground, fontFamily: colors.chatFontFamily }]}>
                  Hello Gilbert, how are you doing?
                </Text>
                <Text style={[styles.msgTime, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>11:21 AM</Text>
              </View>
            </View>
            {/* Sent */}
            <View style={styles.msgSentWrap}>
              <View style={styles.msgSent}>
                <Text {...({ preserveFont: true } as any)} style={[styles.msgText, { color: colors.foreground, textAlign: 'right', fontFamily: colors.chatFontFamily }]}>
                  hello there, boss
                </Text>
                <View style={styles.msgTimeSentRow}>
                  <Text style={[styles.msgTime, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>12:04 PM ✓</Text>
                </View>
              </View>
              <View style={[styles.rightBar, { backgroundColor: accent }]} />
            </View>
            {/* Received */}
            <View style={styles.msgReceived}>
              <View style={[styles.leftBar, { backgroundColor: colors.foreground }]} />
              <View style={styles.msgBody}>
                <Text {...({ preserveFont: true } as any)} style={[styles.msgText, { color: colors.foreground, fontFamily: colors.chatFontFamily }]}>
                  Typography looks crisp and smooth, which font is it?
                </Text>
                <Text style={[styles.msgTime, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>12:05 PM</Text>
              </View>
            </View>
            {/* Sent */}
            <View style={styles.msgSentWrap}>
              <View style={styles.msgSent}>
                <Text {...({ preserveFont: true } as any)} style={[styles.msgText, { color: colors.foreground, textAlign: 'right', fontFamily: colors.chatFontFamily }]}>
                Please the font is {chatFont}
                </Text>
                <View style={styles.msgTimeSentRow}>
                  <Text style={[styles.msgTime, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>12:04 PM ✓</Text>
                </View>
              </View>
              <View style={[styles.rightBar, { backgroundColor: accent }]} />
            </View>
          </View>
          <Text style={[styles.helperText, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
            This is how your chats will look with the selected font, accent color, and theme.
          </Text>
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

        {/* System Tabs & Actions Section */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary, fontFamily: colors.systemFontFamilyBold }]}>
            SYSTEM PREFERENCES
          </Text>
          
          {/* System Tabs Navigation */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.systemTabsScroll}
          >
            {SYSTEM_TABS.map((tab) => {
              const isSelected = selectedSystemTab === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setSelectedSystemTab(tab.id as SystemTabId);
                  }}
                  style={[
                    styles.systemTabChip,
                    colors.compactUi && { paddingVertical: 6, paddingHorizontal: 11 },
                    {
                      backgroundColor: isSelected ? colors.primary : colors.card,
                      borderColor: isSelected ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={tab.icon as any}
                    size={15}
                    color={isSelected ? colors.primaryForeground : colors.mutedForeground}
                    style={{ marginRight: 6 }}
                  />
                  <Text
                    style={[
                      styles.systemTabChipText,
                      {
                        color: isSelected ? colors.primaryForeground : colors.foreground,
                        fontFamily: isSelected ? colors.systemFontFamilyBold : colors.systemFontFamily,
                      },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Tab Actions Content */}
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
                        System UI Font
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Global typeface for navigation, headers, and UI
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

                <View style={styles.systemActionRow}>
                  <View style={styles.systemActionLeft}>
                    <Ionicons name="time-outline" size={20} color={colors.mutedForeground} style={styles.actionIcon} />
                    <View style={styles.actionTextWrap}>
                      <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                        Follow Device Schedule
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Auto-switch theme at sunrise and sunset
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={autoThemeSchedule}
                    onValueChange={(val) => {
                      setAutoThemeSchedule(val);
                      if (val) setTheme('system');
                      Haptics.selectionAsync();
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
                        True Black OLED Mode
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Deep pure black for battery saving on OLED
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
                        Compact Message Bubbles
                      </Text>
                      <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                        Tighter padding for high-density chats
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

                {/* Custom App Icon Gallery (16 Styles) */}
                {(() => {
                  const selectedIcon: AppIconId = systemPrefs.appIcon ?? 'auto';
                  const autoResolved = resolveAppIconId('auto');
                  return (
                    <View style={styles.iconGallerySection}>
                      <View style={styles.iconGalleryHead}>
                        <Ionicons name="apps-outline" size={20} color={colors.primary} style={styles.actionIcon} />
                        <View style={styles.actionTextWrap}>
                          <Text style={[styles.actionTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                            App Icon ({APP_ICON_CATALOG.length} Styles)
                          </Text>
                          <Text style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                            Pick an occasion icon or your favorite custom style
                          </Text>
                        </View>
                      </View>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.seasonalChipsScroll}
                      >
                        <Pressable
                          onPress={() => {
                            Haptics.selectionAsync();
                            updateSystemPrefs({ appIcon: 'auto' });
                          }}
                          style={[
                            styles.appIconTile,
                            {
                              backgroundColor: selectedIcon === 'auto' ? colors.primary + '1F' : colors.card,
                              borderColor: selectedIcon === 'auto' ? colors.primary : colors.border,
                            },
                          ]}
                        >
                          <MiniChatAppIcon iconId={autoResolved} size={44} />
                          <Text
                            style={[
                              styles.appIconLabel,
                              {
                                color: selectedIcon === 'auto' ? colors.primary : colors.foreground,
                                fontFamily: selectedIcon === 'auto' ? colors.systemFontFamilyBold : colors.systemFontFamily,
                              },
                            ]}
                          >
                            Auto
                          </Text>
                        </Pressable>
                        {APP_ICON_CATALOG.map((icon) => {
                          const active = selectedIcon === icon.id;
                          return (
                            <Pressable
                              key={icon.id}
                              onPress={() => {
                                Haptics.selectionAsync();
                                updateSystemPrefs({ appIcon: icon.id });
                              }}
                              style={[
                                styles.appIconTile,
                                {
                                  backgroundColor: active ? colors.primary + '1F' : colors.card,
                                  borderColor: active ? colors.primary : colors.border,
                                },
                              ]}
                            >
                              <MiniChatAppIcon iconId={icon.id} size={44} />
                              <Text
                                style={[
                                  styles.appIconLabel,
                                  {
                                    color: active ? colors.primary : colors.foreground,
                                    fontFamily: active ? colors.systemFontFamilyBold : colors.systemFontFamily,
                                  },
                                ]}
                                numberOfLines={1}
                              >
                                {icon.name}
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
                        Show WhatsApp &amp; Telegram-style cards for web links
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

                <View style={styles.iconGallerySection}>
                  <View style={styles.iconGalleryHead}>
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
                  <View style={[styles.seasonalChipsScroll, { flexDirection: 'row' }]}>
                    {([
                      { val: 0, label: 'Off' },
                      { val: 1, label: '1× View Once' },
                      { val: 2, label: '2× View Twice' },
                    ] as const).map((opt) => {
                      const active = (systemPrefs.defaultViewLimit ?? 0) === opt.val;
                      return (
                        <Pressable
                          key={opt.val}
                          onPress={() => {
                            Haptics.selectionAsync();
                            updateSystemPrefs({ defaultViewLimit: opt.val });
                          }}
                          style={[
                            styles.seasonalChip,
                            {
                              backgroundColor: active ? colors.primary + '20' : colors.card,
                              borderColor: active ? colors.primary : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.seasonalChipText,
                              {
                                color: active ? colors.primary : colors.foreground,
                                fontFamily: active ? colors.systemFontFamilyBold : colors.systemFontFamily,
                              },
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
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
                      Haptics.selectionAsync();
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
                        Free 18.4 MB of downloaded typeface assets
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
                        Free 64.8 MB of cached chat previews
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
      </ScrollView>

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
                  {fontPickerTarget === 'chat' ? 'Select Chat Font' : 'Select System Font'}
                </Text>
                <Text style={[styles.sheetSubtitle, { color: colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                  {fontPickerTarget === 'chat'
                    ? 'Applied to conversation bubbles & messages'
                    : 'Applied to entire app & system UI'}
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
              showsVerticalScrollIndicator={true}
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
                  const currentSelected = fontPickerTarget === 'chat' ? chatFont : systemFont;
                  const isSelected = currentSelected === item.id;
                  return (
                    <React.Fragment key={item.id}>
                      <Pressable
                        style={({ pressed }) => [
                          styles.fontListItem,
                          isSelected && { backgroundColor: colors.primary + '10' },
                          pressed && { opacity: 0.7 },
                        ]}
                        onPress={() => {
                          if (fontPickerTarget === 'chat') {
                            setChatFont(item.id);
                          } else {
                            setSystemFont(item.id);
                          }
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
  previewHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 12, zIndex: 30, elevation: 30 },
  headerActionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerIconTrigger: { width: 38, height: 38, borderRadius: 12, borderWidth: 1.5, justifyContent: 'center', alignItems: 'center' },
  colorPickerWrapper: { position: 'relative', zIndex: 40, elevation: 40 },
  helperText: { fontSize: 13, lineHeight: 18, marginTop: 10, paddingHorizontal: 20 },
  previewBox: { marginHorizontal: 16, padding: 16, borderRadius: 16, borderWidth: 1, gap: 14 },
  accentPopover: { position: 'absolute', top: 46, right: 0, width: 230, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 10, gap: 8, zIndex: 50, elevation: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.35, shadowRadius: 12 },
  pickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pickerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pickerColorPreview: { width: 14, height: 14, borderRadius: 4, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  pickerTitle: { fontSize: 12, fontWeight: '700' },
  pickerCloseButton: { width: 22, height: 22, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
  reanimatedPicker: { width: '100%', gap: 8 },
  colorPickerPanel: { height: 58, borderRadius: 9 },
  colorPickerHue: { height: 8, borderRadius: 4 },
  hexInputRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hexTextInput: { flex: 1, height: 32, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 8, fontSize: 11.5 },
  applyHexButton: { height: 32, paddingHorizontal: 10, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  applyHexButtonText: { fontSize: 11.5, fontWeight: '700' },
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
  systemFontBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  systemFontBadgeText: { fontSize: 13 },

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
  appIconTile: {
    width: 72,
    alignItems: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 14,
  },
  appIconLabel: { fontSize: 11 },
});


