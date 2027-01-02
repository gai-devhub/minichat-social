import { AppSwitch } from '@/components/common/AppSwitch';
import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { ModalSheetHeader } from '@/components/common/ModalSheetHeader';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import {
  AutoBackupFrequency,
  BackupMetadata,
  BackupProvider,
  createAndSaveBackup,
  disableBackupE2eSecret,
  downloadBackupDirectFromCloud,
  fetchBackupSettings,
  formatBackupBytes,
  getProviderDisplayName,
  InspectedBackupFile,
  restoreFromBackupEnvelope,
  setupBackupE2eSecret,
  updateBackupSettings,
  verifyBackupE2eSecret,
} from '@/services/chatBackupService';

const PROVIDERS: Array<{ id: BackupProvider; label: string; subtitle: string; icon: any }> = [
  {
    id: 'google_drive',
    label: 'Google Drive',
    subtitle: 'Sync directly to your personal Google Drive cloud (OAuth)',
    icon: 'logo-google',
  },
  {
    id: 'icloud',
    label: 'iCloud',
    subtitle: 'Sync directly to your Apple iCloud container (iOS native build)',
    icon: 'cloud-outline',
  },
  {
    id: 'onedrive',
    label: 'OneDrive',
    subtitle: 'Sync directly to your Microsoft OneDrive cloud (OAuth)',
    icon: 'cloud-upload-outline',
  },
  {
    id: 'dropbox',
    label: 'Dropbox',
    subtitle: 'Sync directly to your Dropbox App Folder (OAuth)',
    icon: 'cube-outline',
  },
];

const FREQUENCIES: Array<{ id: AutoBackupFrequency; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
];

export default function ChatBackupScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState<BackupMetadata | null>(null);
  const [backingUp, setBackingUp] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const [providerModalOpen, setProviderModalOpen] = useState(false);
  const [freqModalOpen, setFreqModalOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountDraft, setAccountDraft] = useState('');

  // E2E Setup / Manage Modal (in System Settings)
  const [e2eModalMode, setE2eModalMode] = useState<'setup' | 'manage' | 'change' | 'disable' | null>(null);
  const [e2eTypeChoice, setE2eTypeChoice] = useState<'passcode' | 'password'>('passcode');
  const [e2eCurrentSecret, setE2eCurrentSecret] = useState('');
  const [e2eNewSecret, setE2eNewSecret] = useState('');
  const [e2eConfirmSecret, setE2eConfirmSecret] = useState('');
  const [e2eError, setE2eError] = useState('');
  const [e2eBusy, setE2eBusy] = useState(false);

  // Verify E2E Secret Modal (before running "Back Up Now")
  const [verifyBackupModalOpen, setVerifyBackupModalOpen] = useState(false);
  const [verifyBackupSecret, setVerifyBackupSecret] = useState('');
  const [verifyBackupError, setVerifyBackupError] = useState('');
  const [verifyBackupBusy, setVerifyBackupBusy] = useState(false);

  // Restore modal (when picking an encrypted backup from cloud)
  const [pendingRestoreFile, setPendingRestoreFile] = useState<InspectedBackupFile | null>(null);
  const [restorePassphrase, setRestorePassphrase] = useState('');

  const loadSettings = useCallback(async () => {
    setLoading(true);
    const data = await fetchBackupSettings();
    if (data) {
      setMeta(data);
      setAccountDraft(data.account_label || user?.email || '');
    }
    setLoading(false);
  }, [user?.email]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleUpdate = async (
    updates: Partial<{
      provider: BackupProvider;
      account_label: string;
      auto_backup_frequency: AutoBackupFrequency;
      include_videos: boolean;
      include_media: boolean;
      e2e_encrypted: boolean;
    }>
  ) => {
    Haptics.selectionAsync();
    if (meta) {
      setMeta({ ...meta, ...updates } as BackupMetadata);
    }
    const updated = await updateBackupSettings(updates);
    if (updated) setMeta(updated);
  };

  const openE2eSettings = () => {
    Haptics.selectionAsync();
    setE2eError('');
    setE2eCurrentSecret('');
    setE2eNewSecret('');
    setE2eConfirmSecret('');
    if (meta?.has_e2e_secret) {
      setE2eTypeChoice(meta.e2e_secret_type === 'password' ? 'password' : 'passcode');
      setE2eModalMode('manage');
    } else {
      setE2eTypeChoice('passcode');
      setE2eModalMode('setup');
    }
  };

  const handleSaveE2eSecret = async () => {
    setE2eError('');
    const cleanNew = e2eNewSecret.trim();

    if (e2eModalMode === 'change' && !e2eCurrentSecret.trim()) {
      setE2eError('Please enter your current backup passcode or password.');
      return;
    }

    if (e2eTypeChoice === 'passcode') {
      if (!/^\d{6}$/.test(cleanNew)) {
        setE2eError('Passcode must be exactly 6 digits.');
        return;
      }
    } else if (cleanNew.length < 6) {
      setE2eError('Password must be at least 6 characters.');
      return;
    }

    if (cleanNew !== e2eConfirmSecret.trim()) {
      setE2eError('The entries do not match. Please re-enter.');
      return;
    }

    setE2eBusy(true);
    const res = await setupBackupE2eSecret(
      e2eTypeChoice,
      cleanNew,
      e2eModalMode === 'change' ? e2eCurrentSecret.trim() : undefined
    );
    setE2eBusy(false);

    if (!res.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setE2eError(res.error || 'Could not save backup protection.');
      return;
    }

    if (res.metadata) setMeta(res.metadata);
    setE2eModalMode(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert(
      'End-to-End Backup Enabled',
      `Your backups are now protected with your ${
        e2eTypeChoice === 'passcode' ? '6-digit passcode' : 'password'
      }. You will be asked for it whenever you back up or restore on any device.`
    );
  };

  const handleDisableE2eSecret = async () => {
    setE2eError('');
    if (!e2eCurrentSecret.trim()) {
      setE2eError('Enter your current passcode or password to turn off encryption.');
      return;
    }
    setE2eBusy(true);
    const res = await disableBackupE2eSecret(e2eCurrentSecret.trim());
    setE2eBusy(false);

    if (!res.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setE2eError(res.error || 'Incorrect passcode or password.');
      return;
    }

    if (res.metadata) setMeta(res.metadata);
    setE2eModalMode(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert('Encryption Turned Off', 'End-to-end backup protection has been disabled.');
  };

  const runBackup = async (verifiedSecret?: string) => {
    setBackingUp(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const activeProvider: BackupProvider =
      meta?.provider && meta.provider !== 'none'
        ? meta.provider
        : Platform.OS === 'ios'
          ? 'icloud'
          : 'google_drive';

    const result = await createAndSaveBackup({
      provider: activeProvider,
      accountLabel: meta?.account_label || user?.email || undefined,
      includeVideos: meta?.include_videos ?? false,
      includeMedia: meta?.include_media ?? true,
      e2eEncrypted: Boolean(meta?.has_e2e_secret && verifiedSecret),
      passphrase: verifiedSecret,
      openCloudShareSheet: false,
    });

    setBackingUp(false);
    if (!result.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Backup Failed', result.error || 'Could not create backup.');
      return;
    }

    if (result.metadata) setMeta(result.metadata);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert(
      'Cloud Backup Complete',
      `Your ${meta?.has_e2e_secret ? 'end-to-end encrypted ' : ''}chat backup was uploaded directly to your ${getProviderDisplayName(activeProvider)} account.`
    );
  };

  const handleBackUpNowPress = () => {
    if (meta?.has_e2e_secret) {
      setVerifyBackupSecret('');
      setVerifyBackupError('');
      setVerifyBackupModalOpen(true);
      return;
    }
    void runBackup();
  };

  const handleVerifyAndBackup = async () => {
    setVerifyBackupError('');
    if (!verifyBackupSecret.trim()) {
      setVerifyBackupError(
        meta?.e2e_secret_type === 'passcode'
          ? 'Please enter your 6-digit backup passcode.'
          : 'Please enter your backup password.'
      );
      return;
    }

    setVerifyBackupBusy(true);
    const check = await verifyBackupE2eSecret(verifyBackupSecret.trim());
    setVerifyBackupBusy(false);

    if (!check.valid) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setVerifyBackupError(check.error || 'Incorrect backup password or passcode.');
      return;
    }

    const secret = verifyBackupSecret.trim();
    setVerifyBackupModalOpen(false);
    setVerifyBackupSecret('');
    void runBackup(secret);
  };

  const handleRestoreFromCloud = async () => {
    Haptics.selectionAsync();
    const activeProvider: BackupProvider =
      meta?.provider && meta.provider !== 'none' && meta.provider !== 'local'
        ? meta.provider
        : 'google_drive';
    try {
      const picked = await downloadBackupDirectFromCloud(activeProvider);
      if (!picked) return;
      if (picked.isEncrypted) {
        setPendingRestoreFile(picked);
        setRestorePassphrase('');
        return;
      }
      await executeRestore(picked);
    } catch (err: any) {
      Alert.alert(
        'Cloud Restore',
        err?.message || `Could not download backup from ${getProviderDisplayName(activeProvider)}.`
      );
    }
  };

  const executeRestore = async (file: InspectedBackupFile, passphrase?: string) => {
    setRestoring(true);
    const res = await restoreFromBackupEnvelope(file.rawEnvelope, passphrase);
    setRestoring(false);

    if (!res.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Restore Failed', res.error || 'Could not restore backup.');
      return;
    }

    setPendingRestoreFile(null);
    setRestorePassphrase('');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert(
      'Backup Restored',
      res.message || `Restored ${res.restoredMessages ?? 0} messages successfully.`
    );
    void loadSettings();
  };

  const activeProviderLabel = getProviderDisplayName(meta?.provider);
  const lastBackupDate = meta?.last_backup_at
    ? new Date(meta.last_backup_at).toLocaleString()
    : 'Never';
  const e2eStatusLabel = meta?.has_e2e_secret
    ? meta.e2e_secret_type === 'passcode'
      ? 'On · 6-digit Passcode'
      : 'On · Password'
    : 'Off';

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: Math.max(insets.bottom, 24) + 24 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Flat Top Last Backup Summary (No Card) */}
      <View style={[styles.summaryCard, { borderBottomColor: colors.border }]}>
        <View style={styles.summaryTopRow}>
          <View style={[styles.cloudCircle, { backgroundColor: colors.primary + '16' }]}>
            <Ionicons name="cloud-done-outline" size={28} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.summaryTitle, { color: colors.foreground }]}>Last Backup</Text>
            <Text style={[styles.summarySub, { color: colors.mutedForeground }]}>
              {loading ? 'Loading backup status...' : `${activeProviderLabel} · ${lastBackupDate}`}
            </Text>
          </View>
          {meta?.has_e2e_secret ? (
            <View style={[styles.lockPill, { backgroundColor: colors.primary + '18' }]}>
              <Ionicons name="lock-closed" size={12} color={colors.primary} />
              <Text style={[styles.lockPillText, { color: colors.primary }]}>E2E</Text>
            </View>
          ) : null}
        </View>

        {meta && (
          <View style={[styles.metaGrid, { borderTopColor: colors.border }]}>
            <View style={styles.metaItem}>
              <Text style={[styles.metaLabel, { color: colors.mutedForeground }]}>LAST SIZE</Text>
              <Text style={[styles.metaValue, { color: colors.foreground }]}>
                {meta.last_backup_at ? meta.formatted_last_backup_size : meta.formatted_estimated_size}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={[styles.metaLabel, { color: colors.mutedForeground }]}>CHATS</Text>
              <Text style={[styles.metaValue, { color: colors.foreground }]}>
                {meta.current_conversations_count}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={[styles.metaLabel, { color: colors.mutedForeground }]}>MESSAGES</Text>
              <Text style={[styles.metaValue, { color: colors.foreground }]}>
                {meta.current_messages_count}
              </Text>
            </View>
          </View>
        )}

        <Text style={[styles.summaryInfo, { color: colors.mutedForeground }]}>
          Back up your messages and contacts to your own{' '}
          <Text style={{ color: colors.foreground, fontFamily: 'Inter_600SemiBold' }}>
            iCloud Drive, Google Drive (Gmail), OneDrive, or Files
          </Text>
          . Set an end-to-end backup passcode or password below to lock backups across devices.
        </Text>

        <Pressable
          onPress={handleBackUpNowPress}
          disabled={backingUp || loading}
          style={({ pressed }) => [
            styles.primaryBtn,
            { opacity: backingUp ? 0.7 : pressed ? 0.88 : 1 },
          ]}
        >
          <LinearGradient
            colors={[colors.primary, '#f05a47']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.primaryBtnGradient}
          >
            {backingUp ? (
              <>
                <ActivityIndicator color="#FFFFFF" size="small" />
                <Text style={styles.primaryBtnText}>Creating Backup...</Text>
              </>
            ) : (
              <>
                <Ionicons name="cloud-upload-outline" size={18} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Back Up Now</Text>
              </>
            )}
          </LinearGradient>
        </Pressable>

        <Pressable
          onPress={handleRestoreFromCloud}
          disabled={restoring}
          style={({ pressed }) => [styles.secondaryBtn, { opacity: pressed || restoring ? 0.65 : 1 }]}
        >
          {restoring ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : (
            <Ionicons name="cloud-download-outline" size={18} color={colors.primary} />
          )}
          <Text style={[styles.secondaryBtnText, { color: colors.primary }]}>
            {restoring ? 'Restoring backup...' : 'Restore from iCloud / Google Drive'}
          </Text>
        </Pressable>
      </View>

      {/* End-to-End Encrypted Backup Section */}
      <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
        <Text style={[styles.sectionTitle, { color: colors.primary }]}>END-TO-END ENCRYPTION</Text>
        <View style={[styles.listCard, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>
          <Pressable onPress={openE2eSettings} style={[styles.row, { borderBottomWidth: 0 }]}>
            <View style={[styles.rowLeft, { flex: 1, paddingRight: 10 }]}>
              <Ionicons
                name={meta?.has_e2e_secret ? 'shield-checkmark' : 'lock-closed-outline'}
                size={20}
                color={colors.mutedForeground}
                style={{ width: 22, textAlign: 'center' }}
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.foreground }]}>
                  End-to-end encrypted backup
                </Text>
                <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                  {meta?.has_e2e_secret
                    ? `${e2eStatusLabel} — Required before backing up or restoring on any device`
                    : 'Off — Tap to set a 6-digit passcode or password'}
                </Text>
              </View>
            </View>
            <View style={styles.rowRightBadge}>
              <Text style={[styles.statusBadgeText, { color: meta?.has_e2e_secret ? colors.primary : colors.mutedForeground }]}>
                {meta?.has_e2e_secret ? 'On' : 'Off'}
              </Text>
              <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
            </View>
          </Pressable>
        </View>
      </View>

      {/* Cloud Storage Settings */}
      <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
        <Text style={[styles.sectionTitle, { color: colors.primary }]}>CLOUD STORAGE</Text>
        <View style={[styles.listCard, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>
          <Pressable
            onPress={() => setProviderModalOpen(true)}
            style={[styles.row, { borderBottomColor: colors.border }]}
          >
            <View style={styles.rowLeft}>
              <Ionicons name="cloud-outline" size={20} color={colors.mutedForeground} style={{ width: 22, textAlign: 'center' }} />
              <View>
                <Text style={[styles.rowTitle, { color: colors.foreground }]}>Backup Provider</Text>
                <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                  {activeProviderLabel}
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
          </Pressable>

          <Pressable
            onPress={() => {
              setAccountDraft(meta?.account_label || user?.email || '');
              setAccountModalOpen(true);
            }}
            style={[styles.row, { borderBottomColor: colors.border }]}
          >
            <View style={styles.rowLeft}>
              <Ionicons name="person-circle-outline" size={20} color={colors.mutedForeground} style={{ width: 22, textAlign: 'center' }} />
              <View>
                <Text style={[styles.rowTitle, { color: colors.foreground }]}>Cloud Account</Text>
                <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                  {meta?.account_label || 'Not set (tap to label your Gmail / iCloud)'}
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
          </Pressable>

          <Pressable onPress={() => setFreqModalOpen(true)} style={[styles.row, { borderBottomWidth: 0 }]}>
            <View style={styles.rowLeft}>
              <Ionicons name="calendar-outline" size={20} color={colors.mutedForeground} style={{ width: 22, textAlign: 'center' }} />
              <View>
                <Text style={[styles.rowTitle, { color: colors.foreground }]}>Auto Backup Reminder</Text>
                <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                  {FREQUENCIES.find((f) => f.id === meta?.auto_backup_frequency)?.label || 'Weekly'}
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
          </Pressable>
        </View>
      </View>

      {/* Media Toggles */}
      <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
        <Text style={[styles.sectionTitle, { color: colors.primary }]}>BACKUP MEDIA</Text>
        <View style={[styles.listCard, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>
          <View style={[styles.row, { borderBottomColor: colors.border }]}>
            <View style={[styles.rowLeft, { flex: 1, paddingRight: 12 }]}>
              <Ionicons name="images-outline" size={20} color={colors.mutedForeground} style={{ width: 22, textAlign: 'center' }} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.foreground }]}>Include Photos & Audio</Text>
                <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                  Keep media references in your chat backup
                </Text>
              </View>
            </View>
            <AppSwitch
              value={meta?.include_media ?? true}
              onValueChange={(val) => void handleUpdate({ include_media: val })}
            />
          </View>

          <View style={[styles.row, { borderBottomWidth: 0 }]}>
            <View style={[styles.rowLeft, { flex: 1, paddingRight: 12 }]}>
              <Ionicons name="videocam-outline" size={20} color={colors.mutedForeground} style={{ width: 22, textAlign: 'center' }} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.foreground }]}>Include Videos</Text>
                <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                  Include video attachments in backups
                </Text>
              </View>
            </View>
            <AppSwitch
              value={meta?.include_videos ?? false}
              onValueChange={(val) => void handleUpdate({ include_videos: val })}
            />
          </View>
        </View>
      </View>

      {/* E2E Backup Passcode / Password Setup & Management Modal (Uniform Bottom Sheet) */}
      <Modal
        visible={e2eModalMode !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setE2eModalMode(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setE2eModalMode(null)}>
          <Pressable
            style={[
              styles.modalContent,
              { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 20) + 12 },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <ModalSheetHeader
              eyebrow="CHAT BACKUP"
              title={
                e2eModalMode === 'manage'
                  ? 'Encrypted Backup'
                  : e2eModalMode === 'disable'
                    ? 'Turn Off Protection'
                    : e2eModalMode === 'change'
                      ? 'Change Backup Lock'
                      : 'Set Backup Protection'
              }
              onClose={() => setE2eModalMode(null)}
            />
            <View style={{ paddingHorizontal: 20, gap: 12 }}>
            {e2eModalMode === 'manage' ? (
              <>
                <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                  Your backups are protected with a{' '}
                  <Text style={{ color: colors.foreground, fontFamily: 'Inter_600SemiBold' }}>
                    {meta?.e2e_secret_type === 'passcode' ? '6-digit passcode' : 'password'}
                  </Text>
                  . Whenever you sign in on another device or run a backup, you&apos;ll enter it first.
                </Text>

                <Pressable
                  onPress={() => {
                    setE2eError('');
                    setE2eCurrentSecret('');
                    setE2eNewSecret('');
                    setE2eConfirmSecret('');
                    setE2eModalMode('change');
                  }}
                  style={[styles.manageOptionBtn, { borderColor: colors.border, backgroundColor: colors.background }]}
                >
                  <Ionicons name="key-outline" size={18} color={colors.mutedForeground} style={{ width: 22, textAlign: 'center' }} />
                  <Text style={[styles.rowTitle, { color: colors.foreground }]}>
                    Change Passcode or Password
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setE2eError('');
                    setE2eCurrentSecret('');
                    setE2eModalMode('disable');
                  }}
                  style={[styles.manageOptionBtn, { borderColor: colors.destructive + '45', backgroundColor: colors.destructive + '10' }]}
                >
                  <Ionicons name="lock-open-outline" size={18} color={colors.destructive} />
                  <Text style={[styles.rowTitle, { color: colors.destructive }]}>
                    Turn Off Encrypted Backup
                  </Text>
                </Pressable>

                <Pressable onPress={() => setE2eModalMode(null)} style={styles.dialogCancelCenter}>
                  <Text style={{ color: colors.mutedForeground, fontFamily: 'Inter_600SemiBold' }}>Close</Text>
                </Pressable>
              </>
            ) : e2eModalMode === 'disable' ? (
              <>
                <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                  Enter your current{' '}
                  {meta?.e2e_secret_type === 'passcode' ? '6-digit passcode' : 'password'} to turn
                  off end-to-end backup protection.
                </Text>
                <TextInput
                  value={e2eCurrentSecret}
                  onChangeText={(val) => {
                    setE2eCurrentSecret(
                      meta?.e2e_secret_type === 'passcode'
                        ? val.replace(/[^0-9]/g, '').slice(0, 6)
                        : val
                    );
                    setE2eError('');
                  }}
                  placeholder={
                    meta?.e2e_secret_type === 'passcode' ? '6-digit passcode' : 'Current backup password'
                  }
                  placeholderTextColor={colors.mutedForeground}
                  keyboardType={meta?.e2e_secret_type === 'passcode' ? 'number-pad' : 'default'}
                  secureTextEntry
                  style={[styles.dialogInput, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background }]}
                />
                {e2eError ? <Text style={[styles.errorInline, { color: colors.destructive }]}>{e2eError}</Text> : null}
                <View style={styles.dialogActions}>
                  <Pressable onPress={() => setE2eModalMode('manage')} style={styles.dialogCancel}>
                    <Text style={{ color: colors.mutedForeground, fontFamily: 'Inter_600SemiBold' }}>Back</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void handleDisableE2eSecret()}
                    disabled={e2eBusy}
                    style={[styles.dialogConfirm, { backgroundColor: colors.destructive }]}
                  >
                    <Text style={{ color: '#FFFFFF', fontFamily: 'Inter_700Bold' }}>
                      {e2eBusy ? 'Turning off...' : 'Turn Off'}
                    </Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                  Choose a 6-digit passcode or custom password to lock your cloud backups across devices.
                </Text>

                {/* Passcode vs Password Switch */}
                <View style={[styles.secretSwitch, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <Pressable
                    onPress={() => {
                      setE2eTypeChoice('passcode');
                      setE2eNewSecret('');
                      setE2eConfirmSecret('');
                      setE2eError('');
                    }}
                    style={[
                      styles.secretSwitchBtn,
                      e2eTypeChoice === 'passcode' && { backgroundColor: colors.primary },
                    ]}
                  >
                    <Text
                      style={[
                        styles.secretSwitchText,
                        { color: e2eTypeChoice === 'passcode' ? '#FFFFFF' : colors.mutedForeground },
                      ]}
                    >
                      6-Digit Passcode
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setE2eTypeChoice('password');
                      setE2eNewSecret('');
                      setE2eConfirmSecret('');
                      setE2eError('');
                    }}
                    style={[
                      styles.secretSwitchBtn,
                      e2eTypeChoice === 'password' && { backgroundColor: colors.primary },
                    ]}
                  >
                    <Text
                      style={[
                        styles.secretSwitchText,
                        { color: e2eTypeChoice === 'password' ? '#FFFFFF' : colors.mutedForeground },
                      ]}
                    >
                      Password
                    </Text>
                  </Pressable>
                </View>

                {e2eModalMode === 'change' && (
                  <TextInput
                    value={e2eCurrentSecret}
                    onChangeText={(val) => {
                      setE2eCurrentSecret(val);
                      setE2eError('');
                    }}
                    placeholder={
                      meta?.e2e_secret_type === 'passcode'
                        ? 'Current 6-digit passcode'
                        : 'Current backup password'
                    }
                    placeholderTextColor={colors.mutedForeground}
                    keyboardType={meta?.e2e_secret_type === 'passcode' ? 'number-pad' : 'default'}
                    secureTextEntry
                    style={[styles.dialogInput, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background }]}
                  />
                )}

                <TextInput
                  value={e2eNewSecret}
                  onChangeText={(val) => {
                    setE2eNewSecret(
                      e2eTypeChoice === 'passcode' ? val.replace(/[^0-9]/g, '').slice(0, 6) : val
                    );
                    setE2eError('');
                  }}
                  placeholder={
                    e2eTypeChoice === 'passcode' ? 'New 6-digit passcode' : 'New password (min 6 chars)'
                  }
                  placeholderTextColor={colors.mutedForeground}
                  keyboardType={e2eTypeChoice === 'passcode' ? 'number-pad' : 'default'}
                  secureTextEntry
                  style={[styles.dialogInput, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background }]}
                />

                <TextInput
                  value={e2eConfirmSecret}
                  onChangeText={(val) => {
                    setE2eConfirmSecret(
                      e2eTypeChoice === 'passcode' ? val.replace(/[^0-9]/g, '').slice(0, 6) : val
                    );
                    setE2eError('');
                  }}
                  placeholder={
                    e2eTypeChoice === 'passcode' ? 'Confirm 6-digit passcode' : 'Confirm password'
                  }
                  placeholderTextColor={colors.mutedForeground}
                  keyboardType={e2eTypeChoice === 'passcode' ? 'number-pad' : 'default'}
                  secureTextEntry
                  style={[styles.dialogInput, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background }]}
                />

                {e2eError ? <Text style={[styles.errorInline, { color: colors.destructive }]}>{e2eError}</Text> : null}

                <View style={styles.dialogActions}>
                  <Pressable onPress={() => setE2eModalMode(null)} style={styles.dialogCancel}>
                    <Text style={{ color: colors.mutedForeground, fontFamily: 'Inter_600SemiBold' }}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void handleSaveE2eSecret()}
                    disabled={e2eBusy}
                    style={[styles.dialogConfirm, { backgroundColor: colors.primary }]}
                  >
                    <Text style={{ color: '#FFFFFF', fontFamily: 'Inter_700Bold' }}>
                      {e2eBusy ? 'Saving...' : 'Save'}
                    </Text>
                  </Pressable>
                </View>
              </>
            )}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Verify E2E Backup Passcode/Password Before Backing Up */}
      <Modal
        visible={verifyBackupModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setVerifyBackupModalOpen(false)}
      >
        <Pressable style={styles.modalBackdropCenter} onPress={() => setVerifyBackupModalOpen(false)}>
          <Pressable style={[styles.dialogCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.dialogHeaderRow}>
              <Ionicons name="lock-closed" size={22} color={colors.primary} />
              <Text style={[styles.modalTitle, { color: colors.foreground, marginBottom: 0 }]}>
                Enter Backup {meta?.e2e_secret_type === 'passcode' ? 'Passcode' : 'Password'}
              </Text>
            </View>
            <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
              Confirm your end-to-end backup{' '}
              {meta?.e2e_secret_type === 'passcode' ? '6-digit passcode' : 'password'} to encrypt
              and save your chats to {activeProviderLabel}.
            </Text>
            <TextInput
              value={verifyBackupSecret}
              onChangeText={(val) => {
                setVerifyBackupSecret(
                  meta?.e2e_secret_type === 'passcode'
                    ? val.replace(/[^0-9]/g, '').slice(0, 6)
                    : val
                );
                setVerifyBackupError('');
              }}
              placeholder={
                meta?.e2e_secret_type === 'passcode' ? 'Enter 6-digit passcode' : 'Enter backup password'
              }
              placeholderTextColor={colors.mutedForeground}
              keyboardType={meta?.e2e_secret_type === 'passcode' ? 'number-pad' : 'default'}
              secureTextEntry
              autoFocus
              style={[styles.dialogInput, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background }]}
            />
            {verifyBackupError ? (
              <Text style={[styles.errorInline, { color: colors.destructive }]}>{verifyBackupError}</Text>
            ) : null}
            <View style={styles.dialogActions}>
              <Pressable onPress={() => setVerifyBackupModalOpen(false)} style={styles.dialogCancel}>
                <Text style={{ color: colors.mutedForeground, fontFamily: 'Inter_600SemiBold' }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => void handleVerifyAndBackup()}
                disabled={verifyBackupBusy}
                style={[styles.dialogConfirm, { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: '#FFFFFF', fontFamily: 'Inter_700Bold' }}>
                  {verifyBackupBusy ? 'Verifying...' : 'Verify & Back Up'}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Provider Bottom Drawer (Matches System Sheet) */}
      <Modal visible={providerModalOpen} transparent animationType="slide" onRequestClose={() => setProviderModalOpen(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setProviderModalOpen(false)}>
          <Pressable
            style={[
              styles.modalContent,
              { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 20) + 12 },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <ModalSheetHeader
              eyebrow="CHAT BACKUP"
              title="Choose Cloud Provider"
              onClose={() => setProviderModalOpen(false)}
            />
            <View style={[styles.optionsContainer, { borderTopColor: colors.border }]}>
              {PROVIDERS.map((p, idx) => {
                const selected = meta?.provider === p.id;
                return (
                  <React.Fragment key={p.id}>
                    <Pressable
                      onPress={() => {
                        void handleUpdate({ provider: p.id });
                        setProviderModalOpen(false);
                      }}
                      style={({ pressed }) => [
                        styles.optionRow,
                        { backgroundColor: pressed ? colors.card : 'transparent' },
                      ]}
                    >
                      <Ionicons name={p.icon} size={22} color={colors.mutedForeground} style={{ width: 24, textAlign: 'center' }} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: 'Inter_400Regular', fontSize: 15.5, color: colors.foreground }}>{p.label}</Text>
                        <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>{p.subtitle}</Text>
                      </View>
                      {selected && <Ionicons name="checkmark" size={22} color={colors.primary} />}
                    </Pressable>
                    {idx < PROVIDERS.length - 1 && (
                      <View style={[styles.optionDivider, { backgroundColor: colors.border }]} />
                    )}
                  </React.Fragment>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Frequency Bottom Drawer (Matches System Sheet) */}
      <Modal visible={freqModalOpen} transparent animationType="slide" onRequestClose={() => setFreqModalOpen(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setFreqModalOpen(false)}>
          <Pressable
            style={[
              styles.modalContent,
              { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 20) + 12 },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <ModalSheetHeader
              eyebrow="CHAT BACKUP"
              title="Backup Schedule"
              onClose={() => setFreqModalOpen(false)}
            />
            <View style={[styles.optionsContainer, { borderTopColor: colors.border }]}>
              {FREQUENCIES.map((f, idx) => {
                const selected = meta?.auto_backup_frequency === f.id;
                return (
                  <React.Fragment key={f.id}>
                    <Pressable
                      onPress={() => {
                        void handleUpdate({ auto_backup_frequency: f.id });
                        setFreqModalOpen(false);
                      }}
                      style={({ pressed }) => [
                        styles.optionRow,
                        { backgroundColor: pressed ? colors.card : 'transparent' },
                      ]}
                    >
                      <Text style={{ fontFamily: 'Inter_400Regular', fontSize: 15.5, color: colors.foreground, flex: 1 }}>{f.label}</Text>
                      {selected && <Ionicons name="checkmark" size={22} color={colors.primary} />}
                    </Pressable>
                    {idx < FREQUENCIES.length - 1 && (
                      <View style={[styles.optionDivider, { backgroundColor: colors.border }]} />
                    )}
                  </React.Fragment>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Account Label Modal */}
      <Modal visible={accountModalOpen} transparent animationType="fade" onRequestClose={() => setAccountModalOpen(false)}>
        <Pressable style={styles.modalBackdropCenter} onPress={() => setAccountModalOpen(false)}>
          <Pressable style={[styles.dialogCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Cloud Account Label</Text>
            <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
              Enter the Gmail or Apple ID you save your backups to so you remember where to restore from.
            </Text>
            <TextInput
              value={accountDraft}
              onChangeText={setAccountDraft}
              placeholder="e.g. alex@gmail.com or iCloud Drive"
              placeholderTextColor={colors.mutedForeground}
              autoCapitalize="none"
              style={[styles.dialogInput, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background }]}
            />
            <View style={styles.dialogActions}>
              <Pressable onPress={() => setAccountModalOpen(false)} style={styles.dialogCancel}>
                <Text style={{ color: colors.mutedForeground, fontFamily: 'Inter_600SemiBold' }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void handleUpdate({ account_label: accountDraft.trim() });
                  setAccountModalOpen(false);
                }}
                style={[styles.dialogConfirm, { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: '#FFFFFF', fontFamily: 'Inter_700Bold' }}>Save</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Decrypt & Restore Modal */}
      <Modal
        visible={pendingRestoreFile !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingRestoreFile(null)}
      >
        <Pressable style={styles.modalBackdropCenter} onPress={() => setPendingRestoreFile(null)}>
          <Pressable style={[styles.dialogCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Unlock Encrypted Backup</Text>
            <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
              {pendingRestoreFile?.filename} ({formatBackupBytes(pendingRestoreFile?.sizeBytes || 0)}) is end-to-end encrypted. Enter your backup passcode or password to restore.
            </Text>
            <TextInput
              value={restorePassphrase}
              onChangeText={setRestorePassphrase}
              placeholder="Enter backup passcode or password"
              placeholderTextColor={colors.mutedForeground}
              secureTextEntry
              style={[styles.dialogInput, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background }]}
            />
            <View style={styles.dialogActions}>
              <Pressable onPress={() => setPendingRestoreFile(null)} style={styles.dialogCancel}>
                <Text style={{ color: colors.mutedForeground, fontFamily: 'Inter_600SemiBold' }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (pendingRestoreFile) {
                    void executeRestore(pendingRestoreFile, restorePassphrase);
                  }
                }}
                style={[styles.dialogConfirm, { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: '#FFFFFF', fontFamily: 'Inter_700Bold' }}>Restore</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingTop: 6, gap: 22 },
  summaryCard: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 14,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  cloudCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  lockPillText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
  },
  summaryTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 18,
  },
  summarySub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    marginTop: 2,
  },
  metaGrid: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
  },
  metaItem: { flex: 1, gap: 3 },
  metaLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10.5,
    letterSpacing: 0.8,
  },
  metaValue: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 17,
  },
  summaryInfo: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 19,
  },
  primaryBtn: {
    height: 48,
    borderRadius: 999,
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
    fontSize: 15,
    color: '#FFFFFF',
  },
  secondaryBtn: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  secondaryBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },
  sectionWrap: { gap: 8 },
  sectionTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11.5,
    letterSpacing: 1,
    paddingHorizontal: 20,
  },
  listCard: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowRightBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statusBadgeText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13.5,
  },
  rowTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14.5,
  },
  rowSub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    marginTop: 2,
    lineHeight: 17,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 0,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  modalBody: {
    paddingHorizontal: 16,
  },
  optionsContainer: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 20,
  },
  optionDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 20,
  },
  modalBackdropCenter: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    marginBottom: 6,
  },
  dialogHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dialogCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  secretSwitch: {
    flexDirection: 'row',
    borderRadius: 999,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  secretSwitchBtn: {
    flex: 1,
    height: 36,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secretSwitchText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  manageOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  dialogInput: {
    height: 44,
    borderBottomWidth: 1.5,
    paddingHorizontal: 2,
    backgroundColor: 'transparent',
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
  dialogCancelCenter: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  dialogConfirm: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 999,
  },
});
