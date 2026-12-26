import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackButton } from '@/components/common/BackButton';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';

interface CountryOption {
  name: string;
  code: string;
  dial: string;
  flag: string;
}

const COUNTRIES: CountryOption[] = [
  { name: 'Ghana', code: 'GH', dial: '+233', flag: '🇬🇭' },
  { name: 'United States', code: 'US', dial: '+1', flag: '🇺🇸' },
  { name: 'United Kingdom', code: 'GB', dial: '+44', flag: '🇬🇧' },
  { name: 'Nigeria', code: 'NG', dial: '+234', flag: '🇳🇬' },
  { name: 'Kenya', code: 'KE', dial: '+254', flag: '🇰🇪' },
  { name: 'South Africa', code: 'ZA', dial: '+27', flag: '🇿🇦' },
  { name: 'Canada', code: 'CA', dial: '+1', flag: '🇨🇦' },
  { name: 'Germany', code: 'DE', dial: '+49', flag: '🇩🇪' },
  { name: 'France', code: 'FR', dial: '+33', flag: '🇫🇷' },
  { name: 'India', code: 'IN', dial: '+91', flag: '🇮🇳' },
  { name: 'United Arab Emirates', code: 'AE', dial: '+971', flag: '🇦🇪' },
  { name: 'Australia', code: 'AU', dial: '+61', flag: '🇦🇺' },
  { name: 'Brazil', code: 'BR', dial: '+55', flag: '🇧🇷' },
  { name: 'Spain', code: 'ES', dial: '+34', flag: '🇪🇸' },
  { name: 'Italy', code: 'IT', dial: '+39', flag: '🇮🇹' },
  { name: 'Netherlands', code: 'NL', dial: '+31', flag: '🇳🇱' },
  { name: 'Egypt', code: 'EG', dial: '+20', flag: '🇪🇬' },
  { name: 'Morocco', code: 'MA', dial: '+212', flag: '🇲🇦' },
  { name: 'Senegal', code: 'SN', dial: '+221', flag: '🇸🇳' },
  { name: 'Ivory Coast', code: 'CI', dial: '+225', flag: '🇨🇮' },
];

export default function PhoneVerifyScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { requestOtp } = useAuth();

  const [channel, setChannel] = useState<'phone' | 'email'>('phone');
  const [selectedCountry, setSelectedCountry] = useState<CountryOption>(COUNTRIES[0]);
  const [countryModalOpen, setCountryModalOpen] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');

  const [phoneDigits, setPhoneDigits] = useState('');
  const [email, setEmail] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.dial.includes(q) ||
        c.code.toLowerCase().includes(q)
    );
  }, [countrySearch]);

  const formattedPhone = useMemo(() => {
    const digitsOnly = phoneDigits.replace(/[^0-9]/g, '').replace(/^0+/, '');
    return `${selectedCountry.dial}${digitsOnly}`;
  }, [selectedCountry.dial, phoneDigits]);

  const sendOtpNow = async (activeChannel: 'phone' | 'email', identifier: string) => {
    setIsSending(true);
    setErrorMessage('');
    const result = await requestOtp(activeChannel, identifier);
    setIsSending(false);

    if (!result.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErrorMessage(result.error || 'Could not send verification code.');
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.push({
      pathname: '/auth/otp-verify' as any,
      params: {
        channel: activeChannel,
        identifier: result.identifier || identifier,
        isExistingUser: result.isExistingUser ? '1' : '0',
        deliveryMode: result.deliveryMode || 'dev',
        devCode: result.devCode || '',
      },
    });
  };

  const handleNext = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setErrorMessage('');

    if (channel === 'phone') {
      const digitsOnly = phoneDigits.replace(/[^0-9]/g, '').replace(/^0+/, '');
      if (digitsOnly.length < 6) {
        setErrorMessage('Please enter a valid phone number.');
        return;
      }
      const displayNumber = `${selectedCountry.dial} ${digitsOnly}`;
      Alert.alert(
        'Is this the correct number?',
        `${displayNumber}\n\nWe will send a 6-digit verification code to this number.`,
        [
          { text: 'Edit', style: 'cancel' },
          {
            text: 'Yes',
            onPress: () => {
              void sendOtpNow('phone', formattedPhone);
            },
          },
        ]
      );
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    Alert.alert(
      'Is this the correct email?',
      `${cleanEmail}\n\nWe will send a 6-digit verification code to this inbox.`,
      [
        { text: 'Edit', style: 'cancel' },
        {
          text: 'Yes',
          onPress: () => {
            void sendOtpNow('email', cleanEmail);
          },
        },
      ]
    );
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
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 16 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.centerContainer}>
          <View style={styles.headerSection}>
            <Text style={[styles.title, { color: colors.foreground }]}>
              {channel === 'phone' ? 'Enter your phone number' : 'Enter your email'}
            </Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              MiniChat will send a 6-digit code to verify your account. Both new and returning users
              use this same step — no password required.
            </Text>
          </View>

          <View style={styles.formContainer}>
            {channel === 'phone' ? (
              <>
                <View style={styles.inputGroup}>
                  <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>COUNTRY</Text>
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setCountryModalOpen(true);
                    }}
                    style={[styles.inputWrap, { borderBottomColor: colors.border }]}
                  >
                    <Text style={styles.countryFlag}>{selectedCountry.flag}</Text>
                    <Text style={[styles.countryName, { color: colors.foreground }]}>
                      {selectedCountry.name}
                    </Text>
                    <Ionicons name="chevron-down" size={16} color={colors.mutedForeground} />
                  </Pressable>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                    PHONE NUMBER
                  </Text>
                  <View style={styles.phoneInputRow}>
                    <Pressable
                      onPress={() => setCountryModalOpen(true)}
                      style={[styles.dialWrap, { borderBottomColor: colors.border }]}
                    >
                      <Text style={[styles.dialText, { color: colors.foreground }]}>
                        {selectedCountry.dial}
                      </Text>
                    </Pressable>
                    <View
                      style={[
                        styles.inputWrap,
                        {
                          flex: 1,
                          borderBottomColor: errorMessage ? colors.destructive : colors.border,
                        },
                      ]}
                    >
                      <TextInput
                        value={phoneDigits}
                        onChangeText={(val) => {
                          setPhoneDigits(val);
                          if (errorMessage) setErrorMessage('');
                        }}
                        placeholder="e.g. 55 123 4567"
                        placeholderTextColor={colors.mutedForeground}
                        keyboardType="phone-pad"
                        autoFocus
                        style={[styles.textInput, { color: colors.foreground }]}
                      />
                    </View>
                  </View>
                  {errorMessage ? (
                    <Text style={[styles.inlineError, { color: colors.destructive }]}>
                      {errorMessage}
                    </Text>
                  ) : null}
                </View>
              </>
            ) : (
              <>
                <View style={styles.inputGroup}>
                  <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                    EMAIL ADDRESS
                  </Text>
                  <View
                    style={[
                      styles.inputWrap,
                      { borderBottomColor: errorMessage ? colors.destructive : colors.border },
                    ]}
                  >
                    <Ionicons name="mail-outline" size={18} color={colors.mutedForeground} />
                    <TextInput
                      value={email}
                      onChangeText={(val) => {
                        setEmail(val);
                        if (errorMessage) setErrorMessage('');
                      }}
                      placeholder="e.g. alex@gmail.com"
                      placeholderTextColor={colors.mutedForeground}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoFocus
                      style={[styles.textInput, { color: colors.foreground }]}
                    />
                  </View>
                  {errorMessage ? (
                    <Text style={[styles.inlineError, { color: colors.destructive }]}>
                      {errorMessage}
                    </Text>
                  ) : null}
                </View>

                <Text style={[styles.carrierHint, { color: colors.mutedForeground }]}>
                  We&apos;ll send a 6-digit verification code to this email address.
                </Text>
              </>
            )}
          </View>
        </View>

        <View style={styles.bottomWrap}>
          <Pressable
            onPress={handleNext}
            disabled={isSending}
            style={({ pressed }) => [
              styles.primaryBtn,
              { opacity: isSending ? 0.7 : pressed ? 0.86 : 1 },
            ]}
          >
            <LinearGradient
              colors={[colors.primary, '#f05a47']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.btnGradient}
            >
              {isSending ? (
                <>
                  <ActivityIndicator color="#FFFFFF" size="small" />
                  <Text style={styles.primaryBtnText}>Sending code...</Text>
                </>
              ) : (
                <>
                  <Text style={styles.primaryBtnText}>Next</Text>
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </>
              )}
            </LinearGradient>
          </Pressable>

          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              setChannel(channel === 'phone' ? 'email' : 'phone');
              setErrorMessage('');
            }}
            style={styles.switchLinkBtn}
          >
            <Text style={[styles.switchLinkText, { color: colors.mutedForeground }]}>
              Or continue with{' '}
              <Text style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}>
                {channel === 'phone' ? 'Email Address' : 'Phone Number'}
              </Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* Country Picker Bottom Drawer (Matches System Sheet, No Scrollbar) */}
      <Modal
        visible={countryModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCountryModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setCountryModalOpen(false)} />
          <View
            style={[
              styles.countrySheet,
              { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 16) + 12 },
            ]}
          >
            <View style={styles.countrySheetHeader}>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>
                Choose Country
              </Text>
              <ModalCloseButton onPress={() => setCountryModalOpen(false)} />
            </View>

            <View style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name="search" size={17} color={colors.mutedForeground} />
              <TextInput
                value={countrySearch}
                onChangeText={setCountrySearch}
                placeholder="Search country or dial code"
                placeholderTextColor={colors.mutedForeground}
                style={[styles.searchInput, { color: colors.foreground }]}
              />
            </View>

            <FlatList
              data={filteredCountries}
              keyExtractor={(item) => item.code}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: 400, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}
              renderItem={({ item, index }) => (
                <View>
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setSelectedCountry(item);
                      setCountryModalOpen(false);
                      setCountrySearch('');
                    }}
                    style={({ pressed }) => [
                      styles.countryListRow,
                      { backgroundColor: pressed ? colors.card : 'transparent' },
                    ]}
                  >
                    <Text style={styles.countryFlag}>{item.flag}</Text>
                    <Text style={[styles.countryListName, { color: colors.foreground }]}>
                      {item.name}
                    </Text>
                    <Text style={[styles.countryListDial, { color: colors.mutedForeground }]}>
                      {item.dial}
                    </Text>
                  </Pressable>
                  {index < filteredCountries.length - 1 && (
                    <View style={[styles.countryDivider, { backgroundColor: colors.border }]} />
                  )}
                </View>
              )}
            />
          </View>
        </View>
      </Modal>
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
    paddingTop: 28,
  },
  centerContainer: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  headerSection: {
    alignItems: 'center',
    marginBottom: 24,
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
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
    maxWidth: 320,
  },
  carrierHint: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: -6,
  },
  inlineError: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12.5,
    marginTop: 4,
  },
  formContainer: {
    gap: 18,
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 1.1,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 46,
    borderBottomWidth: 1.5,
    paddingHorizontal: 2,
    gap: 10,
  },
  countryFlag: {
    fontSize: 18,
  },
  countryName: {
    flex: 1,
    fontFamily: 'Inter_500Medium',
    fontSize: 15,
  },
  phoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dialWrap: {
    height: 46,
    minWidth: 64,
    borderBottomWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  dialText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
  },
  textInput: {
    flex: 1,
    height: '100%',
    fontFamily: 'Inter_500Medium',
    fontSize: 15,
  },
  bottomWrap: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    gap: 10,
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
  switchLinkBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  switchLinkText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13.5,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  countrySheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 18,
  },
  countrySheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  modalTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
  },
  countryListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
    gap: 12,
  },
  countryDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 20,
  },
  countryListName: {
    flex: 1,
    fontFamily: 'Inter_500Medium',
    fontSize: 15,
  },
  countryListDial: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },
});
