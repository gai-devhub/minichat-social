import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/context/auth-context';
import { usePasscode } from '@/context/passcode-context';
import { useColors } from '@/hooks/useColors';

export default function TwoStepVerifyPage() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 28);
  const { verifyTwoStep, pendingTwoStepUser } = useAuth();
  const { isPasscodeSet } = usePasscode();

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleVerify = async () => {
    if (!password.trim()) {
      setError('Please enter your verification password.');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setIsLoading(true);
    setError('');
    const result = await verifyTwoStep(password.trim());
    setIsLoading(false);
    if (result.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (isPasscodeSet) {
        router.replace('/auth/passcode-verify' as any);
      } else {
        router.replace('/(tabs)');
      }
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(result.error || 'Incorrect password.');
      setPassword('');
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingTop: topInset + 10, paddingBottom: insets.bottom + 20 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.centerContainer}>
          <View style={styles.brandSection}>
            <View style={[styles.iconContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name="shield-checkmark" size={40} color={colors.primary} />
            </View>
            <Text style={[styles.title, { color: colors.foreground }]}>Two-Step Verification</Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              Enter the verification password for{'\n'}
              <Text style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}>
                {pendingTwoStepUser?.email || 'your account'}
              </Text>
            </Text>
          </View>

          <View style={styles.formContainer}>
            <View style={[styles.inputWrap, { backgroundColor: colors.card, borderColor: error ? '#EF4444' : colors.border }]}>
              <Ionicons name="lock-closed-outline" size={18} color={colors.mutedForeground} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: colors.foreground }]}
                placeholder="Verification password"
                placeholderTextColor={colors.mutedForeground}
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={(val) => { setPassword(val); setError(''); }}
                autoFocus
                onSubmitEditing={handleVerify}
                returnKeyType="go"
              />
              <Pressable onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.mutedForeground} />
              </Pressable>
            </View>

            {error ? (
              <View style={styles.errorRow}>
                <Ionicons name="alert-circle" size={14} color="#EF4444" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <Pressable
              onPress={handleVerify}
              disabled={isLoading}
              style={({ pressed }) => [styles.primaryBtn, { opacity: pressed || isLoading ? 0.85 : 1 }]}
            >
              <LinearGradient
                colors={[colors.primary, '#f05a47']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.btnGradient}
              >
                <Ionicons name="shield-checkmark-outline" size={18} color="#fff" />
                <Text style={styles.primaryBtnText}>{isLoading ? 'Verifying...' : 'Confirm Identity'}</Text>
              </LinearGradient>
            </Pressable>

            <Pressable onPress={() => { Haptics.selectionAsync(); router.back(); }} style={styles.cancelWrap}>
              <Text style={[styles.cancelText, { color: colors.mutedForeground }]}>← Use a different account</Text>
            </Pressable>

            <View style={[styles.infoBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name="information-circle-outline" size={16} color={colors.mutedForeground} style={{ marginTop: 1 }} />
              <Text style={[styles.infoText, { color: colors.mutedForeground }]}>
                This is the additional password you set in Two-Step Verification settings. It's separate from your main account password.
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 22 },
  centerContainer: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  brandSection: { alignItems: 'center', marginBottom: 32 },
  iconContainer: {
    width: 80, height: 80, borderRadius: 24, borderWidth: 1,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15, shadowRadius: 8, elevation: 3, marginBottom: 16,
  },
  title: { fontFamily: 'Outfit_700Bold', fontSize: 24, letterSpacing: -0.4, textAlign: 'center' },
  subtitle: { fontFamily: 'Inter_400Regular', fontSize: 13, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  formContainer: { gap: 14 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', height: 52, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14 },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, fontFamily: 'Inter_400Regular', fontSize: 15 },
  eyeBtn: { paddingLeft: 10 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  errorText: { fontFamily: 'Inter_400Regular', fontSize: 13, color: '#EF4444', flex: 1 },
  primaryBtn: { height: 52, borderRadius: 14, overflow: 'hidden', marginTop: 4 },
  btnGradient: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryBtnText: { fontFamily: 'Inter_700Bold', fontSize: 15.5, color: '#fff', letterSpacing: -0.2 },
  cancelWrap: { alignItems: 'center', paddingVertical: 4 },
  cancelText: { fontFamily: 'Inter_500Medium', fontSize: 13 },
  infoBox: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, marginTop: 8 },
  infoText: { fontFamily: 'Inter_400Regular', fontSize: 12.5, lineHeight: 18, flex: 1 },
});
