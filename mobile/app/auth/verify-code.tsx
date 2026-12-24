import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';

export default function VerifyCodePage() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 24);
  const { email } = useLocalSearchParams<{ email?: string }>();
  const userEmail = email || '';
  const { verifyResetCode, requestPasswordReset } = useAuth();

  // 6-digit code inputs state
  const [code, setCode] = useState(['', '', '', '', '', '']);
  const inputRefs = useRef<Array<TextInput | null>>([]);
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(45);

  // Resend countdown timer
  useEffect(() => {
    let timer: any;
    if (resendSeconds > 0) {
      timer = setInterval(() => {
        setResendSeconds((prev) => prev - 1);
      }, 1000);
    }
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
      const nextIndex = Math.min(pasted.length, 5);
      inputRefs.current[nextIndex]?.focus();
      return;
    }

    newCode[index] = cleaned;
    setCode(newCode);

    if (cleaned && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace') {
      if (!code[index] && index > 0) {
        inputRefs.current[index - 1]?.focus();
      }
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
      // Navigate to the separate Reset Password page with email and code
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



            <Text style={[styles.title, { color: colors.foreground }]}>Verification Code</Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              We sent a 6-digit code to{'\n'}
              <Text style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}>
                {userEmail}
              </Text>
            </Text>
          </View>

          {/* Form Container */}
          <View style={styles.formContainer}>
            {/* 6 Digit Input Boxes */}
            <View style={styles.otpRow}>
              {code.map((digit, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.otpBoxWrap,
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
                    maxLength={1}
                    selectTextOnFocus
                    style={[
                      styles.otpInput,
                      {
                        color: colors.foreground,
                      },
                    ]}
                  />
                </View>
              ))}
            </View>

            {/* Resend Code Row */}
            <View style={styles.resendRow}>
              <Text style={[styles.resendInfo, { color: colors.mutedForeground }]}>
                Didn't receive code?{' '}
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

            {/* Verify Code Button */}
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
                  {isVerifying ? 'Verifying Code...' : 'Verify Code'}
                </Text>
                <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
              </LinearGradient>
            </Pressable>

            {/* Back to Forgot Password / Edit Email */}
            <View style={styles.bottomLinkWrap}>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  router.back();
                }}
              >
                <Text style={[styles.bottomLinkText, { color: colors.mutedForeground }]}>
                  ← Change Email Address
                </Text>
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
    marginBottom: 24,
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
    marginBottom: 14,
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
    marginTop: 6,
    maxWidth: 320,
    lineHeight: 19,
  },
  formContainer: {
    gap: 18,
  },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 8,
    paddingHorizontal: 4,
  },
  otpBoxWrap: {
    width: 48,
    height: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  otpInput: {
    width: '100%',
    height: '100%',
    textAlign: 'center',
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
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
  bottomLinkWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  bottomLinkText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
  },
});
