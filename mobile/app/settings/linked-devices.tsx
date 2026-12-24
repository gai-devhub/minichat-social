import React, { useCallback, useState } from 'react';
import { Text } from '@/context/theme-context';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QrSvg } from '@/components/QrSvg';
import { shareProfileCard } from '@/utils/shareProfile';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';

type LinkedDevice = {
  id: string;
  device_name: string;
  linked_at?: string | null;
};

const getApiBaseUrl = () => {
  if (Platform.OS === 'android') return 'http://10.0.2.2:8000/api';
  return 'http://127.0.0.1:8000/api';
};

export default function LinkedDevicesScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, refreshUser } = useAuth();

  const [sessions, setSessions] = useState<LinkedDevice[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showMyQr, setShowMyQr] = useState(false);
  const [regeneratingQr, setRegeneratingQr] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      const res = await fetch(`${getApiBaseUrl()}/auth/qr/devices`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setSessions(
            data.map((item: any) => ({
              id: String(item.id),
              device_name: item.device_name || 'Linked Device',
              linked_at: item.linked_at ?? null,
            })),
          );
        }
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoadingSessions(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadSessions();
    }, [loadSessions]),
  );

  const handleRevoke = (session: LinkedDevice) => {
    Alert.alert('Unlink Device', `Unlink ${session.device_name}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Unlink',
        style: 'destructive',
        onPress: async () => {
          try {
            const token = await AsyncStorage.getItem('@minichat_access_token');
            await fetch(`${getApiBaseUrl()}/auth/qr/devices/${session.id}`, {
              method: 'DELETE',
              headers: token ? { Authorization: `Bearer ${token}` } : {},
            });
            setSessions((prev) => prev.filter((item) => item.id !== session.id));
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          } catch {
            Alert.alert('Error', 'Could not unlink device.');
          }
        },
      },
    ]);
  };

  const handleRegenerateQr = async () => {
    setRegeneratingQr(true);
    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      const res = await fetch(`${getApiBaseUrl()}/auth/qr/regenerate`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        await refreshUser();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch {
      Alert.alert('Error', 'Could not regenerate QR code.');
    } finally {
      setRegeneratingQr(false);
    }
  };

  const userQrCode = user?.qrCode;
  const myQrValue = userQrCode
    ? userQrCode
    : user?.username
      ? `minichat:user:${user.username}`
      : '';

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: 'Linked Devices',
          headerRight: () => (
            <View style={styles.headerActions}>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push('/settings/scan-qr' as any);
                }}
                hitSlop={8}
                accessibilityLabel="Link New Device"
                style={({ pressed }) => [styles.headerQrBtn, { opacity: pressed ? 0.7 : 1 }]}
              >
                <Ionicons name="scan-outline" size={22} color={colors.primary} />
              </Pressable>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setShowMyQr((prev) => {
                    const next = !prev;
                    if (next) void refreshUser();
                    return next;
                  });
                }}
                hitSlop={8}
                accessibilityLabel="My QR Code"
                style={({ pressed }) => [styles.headerQrBtn, { opacity: pressed ? 0.7 : 1 }]}
              >
                <Ionicons name="qr-code-outline" size={22} color={colors.primary} />
              </Pressable>
            </View>
          ),
        }}
      />

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 32 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadSessions();
            }}
            tintColor={colors.primary}
          />
        }
      >
        <Text style={[styles.intro, { color: colors.mutedForeground }]}>
          Link MiniChat Web or Desktop by scanning the QR code on that device.
        </Text>

        {showMyQr && myQrValue ? (
          <View style={styles.inlineQrSection}>
            <Text style={[styles.sectionTitle, styles.inlineQrTitle, { color: colors.primary }]}>MY QR CODE</Text>
            <Text style={[styles.inlineQrHint, { color: colors.mutedForeground }]}>
              Share this personal QR code so teammates can connect with you.
            </Text>
            <QrSvg value={myQrValue} size={200} color={colors.foreground} />
            <Text style={[styles.qrHandle, { color: colors.foreground }]}>@{user?.username}</Text>
            {userQrCode && (
              <Text style={[styles.qrCodeText, { color: colors.mutedForeground }]}>{userQrCode}</Text>
            )}
            <View style={styles.qrActionsRow}>
              <Pressable
                onPress={() => {
                  void shareProfileCard({
                    username: user?.username,
                    fullName: user?.fullName,
                    role: user?.role,
                    department: user?.department,
                    organization: user?.organization,
                    aboutMe: user?.aboutMe,
                  });
                }}
                style={[styles.regenBtn, { borderColor: colors.border }]}
              >
                <Ionicons name="share-outline" size={16} color={colors.primary} />
                <Text style={[styles.regenText, { color: colors.primary }]}>Share Profile</Text>
              </Pressable>
              <Pressable
                disabled={regeneratingQr}
                onPress={() => void handleRegenerateQr()}
                style={[styles.regenBtn, { borderColor: colors.border, opacity: regeneratingQr ? 0.6 : 1 }]}
              >
                <Ionicons name="refresh-outline" size={16} color={colors.primary} />
                <Text style={[styles.regenText, { color: colors.primary }]}>
                  {regeneratingQr ? 'Regenerating…' : 'Regenerate QR'}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* Linked Devices */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>LINKED DEVICES</Text>
          {loadingSessions ? (
            <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 16 }} />
          ) : sessions.length > 0 ? (
            sessions.map((session, index) => (
              <React.Fragment key={session.id}>
                <View style={styles.deviceRow}>
                  <Ionicons
                    name="laptop-outline"
                    size={21}
                    color={colors.mutedForeground}
                    style={{ marginRight: 12 }}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.deviceName, { color: colors.foreground }]}>{session.device_name}</Text>
                    <Text style={[styles.deviceMeta, { color: colors.mutedForeground }]}>
                      {session.linked_at
                        ? `Linked ${new Date(session.linked_at).toLocaleDateString()}`
                        : 'Linked via QR'}
                    </Text>
                  </View>
                  <Pressable onPress={() => handleRevoke(session)} style={[styles.signOutBtn, { borderColor: colors.border }]}>
                    <Text style={styles.signOutText}>Unlink</Text>
                  </Pressable>
                </View>
                {index < sessions.length - 1 && <View style={[styles.divider, { backgroundColor: colors.border }]} />}
              </React.Fragment>
            ))
          ) : (
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>No linked devices yet.</Text>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 20 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerQrBtn: { padding: 2 },
  intro: { fontFamily: 'Inter_400Regular', fontSize: 13.5, lineHeight: 20, marginBottom: 12 },
  sectionWrap: { marginTop: 4 },
  sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: 11, letterSpacing: 1.2, marginBottom: 12 },
  deviceRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  deviceName: { fontFamily: 'Inter_600SemiBold', fontSize: 14.5, marginBottom: 2 },
  deviceMeta: { fontFamily: 'Inter_400Regular', fontSize: 12.5 },
  signOutBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  signOutText: { fontFamily: 'Inter_600SemiBold', fontSize: 12, color: '#EF4444' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 33 },
  emptyText: { fontFamily: 'Inter_400Regular', fontSize: 13.5, paddingVertical: 12 },
  inlineQrSection: { alignItems: 'center', gap: 4, marginBottom: 16 },
  inlineQrTitle: { alignSelf: 'flex-start', marginBottom: 2 },
  inlineQrHint: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19, alignSelf: 'flex-start', marginBottom: 0 },
  qrHandle: { fontFamily: 'Inter_600SemiBold', fontSize: 15, marginTop: 0 },
  qrCodeText: { fontFamily: 'Inter_400Regular', fontSize: 12.5 },
  qrActionsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 10, marginTop: 2 },
  regenBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1 },
  regenText: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
});
