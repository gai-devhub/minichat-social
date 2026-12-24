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

export default function LoginPage() {
  const colors = useColors();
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
      Alert.alert('Missing Input', 'Please enter your username or company email.');
      return;
    }
    if (!password.trim()) {
      Alert.alert('Missing Input', 'Please enter your password.');
      return;
    }

    setIsLoading(true);
    const result = await login(emailOrUsername, password);
    setIsLoading(false);

    if (!result.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const exactError = result.error || 'Invalid credentials. Please create an account or verify password.';
      setErrorMessage(exactError);
      Alert.alert(
        'Authentication Error',
        exactError,
        [
          { text: 'Try Again', style: 'cancel' },
          { text: 'Create Account', onPress: () => router.push('/auth/register' as any) },
        ]
      );
      return;
    }

    if (result.requiresTwoStep) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      router.push('/auth/two-step-verify' as any);
      return;
    }

    if (isPasscodeSet) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace('/auth/passcode-verify' as any);
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.replace('/(tabs)');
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
            <View style={[styles.iconContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Image
                source={require('@/assets/images/icon.png')}
                style={styles.appIcon}
                resizeMode="contain"
              />
            </View>

            <Text style={[styles.title, { color: colors.foreground }]}>Welcome Back</Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              Sign in to access your company workspace & chats
            </Text>
          </View>

          {/* Form Container */}
          <View style={styles.formContainer}>
            {/* Error Banner at Top of Form */}
            {errorMessage ? (
              <View
                style={[
                  styles.errorBanner,
                  {
                    backgroundColor: colors.destructive + '14',
                    borderColor: colors.destructive + '40',
                  },
                ]}
              >
                <Ionicons name="alert-circle" size={17} color={colors.destructive} />
                <Text style={[styles.errorText, { color: colors.destructive }]}>
                  {errorMessage}
                </Text>
                <Pressable onPress={() => setErrorMessage('')} hitSlop={8}>
                  <Ionicons name="close" size={15} color={colors.destructive} />
                </Pressable>
              </View>
            ) : null}

            {/* Username / Company Email */}
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                USERNAME OR COMPANY EMAIL
              </Text>
              <View
                style={[
                  styles.inputWrap,
                  {
                    backgroundColor: colors.card,
                    borderColor: errorMessage ? colors.destructive : colors.border,
                  },
                ]}
              >
                <Ionicons name="mail-outline" size={18} color={errorMessage ? colors.destructive : colors.mutedForeground} />
                <TextInput
                  value={emailOrUsername}
                  onChangeText={(val) => {
                    setEmailOrUsername(val);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="e.g. mail@ji-corp.com"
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
              <View style={styles.passwordLabelRow}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>PASSWORD</Text>
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    router.push('/auth/forgot-password' as any);
                  }}
                >
                  <Text style={[styles.forgotLink, { color: colors.primary }]}>Forgot?</Text>
                </Pressable>
              </View>
              <View
                style={[
                  styles.inputWrap,
                  {
                    backgroundColor: colors.card,
                    borderColor: errorMessage ? colors.destructive : colors.border,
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
            </View>

            {/* Remember Me */}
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
                Keep me signed in on this device
              </Text>
            </Pressable>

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
                  router.push('/auth/register' as any);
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
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    gap: 10,
  },
  textInput: {
    flex: 1,
    height: '100%',
    fontFamily: 'Inter_500Medium',
    fontSize: 14.5,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 6,
  },
  errorText: {
    flex: 1,
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    lineHeight: 18,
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
