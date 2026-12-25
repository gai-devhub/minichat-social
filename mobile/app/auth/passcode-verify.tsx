import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated, Dimensions, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/context/auth-context';
import { usePasscode } from '@/context/passcode-context';
import { useColors } from '@/hooks/useColors';

const { width } = Dimensions.get('window');
const PIN_LENGTH = 6;
const COUNTDOWN_SECONDS = 5 * 60; // 5 minutes

export default function PasscodeVerifyPage() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const {
    isPasscodeSet,
    verifyPasscode,
    disablePasscodeLock,
    isBiometricsEnabled,
    authenticateWithBiometrics,
  } = usePasscode();

  // Passcode entry state
  const [enteredPin, setEnteredPin] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const shakeAnim = useRef(new Animated.Value(0)).current;

  // Attempt & Lockout state
  // round 1: 5 attempts
  // countdown: 5 minutes timer
  // round 2: 4 attempts
  // locked_final: reset required
  const [round, setRound] = useState<1 | 2 | 'locked_final'>(1);
  const [attemptsLeft, setAttemptsLeft] = useState<number>(5);
  const [countdown, setCountdown] = useState<number>(0);
  const [isCountingDown, setIsCountingDown] = useState<boolean>(false);

  // Two-step verification modal state for reset
  const [isResetModalVisible, setIsResetModalVisible] = useState<boolean>(false);
  const [twoStepInput, setTwoStepInput] = useState<string>('');
  const [showTwoStepPassword, setShowTwoStepPassword] = useState<boolean>(false);
  const [resetModalError, setResetModalError] = useState<string>('');
  const [isVerifyingReset, setIsVerifyingReset] = useState<boolean>(false);

  const hasTwoStepEnabled = Boolean(user?.twoStepPassword);

  // Timer effect for 5-minute countdown
  useEffect(() => {
    let interval: any = null;
    if (isCountingDown && countdown > 0) {
      interval = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            setIsCountingDown(false);
            setRound(2);
            setAttemptsLeft(4);
            setErrorMessage('');
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isCountingDown, countdown]);

  useEffect(() => {
    // If no passcode is set, bypass directly to app
    if (!isPasscodeSet) {
      router.replace('/(tabs)/messages' as any);
      return;
    }

    // Auto-prompt biometrics if enabled and not locked out
    if (isBiometricsEnabled && !isCountingDown && round !== 'locked_final') {
      const timer = setTimeout(async () => {
        const success = await authenticateWithBiometrics();
        if (success) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          router.replace('/(tabs)/messages' as any);
        }
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [isPasscodeSet, isBiometricsEnabled, isCountingDown, round]);

  const triggerShake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
  };

  const handleKeyPress = (num: string) => {
    if (isCountingDown || round === 'locked_final') return;
    if (enteredPin.length >= PIN_LENGTH) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setErrorMessage('');
    const newPin = enteredPin + num;
    setEnteredPin(newPin);

    if (newPin.length === PIN_LENGTH) {
      // Validate PIN
      setTimeout(() => {
        const isValid = verifyPasscode(newPin);
        if (isValid) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          router.replace('/(tabs)/messages' as any);
        } else {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          triggerShake();
          setEnteredPin('');

          const nextAttempts = attemptsLeft - 1;

          if (round === 1) {
            if (nextAttempts <= 0) {
              // 5 failed attempts -> Start 5 minute countdown
              setAttemptsLeft(0);
              setCountdown(COUNTDOWN_SECONDS);
              setIsCountingDown(true);
              setErrorMessage('Too many failed attempts. Try again in 5 minutes.');
            } else {
              setAttemptsLeft(nextAttempts);
              setErrorMessage(
                `Incorrect passcode. ${nextAttempts} attempt${nextAttempts > 1 ? 's' : ''} left.`
              );
            }
          } else if (round === 2) {
            if (nextAttempts <= 0) {
              // 4 failed attempts in round 2 -> Permanent lock, requires reset
              setRound('locked_final');
              setAttemptsLeft(0);
              setErrorMessage('All attempts exhausted. Please reset your passcode to continue.');
            } else {
              setAttemptsLeft(nextAttempts);
              setErrorMessage(
                `Incorrect passcode. ${nextAttempts} attempt${nextAttempts > 1 ? 's' : ''} left.`
              );
            }
          }
        }
      }, 100);
    }
  };

  const handleDelete = () => {
    if (isCountingDown || round === 'locked_final') return;
    if (enteredPin.length === 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEnteredPin((prev) => prev.slice(0, -1));
    setErrorMessage('');
  };

  const handleBiometricPress = async () => {
    if (isCountingDown || round === 'locked_final') return;
    Haptics.selectionAsync();
    const success = await authenticateWithBiometrics();
    if (success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace('/(tabs)/messages' as any);
    }
  };

  const formatCountdown = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remainingSecs = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${remainingSecs.toString().padStart(2, '0')}`;
  };

  const openResetModal = () => {
    setTwoStepInput('');
    setResetModalError('');
    setIsResetModalVisible(true);
  };

  const handleDirectReset = async () => {
    setIsVerifyingReset(true);
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}
    await disablePasscodeLock();
    setIsVerifyingReset(false);
    setIsResetModalVisible(false);
    router.replace('/(tabs)/messages' as any);
  };

  const handleVerifyTwoStepReset = async () => {
    // If Two-Step is not enabled on the user's account, allow direct reset
    if (!hasTwoStepEnabled) {
      await handleDirectReset();
      return;
    }

    const trimmed = twoStepInput.trim();
    if (!trimmed) {
      setResetModalError('Please enter your Two-Step Verification password.');
      return;
    }

    setIsVerifyingReset(true);
    setResetModalError('');

    if (trimmed === user?.twoStepPassword) {
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}
      await disablePasscodeLock();
      setIsVerifyingReset(false);
      setIsResetModalVisible(false);
      router.replace('/(tabs)/messages' as any);
    } else {
      setIsVerifyingReset(false);
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } catch {}
      setResetModalError('Incorrect Two-Step password. Please try again.');
    }
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          paddingTop: Math.max(insets.top, 50) + 20,
          paddingBottom: Math.max(insets.bottom, 24),
        },
      ]}
    >
      {/* Top Header & Lock Icon */}
      <View style={styles.topSection}>
        <View
          style={[
            styles.iconRing,
            {
              borderColor:
                isCountingDown || round === 'locked_final'
                  ? '#EF4444'
                  : colors.border,
              backgroundColor: colors.card,
            },
          ]}
        >
          <Ionicons
            name={
              round === 'locked_final'
                ? 'shield-outline'
                : isCountingDown
                ? 'time-outline'
                : 'lock-closed'
            }
            size={32}
            color={
              round === 'locked_final' || isCountingDown ? '#EF4444' : colors.primary
            }
          />
        </View>

        <Text style={[styles.title, { color: colors.foreground }]}>
          {round === 'locked_final'
            ? 'Passcode Locked'
            : isCountingDown
            ? 'Too Many Attempts'
            : 'Passcode Lock'}
        </Text>

        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          {round === 'locked_final'
            ? 'You have exceeded the maximum number of attempts. Please reset your passcode lock to continue.'
            : isCountingDown
            ? 'Your passcode entry is temporarily locked. Please wait for the countdown to finish.'
            : 'Enter your 6-digit passcode to unlock MiniChat'}
        </Text>

        {/* Countdown Timer Display when locked out */}
        {isCountingDown ? (
          <View
            style={[
              styles.countdownBox,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Ionicons name="time" size={20} color="#EF4444" />
            <Text style={[styles.countdownText, { color: colors.foreground }]}>
              {formatCountdown(countdown)}
            </Text>
            <Text style={[styles.countdownSubtext, { color: colors.mutedForeground }]}>
              Remaining until next attempt
            </Text>
          </View>
        ) : round === 'locked_final' ? (
          <View
            style={[
              styles.lockedFinalBox,
              { backgroundColor: '#EF444415', borderColor: '#EF444440' },
            ]}
          >
            <Ionicons name="alert-circle" size={24} color="#EF4444" />
            <Text style={styles.lockedFinalText}>
              Passcode attempts exhausted. Tap below to reset your passcode lock.
            </Text>
          </View>
        ) : (
          /* 6-Dot Pin Indicator */
          <Animated.View style={[styles.dotsRow, { transform: [{ translateX: shakeAnim }] }]}>
            {Array.from({ length: PIN_LENGTH }).map((_, index) => {
              const isFilled = index < enteredPin.length;
              return (
                <View
                  key={index}
                  style={[
                    styles.dot,
                    {
                      borderColor: isFilled ? colors.primary : colors.border,
                      backgroundColor: isFilled ? colors.primary : 'transparent',
                      transform: [{ scale: isFilled ? 1.15 : 1 }],
                    },
                  ]}
                />
              );
            })}
          </Animated.View>
        )}

        {/* Error message */}
        {Boolean(errorMessage) && !isCountingDown && (
          <View style={styles.errorRow}>
            <Ionicons name="alert-circle" size={15} color="#EF4444" />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}
      </View>

      {/* Numeric Keypad or Locked Action Panel */}
      <View style={styles.keypadContainer}>
        {isCountingDown || round === 'locked_final' ? (
          <View style={styles.lockedActions}>
            <Pressable
              onPress={openResetModal}
              style={({ pressed }) => [
                styles.primaryResetBtn,
                { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Ionicons name="key-outline" size={20} color="#FFFFFF" />
              <Text style={styles.primaryResetBtnText}>Reset Passcode</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {[
              ['1', '2', '3'],
              ['4', '5', '6'],
              ['7', '8', '9'],
              ['bio', '0', 'del'],
            ].map((row, rowIndex) => (
              <View key={rowIndex} style={styles.keypadRow}>
                {row.map((key) => {
                  if (key === 'bio') {
                    if (isBiometricsEnabled) {
                      return (
                        <Pressable
                          key={key}
                          style={({ pressed }) => [
                            styles.keyButton,
                            styles.specialKeyButton,
                            { opacity: pressed ? 0.6 : 1 },
                          ]}
                          onPress={handleBiometricPress}
                        >
                          <Ionicons name="finger-print-outline" size={28} color={colors.primary} />
                        </Pressable>
                      );
                    }
                    return <View key={key} style={styles.keyButton} />;
                  }

                  if (key === 'del') {
                    return (
                      <Pressable
                        key={key}
                        style={({ pressed }) => [
                          styles.keyButton,
                          styles.specialKeyButton,
                          { opacity: pressed ? 0.6 : 1 },
                        ]}
                        onPress={handleDelete}
                      >
                        <Ionicons name="backspace-outline" size={26} color={colors.foreground} />
                      </Pressable>
                    );
                  }

                  return (
                    <Pressable
                      key={key}
                      style={({ pressed }) => [
                        styles.keyButton,
                        {
                          backgroundColor: pressed ? colors.muted : colors.card,
                          borderColor: colors.border,
                          transform: [{ scale: pressed ? 0.94 : 1 }],
                        },
                      ]}
                      onPress={() => handleKeyPress(key)}
                    >
                      <Text style={[styles.keyText, { color: colors.foreground }]}>{key}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}

            <Pressable onPress={openResetModal} style={styles.resetBtn} hitSlop={12}>
              <Text style={[styles.resetBtnText, { color: colors.primary }]}>Reset Passcode</Text>
            </Pressable>
          </>
        )}
      </View>

      {/* Two-Step Verification Modal for Resetting Passcode */}
      <Modal
        visible={isResetModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsResetModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.modalIconRing, { backgroundColor: colors.primary + '15' }]}>
              <Ionicons
                name={hasTwoStepEnabled ? 'shield-checkmark' : 'lock-open-outline'}
                size={32}
                color={colors.primary}
              />
            </View>

            <Text style={[styles.modalTitle, { color: colors.foreground }]}>
              {hasTwoStepEnabled ? 'Two-Step Verification' : 'Reset Passcode Lock'}
            </Text>
            <Text style={[styles.modalSubtitle, { color: colors.mutedForeground }]}>
              {hasTwoStepEnabled
                ? 'Enter your Two-Step Verification password to verify your identity and reset your passcode.'
                : 'Two-Step Verification is not enabled on your account. Are you sure you want to reset and remove your passcode lock to access MiniChat?'}
            </Text>

            {hasTwoStepEnabled && (
              <View
                style={[
                  styles.inputWrapper,
                  {
                    backgroundColor: colors.background,
                    borderColor: resetModalError ? '#EF4444' : colors.border,
                  },
                ]}
              >
                <Ionicons name="lock-closed-outline" size={20} color={colors.mutedForeground} />
                <TextInput
                  style={[styles.textInput, { color: colors.foreground }]}
                  placeholder="Two-Step password"
                  placeholderTextColor={colors.mutedForeground}
                  secureTextEntry={!showTwoStepPassword}
                  value={twoStepInput}
                  onChangeText={(text) => {
                    setTwoStepInput(text);
                    setResetModalError('');
                  }}
                  autoCapitalize="none"
                />
                <Pressable
                  onPress={() => setShowTwoStepPassword(!showTwoStepPassword)}
                  hitSlop={8}
                >
                  <Ionicons
                    name={showTwoStepPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={colors.mutedForeground}
                  />
                </Pressable>
              </View>
            )}

            {Boolean(resetModalError) && (
              <View style={styles.modalErrorRow}>
                <Ionicons name="alert-circle" size={15} color="#EF4444" />
                <Text style={styles.modalErrorText}>{resetModalError}</Text>
              </View>
            )}

            <View style={styles.modalButtonsRow}>
              <Pressable
                onPress={() => setIsResetModalVisible(false)}
                style={[styles.modalBtn, { borderColor: colors.border, borderWidth: 1 }]}
              >
                <Text style={[styles.modalBtnText, { color: colors.foreground }]}>Cancel</Text>
              </Pressable>

              <Pressable
                onPress={hasTwoStepEnabled ? handleVerifyTwoStepReset : handleDirectReset}
                disabled={isVerifyingReset}
                style={[
                  styles.modalBtn,
                  { backgroundColor: colors.primary, opacity: isVerifyingReset ? 0.7 : 1 },
                ]}
              >
                <Text style={[styles.modalBtnText, { color: '#FFFFFF', fontFamily: 'Inter_600SemiBold' }]}>
                  {isVerifyingReset
                    ? 'Processing...'
                    : hasTwoStepEnabled
                    ? 'Verify & Reset'
                    : 'Reset & Unlock'}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  topSection: {
    alignItems: 'center',
    width: '100%',
    marginTop: 16,
  },
  iconRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 3,
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 22,
    letterSpacing: -0.4,
    marginBottom: 8,
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: '88%',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginTop: 32,
    marginBottom: 8,
  },
  dot: {
    width: 15,
    height: 15,
    borderRadius: 7.5,
    borderWidth: 1.5,
  },
  countdownBox: {
    marginTop: 28,
    marginBottom: 10,
    paddingVertical: 18,
    paddingHorizontal: 28,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  countdownText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 32,
    letterSpacing: 2,
  },
  countdownSubtext: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
  },
  lockedFinalBox: {
    marginTop: 28,
    marginBottom: 10,
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    maxWidth: '90%',
  },
  lockedFinalText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    color: '#EF4444',
    flex: 1,
    lineHeight: 18,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 14,
  },
  errorText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    color: '#EF4444',
    textAlign: 'center',
  },
  keypadContainer: {
    width: '100%',
    maxWidth: 320,
    marginBottom: 16,
    gap: 14,
  },
  lockedActions: {
    width: '100%',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 20,
  },
  primaryResetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    width: '100%',
    paddingVertical: 16,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryResetBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
    color: '#FFFFFF',
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  keyButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  specialKeyButton: {
    borderWidth: 0,
    backgroundColor: 'transparent',
  },
  keyText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 26,
  },
  resetBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    marginTop: 4,
  },
  resetBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 24,
    
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  modalIconRing: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 20,
    letterSpacing: -0.3,
    marginBottom: 8,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    marginBottom: 20,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    height: 46,
    borderBottomWidth: 1.5,
    paddingHorizontal: 2,
    backgroundColor: 'transparent',
    gap: 10,
  },
  textInput: {
    flex: 1,
    height: '100%',
    fontFamily: 'Inter_500Medium',
    fontSize: 15,
  },
  modalErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    width: '100%',
  },
  modalErrorText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    color: '#EF4444',
    flex: 1,
  },
  modalButtonsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
    width: '100%',
  },
  modalBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 15,
  },
});
