import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { useColors } from '@/hooks/useColors';

export default function OtpVerifyScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { verifyOtp, requestOtp } = useAuth();

  const params = useLocalSearchParams<{
    channel?: string;
    identifier?: string;
    isExistingUser?: string;
    deliveryMode?: string;
    devCode?: string;
  }>();

  const channel: 'phone' | 'email' = params.channel === 'email' ? 'email' : 'phone';
  const identifier = params.identifier || '';
  const [devCode, setDevCode] = useState(params.devCode || '');

  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const inputRefs = useRef<Array<any>>([]);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [resendSeconds, setResendSeconds] = useState(30);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setInterval(() => {
      setResendSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  const submitCode = async (fullCode: string) => {
    if (isVerifying || fullCode.length !== 6) return;
    setIsVerifying(true);
    setErrorMessage('');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const res = await verifyOtp(channel, identifier, fullCode);
    setIsVerifying(false);

    if (!res.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErrorMessage(res.error || 'Incorrect code. Please try again.');
      setDigits(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    if (res.requiresTwoStep) {
      router.replace({
        pathname: '/auth/two-step-verify' as any,
        params: {
          next: !res.isNewUser && res.hasBackup ? 'restore' : 'home',
          requiresProfileSetup: res.requiresProfileSetup ? '1' : '0',
          hasBackup: res.hasBackup ? '1' : '0',
        },
      });
      return;
    }

    // Only show Backup & Restore if this email/phone already has an account AND a backup
    if (!res.isNewUser && res.hasBackup) {
      router.replace({
        pathname: '/auth/restore-backup' as any,
        params: {
          isNewUser: '0',
          requiresProfileSetup: res.requiresProfileSetup ? '1' : '0',
          hasBackup: '1',
        },
      });
      return;
    }

    if (res.isNewUser || res.requiresProfileSetup) {
      router.replace('/auth/profile-setup' as any);
      return;
    }

    router.replace('/(tabs)/messages' as any);
  };

  const handleDigitChange = (raw: string, index: number) => {
    const cleaned = raw.replace(/[^0-9]/g, '');
    setErrorMessage('');
    const next = [...digits];

    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, 6).split('');
      pasted.forEach((ch, idx) => {
        next[idx] = ch;
      });
      setDigits(next);
      const focusIdx = Math.min(pasted.length, 5);
      inputRefs.current[focusIdx]?.focus();
      if (pasted.length === 6) {
        void submitCode(next.join(''));
      }
      return;
    }

    next[index] = cleaned;
    setDigits(next);
    if (cleaned && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
    const joined = next.join('');
    if (joined.length === 6) {
      void submitCode(joined);
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleResend = async () => {
    if (resendSeconds > 0 || isVerifying) return;
    Haptics.selectionAsync();
    setErrorMessage('');
    const res = await requestOtp(channel, identifier);
    if (res.success) {
      setResendSeconds(30);
      if (res.devCode) setDevCode(res.devCode);
    } else {
      setErrorMessage(res.error || 'Could not resend code.');
    }
  };

  const handleAutofillDevCode = () => {
    if (!devCode || devCode.length !== 6) return;
    Haptics.selectionAsync();
    const chars = devCode.split('');
    setDigits(chars);
    void submitCode(devCode);
  };

  const formatTimer = (sec: number) => `0:${String(sec).padStart(2, '0')}`;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 20) }]}>
        <BackButton />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 16 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          <Text style={[styles.title, { color: colors.foreground }]}>
            {channel === 'phone' ? 'Verify your number' : 'Verify your email'}
          </Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            Enter the 6-digit code sent to{'\n'}
            <Text style={{ color: colors.foreground, fontFamily: 'Inter_700Bold' }}>
              {identifier}
            </Text>
            {'. '}
            <Text
              onPress={() => router.back()}
              style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}
            >
              {channel === 'phone' ? 'Wrong number?' : 'Wrong email?'}
            </Text>
          </Text>

          {/* 3 + 3 OTP Boxes */}
          <View style={styles.otpGroupRow}>
            <View style={styles.otpHalf}>
              {[0, 1, 2].map((idx) => (
                <View
                  key={idx}
                  style={[
                    styles.otpBox,
                    {
                      backgroundColor: colors.card,
                      borderColor: errorMessage
                        ? colors.destructive
                        : digits[idx]
                          ? colors.primary
                          : colors.border,
                    },
                  ]}
                >
                  <TextInput
                    ref={(el) => {
                      inputRefs.current[idx] = el;
                    }}
                    value={digits[idx]}
                    onChangeText={(val) => handleDigitChange(val, idx)}
                    onKeyPress={(e) => handleKeyPress(e, idx)}
                    keyboardType="number-pad"
                    maxLength={6}
                    autoFocus={idx === 0}
                    selectTextOnFocus
                    style={[styles.otpInput, { color: colors.foreground }]}
                  />
                </View>
              ))}
            </View>

            <View style={[styles.dash, { backgroundColor: colors.mutedForeground }]} />

            <View style={styles.otpHalf}>
              {[3, 4, 5].map((idx) => (
                <View
                  key={idx}
                  style={[
                    styles.otpBox,
                    {
                      backgroundColor: colors.card,
                      borderColor: errorMessage
                        ? colors.destructive
                        : digits[idx]
                          ? colors.primary
                          : colors.border,
                    },
                  ]}
                >
                  <TextInput
                    ref={(el) => {
                      inputRefs.current[idx] = el;
                    }}
                    value={digits[idx]}
                    onChangeText={(val) => handleDigitChange(val, idx)}
                    onKeyPress={(e) => handleKeyPress(e, idx)}
                    keyboardType="number-pad"
                    maxLength={6}
                    selectTextOnFocus
                    style={[styles.otpInput, { color: colors.foreground }]}
                  />
                </View>
              ))}
            </View>
          </View>

          <Text style={[styles.hintText, { color: colors.mutedForeground }]}>
            Enter 6-digit code
          </Text>

          {/* Dev Mode Quick-Fill Banner (when SMS/SMTP isn't configured in dev) */}
          {channel === 'phone' && devCode ? (
            <Pressable
              onPress={handleAutofillDevCode}
              style={[
                styles.devBanner,
                { backgroundColor: colors.primary + '14', borderColor: colors.primary + '40' },
              ]}
            >
              <Ionicons name="sparkles-outline" size={16} color={colors.primary} />
              <Text style={[styles.devBannerText, { color: colors.foreground }]}>
                Dev OTP:{' '}
                <Text style={{ fontFamily: 'Inter_700Bold', color: colors.primary }}>
                  {devCode}
                </Text>{' '}
                (Tap to autofill)
              </Text>
            </Pressable>
          ) : null}

          {errorMessage ? (
            <Text style={[styles.inlineError, { color: colors.destructive }]}>
              {errorMessage}
            </Text>
          ) : null}
        </View>

        <View style={styles.footer}>
          {/* Resend Row */}
          <Pressable
            onPress={handleResend}
            disabled={resendSeconds > 0}
            style={styles.resendRow}
          >
            <Ionicons
              name={channel === 'phone' ? 'chatbubble-ellipses-outline' : 'mail-unread-outline'}
              size={18}
              color={resendSeconds > 0 ? colors.mutedForeground : colors.primary}
            />
            <Text
              style={[
                styles.resendText,
                { color: resendSeconds > 0 ? colors.mutedForeground : colors.primary },
              ]}
            >
              {resendSeconds > 0
                ? `Resend code in ${formatTimer(resendSeconds)}`
                : "Didn't receive code? Resend"}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => void submitCode(digits.join(''))}
            disabled={isVerifying || digits.join('').length < 6}
            style={({ pressed }) => [
              styles.verifyBtn,
              {
                opacity:
                  isVerifying || digits.join('').length < 6 ? 0.55 : pressed ? 0.88 : 1,
              },
            ]}
          >
            <LinearGradient
              colors={[colors.primary, '#f05a47']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.verifyBtnGradient}
            >
              {isVerifying ? (
                <>
                  <ActivityIndicator color="#FFFFFF" size="small" />
                  <Text style={styles.verifyBtnText}>Verifying...</Text>
                </>
              ) : (
                <Text style={styles.verifyBtnText}>Verify</Text>
              )}
            </LinearGradient>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: {
    paddingHorizontal: 18,
    paddingBottom: 6,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 64,
  },
  content: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    alignItems: 'center',
    gap: 16,
  },
  title: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 25,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
  },
  otpGroupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 28,
  },
  otpHalf: {
    flexDirection: 'row',
    gap: 7,
  },
  dash: {
    width: 10,
    height: 2,
    borderRadius: 2,
    opacity: 0.6,
  },
  otpBox: {
    width: 44,
    height: 54,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpInput: {
    width: '100%',
    height: '100%',
    textAlign: 'center',
    fontFamily: 'Outfit_700Bold',
    fontSize: 22,
  },
  hintText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
  },
  devBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  devBannerText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
  },
  inlineError: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12.5,
    textAlign: 'center',
  },
  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  resendText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },
  footer: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    marginTop: 18,
    gap: 12,
  },
  verifyBtn: {
    height: 50,
    borderRadius: 14,
    overflow: 'hidden',
  },
  verifyBtnGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  verifyBtnText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15.5,
    color: '#FFFFFF',
  },
});
