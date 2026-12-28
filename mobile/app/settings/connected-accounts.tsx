import React, { useCallback, useEffect, useState } from 'react';
import { Text, TextInput } from '@/context/theme-context';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/auth-context';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import { ModalSheetHeader } from '@/components/common/ModalSheetHeader';

type ProviderId = 'google' | 'apple' | 'linkedin' | 'github';

interface ConnectedAccountState {
  provider: ProviderId;
  connected: boolean;
  account_label: string | null;
}

const PROVIDER_META: Record<
  ProviderId,
  { name: string; icon: keyof typeof Ionicons.glyphMap; placeholder: string }
> = {
  google: { name: 'Google', icon: 'logo-google', placeholder: 'yourname@gmail.com' },
  apple: { name: 'Apple', icon: 'logo-apple', placeholder: 'yourname@icloud.com' },
  linkedin: { name: 'LinkedIn', icon: 'logo-linkedin', placeholder: 'linkedin.com/in/yourhandle' },
  github: { name: 'GitHub', icon: 'logo-github', placeholder: '@yourgithub' },
};

const DEFAULT_ACCOUNTS: ConnectedAccountState[] = [
  { provider: 'google', connected: false, account_label: null },
  { provider: 'apple', connected: false, account_label: null },
  { provider: 'linkedin', connected: false, account_label: null },
  { provider: 'github', connected: false, account_label: null },
];

export default function ConnectedAccountsScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [accounts, setAccounts] = useState<ConnectedAccountState[]>(DEFAULT_ACCOUNTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [connectTarget, setConnectTarget] = useState<ProviderId | null>(null);
  const [accountInput, setAccountInput] = useState('');

  const fetchAccounts = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      if (!token) return;
      const res = await fetch(`${getApiBaseUrl()}/auth/connected-accounts`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.accounts)) {
          setAccounts(data.accounts);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch connected accounts:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAccounts();
  }, [fetchAccounts]);

  const openConnectModal = (provider: ProviderId) => {
    Haptics.selectionAsync();
    setConnectTarget(provider);
    if (provider === 'google' && user?.email) {
      setAccountInput(user.email);
    } else {
      setAccountInput('');
    }
  };

  const handleConfirmConnect = async () => {
    if (!connectTarget) return;
    const label = accountInput.trim();
    if (!label) {
      Alert.alert('Account Required', `Please enter your ${PROVIDER_META[connectTarget].name} email or handle.`);
      return;
    }
    setSaving(true);
    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      const res = await fetch(`${getApiBaseUrl()}/auth/connected-accounts/${connectTarget}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ account_label: label }),
      });
      if (!res.ok) throw new Error('Could not connect account.');
      setAccounts((prev) =>
        prev.map((a) => (a.provider === connectTarget ? { ...a, connected: true, account_label: label } : a)),
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setConnectTarget(null);
      setAccountInput('');
    } catch {
      Alert.alert('Connection Failed', 'Could not link this account right now. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = (provider: ProviderId) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    Alert.alert(
      `Disconnect ${PROVIDER_META[provider].name}`,
      `Remove your linked ${PROVIDER_META[provider].name} account from MiniChat?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Disconnect',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await AsyncStorage.getItem('@minichat_access_token');
              const res = await fetch(`${getApiBaseUrl()}/auth/connected-accounts/${provider}`, {
                method: 'DELETE',
                headers: token ? { Authorization: `Bearer ${token}` } : {},
              });
              if (!res.ok) throw new Error('Disconnect failed');
              setAccounts((prev) =>
                prev.map((a) => (a.provider === provider ? { ...a, connected: false, account_label: null } : a)),
              );
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            } catch {
              Alert.alert('Error', 'Could not disconnect this account. Please try again.');
            }
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: 'Connected Accounts',
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.foreground,
          headerShadowVisible: false,
          headerLeft: () => (
            <Pressable onPress={() => router.back()} style={{ marginLeft: Platform.OS === 'ios' ? -8 : 0, padding: 8 }}>
              <Ionicons name="chevron-back" size={24} color={colors.foreground} />
            </Pressable>
          ),
        }}
      />

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 20 }]}>
        <Text style={[styles.description, { color: colors.mutedForeground }]}>
          Manage the social and third-party accounts connected to your profile.
        </Text>

        {loading ? (
          <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 24 }} />
        ) : (
          <View style={styles.listContainer}>
            {accounts.map((acc, index) => {
              const meta = PROVIDER_META[acc.provider];
              if (!meta) return null;
              return (
                <React.Fragment key={acc.provider}>
                  <View style={[styles.listRow, colors.compactUi && { paddingVertical: 8, paddingHorizontal: 14 }]}>
                    <View style={styles.rowLeft}>
                      <Ionicons name={meta.icon} size={20} color={colors.mutedForeground} style={{ marginRight: 12, width: 22, textAlign: 'center' }} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowLabel, { color: colors.foreground }]}>{meta.name}</Text>
                        <Text style={[styles.rowDesc, { color: colors.mutedForeground }]} numberOfLines={1}>
                          {acc.connected && acc.account_label ? acc.account_label : 'Not connected'}
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      style={styles.disconnectBtn}
                      onPress={() => (acc.connected ? handleDisconnect(acc.provider) : openConnectModal(acc.provider))}
                    >
                      <Text style={[styles.disconnectText, { color: acc.connected ? '#EF4444' : colors.primary }]}>
                        {acc.connected ? 'Disconnect' : 'Connect'}
                      </Text>
                    </Pressable>
                  </View>
                  {index < accounts.length - 1 && (
                    <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
                  )}
                </React.Fragment>
              );
            })}
          </View>
        )}
      </ScrollView>

      <Modal visible={connectTarget !== null} transparent animationType="slide" onRequestClose={() => setConnectTarget(null)}>
        <Pressable style={styles.modalOverlay} onPress={() => setConnectTarget(null)}>
          <Pressable
            style={[
              styles.modalCard,
              { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 20) + 12 },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <ModalSheetHeader
              eyebrow="CONNECTED ACCOUNTS"
              title={`Connect ${connectTarget ? PROVIDER_META[connectTarget].name : ''}`}
              subtitle="Enter the email or handle associated with your account."
              onClose={() => setConnectTarget(null)}
            />
            <View style={{ paddingHorizontal: 20 }}>
              <TextInput
                value={accountInput}
                onChangeText={setAccountInput}
                placeholder={connectTarget ? PROVIDER_META[connectTarget].placeholder : ''}
                placeholderTextColor={colors.mutedForeground}
                autoCapitalize="none"
                autoCorrect={false}
                style={[
                  styles.modalInput,
                  { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground },
                ]}
              />
              <View style={styles.modalActions}>
                <Pressable
                  style={[styles.modalBtn, { backgroundColor: colors.muted }]}
                  onPress={() => setConnectTarget(null)}
                  disabled={saving}
                >
                  <Text style={[styles.modalBtnText, { color: colors.foreground }]}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                  onPress={() => void handleConfirmConnect()}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Text style={[styles.modalBtnText, { color: '#FFF' }]}>Connect</Text>
                  )}
                </Pressable>
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingTop: 24 },
  description: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20, marginBottom: 24 },
  listContainer: {},
  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 16, paddingHorizontal: 16 },
  listDivider: { height: StyleSheet.hairlineWidth, marginLeft: 16 + 34 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  rowLabel: { fontFamily: 'Inter_500Medium', fontSize: 15, marginBottom: 2 },
  rowDesc: { fontFamily: 'Inter_400Regular', fontSize: 13 },
  disconnectBtn: { paddingVertical: 6, paddingHorizontal: 12 },
  disconnectText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    width: '100%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  modalTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 16, marginBottom: 4 },
  modalSub: { fontFamily: 'Inter_400Regular', fontSize: 13, marginBottom: 14 },
  modalInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 16,
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  modalBtn: { paddingVertical: 9, paddingHorizontal: 16, borderRadius: 10, minWidth: 82, alignItems: 'center' },
  modalBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
});
