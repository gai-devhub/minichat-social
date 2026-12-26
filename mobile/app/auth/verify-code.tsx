import { Text, TextInput, useThemePreference } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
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

export default function VerifyCodePage() {
  const colors = useColors();
  const { systemPrefs } = useThemePreference();
  const activeOccasion = useActiveOccasion();
  const resolvedIcon = resolveAppIconId(systemPrefs.appIcon ?? 'auto', activeOccasion?.id ?? null);
  const insets = useSafeAreaInsets();
  const { email } = useLocalSearchParams<{ email?: string }>();
  const userEmail = email || '';
  const { verifyResetCode, requestPasswordReset } = useAuth();

  const [code, setCode] = useState(['', '', '', '', '', '']);
  const inputRefs = useRef<Array<any>>([]);
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(45);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setInterval(() => setResendSeconds((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  const handleDigitChange = (val: string, index: number) => {
    const cleaned = val.replace(/[^0-9]/g, '');
    const newCode = [...code];

    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, 6).split('');
      pasted.forEach((char, i) => {
        newCode[i] = char;
      });
      setCode(newCode);
      inputRefs.current[Math.min(pasted.length, 5)]?.focus();
      return;
    }

    newCode[index] = cleaned;
    setCode(newCode);
    if (cleaned && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace' && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleResend = async () => {
    if (resendSeconds > 0) return;
    Haptics.selectionAsync();
    setResendSeconds(45);
    const res = await requestPasswordReset(userEmail);
    if (res.success) {
      Alert.alert('Code Sent', `A fresh 6-digit verification code was sent to ${userEmail}`);
    } else {
      Alert.alert('Resend Failed', res.error || 'Failed to resend verification code.');
    }
  };

  const handleVerify = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const fullCode = code.join('');
    if (fullCode.length < 6) {
      Alert.alert('Incomplete Code', 'Please enter all 6 digits of your verification code.');
      return;
    }

    setIsVerifying(true);
    const res = await verifyResetCode(userEmail, fullCode);
    setIsVerifying(false);

    if (res.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.push({
        pathname: '/auth/reset-password' as any,
        params: { email: userEmail, code: fullCode },
      });
    } else {
      Alert.alert('Verification Failed', res.error || 'Invalid or expired verification code.');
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
            <Text style={[styles.title, { color: colors.foreground }]}>Verification Code</Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              We sent a 6-digit code to{'\n'}
              <Text style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}>
                {userEmail}
              </Text>
            </Text>
          </View>

          <View style={styles.otpRow}>
            {code.map((digit, idx) => (
              <View
                key={idx}
                style={[
                  styles.otpBox,
                  {
                    backgroundColor: colors.card,
                    borderColor: digit ? colors.primary : colors.border,
                  },
                ]}
              >
                <TextInput
                  ref={(ref) => {
                    inputRefs.current[idx] = ref;
                  }}
                  value={digit}
                  onChangeText={(val) => handleDigitChange(val, idx)}
                  onKeyPress={(e) => handleKeyPress(e, idx)}
                  keyboardType="number-pad"
                  maxLength={6}
                  selectTextOnFocus
                  autoFocus={idx === 0}
                  style={[styles.otpInput, { color: colors.foreground }]}
                />
              </View>
            ))}
          </View>

          <View style={styles.resendRow}>
            <Text style={[styles.resendInfo, { color: colors.mutedForeground }]}>
              Didn&apos;t receive a code?{' '}
            </Text>
            <Pressable onPress={handleResend} disabled={resendSeconds > 0}>
              <Text
                style={[
                  styles.resendBtnText,
                  { color: resendSeconds > 0 ? colors.mutedForeground : colors.primary },
                ]}
              >
                {resendSeconds > 0 ? `Resend in ${resendSeconds}s` : 'Resend Code'}
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.bottomWrap}>
          <Pressable
            onPress={handleVerify}
            disabled={isVerifying}
            style={({ pressed }) => [
              styles.primaryBtn,
              { opacity: pressed || isVerifying ? 0.85 : 1 },
            ]}
          >
            <LinearGradient
              colors={[colors.primary, '#f05a47']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.btnGradient}
            >
              <Text style={styles.primaryBtnText}>
                {isVerifying ? 'Verifying...' : 'Verify Code'}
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
    alignItems: 'center',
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
  otpRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    marginBottom: 18,
  },
  otpBox: {
    width: 46,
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
  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resendInfo: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
  resendBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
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
