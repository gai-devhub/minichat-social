import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';

export default function RegisterPage() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 24);
  const { registerAccount } = useAuth();

  // Sub-step state (Step 1: Personal Info, Step 2: Security & Email)
  const [step, setStep] = useState<1 | 2>(1);

  // Form Fields
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleNextStep = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    if (!fullName.trim()) {
      Alert.alert('Missing Input', 'Please enter your full name.');
      return;
    }
    if (!username.trim()) {
      Alert.alert('Missing Input', 'Please choose a username.');
      return;
    }
    if (!phone.trim()) {
      Alert.alert('Missing Input', 'Please enter your phone number.');
      return;
    }

    setStep(2);
  };

  const handleFinalSubmit = async () => {
    if (isSubmitting) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    if (!email.trim()) {
      Alert.alert('Missing Input', 'Please enter your company email.');
      return;
    }
    if (!password.trim()) {
      Alert.alert('Missing Input', 'Please create a password.');
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert('Password Mismatch', 'Your passwords do not match. Please recheck.');
      return;
    }
    if (!agreeTerms) {
      Alert.alert('Terms Agreement', 'Please agree to the terms and privacy policy.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');
    try {
      const res = await registerAccount({
        fullName: fullName.trim(),
        username: username.trim(),
        phone: phone.trim(),
        email: email.trim(),
        password: password.trim(),
      });

      if (!res.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setErrorMessage(res.error || 'Could not register account. Please check your details.');
        return;
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace('/auth/c-onboard' as any);
    } finally {
      setIsSubmitting(false);
    }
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

            <Text style={[styles.title, { color: colors.foreground }]}>
              {step === 1 ? 'Create Account' : 'Account Security'}
            </Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              {step === 1
                ? 'Enter your personal details to get started'
                : 'Set up your company email & password credentials'}
            </Text>
          </View>

          {/* Step 1: Personal Info Form */}
          {step === 1 && (
            <View style={styles.formContainer}>
              {/* Error Banner at Top */}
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

              {/* Full Name */}
              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>FULL NAME</Text>
                <View
                  style={[
                    styles.inputWrap,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Ionicons name="person-outline" size={18} color={colors.mutedForeground} />
                  <TextInput
                    value={fullName}
                    onChangeText={setFullName}
                    placeholder="e.g. Gai Mensah"
                    placeholderTextColor={colors.mutedForeground}
                    style={[styles.textInput, { color: colors.foreground }]}
                  />
                </View>
              </View>

              {/* Username */}
              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>USERNAME</Text>
                <View
                  style={[
                    styles.inputWrap,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Ionicons name="at-outline" size={18} color={colors.mutedForeground} />
                  <TextInput
                    value={username}
                    onChangeText={setUsername}
                    placeholder="e.g. gai.lead"
                    placeholderTextColor={colors.mutedForeground}
                    style={[styles.textInput, { color: colors.foreground }]}
                    autoCapitalize="none"
                  />
                </View>
              </View>

              {/* Phone Number */}
              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                  PHONE NUMBER
                </Text>
                <View
                  style={[
                    styles.inputWrap,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Ionicons name="call-outline" size={18} color={colors.mutedForeground} />
                  <TextInput
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="e.g. +1 (555) 234-5678"
                    placeholderTextColor={colors.mutedForeground}
                    style={[styles.textInput, { color: colors.foreground }]}
                    keyboardType="phone-pad"
                  />
                </View>
              </View>

              {/* Next Step Button */}
              <Pressable
                onPress={handleNextStep}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <LinearGradient
                  colors={[colors.primary, '#f05a47']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.btnGradient}
                >
                  <Text style={styles.primaryBtnText}>Next: Security Credentials</Text>
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </LinearGradient>
              </Pressable>

              {/* Back to Login Link */}
              <View style={styles.bottomLinkWrap}>
                <Text style={[styles.bottomText, { color: colors.mutedForeground }]}>
                  Already registered?{' '}
                </Text>
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    router.push('/auth/login' as any);
                  }}
                >
                  <Text style={[styles.bottomLinkText, { color: colors.primary }]}>Sign In</Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Step 2: Email & Security Credentials */}
          {step === 2 && (
            <View style={styles.formContainer}>
              {/* Error Banner at Top */}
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

              {/* Company Email */}
              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                  COMPANY EMAIL
                </Text>
                <View
                  style={[
                    styles.inputWrap,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Ionicons name="mail-outline" size={18} color={colors.mutedForeground} />
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="e.g. mail@ji-corp.com"
                    placeholderTextColor={colors.mutedForeground}
                    style={[styles.textInput, { color: colors.foreground }]}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>
              </View>

              {/* Password */}
              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                  PASSWORD
                </Text>
                <View
                  style={[
                    styles.inputWrap,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Ionicons name="lock-closed-outline" size={18} color={colors.mutedForeground} />
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Create secure password"
                    placeholderTextColor={colors.mutedForeground}
                    style={[styles.textInput, { color: colors.foreground }]}
                    secureTextEntry={!showPassword}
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

              {/* Confirm Password */}
              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                  CONFIRM PASSWORD
                </Text>
                <View
                  style={[
                    styles.inputWrap,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={18}
                    color={colors.mutedForeground}
                  />
                  <TextInput
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    placeholder="Re-enter password"
                    placeholderTextColor={colors.mutedForeground}
                    style={[styles.textInput, { color: colors.foreground }]}
                    secureTextEntry={!showPassword}
                  />
                </View>
              </View>

              {/* Agree Terms Checkbox */}
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setAgreeTerms(!agreeTerms);
                }}
                style={styles.termsRow}
              >
                <View
                  style={[
                    styles.checkbox,
                    {
                      borderColor: agreeTerms ? colors.primary : colors.border,
                      backgroundColor: agreeTerms ? colors.primary : 'transparent',
                    },
                  ]}
                >
                  {agreeTerms && <Ionicons name="checkmark" size={13} color="#FFFFFF" />}
                </View>
                <Text style={[styles.termsText, { color: colors.mutedForeground }]}>
                  I agree to the{' '}
                  <Text style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}>
                    JI Corp Terms
                  </Text>{' '}
                  &{' '}
                  <Text style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}>
                    Privacy Policy
                  </Text>
                </Text>
              </Pressable>

              {/* Final Submit Button */}
              <Pressable
                onPress={handleFinalSubmit}
                disabled={isSubmitting}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { opacity: isSubmitting ? 0.7 : pressed ? 0.85 : 1 },
                ]}
              >
                <LinearGradient
                  colors={[colors.primary, '#f05a47']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.btnGradient}
                >
                  {isSubmitting ? (
                    <>
                      <ActivityIndicator color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>Creating account...</Text>
                    </>
                  ) : (
                    <>
                      <Text style={styles.primaryBtnText}>Continue to Company Setup</Text>
                      <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                    </>
                  )}
                </LinearGradient>
              </Pressable>

              {/* Back to Step 1 */}
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setStep(1);
                }}
                style={styles.backStepBtn}
              >
                <Ionicons name="arrow-back" size={14} color={colors.mutedForeground} />
                <Text style={[styles.backStepText, { color: colors.mutedForeground }]}>
                  Back to Personal Details
                </Text>
              </Pressable>
            </View>
          )}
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
    marginBottom: 20,
  },
  iconContainer: {
    width: 68,
    height: 68,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
    marginBottom: 12,
  },
  appIcon: {
    width: 50,
    height: 50,
    borderRadius: 14,
  },
  title: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 24,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 290,
    lineHeight: 18,
  },
  formContainer: {
    gap: 14,
  },
  inputGroup: {
    gap: 5,
  },
  inputLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 1.1,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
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
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 4,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  termsText: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 17,
  },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 8,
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
    fontSize: 15.5,
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  backStepBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    marginTop: 2,
  },
  backStepText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
  },
  bottomLinkWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  bottomText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
  bottomLinkText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 13,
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
});
