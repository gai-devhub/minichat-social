import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import {
  clearPendingRestoreJob,
  formatBackupBytes,
  getPendingRestoreJob,
  getProviderDisplayName,
  PendingRestoreJob,
  restoreFromBackupEnvelope,
} from '@/services/chatBackupService';

const DOT_COUNT = 11;

type RestorePhase = 'restoring' | 'done' | 'error';

export default function RestoringBackupScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { refreshUser } = useAuth();

  const [job] = useState<PendingRestoreJob | null>(() => getPendingRestoreJob());
  const [phase, setPhase] = useState<RestorePhase>('restoring');
  const [statusLabel, setStatusLabel] = useState('Preparing backup...');
  const [summaryText, setSummaryText] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Animated values for the connecting dots (cloud -> phone)
  const dotAnimsRef = useRef<Animated.Value[]>(
    Array.from({ length: DOT_COUNT }, () => new Animated.Value(0))
  );
  if (dotAnimsRef.current.length !== DOT_COUNT) {
    dotAnimsRef.current = Array.from({ length: DOT_COUNT }, () => new Animated.Value(0));
  }
  const dotAnims = dotAnimsRef.current;
  const doneScale = useRef(new Animated.Value(0.85)).current;

  // Animate connecting dots in a continuous left-to-right wave while restoring
  useEffect(() => {
    if (phase !== 'restoring') {
      dotAnims.forEach((anim) => anim.stopAnimation());
      if (phase === 'done') {
        Animated.parallel([
          ...dotAnims.map((anim) =>
            Animated.timing(anim, {
              toValue: 1,
              duration: 260,
              useNativeDriver: true,
            })
          ),
          Animated.spring(doneScale, {
            toValue: 1,
            friction: 6,
            tension: 120,
            useNativeDriver: true,
          }),
        ]).start();
      }
      return;
    }

    const waveAnimations = dotAnims.map((anim, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(index * 80),
          Animated.timing(anim, {
            toValue: 1,
            duration: 280,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0,
            duration: 320,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.delay(Math.max(0, (DOT_COUNT - 1 - index) * 80 + 160)),
        ])
      )
    );

    waveAnimations.forEach((a) => a.start());
    return () => {
      waveAnimations.forEach((a) => a.stop());
    };
  }, [phase, dotAnims, doneScale]);

  const runRestore = useCallback(async () => {
    if (!job) {
      router.replace('/auth/restore-backup' as any);
      return;
    }

    setPhase('restoring');
    setErrorMessage('');
    setStatusLabel(
      job.backup.isEncrypted
        ? 'Decrypting end-to-end backup...'
        : 'Preparing backup from cloud...'
    );

    const startedAt = Date.now();

    const step1 = setTimeout(() => {
      setStatusLabel('Transferring chats to your phone...');
    }, 550);

    const step2 = setTimeout(() => {
      setStatusLabel('Restoring messages & contacts...');
    }, 1150);

    const res = await restoreFromBackupEnvelope(
      job.backup.rawEnvelope,
      job.backup.isEncrypted ? job.passphrase : undefined
    );

    clearTimeout(step1);
    clearTimeout(step2);

    if (!res.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErrorMessage(res.error || 'Could not restore your backup.');
      setPhase('error');
      return;
    }

    // Ensure the cloud-to-phone loading animation is visible for at least 1.6s
    const elapsed = Date.now() - startedAt;
    if (elapsed < 1600) {
      setStatusLabel('Finalizing your chats...');
      await new Promise((resolve) => setTimeout(resolve, 1600 - elapsed));
    }

    const messagesCount = Math.max(res.restoredMessages ?? 0, job.backup.messagesCount ?? 0);
    const conversationsCount = Math.max(
      res.restoredConversations ?? 0,
      job.backup.conversationsCount ?? 0
    );
    const payloadContacts = Array.isArray(job.backup.rawEnvelope?.payload?.contacts)
      ? job.backup.rawEnvelope.payload.contacts.length
      : 0;
    const contactsCount = Math.max(res.restoredContacts ?? 0, payloadContacts);

    const msgLabel = messagesCount === 1 ? 'message' : 'messages';
    const chatLabel = conversationsCount === 1 ? 'chat' : 'chats';
    const contactLabel = contactsCount === 1 ? 'contact' : 'contacts';
    setSummaryText(
      contactsCount > 0
        ? `Restored ${messagesCount} ${msgLabel} across ${conversationsCount} ${chatLabel} and ${contactsCount} ${contactLabel}.`
        : `Restored ${messagesCount} ${msgLabel} across ${conversationsCount} ${chatLabel}.`
    );
    setPhase('done');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    clearPendingRestoreJob();

    // Refresh user profile in background so the next screen has fresh data
    void refreshUser();
  }, [job, refreshUser]);

  useEffect(() => {
    void runRestore();
  }, [runRestore]);

  const handleContinue = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.replace('/auth/restore-profile' as any);
  };

  const handleGoBack = () => {
    Haptics.selectionAsync();
    clearPendingRestoreJob();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/auth/restore-backup' as any);
    }
  };

  const providerLabel =
    job?.providerLabel ||
    getProviderDisplayName(job?.backup.provider) ||
    (Platform.OS === 'ios' ? 'iCloud Drive' : 'Google Drive');

  const isDone = phase === 'done';
  const isError = phase === 'error';

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: colors.background,
          paddingTop: Math.max(insets.top, 28),
          paddingBottom: Math.max(insets.bottom, 24),
        },
      ]}
    >
      {/* Header: Title & Status at the top */}
      <View style={styles.headerSection}>
        <Text style={[styles.title, { color: colors.foreground }]}>
          {isDone
            ? 'Backup restored'
            : isError
              ? 'Restore failed'
              : 'Restoring backup'}
        </Text>

        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          {isDone
            ? summaryText
            : isError
              ? errorMessage
              : statusLabel}
        </Text>
      </View>

      <View style={styles.centerContent}>
        {/* Curved Dots Arc directly above Cloud -> Phone */}
        <View style={styles.dotsArcContainer}>
          {dotAnims.map((anim, idx) => {
            const t = idx / Math.max(1, dotAnims.length - 1);
            const curve = Math.sin(t * Math.PI);
            const dotSize = 4 + curve * 5;
            const arcY = -curve * 28 + (dotSize - 4) / 2;
            const scale = anim.interpolate({
              inputRange: [0, 1],
              outputRange: [0.8, 1.35],
            });
            const opacity = isError
              ? 0.35
              : isDone
                ? 1
                : anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.22, 1],
                  });

            return (
              <Animated.View
                key={idx}
                style={[
                  styles.dot,
                  {
                    width: dotSize,
                    height: dotSize,
                    borderRadius: dotSize / 2,
                    backgroundColor: isError
                      ? colors.destructive
                      : colors.primary,
                    opacity,
                    transform: [
                      { translateY: arcY },
                      { scale: isDone || isError ? 1 : scale },
                    ],
                  },
                ]}
              />
            );
          })}
        </View>

        {/* Cloud & Phone Icons */}
        <View style={styles.transferRow}>
          {/* Cloud Icon Badge */}
          <View
            style={[
              styles.deviceBadge,
              {
                backgroundColor: isError
                  ? colors.destructive + '14'
                  : colors.primary + '16',
                borderColor: isError
                  ? colors.destructive + '45'
                  : colors.primary + '40',
              },
            ]}
          >
            <Ionicons
              name={
                isError
                  ? 'cloud-offline-outline'
                  : isDone
                    ? 'cloud-done-outline'
                    : 'cloud-outline'
              }
              size={34}
              color={isError ? colors.destructive : colors.primary}
            />
          </View>

          {/* Phone Icon Badge */}
          <View
            style={[
              styles.deviceBadge,
              {
                backgroundColor: isError
                  ? colors.destructive + '14'
                  : colors.primary + '16',
                borderColor: isError
                  ? colors.destructive + '45'
                  : colors.primary + '40',
              },
            ]}
          >
            <Ionicons
              name="phone-portrait-outline"
              size={34}
              color={isError ? colors.destructive : colors.primary}
            />
            {isDone && (
              <Animated.View
                style={[
                  styles.checkOverlay,
                  {
                    backgroundColor: colors.primary,
                    borderColor: colors.background,
                    transform: [{ scale: doneScale }],
                  },
                ]}
              >
                <Ionicons name="checkmark" size={14} color="#FFFFFF" />
              </Animated.View>
            )}
          </View>
        </View>

        {/* Source -> Destination Labels */}
        <View style={styles.labelsRow}>
          <Text style={[styles.endpointLabel, { color: colors.mutedForeground }]} numberOfLines={1}>
            {providerLabel}
          </Text>
          <Text style={[styles.endpointLabel, { color: colors.mutedForeground }]}>
            This Phone
          </Text>
        </View>
      </View>

      {/* Bottom Action Area */}
      <View style={styles.footer}>
        {!isError && job?.backup.sizeBytes ? (
          <Text style={[styles.sizeText, { color: colors.mutedForeground }]}>
            {job.backup.filename} · {formatBackupBytes(job.backup.sizeBytes)}
          </Text>
        ) : null}
        {isDone ? (
          <Pressable
            onPress={handleContinue}
            style={({ pressed }) => [styles.primaryBtn, { opacity: pressed ? 0.88 : 1 }]}
          >
            <LinearGradient
              colors={[colors.primary, '#f05a47']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.primaryBtnGradient}
            >
              <Text style={styles.primaryBtnText}>Next</Text>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </LinearGradient>
          </Pressable>
        ) : isError ? (
          <>
            <Pressable
              onPress={() => void runRestore()}
              style={({ pressed }) => [styles.primaryBtn, { opacity: pressed ? 0.88 : 1 }]}
            >
              <LinearGradient
                colors={[colors.primary, '#f05a47']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.primaryBtnGradient}
              >
                <Ionicons name="refresh" size={18} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Try Again</Text>
              </LinearGradient>
            </Pressable>
            <Pressable onPress={handleGoBack} style={styles.secondaryBtn}>
              <Text style={[styles.secondaryBtnText, { color: colors.mutedForeground }]}>
                Go Back
              </Text>
            </Pressable>
          </>
        ) : (
          <Text style={[styles.waitHint, { color: colors.mutedForeground }]}>
            Please keep the app open while your messages are restored...
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 28,
    justifyContent: 'space-between',
  },
  headerSection: {
    alignItems: 'center',
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    paddingTop: 32,
  },
  centerContent: {
    flex: 1,
    justifyContent: 'flex-start',
    alignItems: 'center',
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    paddingTop: 44,
  },
  dotsArcContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 300,
    height: 36,
    paddingHorizontal: 64,
    marginBottom: 2,
  },
  transferRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 300,
    marginBottom: 12,
  },
  deviceBadge: {
    width: 74,
    height: 74,
    borderRadius: 24,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  checkOverlay: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  labelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 300,
    marginBottom: 30,
    paddingHorizontal: 2,
  },
  endpointLabel: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    maxWidth: 130,
  },
  title: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 26,
    letterSpacing: -0.4,
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    maxWidth: 320,
  },
  sizeText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
  },
  footer: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    gap: 10,
    paddingTop: 12,
  },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    overflow: 'hidden',
  },
  primaryBtnGradient: {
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
  },
  secondaryBtn: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14.5,
  },
  waitHint: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    textAlign: 'center',
    paddingVertical: 14,
  },
});
