import { Text, TextInput, useThemePreference } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MiniChatAppIcon, resolveAppIconId } from '@/components/common/AppIcons';
import { BackButton } from '@/components/common/BackButton';
import { useActiveOccasion } from '@/components/common/SeasonalDecor';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';

export default function ForgotPasswordPage() {
  const colors = useColors();
  const { systemPrefs } = useThemePreference();
  const activeOccasion = useActiveOccasion();
  const resolvedIcon = resolveAppIconId(systemPrefs.appIcon ?? 'auto', activeOccasion?.id ?? null);
  const insets = useSafeAreaInsets();
  const { requestPasswordReset } = useAuth();

  const [email, setEmail] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSendCode = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setErrorMessage('');

    if (!email.trim() || !email.includes('@')) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    setIsSending(true);
    const res = await requestPasswordReset(email.trim().toLowerCase());
    setIsSending(false);

    if (res.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.push({
        pathname: '/auth/verify-code' as any,
        params: { email: email.trim().toLowerCase() },
      });
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErrorMessage(res.error || 'Could not send verification code.');
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 20) }]}>
        <BackButton />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 16 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.centerContainer}>
          <View style={styles.brandSection}>
            <View style={{ marginBottom: 16 }}>
              <MiniChatAppIcon iconId={resolvedIcon} size={76} />
            </View>
            <Text style={[styles.title, { color: colors.foreground }]}>Reset Password</Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              Enter your email address and we&apos;ll send you a 6-digit verification code
            </Text>
          </View>

          <View style={styles.formContainer}>
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                EMAIL ADDRESS
              </Text>
              <View
                style={[
                  styles.inputWrap,
                  { borderBottomColor: errorMessage ? colors.destructive : colors.border },
                ]}
              >
                <Ionicons
                  name="mail-outline"
                  size={18}
                  color={errorMessage ? colors.destructive : colors.mutedForeground}
                />
                <TextInput
                  value={email}
                  onChangeText={(val) => {
                    setEmail(val);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="e.g. alex@example.com"
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.textInput, { color: colors.foreground }]}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoCorrect={false}
                  autoFocus
                />
                {email.length > 0 && (
                  <Pressable onPress={() => setEmail('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={16} color={colors.mutedForeground} />
                  </Pressable>
                )}
              </View>
              {errorMessage ? (
                <Text style={[styles.inlineError, { color: colors.destructive }]}>
                  {errorMessage}
                </Text>
              ) : null}
            </View>
          </View>
        </View>

        <View style={styles.bottomWrap}>
          <Pressable
            onPress={handleSendCode}
            disabled={isSending}
            style={({ pressed }) => [
              styles.primaryBtn,
              { opacity: pressed || isSending ? 0.85 : 1 },
            ]}
          >
            <LinearGradient
              colors={[colors.primary, '#f05a47']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.btnGradient}
            >
              <Text style={styles.primaryBtnText}>
                {isSending ? 'Sending Code...' : 'Send 6-Digit Code'}
              </Text>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </LinearGradient>
          </Pressable>

          <View style={styles.bottomLinkWrap}>
            <Text style={[styles.bottomText, { color: colors.mutedForeground }]}>
              Remember your password?{' '}
            </Text>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.replace('/auth/login' as any);
              }}
            >
              <Text style={[styles.bottomLinkText, { color: colors.primary }]}>Sign In</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: { paddingHorizontal: 18, paddingBottom: 6 },
  scroll: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 24,
  },
  centerContainer: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  brandSection: {
    alignItems: 'center',
    marginBottom: 28,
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
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 300,
    lineHeight: 19,
  },
  formContainer: { gap: 18 },
  inputGroup: { gap: 6 },
  inputLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 1.1,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 46,
    borderBottomWidth: 1.5,
    paddingHorizontal: 2,
    gap: 10,
  },
  textInput: {
    flex: 1,
    height: '100%',
    fontFamily: 'Inter_500Medium',
    fontSize: 15,
  },
  inlineError: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12.5,
    marginTop: 4,
  },
  bottomWrap: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    gap: 12,
    paddingTop: 24,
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
  bottomLinkWrap: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 4,
  },
  bottomText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13.5,
  },
  bottomLinkText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13.5,
  },
});
