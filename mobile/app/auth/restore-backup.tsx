import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import {
  BackupMetadata,
  BackupProvider,
  createAndSaveBackup,
  fetchBackupSettings,
  formatBackupBytes,
  getProviderDisplayName,
  InspectedBackupFile,
  inspectBackupFile,
  listLocalBackups,
  pickBackupFromCloudDrive,
  restoreFromBackupEnvelope,
  verifyBackupE2eSecret,
} from '@/services/chatBackupService';

export default function RestoreBackupScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const params = useLocalSearchParams<{
    isNewUser?: string;
    requiresProfileSetup?: string;
    hasBackup?: string;
  }>();

  const requiresProfileSetup = params.requiresProfileSetup === '1' || params.isNewUser === '1';

  const [checking, setChecking] = useState(true);
  const [serverMeta, setServerMeta] = useState<BackupMetadata | null>(null);
  const [selectedBackup, setSelectedBackup] = useState<InspectedBackupFile | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [showPassphrase, setShowPassphrase] = useState(false);

  const [restoring, setRestoring] = useState(false);
  const [backingUpNow, setBackingUpNow] = useState(false);
  const [restoreProgressText, setRestoreProgressText] = useState('');
  const [completeMsg, setCompleteMsg] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Modal for entering E2E backup password/passcode before backing up on a different device/account
  const [backupAuthModalOpen, setBackupAuthModalOpen] = useState(false);
  const [backupAuthSecret, setBackupAuthSecret] = useState('');
  const [backupAuthError, setBackupAuthError] = useState('');
  const [backupAuthBusy, setBackupAuthBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        if (params.isNewUser === '1') {
          router.replace('/auth/profile-setup' as any);
          return;
        }
        const [meta, locals] = await Promise.all([
          fetchBackupSettings(),
          listLocalBackups(),
        ]);
        setServerMeta(meta);
        const hasAnyBackup = Boolean(meta?.last_backup_at) || locals.length > 0;
        if (!hasAnyBackup) {
          if (requiresProfileSetup) {
            router.replace('/auth/profile-setup' as any);
          } else {
            router.replace('/(tabs)/messages' as any);
          }
          return;
        }
        if (locals.length > 0) {
          try {
            const inspected = await inspectBackupFile(
              locals[0].uri,
              locals[0].filename,
              locals[0].sizeBytes
            );
            setSelectedBackup(inspected);
          } catch {
            // Ignore unreadable local file
          }
        }
      } finally {
        setChecking(false);
      }
    })();
  }, []);

  const proceedNext = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (requiresProfileSetup) {
      router.replace('/auth/profile-setup' as any);
    } else {
      router.replace('/(tabs)/messages' as any);
    }
  };

  const handlePickFromCloud = async () => {
    Haptics.selectionAsync();
    setErrorMessage('');
    try {
      const picked = await pickBackupFromCloudDrive();
      if (picked) {
        setSelectedBackup(picked);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not open that backup file.');
    }
  };

  const handleRestore = async () => {
    if (!selectedBackup) {
      await handlePickFromCloud();
      return;
    }

    if (selectedBackup.isEncrypted && !passphrase.trim()) {
      setErrorMessage(
        serverMeta?.e2e_secret_type === 'passcode'
          ? 'Enter your 6-digit end-to-end backup passcode.'
          : 'Enter the end-to-end backup password for this file.'
      );
      return;
    }

    setRestoring(true);
    setErrorMessage('');
    setRestoreProgressText(
      selectedBackup.isEncrypted ? 'Decrypting backup...' : 'Preparing backup...'
    );

    setTimeout(() => {
      setRestoreProgressText('Restoring messages & contacts...');
    }, 450);

    const res = await restoreFromBackupEnvelope(
      selectedBackup.rawEnvelope,
      selectedBackup.isEncrypted ? passphrase : undefined
    );

    setRestoring(false);
    setRestoreProgressText('');

    if (!res.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErrorMessage(res.error || 'Could not restore backup.');
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCompleteMsg(
      res.message ||
        `Restored ${res.restoredMessages ?? 0} messages across ${res.restoredConversations ?? 0} chats.`
    );
  };

  const executeBackupNow = async (verifiedSecret?: string) => {
    setBackingUpNow(true);
    setErrorMessage('');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const provider: BackupProvider =
      serverMeta?.provider && serverMeta.provider !== 'none'
        ? serverMeta.provider
        : Platform.OS === 'ios'
          ? 'icloud'
          : 'google_drive';

    const res = await createAndSaveBackup({
      provider,
      accountLabel: serverMeta?.account_label || user?.email || undefined,
      includeMedia: serverMeta?.include_media ?? true,
      includeVideos: serverMeta?.include_videos ?? false,
      e2eEncrypted: Boolean(serverMeta?.has_e2e_secret && verifiedSecret),
      passphrase: verifiedSecret,
      openCloudShareSheet: true,
    });

    setBackingUpNow(false);

    if (!res.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErrorMessage(res.error || 'Could not create backup.');
      return;
    }

    if (res.metadata) setServerMeta(res.metadata);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCompleteMsg(
      `Backup saved (${res.filename}) to ${getProviderDisplayName(provider)}.`
    );
  };

  const handleBackUpNowPress = () => {
    Haptics.selectionAsync();
    if (serverMeta?.has_e2e_secret) {
      setBackupAuthSecret('');
      setBackupAuthError('');
      setBackupAuthModalOpen(true);
      return;
    }
    void executeBackupNow();
  };

  const handleVerifySecretAndBackUp = async () => {
    setBackupAuthError('');
    if (!backupAuthSecret.trim()) {
      setBackupAuthError(
        serverMeta?.e2e_secret_type === 'passcode'
          ? 'Enter your 6-digit backup passcode.'
          : 'Enter your backup password.'
      );
      return;
    }

    setBackupAuthBusy(true);
    const check = await verifyBackupE2eSecret(backupAuthSecret.trim());
    setBackupAuthBusy(false);

    if (!check.valid) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setBackupAuthError(check.error || 'Incorrect backup password or passcode.');
      return;
    }

    const secret = backupAuthSecret.trim();
    setBackupAuthModalOpen(false);
    setBackupAuthSecret('');
    void executeBackupNow(secret);
  };

  const handleSkip = () => {
    if (selectedBackup || serverMeta?.last_backup_at) {
      Alert.alert(
        'Skip for now?',
        'You can restore or back up your chats anytime in Settings > Chat Backup.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Skip', style: 'destructive', onPress: proceedNext },
        ]
      );
      return;
    }
    proceedNext();
  };

  const defaultCloudLabel = Platform.OS === 'ios' ? 'iCloud Drive' : 'Google Drive';
  const backupDateText = selectedBackup?.createdAt
    ? new Date(selectedBackup.createdAt).toLocaleString()
    : serverMeta?.last_backup_at
      ? new Date(serverMeta.last_backup_at).toLocaleString()
      : null;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[
        styles.screen,
        {
          backgroundColor: colors.background,
          paddingTop: Math.max(insets.top, 24),
          paddingBottom: Math.max(insets.bottom, 20),
        },
      ]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          {/* Header Icon */}
          <View
            style={[
              styles.cloudBadge,
              { backgroundColor: colors.primary + '16', borderColor: colors.primary + '38' },
            ]}
          >
            <Ionicons
              name={completeMsg ? 'checkmark-done-circle' : 'cloud-download-outline'}
              size={44}
              color={colors.primary}
            />
          </View>

          <Text style={[styles.title, { color: colors.foreground }]}>
            {completeMsg
              ? 'All set!'
              : selectedBackup || serverMeta?.last_backup_at
                ? 'Account backup detected'
                : 'Chat backup & restore'}
          </Text>

          {/* Detected Account Pill */}
          {user ? (
            <View style={[styles.accountPill, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name="person-circle-outline" size={18} color={colors.primary} />
              <Text style={[styles.accountPillText, { color: colors.foreground }]}>
                {user.fullName && user.fullName !== 'MiniChat User'
                  ? `${user.fullName} (@${user.username})`
                  : `@${user.username}`}
              </Text>
              {serverMeta?.has_e2e_secret ? (
                <View style={[styles.encBadge, { backgroundColor: colors.primary + '18' }]}>
                  <Ionicons name="lock-closed" size={11} color={colors.primary} />
                  <Text style={[styles.encBadgeText, { color: colors.primary }]}>
                    {serverMeta.e2e_secret_type === 'passcode' ? 'Passcode' : 'Password'}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            {completeMsg
              ? completeMsg
              : selectedBackup
                ? 'Restore your messages from this backup, create a fresh backup, or pick a file from your cloud drive.'
                : serverMeta?.last_backup_at
                  ? `We detected your account backup on ${getProviderDisplayName(serverMeta.provider)}. Restore it from your cloud drive or create a new backup now.`
                  : `Restore a MiniChat backup (.mcbackup) from ${defaultCloudLabel}, Google Drive, OneDrive, or back up your current chats now.`}
          </Text>

          {checking ? (
            <View style={[styles.statusCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <ActivityIndicator color={colors.primary} />
              <Text style={[styles.statusText, { color: colors.mutedForeground }]}>
                Checking account backup status...
              </Text>
            </View>
          ) : selectedBackup ? (
            <View style={[styles.backupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.backupCardHeader}>
                <Ionicons name="document-lock-outline" size={22} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.backupFileTitle, { color: colors.foreground }]} numberOfLines={1}>
                    {selectedBackup.filename}
                  </Text>
                  <Text style={[styles.backupMetaSub, { color: colors.mutedForeground }]}>
                    {backupDateText || 'Recent backup'} · {formatBackupBytes(selectedBackup.sizeBytes)}
                  </Text>
                </View>
                {selectedBackup.isEncrypted && (
                  <View style={[styles.encBadge, { backgroundColor: colors.primary + '18' }]}>
                    <Ionicons name="lock-closed" size={12} color={colors.primary} />
                    <Text style={[styles.encBadgeText, { color: colors.primary }]}>E2E</Text>
                  </View>
                )}
              </View>

              <View style={[styles.statsRow, { borderTopColor: colors.border }]}>
                <Text style={[styles.statText, { color: colors.mutedForeground }]}>
                  {selectedBackup.conversationsCount} chats · {selectedBackup.messagesCount} messages
                </Text>
                {selectedBackup.provider ? (
                  <Text style={[styles.statText, { color: colors.primary }]}>
                    {getProviderDisplayName(selectedBackup.provider)}
                  </Text>
                ) : null}
              </View>

              {selectedBackup.isEncrypted && !completeMsg ? (
                <View style={styles.passphraseWrap}>
                  <Text style={[styles.passphraseLabel, { color: colors.mutedForeground }]}>
                    END-TO-END BACKUP{' '}
                    {serverMeta?.e2e_secret_type === 'passcode' ? 'PASSCODE' : 'PASSWORD'}
                  </Text>
                  <View style={[styles.passphraseBox, { borderColor: colors.border, backgroundColor: colors.background }]}>
                    <Ionicons name="key-outline" size={17} color={colors.mutedForeground} />
                    <TextInput
                      value={passphrase}
                      onChangeText={(val) => {
                        setPassphrase(val);
                        if (errorMessage) setErrorMessage('');
                      }}
                      placeholder={
                        serverMeta?.e2e_secret_type === 'passcode'
                          ? 'Enter 6-digit passcode'
                          : 'Enter backup password'
                      }
                      placeholderTextColor={colors.mutedForeground}
                      keyboardType={serverMeta?.e2e_secret_type === 'passcode' ? 'number-pad' : 'default'}
                      secureTextEntry={!showPassphrase}
                      style={[styles.passphraseInput, { color: colors.foreground }]}
                    />
                    <Pressable onPress={() => setShowPassphrase(!showPassphrase)} hitSlop={8}>
                      <Ionicons
                        name={showPassphrase ? 'eye-off-outline' : 'eye-outline'}
                        size={18}
                        color={colors.mutedForeground}
                      />
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>
          ) : serverMeta?.last_backup_at ? (
            <View style={[styles.backupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.backupCardHeader}>
                <Ionicons name="cloud-outline" size={22} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.backupFileTitle, { color: colors.foreground }]}>
                    Last saved to {getProviderDisplayName(serverMeta.provider)}
                  </Text>
                  <Text style={[styles.backupMetaSub, { color: colors.mutedForeground }]}>
                    {backupDateText} · {serverMeta.formatted_last_backup_size}
                  </Text>
                </View>
              </View>
              <Text style={[styles.cloudHint, { color: colors.mutedForeground }]}>
                Account: {serverMeta.account_label || user?.email || 'Personal Cloud'} ·{' '}
                {serverMeta.current_conversations_count} chats, {serverMeta.current_messages_count}{' '}
                messages.
              </Text>
            </View>
          ) : null}

          {!completeMsg && (
            <View style={{ width: '100%', gap: 10 }}>
              <Pressable
                onPress={handlePickFromCloud}
                style={[styles.pickerBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Ionicons name="folder-open-outline" size={19} color={colors.primary} />
                <Text style={[styles.pickerBtnText, { color: colors.foreground }]}>
                  {selectedBackup
                    ? 'Choose another file from iCloud / Google Drive'
                    : 'Browse iCloud Drive, Google Drive or Files'}
                </Text>
              </Pressable>

              {!checking && (serverMeta?.current_messages_count ?? 0) >= 0 && (
                <Pressable
                  onPress={handleBackUpNowPress}
                  disabled={backingUpNow || restoring}
                  style={[styles.pickerBtn, { backgroundColor: colors.card, borderColor: colors.primary + '55' }]}
                >
                  {backingUpNow ? (
                    <ActivityIndicator color={colors.primary} size="small" />
                  ) : (
                    <Ionicons
                      name={serverMeta?.has_e2e_secret ? 'lock-closed-outline' : 'cloud-upload-outline'}
                      size={19}
                      color={colors.primary}
                    />
                  )}
                  <Text style={[styles.pickerBtnText, { color: colors.primary }]}>
                    {backingUpNow
                      ? 'Creating Backup...'
                      : serverMeta?.has_e2e_secret
                        ? 'Back Up This Account Now (E2E Protected)'
                        : 'Back Up This Account Now'}
                  </Text>
                </Pressable>
              )}
            </View>
          )}

          {errorMessage ? (
            <Text style={[styles.inlineError, { color: colors.destructive }]}>
              {errorMessage}
            </Text>
          ) : null}
        </View>

        <View style={styles.footer}>
          {completeMsg ? (
            <Pressable
              onPress={proceedNext}
              style={({ pressed }) => [styles.primaryBtn, { opacity: pressed ? 0.88 : 1 }]}
            >
              <LinearGradient
                colors={[colors.primary, '#f05a47']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.primaryBtnGradient}
              >
                <Text style={styles.primaryBtnText}>Continue</Text>
              </LinearGradient>
            </Pressable>
          ) : (
            <>
              <Pressable
                onPress={handleRestore}
                disabled={restoring || backingUpNow}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { opacity: restoring || backingUpNow ? 0.7 : pressed ? 0.88 : 1 },
                ]}
              >
                <LinearGradient
                  colors={[colors.primary, '#f05a47']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.primaryBtnGradient}
                >
                  {restoring ? (
                    <>
                      <ActivityIndicator color="#FFFFFF" size="small" />
                      <Text style={styles.primaryBtnText}>
                        {restoreProgressText || 'Restoring...'}
                      </Text>
                    </>
                  ) : (
                    <Text style={styles.primaryBtnText}>
                      {selectedBackup ? 'Restore Backup' : 'Select Backup to Restore'}
                    </Text>
                  )}
                </LinearGradient>
              </Pressable>

              <Pressable onPress={handleSkip} disabled={restoring || backingUpNow} style={styles.skipBtn}>
                <Text style={[styles.skipText, { color: colors.mutedForeground }]}>
                  Skip
                </Text>
              </Pressable>
            </>
          )}
        </View>
      </ScrollView>

      {/* E2E Password / Passcode Prompt Before Backing Up */}
      <Modal
        visible={backupAuthModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setBackupAuthModalOpen(false)}
      >
        <Pressable style={styles.modalBackdropCenter} onPress={() => setBackupAuthModalOpen(false)}>
          <Pressable style={[styles.dialogCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.dialogHeaderRow}>
              <Ionicons name="lock-closed" size={22} color={colors.primary} />
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>
                Enter Backup {serverMeta?.e2e_secret_type === 'passcode' ? 'Passcode' : 'Password'}
              </Text>
            </View>
            <Text style={[styles.cloudHint, { color: colors.mutedForeground }]}>
              This account has end-to-end backup protection enabled. Enter your{' '}
              {serverMeta?.e2e_secret_type === 'passcode' ? '6-digit passcode' : 'password'} before
              backing up.
            </Text>
            <TextInput
              value={backupAuthSecret}
              onChangeText={(val) => {
                setBackupAuthSecret(
                  serverMeta?.e2e_secret_type === 'passcode'
                    ? val.replace(/[^0-9]/g, '').slice(0, 6)
                    : val
                );
                setBackupAuthError('');
              }}
              placeholder={
                serverMeta?.e2e_secret_type === 'passcode'
                  ? 'Enter 6-digit passcode'
                  : 'Enter backup password'
              }
              placeholderTextColor={colors.mutedForeground}
              keyboardType={serverMeta?.e2e_secret_type === 'passcode' ? 'number-pad' : 'default'}
              secureTextEntry
              autoFocus
              style={[
                styles.dialogInput,
                { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background },
              ]}
            />
            {backupAuthError ? (
              <Text style={[styles.errorInline, { color: colors.destructive }]}>{backupAuthError}</Text>
            ) : null}
            <View style={styles.dialogActions}>
              <Pressable onPress={() => setBackupAuthModalOpen(false)} style={styles.dialogCancel}>
                <Text style={{ color: colors.mutedForeground, fontFamily: 'Inter_600SemiBold' }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => void handleVerifySecretAndBackUp()}
                disabled={backupAuthBusy}
                style={[styles.dialogConfirm, { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: '#FFFFFF', fontFamily: 'Inter_700Bold' }}>
                  {backupAuthBusy ? 'Verifying...' : 'Verify & Back Up'}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 24 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 16,
  },
  content: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    alignItems: 'center',
    gap: 14,
    marginTop: 12,
  },
  cloudBadge: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 25,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  accountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  accountPillText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 330,
  },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  statusText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
  },
  backupCard: {
    width: '100%',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  backupCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backupFileTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14.5,
  },
  backupMetaSub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    marginTop: 2,
  },
  encBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  encBadgeText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
  },
  statText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12.5,
  },
  cloudHint: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 19,
  },
  passphraseWrap: {
    gap: 6,
    marginTop: 4,
  },
  passphraseLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10.5,
    letterSpacing: 0.9,
  },
  passphraseBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  passphraseInput: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
  },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  pickerBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13.5,
  },
  inlineError: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12.5,
    textAlign: 'center',
  },
  footer: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    gap: 10,
    marginTop: 22,
  },
  primaryBtn: {
    height: 50,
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
    fontSize: 15.5,
    color: '#FFFFFF',
  },
  skipBtn: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14.5,
  },
  modalBackdropCenter: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  dialogCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  dialogHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 18,
  },
  dialogInput: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: 'Inter_400Regular',
    fontSize: 14.5,
  },
  errorInline: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12.5,
  },
  dialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
  },
  dialogCancel: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  dialogConfirm: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 999,
  },
});
