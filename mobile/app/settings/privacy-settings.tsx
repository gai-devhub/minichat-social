import { AppSwitch } from '@/components/common/AppSwitch';
import React, { useState, useEffect, useRef } from 'react';
import { Text, TextInput } from '@/context/theme-context';
import { Alert, View, StyleSheet, Pressable, ScrollView, Switch, Platform, Modal, Animated } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import * as LocalAuthentication from 'expo-local-authentication';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { ModalSheetHandle, ModalSheetHeader } from '@/components/common/ModalSheetHeader';
import { useAuth } from '@/context/auth-context';
import { usePasscode } from '@/context/passcode-context';
import { getApiBaseUrl } from '@/services/apiBaseUrl';

export default function PrivacySettingsScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, updatePrivacySettings, refreshUser } = useAuth();
  const {
    isPasscodeSet,
    setPasscodeLock,
    disablePasscodeLock,
    isBiometricsEnabled,
    setBiometrics,
    verifyPasscode,
  } = usePasscode();
  const twoStepEnabled = !!user?.twoStepVerification;

  type PrivacyOption = 'Everybody' | 'My Contacts' | 'Nobody';
  type DeleteOption = '1 month' | '6 months' | '1 year';
  
  const [phonePrivacy, setPhonePrivacy] = useState<PrivacyOption>(
    (user?.phonePrivacy as PrivacyOption) || 'My Contacts'
  );
  const [lastSeenPrivacy, setLastSeenPrivacy] = useState<PrivacyOption>(
    (user?.lastSeenPrivacy as PrivacyOption) || 'Nobody'
  );
  const [photoPrivacy, setPhotoPrivacy] = useState<PrivacyOption>(
    (user?.profilePhotoPrivacy as PrivacyOption) || 'Everybody'
  );
  const [deletePeriod, setDeletePeriod] = useState<DeleteOption>(
    (user?.deleteAccountAwayFor as DeleteOption) || '6 months'
  );
  const [sessionCount, setSessionCount] = useState<number>(1);

  useEffect(() => {
    const fetchPrivacyAndSessions = async () => {
      try {
        const token = await AsyncStorage.getItem('@minichat_access_token');
        if (token) {
          const res = await fetch(`${getApiBaseUrl()}/auth/privacy`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) {
            const data = await res.json();
            if (data.phone_privacy) setPhonePrivacy(data.phone_privacy as PrivacyOption);
            if (data.last_seen_privacy) setLastSeenPrivacy(data.last_seen_privacy as PrivacyOption);
            if (data.profile_photo_privacy) setPhotoPrivacy(data.profile_photo_privacy as PrivacyOption);
            if (data.delete_account_away_for) setDeletePeriod(data.delete_account_away_for as DeleteOption);
            if (typeof data.active_sessions_count === 'number') {
              setSessionCount(data.active_sessions_count);
            }
          }
        }
      } catch (err) {
        console.warn('Failed to load privacy & sessions from backend:', err);
      }
    };
    fetchPrivacyAndSessions();
  }, []);

  const [activeSetting, setActiveSetting] = useState<'phone' | 'lastSeen' | 'photo' | 'deleteAccount' | null>(null);
  const privacyOptions: PrivacyOption[] = ['Everybody', 'My Contacts', 'Nobody'];
  const deleteOptions: DeleteOption[] = ['1 month', '6 months', '1 year'];

  const [showPinModal, setShowPinModal] = useState(false);
  const [pinStep, setPinStep] = useState<'create' | 'confirm' | 'verify'>('create');
  const [firstPin, setFirstPin] = useState('');
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');

  const handleToggleBiometrics = async (val: boolean) => {
    if (val) {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      if (hasHardware && isEnrolled) {
        const result = await LocalAuthentication.authenticateAsync({
          promptMessage: 'Authenticate to enable biometric lock',
        });
        if (result.success) {
          await setBiometrics(true);
        }
      } else {
        Alert.alert('Biometrics Unavailable', 'Biometrics are not available or set up on this device.');
      }
    } else {
      await setBiometrics(false);
    }
  };

  const handlePinSubmit = async () => {
    if (pin.length !== 6) return;
    if (pinStep === 'create') {
      setFirstPin(pin);
      setPin('');
      setPinStep('confirm');
    } else if (pinStep === 'confirm') {
      if (pin === firstPin) {
        await setPasscodeLock(pin, isBiometricsEnabled);
        setShowPinModal(false);
        setPin('');
        setFirstPin('');
        setPinError('');
        setPinStep('create');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setPinError('Passcodes do not match. Try again.');
        setPin('');
      }
    } else if (pinStep === 'verify') {
      if (verifyPasscode(pin)) {
        await disablePasscodeLock();
        setShowPinModal(false);
        setPin('');
        setPinError('');
        setPinStep('create');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setPinError('Incorrect passcode. Try again.');
        setPin('');
      }
    }
  };

  const getOptions = () => activeSetting === 'deleteAccount' ? deleteOptions : privacyOptions;

  const handleSelect = async (option: string) => {
    Haptics.selectionAsync();
    if (activeSetting === 'phone') {
      setPhonePrivacy(option as PrivacyOption);
      await updatePrivacySettings({ phonePrivacy: option as PrivacyOption });
    } else if (activeSetting === 'lastSeen') {
      setLastSeenPrivacy(option as PrivacyOption);
      await updatePrivacySettings({ lastSeenPrivacy: option as PrivacyOption });
    } else if (activeSetting === 'photo') {
      setPhotoPrivacy(option as PrivacyOption);
      await updatePrivacySettings({ profilePhotoPrivacy: option as PrivacyOption });
    } else if (activeSetting === 'deleteAccount') {
      setDeletePeriod(option as DeleteOption);
      await updatePrivacySettings({ deleteAccountAwayFor: option as DeleteOption });
    }
    setActiveSetting(null);
  };

  const getActiveValue = () => {
    if (activeSetting === 'phone') return phonePrivacy;
    if (activeSetting === 'lastSeen') return lastSeenPrivacy;
    if (activeSetting === 'photo') return photoPrivacy;
    if (activeSetting === 'deleteAccount') return deletePeriod;
    return null;
  };
  
  const getModalTitle = () => {
    if (activeSetting === 'phone') return 'Phone Number';
    if (activeSetting === 'lastSeen') return 'Last Seen & Online';
    if (activeSetting === 'photo') return 'Profile';
    if (activeSetting === 'deleteAccount') return 'Delete Account If Away For';
    return '';
  };

  const getModalDescription = () => {
    if (activeSetting === 'phone') return 'Users who have your number saved in their contacts will also see it on MiniChat.';
    if (activeSetting === 'lastSeen') return "If you don't share your Last Seen, you won't be able to see other people's Last Seen.";
    if (activeSetting === 'photo') return 'You can restrict who can see your profile details.';
    if (activeSetting === 'deleteAccount') return 'If you do not come online at least once within this period, your account will be deleted along with all messages and contacts.';
    return '';
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: 'Privacy and Security' }} />
      
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}>
        
        {/* Privacy Section */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>PRIVACY</Text>
          <View style={styles.listContainer}>
            <Row label="Phone Number" value={phonePrivacy} colors={colors} onPress={() => setActiveSetting('phone')} isOpen={activeSetting === 'phone'} />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <Row label="Last Seen & Online" value={lastSeenPrivacy} colors={colors} onPress={() => setActiveSetting('lastSeen')} isOpen={activeSetting === 'lastSeen'} />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <Row label="Profile" value={photoPrivacy} colors={colors} onPress={() => setActiveSetting('photo')} isOpen={activeSetting === 'photo'} />
          </View>
          <Text style={[styles.helperText, { color: colors.mutedForeground }]}>
            Change who can see your personal info and reach out to you.
          </Text>
        </View>

        {/* Security Section */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>SECURITY</Text>
          <View style={styles.listContainer}>
            <Row label="Passcode Lock" value={isPasscodeSet ? 'On' : 'Off'} colors={colors} icon="lock-closed-outline" hideChevron onPress={() => {
              if (!isPasscodeSet) {
                setPinStep('create');
                setFirstPin('');
                setPin('');
                setPinError('');
                setShowPinModal(true);
              } else {
                setPinStep('verify');
                setPin('');
                setPinError('');
                setShowPinModal(true);
              }
            }} />
            {isPasscodeSet && (
              <>
                <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
                <RowToggle label="Unlock with Biometrics" value={isBiometricsEnabled} onValueChange={handleToggleBiometrics} colors={colors} icon="finger-print-outline" />
              </>
            )}
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <Row label="Set / Change Password" colors={colors} icon="key-outline" onPress={() => router.push('/settings/change-password' as any)} />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <Row label="Two-Step Verification" value={twoStepEnabled ? 'On' : 'Off'} colors={colors} icon="shield-checkmark-outline" hideChevron onPress={() => router.push('/settings/two-factor' as any)} />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <Row
              label="Active Sessions"
              value={`${sessionCount} ${sessionCount === 1 ? 'Device' : 'Devices'}`}
              colors={colors}
              icon="desktop-outline"
              onPress={() => router.push('/settings/active-sessions' as any)}
            />
          </View>
          <Text style={[styles.helperText, { color: colors.mutedForeground }]}>
            Manage your account's security features and view active sessions.
          </Text>
        </View>

        {/* Advanced Section */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>ADVANCED</Text>
          <View style={styles.listContainer}>
            <Row
              label="Data & Storage Settings"
              colors={colors}
              icon="server-outline"
              onPress={() => router.push('/settings/data-settings' as any)}
            />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <Row
              label="Delete My Account"
              value={`If away for ${deletePeriod}`}
              colors={colors}
              icon="trash-outline"
              isDestructive
              onPress={() => setActiveSetting('deleteAccount')}
              isOpen={activeSetting === 'deleteAccount'}
            />
          </View>
          <Text style={[styles.helperText, { color: colors.mutedForeground }]}>
            Manage storage footprint, auto-download rules, export data, or delete your account.
          </Text>
        </View>
      </ScrollView>

      {/* Selection Modal */}
      <Modal visible={activeSetting !== null} animationType="slide" transparent={true} onRequestClose={() => setActiveSetting(null)}>
        <Pressable style={styles.modalOverlay} onPress={() => setActiveSetting(null)}>
          <Pressable style={[styles.modalContent, { backgroundColor: colors.background, paddingHorizontal: 0, paddingTop: 0 }]} onPress={(e) => e.stopPropagation()}>
            <ModalSheetHeader
              eyebrow="PRIVACY"
              title={getModalTitle()}
              onClose={() => setActiveSetting(null)}
            />
            <View style={[styles.modalBody, { paddingHorizontal: 20 }]}>
              <View style={styles.optionsContainer}>
                {getOptions().map((opt, index) => (
                  <React.Fragment key={opt}>
                    <Pressable style={styles.optionRow} onPress={() => handleSelect(opt)}>
                      <Text style={[styles.optionText, { color: colors.foreground }]}>{opt}</Text>
                      {getActiveValue() === opt && (
                        <Ionicons name="checkmark" size={20} color={colors.primary} />
                      )}
                    </Pressable>
                    {index < getOptions().length - 1 && (
                      <View style={[styles.listDivider, { backgroundColor: colors.border, marginLeft: 16 }]} />
                    )}
                  </React.Fragment>
                ))}
              </View>
              <Text style={[styles.modalDescription, { color: colors.mutedForeground }]}>{getModalDescription()}</Text>
              
              {activeSetting === 'deleteAccount' && (
                <Pressable
                  style={{
                    marginTop: 16,
                    paddingVertical: 14,
                    paddingHorizontal: 16,
                    borderRadius: 14,
                    backgroundColor: 'rgba(239, 68, 68, 0.12)',
                    alignItems: 'center',
                    flexDirection: 'row',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                  onPress={() => {
                    setActiveSetting(null);
                    router.push('/settings/data-settings' as any);
                  }}
                >
                  <Ionicons name="warning-outline" size={18} color="#EF4444" />
                  <Text style={{ fontFamily: 'Inter_600SemiBold', fontSize: 14, color: '#EF4444' }}>
                    Manage Data & Delete Immediately
                  </Text>
                </Pressable>
              )}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Pin Modal */}
      <Modal visible={showPinModal} animationType="slide" transparent={true} onRequestClose={() => setShowPinModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.background, paddingHorizontal: 24, paddingTop: 0, paddingBottom: 32 }]}>
            <ModalSheetHandle />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
              <Text style={{ fontFamily: 'Inter_700Bold', fontSize: 20, color: colors.foreground }}>
                {pinStep === 'create' ? 'Set Passcode' : pinStep === 'confirm' ? 'Confirm Passcode' : 'Turn Off Passcode'}
              </Text>
              <ModalCloseButton onPress={() => { setShowPinModal(false); setPin(''); setPinError(''); }} />
            </View>
            <Text style={{ fontFamily: 'Inter_500Medium', fontSize: 15, color: pinError ? '#EF4444' : colors.mutedForeground, marginBottom: 16 }}>
              {pinError || (pinStep === 'create' ? 'Enter a 6-digit passcode' : pinStep === 'confirm' ? 'Re-enter your 6-digit passcode' : 'Enter your 6-digit passcode to disable')}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <TextInput 
                style={{
                  flex: 1,
                  marginRight: 12,
                  fontFamily: 'Inter_700Bold',
                  fontSize: 24,
                  letterSpacing: 12,
                  color: pinError ? '#EF4444' : colors.foreground,
                  backgroundColor: colors.card,
                  borderColor: pinError ? '#EF4444' : colors.border,
                  
                  borderRadius: 16,
                  height: 52,
                  textAlign: 'center'
                }}
                keyboardType="number-pad"
                maxLength={6}
                secureTextEntry
                autoFocus
                value={pin}
                onChangeText={(val) => {
                  setPin(val);
                  if (pinError) setPinError('');
                }}
                onSubmitEditing={handlePinSubmit}
              />
              <Pressable
                style={{
                  backgroundColor: pin.length === 6 ? colors.primary : colors.border,
                  width: 52,
                  height: 52,
                  borderRadius: 16,
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
                disabled={pin.length !== 6}
                onPress={handlePinSubmit}
              >
                <Ionicons name={pinStep === 'create' ? "chevron-forward" : "checkmark"} size={24} color={pin.length === 6 ? '#fff' : colors.mutedForeground} />
              </Pressable>
            </View>
            <Text style={{ fontFamily: 'Inter_400Regular', fontSize: 13, color: colors.mutedForeground, marginTop: 16, lineHeight: 18 }}>
              This passcode will be required to unlock MiniChat every time you open the app. Please make sure to remember it, as you will need it to access your messages, contacts, and settings.
            </Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Row({ label, value, colors, icon, isDestructive, onPress, isOpen, hideChevron }: { label: string, value?: string, colors: any, icon?: any, isDestructive?: boolean, onPress?: () => void, isOpen?: boolean, hideChevron?: boolean }) {
  const rotateAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(rotateAnim, {
      toValue: isOpen ? 1 : 0,
      useNativeDriver: true,
      friction: 8,
      tension: 100
    }).start();
  }, [isOpen]);

  const rotate = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '90deg']
  });

  return (
    <Pressable
      style={[styles.listRow, colors.compactUi && { paddingVertical: 8, paddingHorizontal: 14 }]}
      onPress={onPress || (() => Haptics.selectionAsync())}
    >
      <View style={styles.rowLeft}>
        {icon && <Ionicons name={icon} size={20} color={isDestructive ? '#EF4444' : colors.mutedForeground} style={{ marginRight: 12, width: 22, textAlign: 'center' }} />}
        <Text style={[styles.rowLabel, { color: isDestructive ? '#EF4444' : colors.foreground }]}>{label}</Text>
      </View>
      <View style={styles.rowRight}>
        {value && <Text style={[styles.rowDesc, { color: colors.mutedForeground }]}>{value}</Text>}
        {!hideChevron && (
          <Animated.View style={{ marginLeft: 6, transform: [{ rotate }] }}>
            <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} style={{ opacity: 0.5 }} />
          </Animated.View>
        )}
      </View>
    </Pressable>
  );
}

function RowToggle({ label, desc, value, onValueChange, colors, icon }: { label: string, desc?: string, value: boolean, onValueChange: (val: boolean) => void, colors: any, icon?: any }) {
  return (
    <View style={[styles.listRow, colors.compactUi && { paddingVertical: 8, paddingHorizontal: 14 }]}>
      <View style={[styles.rowLeft, { flex: 1, paddingRight: 16 }]}>
        {icon && <Ionicons name={icon} size={20} color={colors.mutedForeground} style={{ marginRight: 12, width: 22, textAlign: 'center' }} />}
        <View>
          <Text style={[styles.rowLabel, { color: colors.foreground }]}>{label}</Text>
          {desc && <Text style={[styles.rowDesc, { color: colors.mutedForeground, marginTop: 4, fontSize: 13 }]}>{desc}</Text>}
        </View>
      </View>
      <AppSwitch
        value={value}
        onValueChange={onValueChange}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingTop: 24 },
  sectionWrap: { marginBottom: 36 },
  sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: 11, letterSpacing: 1.2, paddingHorizontal: 12, marginBottom: 12 },
  listContainer: {},
  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 12 },
  listDivider: { height: StyleSheet.hairlineWidth, marginLeft: 12 },
  rowLeft: { flexDirection: 'row', alignItems: 'center' },
  rowLabel: { fontFamily: 'Inter_500Medium', fontSize: 15 },
  rowRight: { flexDirection: 'row', alignItems: 'center' },
  rowDesc: { fontFamily: 'Inter_400Regular', fontSize: 14 },
  helperText: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 18, marginTop: 8, paddingHorizontal: 12 },
  
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalContent: { width: '100%', borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingBottom: 40, borderWidth: 1, borderBottomWidth: 0 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingTop: 24, paddingBottom: 16 },
  modalTitle: { fontFamily: 'Inter_700Bold', fontSize: 20 },
  closeButton: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  modalBody: { paddingHorizontal: 24, paddingBottom: 24 },
  optionsContainer: {},
  optionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 16 },
  optionText: { fontFamily: 'Inter_500Medium', fontSize: 15 },
  modalDescription: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 18, marginTop: 16 },
});
