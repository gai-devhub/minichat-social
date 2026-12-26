import { Text, TextInput, useThemePreference } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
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

export default function ResetPasswordPage() {
  const colors = useColors();
  const { systemPrefs } = useThemePreference();
  const activeOccasion = useActiveOccasion();
  const resolvedIcon = resolveAppIconId(systemPrefs.appIcon ?? 'auto', activeOccasion?.id ?? null);
  const insets = useSafeAreaInsets();
  const { email, code } = useLocalSearchParams<{ email?: string; code?: string }>();
  const userEmail = email || '';
  const verificationCode = code || '';
  const { resetPassword } = useAuth();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleReset = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setErrorMessage('');

    if (!newPassword.trim()) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErrorMessage('Please enter your new password.');
      return;
    }
    if (newPassword.length < 6) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErrorMessage('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    const result = await resetPassword(userEmail, newPassword.trim(), verificationCode);
    setIsSubmitting(false);

    if (result.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace({
        pathname: '/auth/reset-success' as any,
        params: { email: userEmail },
      });
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErrorMessage(result.error || 'Failed to reset password. Please try again.');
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
              <MiniChatAppIcon iconId={resolvedIcon} size={74} />
            </View>
            <Text style={[styles.title, { color: colors.foreground }]}>Create New Password</Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              Set a new password for{' '}
              <Text style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}>
                {userEmail}
              </Text>
            </Text>
          </View>

          <View style={styles.formContainer}>
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                NEW PASSWORD
              </Text>
              <View
                style={[
                  styles.inputWrap,
                  { borderBottomColor: errorMessage ? colors.destructive : colors.border },
                ]}
              >
                <Ionicons name="lock-closed-outline" size={18} color={errorMessage ? colors.destructive : colors.mutedForeground} />
                <TextInput
                  value={newPassword}
                  onChangeText={(val) => {
                    setNewPassword(val);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="Enter new password (min. 6 chars)"
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.textInput, { color: colors.foreground }]}
                  secureTextEntry={!showPassword}
                  autoFocus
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

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                CONFIRM NEW PASSWORD
              </Text>
              <View
                style={[
                  styles.inputWrap,
                  { borderBottomColor: errorMessage ? colors.destructive : colors.border },
                ]}
              >
                <Ionicons name="shield-checkmark-outline" size={18} color={errorMessage ? colors.destructive : colors.mutedForeground} />
                <TextInput
                  value={confirmPassword}
                  onChangeText={(val) => {
                    setConfirmPassword(val);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="Re-enter your new password"
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.textInput, { color: colors.foreground }]}
                  secureTextEntry={!showConfirmPassword}
                />
                <Pressable onPress={() => setShowConfirmPassword(!showConfirmPassword)} hitSlop={10}>
                  <Ionicons
                    name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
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
          </View>
        </View>

        <View style={styles.bottomWrap}>
          <Pressable
            onPress={handleReset}
            disabled={isSubmitting}
            style={({ pressed }) => [
              styles.primaryBtn,
              { opacity: pressed || isSubmitting ? 0.85 : 1 },
            ]}
          >
            <LinearGradient
              colors={[colors.primary, '#f05a47']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.btnGradient}
            >
              <Text style={styles.primaryBtnText}>
                {isSubmitting ? 'Updating...' : 'Update Password'}
              </Text>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </LinearGradient>
          </Pressable>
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
    lineHeight: 20,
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
});
