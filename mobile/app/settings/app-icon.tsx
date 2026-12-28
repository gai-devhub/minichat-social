import { Text, applyNativeAppIcon, useThemePreference } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Stack, router } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  APP_ICON_CATALOG,
  MiniChatAppIcon,
  resolveAppIconId,
  type AppIconId,
} from '@/components/common/AppIcons';
import { useActiveOccasion } from '@/components/common/SeasonalDecor';
import { useColors } from '@/hooks/useColors';

export default function AppIconScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const isDark = colors.scheme === 'dark';
  const { systemPrefs, updateSystemPrefs } = useThemePreference();
  const activeOccasion = useActiveOccasion();

  const savedIcon: AppIconId = systemPrefs.appIcon ?? 'auto';
  const [draftIcon, setDraftIcon] = useState<AppIconId>(savedIcon);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraftIcon(savedIcon);
  }, [savedIcon]);

  const selectedIcon: AppIconId = draftIcon;
  const resolvedIcon = resolveAppIconId(selectedIcon, activeOccasion?.id ?? null);
  const autoResolved = resolveAppIconId('auto', activeOccasion?.id ?? null);
  const activeLabel =
    selectedIcon === 'auto'
      ? `Auto · ${activeOccasion ? activeOccasion.name : 'Classic'}`
      : APP_ICON_CATALOG.find((i) => i.id === selectedIcon)?.name || 'Classic';

  const handleSelect = (id: AppIconId) => {
    Haptics.selectionAsync();
    setDraftIcon(id);
  };

  const handleSave = useCallback(async () => {
    if (saving) return;
    Haptics.selectionAsync();
    setSaving(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 220));
      updateSystemPrefs({ appIcon: draftIcon });
      const result = await applyNativeAppIcon(resolvedIcon, true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (result.status === 'failed') {
        Alert.alert(
          'In-App Icon Saved',
          'This icon was added recently and is not in the current iOS build yet. Rebuild the native app (npx expo run:ios) to use it on your Home Screen.',
          [{ text: 'OK', onPress: () => router.back() }],
        );
      } else {
        router.back();
      }
    } finally {
      setSaving(false);
    }
  }, [saving, updateSystemPrefs, draftIcon, resolvedIcon]);

  const headerBtnSize = colors.compactUi ? 32 : 38;
  const headerBtnBg = isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(255, 255, 255, 0.62)';

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              onPress={() => void handleSave()}
              disabled={saving}
              hitSlop={10}
              accessibilityLabel="Save app icon"
              style={({ pressed }) => [
                styles.headerDoneBtn,
                {
                  width: headerBtnSize,
                  height: headerBtnSize,
                  borderRadius: Math.round(headerBtnSize / 2),
                  backgroundColor: headerBtnBg,
                  opacity: pressed ? 0.72 : 1,
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                },
              ]}
            >
              {saving ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Ionicons name="checkmark" size={colors.compactUi ? 18 : 20} color={colors.primary} />
              )}
            </Pressable>
          ),
        }}
      />
      {/* Pinned Home-Screen Preview Stage at Top */}
      <View
        style={[
          styles.previewStage,
          {
            backgroundColor: isDark ? '#0B0F14' : '#F4F1EC',
            borderBottomColor: colors.border,
          },
        ]}
      >
        <View style={styles.iconShadowWrap}>
          <MiniChatAppIcon iconId={resolvedIcon} size={78} />
        </View>
        <Text style={[styles.previewAppName, { color: colors.foreground }]}>MiniChat</Text>
        <View style={[styles.activePill, { backgroundColor: colors.primary + '18' }]}>
          <Text style={[styles.activePillText, { color: colors.primary }]}>{activeLabel}</Text>
        </View>
      </View>

      {/* Solid Icon Grid Below */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 20) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>
          APP ICON STYLES
        </Text>

        <View style={styles.grid}>
          {/* Auto (Seasonal) */}
          <Pressable onPress={() => handleSelect('auto')} style={styles.gridItem}>
            <View
              style={[
                styles.iconFrame,
                { borderColor: selectedIcon === 'auto' ? colors.primary : 'transparent' },
              ]}
            >
              <MiniChatAppIcon iconId={autoResolved} size={58} />
              {selectedIcon === 'auto' && (
                <View style={[styles.checkDot, { backgroundColor: colors.primary }]}>
                  <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                </View>
              )}
            </View>
            <Text
              style={[
                styles.iconLabel,
                {
                  color: selectedIcon === 'auto' ? colors.primary : colors.foreground,
                  fontFamily: selectedIcon === 'auto' ? 'Inter_600SemiBold' : 'Inter_500Medium',
                },
              ]}
              numberOfLines={1}
            >
              Auto
            </Text>
          </Pressable>

          {APP_ICON_CATALOG.map((icon) => {
            const active = selectedIcon === icon.id;
            return (
              <Pressable
                key={icon.id}
                onPress={() => handleSelect(icon.id)}
                style={styles.gridItem}
              >
                <View
                  style={[
                    styles.iconFrame,
                    { borderColor: active ? colors.primary : 'transparent' },
                  ]}
                >
                  <MiniChatAppIcon iconId={icon.id} size={58} />
                  {active && (
                    <View style={[styles.checkDot, { backgroundColor: colors.primary }]}>
                      <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                    </View>
                  )}
                </View>
                <Text
                  style={[
                    styles.iconLabel,
                    {
                      color: active ? colors.primary : colors.foreground,
                      fontFamily: active ? 'Inter_600SemiBold' : 'Inter_500Medium',
                    },
                  ]}
                  numberOfLines={1}
                >
                  {icon.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerDoneBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewStage: {
    alignItems: 'center',
    paddingVertical: 22,
    paddingHorizontal: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconShadowWrap: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 6,
  },
  previewAppName: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    marginTop: 10,
  },
  activePill: {
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  activePillText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11.5,
  },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 18, paddingTop: 18 },
  sectionTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    letterSpacing: 0.8,
    marginBottom: 16,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 18,
  },
  gridItem: {
    width: '25%',
    alignItems: 'center',
    gap: 6,
  },
  iconFrame: {
    padding: 3,
    borderRadius: 18,
    borderWidth: 2,
    position: 'relative',
  },
  checkDot: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconLabel: {
    fontSize: 11.5,
    textAlign: 'center',
    paddingHorizontal: 2,
  },
});
