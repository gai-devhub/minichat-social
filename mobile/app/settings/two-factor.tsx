import React, { useState } from 'react';
import { Text, TextInput } from '@/context/theme-context';
import { ActivityIndicator, View, StyleSheet, Pressable, ScrollView, Modal, Platform, Alert } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { ModalSheetHandle } from '@/components/common/ModalSheetHeader';
import { useAuth } from '@/context/auth-context';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import AsyncStorage from '@react-native-async-storage/async-storage';

type ModalStep = 'verifyOld' | 'setPassword' | 'confirmPassword' | 'verifyToDisable';

export default function TwoFactorScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const {
    user,
    setTwoStepPassword,
    changeTwoStepPassword,
    disableTwoStep,
    updatePrivacySettings,
  } = useAuth();

  const isEnabled = !!user?.twoStepVerification;

  const [showModal, setShowModal] = useState(false);
  const [modalStep, setModalStep] = useState<ModalStep>('setPassword');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [verifyPassword, setVerifyPassword] = useState('');
  const [verifyOldPassword, setVerifyOldPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showVerify, setShowVerify] = useState(false);
  const [showOld, setShowOld] = useState(false);
  const [error, setError] = useState('');

  const [editingEmail, setEditingEmail] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState(user?.recoveryEmail || user?.email || '');

  const resetModal = () => {
    setPassword('');
    setConfirmPassword('');
    setVerifyPassword('');
    setVerifyOldPassword('');
    setError('');
    setShowPass(false);
    setShowConfirm(false);
    setShowVerify(false);
    setShowOld(false);
  };

  const openSetPassword = () => {
    resetModal();
    // If already enabled, require old password first
    setModalStep(isEnabled ? 'verifyOld' : 'setPassword');
    setShowModal(true);
  };

  const openDisable = () => {
    resetModal();
    setModalStep('verifyToDisable');
    setShowModal(true);
  };

  const handleVerifyOld = async () => {
    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      const res = await fetch(`${getApiBaseUrl()}/auth/two-step/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ password: verifyOldPassword }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.valid) {
          setError('');
          setModalStep('setPassword');
          return;
        }
      }
    } catch {}
    setError('Incorrect current password. Try again.');
    setVerifyOldPassword('');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  };

  const handleSetNext = () => {
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setError('');
    setModalStep('confirmPassword');
  };

  const [savingAction, setSavingAction] = useState(false);

  const handleConfirm = async () => {
    if (savingAction) return;
    if (confirmPassword !== password) {
      setError('Passwords do not match. Try again.');
      setConfirmPassword('');
      return;
    }

    setSavingAction(true);
    try {
      if (isEnabled && verifyOldPassword) {
        const result = await changeTwoStepPassword(verifyOldPassword, password);
        if (!result.success) {
          setError(result.error || 'Failed to change password.');
          return;
        }
      } else {
        const result = await setTwoStepPassword(password, recoveryEmail);
        if (!result.success) {
          setError(result.error || 'Failed to enable Two-Step Verification.');
          return;
        }
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setShowModal(false);
      resetModal();
    } finally {
      setSavingAction(false);
    }
  };

  const handleDisable = async () => {
    if (savingAction) return;
    setSavingAction(true);
    try {
      const result = await disableTwoStep(verifyPassword);
      if (!result.success) {
        setError(result.error || 'Incorrect password. Try again.');
        setVerifyPassword('');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return;
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setShowModal(false);
      resetModal();
    } finally {
      setSavingAction(false);
    }
  };

  const handleSaveEmail = async () => {
    if (savingAction) return;
    Haptics.selectionAsync();
    if (editingEmail && recoveryEmail.trim()) {
      setSavingAction(true);
      try {
        await updatePrivacySettings({ recoveryEmail: recoveryEmail.trim() });
      } finally {
        setSavingAction(false);
      }
    }
    setEditingEmail(!editingEmail);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: 'Two-Step Verification' }} />

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]} keyboardShouldPersistTaps="handled">

        {/* Hero */}
        <View style={styles.hero}>
          <View style={[styles.iconCircle, { backgroundColor: colors.primary + '18' }]}>
            <Ionicons name={isEnabled ? 'shield-checkmark' : 'shield-outline'} size={56} color={colors.primary} />
          </View>
          <Text style={[styles.title, { color: colors.foreground }]}>Two-Step Verification</Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            {isEnabled
              ? 'Your account has an extra layer of protection. A password will be required on each new login.'
              : 'Add an extra password that will be required every time you sign in on a new device.'}
          </Text>
        </View>

        {/* Status Banner */}
        <View style={[styles.statusBanner, { backgroundColor: isEnabled ? colors.primary + '18' : colors.card, borderColor: isEnabled ? colors.primary + '40' : colors.border }]}>
          <Ionicons name={isEnabled ? 'checkmark-circle' : 'close-circle-outline'} size={20} color={isEnabled ? colors.primary : colors.mutedForeground} />
          <Text style={[styles.statusText, { color: isEnabled ? colors.primary : colors.mutedForeground }]}>
            {isEnabled ? 'Two-Step Verification is ON' : 'Two-Step Verification is OFF'}
          </Text>
        </View>

        {/* Actions */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>VERIFICATION</Text>
          <View style={[styles.listContainer, { borderColor: colors.border }]}>
            {isEnabled ? (
              <>
                <Pressable style={[styles.listRow, colors.compactUi && { paddingVertical: 8, paddingHorizontal: 14 }]} onPress={openSetPassword}>
                  <View style={styles.rowLeft}>
                    <Ionicons name="key-outline" size={20} color={colors.mutedForeground} style={{ marginRight: 12, width: 22, textAlign: 'center' }} />
                    <Text style={[styles.rowLabel, { color: colors.foreground }]}>Change Password</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} style={{ opacity: 0.5 }} />
                </Pressable>
                <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
                <Pressable style={[styles.listRow, colors.compactUi && { paddingVertical: 8, paddingHorizontal: 14 }]} onPress={openDisable}>
                  <View style={styles.rowLeft}>
                    <Ionicons name="shield-outline" size={20} color="#EF4444" style={{ marginRight: 12, width: 22, textAlign: 'center' }} />
                    <Text style={[styles.rowLabel, { color: '#EF4444' }]}>Turn Off Verification</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#EF4444" style={{ opacity: 0.5 }} />
                </Pressable>
              </>
            ) : (
              <Pressable style={[styles.listRow, colors.compactUi && { paddingVertical: 8, paddingHorizontal: 14 }]} onPress={openSetPassword}>
                <View style={styles.rowLeft}>
                  <Ionicons name="shield-checkmark-outline" size={20} color={colors.primary} style={{ marginRight: 12 }} />
                  <Text style={[styles.rowLabel, { color: colors.primary }]}>Set Up Verification</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.primary} style={{ opacity: 0.7 }} />
              </Pressable>
            )}
          </View>
          <Text style={[styles.helperText, { color: colors.mutedForeground }]}>
            {isEnabled
              ? 'You can change your password or disable two-step verification. Note: disabling it will reduce your account security.'
              : 'Once set, you will need to enter this password each time you log into MiniChat on a new device.'}
          </Text>
        </View>

        {/* Recovery Email */}
        {isEnabled && (
          <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
            <Text style={[styles.sectionTitle, { color: colors.primary }]}>RECOVERY</Text>
            <View style={[styles.listContainer, { borderColor: colors.border }]}>
              <View style={styles.emailRow}>
                <View style={styles.emailHeader}>
                  <View style={styles.rowLeft}>
                    <Ionicons name="mail-outline" size={20} color={colors.mutedForeground} style={{ marginRight: 12, width: 22, textAlign: 'center' }} />
                    <Text style={[styles.rowLabel, { color: colors.foreground }]}>Recovery Email</Text>
                  </View>
                  <Pressable disabled={savingAction} onPress={handleSaveEmail}>
                    {savingAction && editingEmail ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <Text style={[styles.editText, { color: colors.primary }]}>{editingEmail ? 'Done' : 'Edit'}</Text>
                    )}
                  </Pressable>
                </View>
                {editingEmail ? (
                  <TextInput
                    style={[styles.emailInput, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card }]}
                    value={recoveryEmail}
                    onChangeText={setRecoveryEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    placeholder="Enter recovery email"
                    placeholderTextColor={colors.mutedForeground}
                  />
                ) : (
                  <Text style={[styles.emailDisplay, { color: colors.mutedForeground }]}>{recoveryEmail || 'None configured'}</Text>
                )}
              </View>
            </View>
            <Text style={[styles.helperText, { color: colors.mutedForeground }]}>
              If you forget your two-step password, MiniChat will send a reset link to this address.
            </Text>
          </View>
        )}

        {/* How it works */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>HOW IT WORKS</Text>
          {[
            { icon: 'phone-portrait-outline', text: 'You log in with your email and password as usual.' },
            { icon: 'lock-closed-outline', text: 'MiniChat then asks for your second verification password.' },
            { icon: 'shield-checkmark-outline', text: 'Only you know this password — even MiniChat cannot see it.' },
          ].map((item, i, arr) => (
            <View key={i} style={[styles.howItem, { borderColor: colors.border, borderBottomWidth: i < arr.length - 1 ? StyleSheet.hairlineWidth : 0 }]}>
              <View style={[styles.stepCircle, { backgroundColor: colors.primary + '18' }]}>
                <Text style={[styles.stepNum, { color: colors.primary }]}>{i + 1}</Text>
              </View>
              <View style={styles.rowLeft}>
                <Ionicons name={item.icon as any} size={18} color={colors.mutedForeground} style={{ marginRight: 10, width: 22, textAlign: 'center' }} />
                <Text style={[styles.howText, { color: colors.foreground }]}>{item.text}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      {/* Password Modal */}
      <Modal visible={showModal} animationType="slide" transparent onRequestClose={() => setShowModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.background, paddingTop: 0 }]}>
            <ModalSheetHandle />
            <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>
                {modalStep === 'verifyOld' ? 'Confirm Current Password' :
                  modalStep === 'setPassword' ? (isEnabled ? 'Change Password' : 'Set Password') :
                  modalStep === 'confirmPassword' ? 'Confirm New Password' : 'Verify Identity'}
              </Text>
              <ModalCloseButton onPress={() => { setShowModal(false); resetModal(); }} />
            </View>

            <Text style={[styles.modalSub, { color: error ? '#EF4444' : colors.mutedForeground }]}>
              {error || (
                modalStep === 'verifyOld' ? 'Enter your current password before setting a new one.' :
                modalStep === 'setPassword' ? 'Choose a strong password (min. 6 characters). Do not share it with anyone.' :
                modalStep === 'confirmPassword' ? 'Re-enter your new password to confirm it.' :
                  'Enter your current two-step password to disable verification.'
              )}
            </Text>

            {/* Verify Old Password */}
            {modalStep === 'verifyOld' && (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={[styles.inputWrap, { flex: 1, backgroundColor: colors.card, borderColor: error ? '#EF4444' : colors.border }]}>
                    <Ionicons name="lock-closed-outline" size={16} color={colors.mutedForeground} style={{ marginRight: 10 }} />
                    <TextInput
                      style={[styles.modalInput, { color: colors.foreground }]}
                      placeholder="Current password"
                      placeholderTextColor={colors.mutedForeground}
                      secureTextEntry={!showOld}
                      value={verifyOldPassword}
                      onChangeText={(v) => { setVerifyOldPassword(v); setError(''); }}
                      autoFocus
                      onSubmitEditing={handleVerifyOld}
                    />
                    <Pressable onPress={() => setShowOld(!showOld)}>
                      <Ionicons name={showOld ? 'eye-off-outline' : 'eye-outline'} size={16} color={colors.mutedForeground} />
                    </Pressable>
                  </View>
                  <Pressable style={[styles.inlineBtn, { backgroundColor: colors.primary }]} onPress={handleVerifyOld}>
                    <Ionicons name="chevron-forward" size={22} color="#fff" />
                  </Pressable>
                </View>
              </>
            )}

            {/* Set Password */}
            {modalStep === 'setPassword' && (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={[styles.inputWrap, { flex: 1, backgroundColor: colors.card, borderColor: error ? '#EF4444' : colors.border }]}>
                    <Ionicons name="lock-closed-outline" size={16} color={colors.mutedForeground} style={{ marginRight: 10 }} />
                    <TextInput
                      style={[styles.modalInput, { color: colors.foreground }]}
                      placeholder="New password"
                      placeholderTextColor={colors.mutedForeground}
                      secureTextEntry={!showPass}
                      value={password}
                      onChangeText={(v) => { setPassword(v); setError(''); }}
                      autoFocus
                      onSubmitEditing={handleSetNext}
                    />
                    <Pressable onPress={() => setShowPass(!showPass)}>
                      <Ionicons name={showPass ? 'eye-off-outline' : 'eye-outline'} size={16} color={colors.mutedForeground} />
                    </Pressable>
                  </View>
                  <Pressable style={[styles.inlineBtn, { backgroundColor: colors.primary }]} onPress={handleSetNext}>
                    <Ionicons name="chevron-forward" size={22} color="#fff" />
                  </Pressable>
                </View>
              </>
            )}

            {/* Confirm Password */}
            {modalStep === 'confirmPassword' && (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={[styles.inputWrap, { flex: 1, backgroundColor: colors.card, borderColor: error ? '#EF4444' : colors.border }]}>
                    <Ionicons name="lock-closed-outline" size={16} color={colors.mutedForeground} style={{ marginRight: 10 }} />
                    <TextInput
                      style={[styles.modalInput, { color: colors.foreground }]}
                      placeholder="Confirm password"
                      placeholderTextColor={colors.mutedForeground}
                      secureTextEntry={!showConfirm}
                      value={confirmPassword}
                      onChangeText={(v) => { setConfirmPassword(v); setError(''); }}
                      autoFocus
                      onSubmitEditing={handleConfirm}
                    />
                    <Pressable onPress={() => setShowConfirm(!showConfirm)}>
                      <Ionicons name={showConfirm ? 'eye-off-outline' : 'eye-outline'} size={16} color={colors.mutedForeground} />
                    </Pressable>
                  </View>
                  <Pressable style={[styles.inlineBtn, { backgroundColor: colors.primary, opacity: savingAction ? 0.7 : 1 }]} disabled={savingAction} onPress={handleConfirm}>
                    {savingAction ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="checkmark" size={22} color="#fff" />}
                  </Pressable>
                </View>
              </>
            )}

            {/* Verify to Disable */}
            {modalStep === 'verifyToDisable' && (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={[styles.inputWrap, { flex: 1, backgroundColor: colors.card, borderColor: error ? '#EF4444' : colors.border }]}>
                    <Ionicons name="lock-closed-outline" size={16} color={colors.mutedForeground} style={{ marginRight: 10 }} />
                    <TextInput
                      style={[styles.modalInput, { color: colors.foreground }]}
                      placeholder="Current password"
                      placeholderTextColor={colors.mutedForeground}
                      secureTextEntry={!showVerify}
                      value={verifyPassword}
                      onChangeText={(v) => { setVerifyPassword(v); setError(''); }}
                      autoFocus
                      onSubmitEditing={handleDisable}
                    />
                    <Pressable onPress={() => setShowVerify(!showVerify)}>
                      <Ionicons name={showVerify ? 'eye-off-outline' : 'eye-outline'} size={16} color={colors.mutedForeground} />
                    </Pressable>
                  </View>
                  <Pressable style={[styles.inlineBtn, { backgroundColor: '#EF4444', opacity: savingAction ? 0.7 : 1 }]} disabled={savingAction} onPress={handleDisable}>
                    {savingAction ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="checkmark" size={22} color="#fff" />}
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingTop: 8 },
  hero: { alignItems: 'center', paddingHorizontal: 32, marginTop: 32, marginBottom: 28 },
  iconCircle: { width: 100, height: 100, borderRadius: 50, justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 22, marginBottom: 10, textAlign: 'center' },
  subtitle: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 21, textAlign: 'center' },
  statusBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginBottom: 28, padding: 14, borderRadius: 14, borderWidth: 1 },
  statusText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  sectionWrap: { marginBottom: 32 },
  sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: 11, letterSpacing: 1.2, paddingHorizontal: 16, marginBottom: 10 },
  listContainer: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 16, paddingHorizontal: 16 },
  listDivider: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  rowLabel: { fontFamily: 'Inter_500Medium', fontSize: 15 },
  helperText: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 18, marginTop: 10, paddingHorizontal: 16 },
  emailRow: { paddingVertical: 16, paddingHorizontal: 16 },
  emailHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  editText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  emailInput: { borderBottomWidth: 1.5, paddingHorizontal: 2, paddingVertical: 10, fontFamily: 'Inter_400Regular', fontSize: 15, backgroundColor: 'transparent' },
  emailDisplay: { fontFamily: 'Inter_400Regular', fontSize: 14, marginLeft: 32 },
  howItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  stepCircle: { width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  stepNum: { fontFamily: 'Inter_700Bold', fontSize: 13 },
  howText: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20, flex: 1 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalContent: { borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 28, paddingBottom: 48, borderWidth: 1, borderBottomWidth: 0 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  modalTitle: { fontFamily: 'Inter_700Bold', fontSize: 20 },
  closeButton: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  modalSub: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 18, marginBottom: 20 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', height: 48, borderBottomWidth: 1.5, paddingHorizontal: 2, backgroundColor: 'transparent' },
  modalInput: { flex: 1, fontFamily: 'Inter_400Regular', fontSize: 15 },
  inlineBtn: { width: 52, height: 52, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  cancelRow: { paddingVertical: 14, borderRadius: 14, alignItems: 'center' },
  modalActions: { flexDirection: 'row', gap: 12 },
  modalBtn: { flex: 1, paddingVertical: 14, borderRadius: 14, alignItems: 'center' },
  modalBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 15 },
});
