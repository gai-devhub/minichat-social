import React, { useCallback, useEffect, useState } from 'react';
import { Text } from '@/context/theme-context';
import { ActivityIndicator, Alert, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Device from 'expo-device';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import { getApiBaseUrl } from '@/services/apiBaseUrl';

export type Session = {
  id: string;
  device: string;
  platform: 'ios' | 'android' | 'web' | 'desktop';
  location: string;
  lastActive: string;
  isCurrent: boolean;
};

const getDeviceName = (): string => {
  if (Device.modelName) return Device.modelName;
  if (Device.deviceName) return Device.deviceName;
  if (Platform.OS === 'ios') return 'iOS Device';
  if (Platform.OS === 'android') return 'Android Device';
  if (Platform.OS === 'web') return 'Web Client';
  return 'Desktop Device';
};

const getDevicePlatform = (): 'ios' | 'android' | 'web' | 'desktop' => {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  if (Platform.OS === 'web') return 'web';
  return 'desktop';
};

function platformIcon(platform: Session['platform']) {
  switch (platform) {
    case 'ios':
      return 'phone-portrait-outline';
    case 'android':
      return 'logo-android';
    case 'web':
      return 'globe-outline';
    case 'desktop':
      return 'laptop-outline';
    default:
      return 'phone-portrait-outline';
  }
}

export default function ActiveSessionsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [sessions, setSessions] = useState<Session[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const fetchSessionsFromDb = useCallback(async (syncCurrent = true) => {
    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const baseUrl = getApiBaseUrl();
      let response: Response;

      if (syncCurrent) {
        // Sync current device info to PostgreSQL database first
        response = await fetch(`${baseUrl}/auth/sessions/sync`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            device_name: getDeviceName(),
            device_type: getDevicePlatform(),
            location: user?.location || 'Current Device',
          }),
        });
      } else {
        response = await fetch(`${baseUrl}/auth/sessions`, {
          method: 'GET',
          headers,
        });
      }

      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) {
          const mapped: Session[] = data.map((item: any) => ({
            id: String(item.id),
            device: item.device_name || 'Unknown Device',
            platform: (item.device_type as any) || 'ios',
            location: item.location || 'Unknown Location',
            lastActive: item.last_active || (item.is_current ? 'Active now' : 'Recently'),
            isCurrent: Boolean(item.is_current),
          }));
          setSessions(mapped);
          return;
        }
      }
    } catch (error) {
      console.warn('Failed to load active sessions from database:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [user?.location]);

  useEffect(() => {
    fetchSessionsFromDb(true);
  }, []);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await fetchSessionsFromDb(false);
  };

  const handleTerminate = (session: Session) => {
    Haptics.selectionAsync();
    Alert.alert(
      'End Session',
      `Are you sure you want to sign out from "${session.device}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            const snapshot = sessions;
            setSessions((prev) => prev.filter((s) => s.id !== session.id));

            try {
              const token = await AsyncStorage.getItem('@minichat_access_token');
              const res = await fetch(`${getApiBaseUrl()}/auth/sessions/${session.id}`, {
                method: 'DELETE',
                headers: {
                  Authorization: `Bearer ${token}`,
                },
              });
              if (!res.ok) {
                setSessions(snapshot);
                Alert.alert('Error', 'Could not sign out this session. Please try again.');
                return;
              }
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            } catch (err) {
              setSessions(snapshot);
              Alert.alert('Network Error', 'Could not reach the server to end this session.');
              console.warn('Error deleting session from database:', err);
            }
          },
        },
      ]
    );
  };

  const handleTerminateAll = () => {
    Haptics.selectionAsync();
    Alert.alert(
      'Sign Out All Devices',
      'This will end all sessions except your current device. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out All',
          style: 'destructive',
          onPress: async () => {
            const snapshot = sessions;
            setSessions((prev) => prev.filter((s) => s.isCurrent));

            try {
              const token = await AsyncStorage.getItem('@minichat_access_token');
              const res = await fetch(`${getApiBaseUrl()}/auth/sessions`, {
                method: 'DELETE',
                headers: {
                  Authorization: `Bearer ${token}`,
                },
              });
              if (!res.ok) {
                setSessions(snapshot);
                Alert.alert('Error', 'Could not sign out other devices. Please try again.');
                return;
              }
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            } catch (err) {
              setSessions(snapshot);
              Alert.alert('Network Error', 'Could not reach the server to end other sessions.');
              console.warn('Error terminating all other sessions:', err);
            }
          },
        },
      ]
    );
  };

  const otherSessions = sessions.filter((s) => !s.isCurrent);
  const currentSession = sessions.find((s) => s.isCurrent);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: 'Active Sessions' }} />

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.mutedForeground }]}>
            Loading active sessions...
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
        >
          {/* Header */}
          <View style={styles.hero}>
            <View style={[styles.iconCircle, { backgroundColor: colors.primary + '18' }]}>
              <Ionicons name="desktop-outline" size={44} color={colors.primary} />
            </View>
            <Text style={[styles.title, { color: colors.foreground }]}>Active Sessions</Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              These are all the devices currently logged into your MiniChat account. If you don't recognise a session, sign it out immediately.
            </Text>
          </View>

          {/* Current Device */}
          {currentSession && (
            <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
              <Text style={[styles.sectionTitle, { color: colors.primary }]}>THIS DEVICE</Text>
              <View style={[styles.listContainer, { borderColor: colors.border }]}>
                <View style={styles.sessionRow}>
                  <View style={[styles.deviceIconWrap, { backgroundColor: colors.border + '40' }]}>
                    <Ionicons name={platformIcon(currentSession.platform)} size={22} color={colors.mutedForeground} />
                  </View>
                  <View style={styles.sessionInfo}>
                    <Text style={[styles.deviceName, { color: colors.foreground }]}>{currentSession.device}</Text>
                    <Text style={[styles.sessionMeta, { color: colors.mutedForeground }]}>
                      {currentSession.location} · {currentSession.lastActive}
                    </Text>
                  </View>
                  <View style={[styles.activeBadge, { backgroundColor: '#22C55E20' }]}>
                    <View style={styles.activeDot} />
                    <Text style={styles.activeText}>Current</Text>
                  </View>
                </View>
              </View>
            </View>
          )}

          {/* Other Devices */}
          {otherSessions.length > 0 && (
            <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
              <Text style={[styles.sectionTitle, { color: colors.primary }]}>OTHER DEVICES</Text>
              <View style={[styles.listContainer, { borderColor: colors.border }]}>
                {otherSessions.map((session, i) => (
                  <React.Fragment key={session.id}>
                    <View style={styles.sessionRow}>
                      <View style={[styles.deviceIconWrap, { backgroundColor: colors.card }]}>
                        <Ionicons name={platformIcon(session.platform)} size={22} color={colors.mutedForeground} />
                      </View>
                      <View style={styles.sessionInfo}>
                        <Text style={[styles.deviceName, { color: colors.foreground }]}>{session.device}</Text>
                        <Text style={[styles.sessionMeta, { color: colors.mutedForeground }]}>
                          {session.location} · {session.lastActive}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => handleTerminate(session)}
                        style={({ pressed }) => [styles.terminateBtn, { backgroundColor: pressed ? '#EF444420' : '#EF444412' }]}
                      >
                        <Ionicons name="close" size={16} color="#EF4444" />
                      </Pressable>
                    </View>
                    {i < otherSessions.length - 1 && (
                      <View style={[styles.divider, { backgroundColor: colors.border }]} />
                    )}
                  </React.Fragment>
                ))}
              </View>
              <Text style={[styles.helperText, { color: colors.mutedForeground }]}>
                Tap the × button to sign out a device you don't recognise.
              </Text>
            </View>
          )}

          {otherSessions.length === 0 && (
            <View style={[styles.emptyBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name="checkmark-circle-outline" size={28} color="#22C55E" />
              <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
                No other active sessions. You're only logged in on this device.
              </Text>
            </View>
          )}

          {/* Sign Out All */}
          {otherSessions.length > 0 && (
            <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
              <Pressable
                style={({ pressed }) => [styles.signOutAllBtn, { borderColor: '#EF4444', opacity: pressed ? 0.75 : 1 }]}
                onPress={handleTerminateAll}
              >
                <Ionicons name="log-out-outline" size={18} color="#EF4444" />
                <Text style={styles.signOutAllText}>Sign Out All Other Devices</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  loadingText: { fontFamily: 'Inter_500Medium', fontSize: 14 },
  scrollContent: { paddingTop: 8 },
  hero: { alignItems: 'center', paddingHorizontal: 32, marginTop: 24, marginBottom: 28 },
  iconCircle: { width: 80, height: 80, borderRadius: 40, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 22, marginBottom: 10, textAlign: 'center' },
  subtitle: { fontFamily: 'Inter_400Regular', fontSize: 13.5, lineHeight: 20, textAlign: 'center' },
  sectionWrap: { marginBottom: 28 },
  sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: 11, letterSpacing: 1.2, paddingHorizontal: 16, marginBottom: 10 },
  listContainer: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  sessionRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16, gap: 12 },
  deviceIconWrap: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  sessionInfo: { flex: 1 },
  deviceName: { fontFamily: 'Inter_600SemiBold', fontSize: 15, marginBottom: 3 },
  sessionMeta: { fontFamily: 'Inter_400Regular', fontSize: 13 },
  activeBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  activeDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#22C55E' },
  activeText: { fontFamily: 'Inter_600SemiBold', fontSize: 12, color: '#22C55E' },
  terminateBtn: { width: 32, height: 32, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 72 },
  helperText: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 18, marginTop: 10, paddingHorizontal: 16 },
  emptyBox: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, padding: 16, borderRadius: 14, borderWidth: 1, marginBottom: 28 },
  emptyText: { fontFamily: 'Inter_400Regular', fontSize: 13.5, lineHeight: 19, flex: 1 },
  signOutAllBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginHorizontal: 16, paddingVertical: 14, borderRadius: 14, borderWidth: 1.5 },
  signOutAllText: { fontFamily: 'Inter_600SemiBold', fontSize: 15, color: '#EF4444' },
});
