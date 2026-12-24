import React, { useState } from 'react';
import { Text, TextInput } from '@/context/theme-context';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';

export default function ChangePasswordScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, requestPasswordReset, verifyResetCode, resetPassword } = useAuth();

  const [step, setStep] = useState<'email' | 'code' | 'password'>('email');
  const [email, setEmail] = useState(user?.email ?? '');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSendCode = async () => {
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    const res = await requestPasswordReset(cleaned);
    setSubmitting(false);
    if (res.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setEmail(cleaned);
      setStep('code');
    } else {
      Alert.alert('Request Failed', res.error || 'Could not send verification code.');
    }
  };

  const handleVerifyCode = async () => {
    const cleanedCode = code.trim();
    if (cleanedCode.length !== 6) {
      Alert.alert('Invalid Code', 'Please enter the 6-digit verification code.');
      return;
    }
    setSubmitting(true);
    const res = await verifyResetCode(email.trim().toLowerCase(), cleanedCode);
    setSubmitting(false);
    if (res.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCode(cleanedCode);
      setStep('password');
    } else {
      Alert.alert('Verification Failed', res.error || 'Invalid or expired verification code.');
    }
  };

  const handleSavePassword = async () => {
    if (newPassword.length < 6) {
      Alert.alert('Invalid Password', 'Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Mismatch', 'New passwords do not match.');
      return;
    }
    setSubmitting(true);
    const res = await resetPassword(email.trim().toLowerCase(), newPassword, code.trim());
    setSubmitting(false);
    if (res.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Password Updated', 'Your password has been updated.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } else {
      Alert.alert('Update Failed', res.error || 'Could not update password.');
    }
  };

  const toggleShowPassword = () => {
    Haptics.selectionAsync();
    setShowPassword(!showPassword);
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <Stack.Screen
        options={{
          title: 'Change Password',
          headerRight: step === 'password'
            ? () => (
                <Pressable
                  disabled={submitting}
                  onPress={() => void handleSavePassword()}
                  style={({ pressed }) => [{ opacity: pressed || submitting ? 0.6 : 1, padding: 4 }]}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Ionicons name="checkmark" size={26} color={colors.primary} />
                  )}
                </Pressable>
              )
            : undefined,
        }}
      />

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 20 }]} keyboardShouldPersistTaps="handled">
        <Text style={[styles.description, { color: colors.mutedForeground }]}>
          {step === 'email' ? (
            'Enter your email address to receive a 6-digit verification code before updating your password.'
          ) : step === 'code' ? (
            <>
              Enter the 6-digit verification code sent to{' '}
              <Text style={[styles.descriptionEmail, { color: colors.foreground }]}>{email}</Text>.
            </>
          ) : (
            'Email verified. Enter and confirm your new password.'
          )}
        </Text>

        {step === 'email' && (
          <>
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>Email Address</Text>
              <View style={[styles.inputWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <TextInput
                  style={[styles.input, { color: colors.foreground }]}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholderTextColor={colors.mutedForeground}
                  placeholder="you@company.com"
                />
              </View>
            </View>
            <Pressable
              disabled={submitting}
              onPress={() => void handleSendCode()}
              style={[styles.primaryBtn, { backgroundColor: colors.primary, opacity: submitting ? 0.6 : 1 }]}
            >
              <Text style={styles.primaryBtnText}>{submitting ? 'Sending…' : 'Send Verification Code'}</Text>
            </Pressable>
          </>
        )}

        {step === 'code' && (
          <>
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>6-Digit Verification Code</Text>
              <View style={styles.otpContainer}>
                <View style={styles.otpRow} pointerEvents="none">
                  {[0, 1, 2, 3, 4, 5].map((idx) => {
                    const char = code[idx] || '';
                    const isActive = idx === Math.min(code.length, 5);
                    return (
                      <View
                        key={idx}
                        style={[
                          styles.otpBox,
                          {
                            backgroundColor: colors.card,
                            borderColor: char || isActive ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.otpDigit,
                            { color: char ? colors.foreground : colors.mutedForeground },
                          ]}
                        >
                          {char || '•'}
                        </Text>
                      </View>
                    );
                  })}
                </View>
                <TextInput
                  style={styles.otpHiddenInput}
                  value={code}
                  onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  autoComplete="one-time-code"
                  maxLength={6}
                  autoFocus
                  caretHidden
                />
              </View>
            </View>
            <Pressable
              disabled={submitting || code.length < 6}
              onPress={() => void handleVerifyCode()}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: colors.primary,
                  opacity: submitting || code.length < 6 ? 0.6 : 1,
                },
              ]}
            >
              <Text style={styles.primaryBtnText}>{submitting ? 'Verifying…' : 'Verify Code'}</Text>
            </Pressable>
            <View style={styles.secondaryActions}>
              <Pressable disabled={submitting} onPress={() => void handleSendCode()} hitSlop={8}>
                <Text style={[styles.linkText, { color: colors.primary }]}>Resend Code</Text>
              </Pressable>
              <Pressable disabled={submitting} onPress={() => { setCode(''); setStep('email'); }} hitSlop={8}>
                <Text style={[styles.linkText, { color: colors.mutedForeground }]}>Change Email</Text>
              </Pressable>
            </View>
          </>
        )}

        {step === 'password' && (
          <>
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>New Password</Text>
              <View style={[styles.inputWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <TextInput
                  style={[styles.input, { color: colors.foreground }]}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry={!showPassword}
                  placeholderTextColor={colors.mutedForeground}
                  placeholder="Enter your new password"
                />
                <Pressable onPress={toggleShowPassword} style={styles.eyeIcon}>
                  <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.mutedForeground} />
                </Pressable>
              </View>
              <Text style={[styles.helperText, { color: colors.mutedForeground }]}>Must be at least 6 characters long.</Text>
            </View>

            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>Confirm New Password</Text>
              <View style={[styles.inputWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <TextInput
                  style={[styles.input, { color: colors.foreground }]}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={!showPassword}
                  placeholderTextColor={colors.mutedForeground}
                  placeholder="Confirm your new password"
                />
                <Pressable onPress={toggleShowPassword} style={styles.eyeIcon}>
                  <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.mutedForeground} />
                </Pressable>
              </View>
            </View>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 20 },
  description: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 21, marginBottom: 22 },
  descriptionEmail: { fontFamily: 'Inter_600SemiBold' },
  formGroup: { marginBottom: 28 },
  label: { fontFamily: 'Inter_600SemiBold', fontSize: 11.5, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.9 },
  inputWrapper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 14 },
  input: { flex: 1, paddingHorizontal: 16, paddingVertical: 14, fontFamily: 'Inter_400Regular', fontSize: 15.5 },
  otpContainer: { position: 'relative' },
  otpRow: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  otpBox: {
    width: 44,
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpDigit: { fontFamily: 'Inter_700Bold', fontSize: 19 },
  otpHiddenInput: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.01,
  },
  eyeIcon: { padding: 14 },
  helperText: { fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 6, marginLeft: 4 },
  primaryBtn: { borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 10 },
  primaryBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 15, color: '#FFFFFF' },
  secondaryActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, paddingHorizontal: 4 },
  linkText: { fontFamily: 'Inter_600SemiBold', fontSize: 13.5 },
});
