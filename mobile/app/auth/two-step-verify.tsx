import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackButton } from '@/components/common/BackButton';
import { useAuth } from '@/context/auth-context';
import { usePasscode } from '@/context/passcode-context';
import { useColors } from '@/hooks/useColors';

export default function TwoStepVerifyPage() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { verifyTwoStep, pendingTwoStepUser } = useAuth();
  const { isPasscodeSet } = usePasscode();
  const { next, requiresProfileSetup, hasBackup } = useLocalSearchParams<{
    next?: string;
    requiresProfileSetup?: string;
    hasBackup?: string;
  }>();

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleVerify = async () => {
    if (!password.trim()) {
      setError('Please enter your verification PIN or password.');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setIsLoading(true);
    setError('');
    const result = await verifyTwoStep(password.trim());
    setIsLoading(false);

    if (result.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (next === 'restore' && hasBackup === '1') {
        router.replace({
          pathname: '/auth/restore-backup' as any,
          params: { requiresProfileSetup: requiresProfileSetup || '0', hasBackup: '1' },
        });
      } else if (requiresProfileSetup === '1') {
        router.replace('/auth/profile-setup' as any);
      } else if (isPasscodeSet) {
        router.replace('/auth/passcode-verify' as any);
      } else {
        router.replace('/(tabs)/messages' as any);
      }
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(result.error || 'Incorrect PIN or password.');
      setPassword('');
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
            <Ionicons name="shield-checkmark-outline" size={44} color={colors.primary} style={{ marginBottom: 14 }} />
            <Text style={[styles.title, { color: colors.foreground }]}>Two-Step Verification</Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              Enter the 2-step verification PIN for{' '}
              <Text style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}>
                {pendingTwoStepUser?.email || pendingTwoStepUser?.phone || 'your account'}
              </Text>
            </Text>
          </View>

          <View style={styles.formContainer}>
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                VERIFICATION PIN / PASSWORD
              </Text>
              <View
                style={[
                  styles.inputWrap,
                  { borderBottomColor: error ? colors.destructive : colors.border },
                ]}
              >
                <Ionicons name="lock-closed-outline" size={18} color={colors.mutedForeground} />
                <TextInput
                  style={[styles.textInput, { color: colors.foreground }]}
                  placeholder="Enter verification PIN"
                  placeholderTextColor={colors.mutedForeground}
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={(val) => {
                    setPassword(val);
                    setError('');
                  }}
                  autoFocus
                  onSubmitEditing={handleVerify}
                  returnKeyType="go"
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

            {error ? (
              <View style={styles.errorRow}>
                <Ionicons name="alert-circle" size={15} color={colors.destructive} />
                <Text style={[styles.errorText, { color: colors.destructive }]}>{error}</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.bottomWrap}>
          <Pressable
            onPress={handleVerify}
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
                {isLoading ? 'Verifying...' : 'Confirm Identity'}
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
    paddingTop: 28,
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
    maxWidth: 300,
  },
  formContainer: { gap: 14 },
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
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  errorText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    flex: 1,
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
