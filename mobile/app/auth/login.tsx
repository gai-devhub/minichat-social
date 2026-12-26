import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/context/auth-context';
import { usePasscode } from '@/context/passcode-context';
import { useColors } from '@/hooks/useColors';
import { useActiveOccasion } from '@/components/common/SeasonalDecor';
import { MiniChatAppIcon, resolveAppIconId } from '@/components/common/AppIcons';
import { useThemePreference } from '@/context/theme-context';

export default function LoginPage() {
  const colors = useColors();
  const { systemPrefs } = useThemePreference();
  const activeOccasion = useActiveOccasion();
  const resolvedIcon = resolveAppIconId(systemPrefs.appIcon ?? 'auto', activeOccasion?.id ?? null);
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 28);
  const { login } = useAuth();
  const { isPasscodeSet } = usePasscode();

  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const handleLogin = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setErrorMessage('');

    if (!emailOrUsername.trim()) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErrorMessage('Please enter your username, email, or phone.');
      return;
    }
    if (!password.trim()) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErrorMessage('Please enter your password.');
      return;
    }

    setIsLoading(true);
    const result = await login(emailOrUsername, password);
    setIsLoading(false);

    if (!result.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const exactError = result.error || 'Incorrect username, email, or password.';
      setErrorMessage(exactError);
      return;
    }

    if (result.requiresTwoStep) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      router.push({
        pathname: '/auth/two-step-verify' as any,
        params: { next: 'restore', requiresProfileSetup: '0' },
      });
      return;
    }

    if (isPasscodeSet) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace('/auth/passcode-verify' as any);
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.replace({
      pathname: '/auth/restore-backup' as any,
      params: { isNewUser: '0', requiresProfileSetup: '0' },
    });
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: topInset + 10, paddingBottom: insets.bottom + 20 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.centerContainer}>
          {/* Brand App Icon & Header */}
          <View style={styles.brandSection}>
            <View style={{ marginBottom: 16 }}>
              <MiniChatAppIcon iconId={resolvedIcon} size={82} />
            </View>

            <Text style={[styles.title, { color: colors.foreground }]}>Welcome to MiniChat</Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              Fast, private messaging with friends, groups &amp; channels
            </Text>
          </View>

          {/* Form Container */}
          <View style={styles.formContainer}>
            {/* Username / Email / Phone */}
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                EMAIL, PHONE OR USERNAME
              </Text>
              <View
                style={[
                  styles.inputWrap,
                  {
                    borderBottomColor: errorMessage ? colors.destructive : colors.input,
                  },
                ]}
              >
                <Ionicons name="at-outline" size={18} color={errorMessage ? colors.destructive : colors.mutedForeground} />
                <TextInput
                  value={emailOrUsername}
                  onChangeText={(val) => {
                    setEmailOrUsername(val);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="alex or alex@example.com"
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.textInput, { color: colors.foreground }]}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoCorrect={false}
                />
                {emailOrUsername.length > 0 && (
                  <Pressable onPress={() => setEmailOrUsername('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={16} color={colors.mutedForeground} />
                  </Pressable>
                )}
              </View>
            </View>

            {/* Password */}
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>PASSWORD</Text>
              <View
                style={[
                  styles.inputWrap,
                  {
                    borderBottomColor: errorMessage ? colors.destructive : colors.input,
                  },
                ]}
              >
                <Ionicons name="lock-closed-outline" size={18} color={errorMessage ? colors.destructive : colors.mutedForeground} />
                <TextInput
                  value={password}
                  onChangeText={(val) => {
                    setPassword(val);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="•••••••••"
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.textInput, { color: colors.foreground }]}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <Pressable onPress={() => setShowPassword(!showPassword)} hitSlop={10}>
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={colors.mutedForeground}
                  />
                </Pressable>
              </View>
              {errorMessage ? (
                <Text style={[styles.inlineError, { color: colors.destructive }]}>
                  {errorMessage}
                </Text>
              ) : null}
            </View>

            {/* Remember Me & Forgot Password */}
            <View style={styles.passwordLabelRow}>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setRememberMe(!rememberMe);
                }}
                style={styles.rememberRow}
              >
                <View
                  style={[
                    styles.checkbox,
                    {
                      borderColor: rememberMe ? colors.primary : colors.border,
                      backgroundColor: rememberMe ? colors.primary : 'transparent',
                    },
                  ]}
                >
                  {rememberMe && <Ionicons name="checkmark" size={13} color="#FFFFFF" />}
                </View>
                <Text style={[styles.rememberText, { color: colors.foreground }]}>
                  Keep me signed in
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push('/auth/forgot-password' as any);
                }}
              >
                <Text style={[styles.forgotLink, { color: colors.primary }]}>Forgot password?</Text>
              </Pressable>
            </View>

            {/* Sign In Primary Button */}
            <Pressable
              onPress={handleLogin}
              disabled={isLoading}
              style={({ pressed }) => [
                styles.primaryBtn,
                { opacity: pressed || isLoading ? 0.85 : 1 },
              ]}
            >
              <LinearGradient
                colors={[colors.primary, '#f05a47']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.btnGradient}
              >
                <Text style={styles.primaryBtnText}>
                  {isLoading ? 'Signing In...' : 'Sign In'}
                </Text>
                <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
              </LinearGradient>
            </Pressable>

            {/* Go to Register Link */}
            <View style={styles.bottomLinkWrap}>
              <Text style={[styles.bottomText, { color: colors.mutedForeground }]}>
                Don't have an account?{' '}
              </Text>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push('/auth/phone-verify' as any);
                }}
              >
                <Text style={[styles.bottomLinkText, { color: colors.primary }]}>Create One</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  centerContainer: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  brandSection: {
    alignItems: 'center',
    marginBottom: 26,
  },
  iconContainer: {
    width: 76,
    height: 76,
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 4,
    marginBottom: 16,
  },
  appIcon: {
    width: 58,
    height: 58,
    borderRadius: 16,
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
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 290,
    lineHeight: 19,
  },
  formContainer: {
    gap: 16,
  },
  inputGroup: {
    gap: 6,
  },
  passwordLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inputLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 1.1,
  },
  forgotLink: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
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
    fontSize: 14.5,
  },
  inlineError: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12.5,
    marginTop: 4,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rememberText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 6,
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
    fontSize: 16,
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  bottomLinkWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  bottomText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13.5,
  },
  bottomLinkText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 13.5,
  },
});
