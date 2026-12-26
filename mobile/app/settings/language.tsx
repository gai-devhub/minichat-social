import React, { useEffect } from 'react';
import { Text, useThemePreference } from '@/context/theme-context';
import { View, StyleSheet, Pressable, ScrollView, Platform } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColors } from '@/hooks/useColors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { getApiBaseUrl } from '@/services/apiBaseUrl';

export const APP_LANGUAGES = [
  { id: 'en', label: 'English (US)', native: 'English' },
  { id: 'en-gb', label: 'English (UK)', native: 'English (UK)' },
  { id: 'es', label: 'Spanish', native: 'Español' },
  { id: 'fr', label: 'French', native: 'Français' },
  { id: 'de', label: 'German', native: 'Deutsch' },
  { id: 'it', label: 'Italian', native: 'Italiano' },
  { id: 'pt', label: 'Portuguese', native: 'Português' },
  { id: 'ru', label: 'Russian', native: 'Русский' },
  { id: 'ja', label: 'Japanese', native: '日本語' },
  { id: 'ko', label: 'Korean', native: '한국어' },
  { id: 'zh', label: 'Chinese', native: '中文' },
  { id: 'ar', label: 'Arabic', native: 'العربية' },
] as const;

export function getLanguageLabel(code?: string): string {
  const found = APP_LANGUAGES.find((l) => l.id === code);
  return found ? found.label : 'English (US)';
}

export default function LanguageScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { appLanguage, setAppLanguage } = useThemePreference();

  useEffect(() => {
    (async () => {
      try {
        const token = await AsyncStorage.getItem('@minichat_access_token');
        if (!token) return;
        const res = await fetch(`${getApiBaseUrl()}/auth/language`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.language && typeof data.language === 'string') {
            setAppLanguage(data.language);
          }
        }
      } catch {}
    })();
  }, [setAppLanguage]);

  const handleSelectLanguage = async (langId: string) => {
    Haptics.selectionAsync();
    setAppLanguage(langId);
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

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: 'Language',
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.foreground,
          headerShadowVisible: false,
          headerLeft: () => (
            <Pressable onPress={() => router.back()} style={{ marginLeft: Platform.OS === 'ios' ? -8 : 0, padding: 8 }}>
              <Ionicons name="chevron-back" size={24} color={colors.foreground} />
            </Pressable>
          ),
        }}
      />

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 20 }]}>
        <View style={styles.listContainer}>
          {APP_LANGUAGES.map((lang, index) => {
            const isSelected = appLanguage === lang.id;
            return (
              <React.Fragment key={lang.id}>
                <Pressable
                  style={[styles.listRow, colors.compactUi && { paddingVertical: 8, paddingHorizontal: 14 }]}
                  onPress={() => void handleSelectLanguage(lang.id)}
                >
                  <View style={styles.rowLeft}>
                    <Text style={[styles.rowLabel, { color: colors.foreground }]}>{lang.label}</Text>
                    <Text style={[styles.rowDesc, { color: colors.mutedForeground }]}>{lang.native}</Text>
                  </View>
                  {isSelected && (
                    <Ionicons name="checkmark" size={22} color={colors.primary} />
                  )}
                </Pressable>
                {index < APP_LANGUAGES.length - 1 && (
                  <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
                )}
              </React.Fragment>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingTop: 10 },
  listContainer: {},
  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 16 },
  listDivider: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  rowLeft: { flex: 1 },
  rowLabel: { fontFamily: 'Inter_500Medium', fontSize: 15, marginBottom: 4 },
  rowDesc: { fontFamily: 'Inter_400Regular', fontSize: 13 },
});
