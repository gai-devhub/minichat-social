import { Text, useThemePreference } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MiniChatAppIcon, resolveAppIconId } from '@/components/common/AppIcons';
import { useActiveOccasion } from '@/components/common/SeasonalDecor';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';

export default function ResetSuccessPage() {
  const colors = useColors();
  const { systemPrefs } = useThemePreference();
  const activeOccasion = useActiveOccasion();
  const resolvedIcon = resolveAppIconId(systemPrefs.appIcon ?? 'auto', activeOccasion?.id ?? null);
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ email?: string }>();
  const displayEmail = params.email || user?.email || '';

  const handleSignIn = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.replace('/auth/login' as any);
  };

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: colors.background,
          paddingTop: Math.max(insets.top, 28) + 24,
          paddingBottom: Math.max(insets.bottom, 24),
        },
      ]}
    >
      <View style={styles.centerContainer}>
        <View style={{ marginBottom: 18 }}>
          <MiniChatAppIcon iconId={resolvedIcon} size={78} />
        </View>

        <Ionicons name="checkmark-circle" size={44} color="#10B981" style={{ marginBottom: 12 }} />

        <Text style={[styles.title, { color: colors.foreground }]}>Password Updated</Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          Your MiniChat password has been updated successfully
          {displayEmail ? ` for ${displayEmail}` : ''}.
        </Text>
      </View>

      <View style={styles.bottomWrap}>
        <Pressable
          onPress={handleSignIn}
          style={({ pressed }) => [styles.primaryBtn, { opacity: pressed ? 0.86 : 1 }]}
        >
          <LinearGradient
            colors={[colors.primary, '#f05a47']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.btnGradient}
          >
            <Text style={styles.primaryBtnText}>Sign In with New Password</Text>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 22,
    justifyContent: 'space-between',
  },
  centerContainer: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    alignItems: 'center',
    paddingTop: 32,
  },
  title: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 25,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
    maxWidth: 300,
  },
  bottomWrap: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  primaryBtn: {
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
});
