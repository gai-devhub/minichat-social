import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import React, { useState, useCallback } from 'react';
import {
  Alert, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackButton } from '@/components/BackButton';
import { CurvedCardBackground } from '@/components/CurvedCardBackground';
import { UserAvatar } from '@/components/UserAvatar';
import { useAuth } from '@/context/auth-context';
import { useThemePreference } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';

const getApiBaseUrl = () => {
  if (Platform.OS === 'android') return 'http://10.0.2.2:8000/api';
  return 'http://127.0.0.1:8000/api';
};

export default function HubSettingsPage() {
  const colors = useColors();
  const { theme } = useThemePreference();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 48);
  const { user, signOut } = useAuth();

  // Settings states
  const [menuVisible, setMenuVisible] = useState(false);
  const [statusExpiryText, setStatusExpiryText] = useState('24h Expiry');

  useFocusEffect(
    useCallback(() => {
      // 1. Read cached status settings
      AsyncStorage.getItem('mini_chat_status_settings_v1')
        .then((res) => {
          if (res) {
            try {
              const parsed = JSON.parse(res);
              if (parsed.duration) {
                setStatusExpiryText(`${parsed.duration}h Expiry`);
              }
            } catch {}
          }
        })
        .catch(() => {});

      // 2. Fetch fresh settings from backend API
      (async () => {
        try {
          const token = await AsyncStorage.getItem('@minichat_access_token');
          const headers: Record<string, string> = {};
          if (token) headers['Authorization'] = `Bearer ${token}`;

          const res = await fetch(`${getApiBaseUrl()}/status/settings`, { headers });
          if (res.ok) {
            const data = await res.json();
            if (data.default_duration_hours) {
              setStatusExpiryText(`${data.default_duration_hours}h Expiry`);
              const cached = await AsyncStorage.getItem('mini_chat_status_settings_v1');
              const parsed = cached ? JSON.parse(cached) : {};
              await AsyncStorage.setItem(
                'mini_chat_status_settings_v1',
                JSON.stringify({ ...parsed, duration: data.default_duration_hours })
              );
            }
          }
        } catch {}
      })();
    }, [])
  );

  const getThemeLabel = () => {
    if (theme === 'system') return 'System';
    if (theme === 'dark') return 'Dark';
    if (theme === 'light') return 'Light';
    return 'System';
  };

  const getInitials = (name?: string) => {
    if (!name) return 'U';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const handleRowPress = (title: string) => {
    Haptics.selectionAsync();
    Alert.alert(title, `${title} configuration options will be available soon.`);
  };

  const handleSignOut = async () => {
    setMenuVisible(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    try {
      await signOut();
    } catch (e) {
      console.warn('Sign out error:', e);
    } finally {
      router.replace('/auth/welcome' as any);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: topInset }]}>
      {/* Top Header */}
      <View style={styles.header}>
        <BackButton />
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Settings</Text>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            setMenuVisible(true);
          }}
          style={({ pressed }) => [
            styles.headerBtn,
            { backgroundColor: colors.card, opacity: pressed ? 0.7 : 1 },
          ]}
          hitSlop={10}
        >
          <Ionicons name="ellipsis-vertical" size={20} color={colors.foreground} />
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          colors.compactUi && { paddingTop: 8, gap: 10 },
          { paddingBottom: insets.bottom + 40 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* User Hero Banner Card */}
        <View style={styles.heroPadding}>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              router.push('/account/profile' as any);
            }}
            style={({ pressed }) => [
              styles.heroCard,
              { borderColor: colors.border, backgroundColor: colors.card, opacity: pressed ? 0.92 : 1 },
            ]}
          >
            <LinearGradient
              colors={[colors.card, colors.secondary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroGradient}
            >
              <CurvedCardBackground borderRadius={20} />

              <View style={styles.heroTopRow}>
                <UserAvatar
                  url={user?.avatarUrl}
                  name={user?.fullName}
                  size={52}
                  shape="squircle"
                  showStatusDot={false}
                />

                <View style={styles.heroDetails}>
                  <Text style={[styles.heroName, { color: colors.foreground }]}>
                    {user?.fullName || 'User'}
                  </Text>
                  <Text style={[styles.heroHandle, { color: colors.primary }]}>
                    @{user?.username || 'user'}
                  </Text>
                  <Text style={[styles.heroSubtitle, { color: colors.mutedForeground }]}>
                    {user?.role && user?.department
                      ? `${user.role} · ${user.department}`
                      : 'Manage your account and preferences'}
                  </Text>
                </View>
              </View>
            </LinearGradient>
          </Pressable>
        </View>

        {/* 1. Account Section (List Format - Lines Only) */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>ACCOUNT</Text>
          <View style={[styles.listContainer, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>

            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/settings/linked-devices' as any);
              }}
              style={({ pressed }) => [
                styles.listRow,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <View style={styles.rowLeft}>
                <Ionicons name="qr-code-outline" size={19} color={colors.mutedForeground} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Linked Devices</Text>
              </View>
            </Pressable>
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/settings/change-password' as any);
              }}
              style={({ pressed }) => [
                styles.listRow,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <View style={styles.rowLeft}>
                <Ionicons name="key-outline" size={19} color={colors.mutedForeground} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Change Password</Text>
              </View>
            </Pressable>
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/settings/notifications' as any);
              }}
              style={({ pressed }) => [
                styles.listRow,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <View style={styles.rowLeft}>
                <Ionicons name="mail-outline" size={19} color={colors.mutedForeground} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Notifications</Text>
              </View>
            </Pressable>
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/settings/phone-number' as any);
              }}
              style={({ pressed }) => [
                styles.listRow,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <View style={styles.rowLeft}>
                <Ionicons name="call-outline" size={19} color={colors.mutedForeground} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Phone Number</Text>
              </View>
            </Pressable>
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/settings/chat-backup' as any);
              }}
              style={({ pressed }) => [
                styles.listRow,
                styles.listRowLast,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <View style={styles.rowLeft}>
                <Ionicons name="cloud-upload-outline" size={19} color={colors.mutedForeground} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Chat Backup</Text>
              </View>
              <Text style={[styles.valueText, { color: colors.mutedForeground }]}>iCloud / Drive</Text>
            </Pressable>
          </View>
        </View>

        {/* 2. Preferences Section (Includes Appearance) */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>PREFERENCES</Text>
          <View style={[styles.listContainer, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>

            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/settings/availability' as any);
              }}
              style={({ pressed }) => [
                styles.listRow,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <View style={styles.rowLeft}>
                <Ionicons name="time-outline" size={19} color={colors.mutedForeground} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Availability</Text>
              </View>
            </Pressable>
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/settings/interests' as any);
              }}
              style={({ pressed }) => [
                styles.listRow,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <View style={styles.rowLeft}>
                <Ionicons name="rocket-outline" size={19} color={colors.mutedForeground} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Interests & Topics</Text>
              </View>
            </Pressable>
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/settings/status-settings' as any);
              }}
              style={({ pressed }) => [
                styles.listRow,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <View style={styles.rowLeft}>
                <Ionicons name="radio-outline" size={19} color={colors.mutedForeground} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Status Settings</Text>
              </View>
              <Text style={[styles.valueText, { color: colors.mutedForeground }]}>{statusExpiryText}</Text>
            </Pressable>
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/settings/language' as any);
              }}
              style={({ pressed }) => [
                styles.listRow,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <View style={styles.rowLeft}>
                <Ionicons name="language-outline" size={19} color={colors.mutedForeground} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Language</Text>
              </View>
              <Text style={[styles.valueText, { color: colors.mutedForeground }]}>English (US)</Text>
            </Pressable>
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/settings/appearance' as any);
              }}
              style={({ pressed }) => [
                styles.listRow,
                styles.listRowLast,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <View style={styles.rowLeft}>
                <Ionicons name="moon-outline" size={19} color={colors.mutedForeground} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Appearance</Text>
              </View>
              <Text style={[styles.valueText, { color: colors.mutedForeground }]}>{getThemeLabel()}</Text>
            </Pressable>
          </View>
        </View>

        {/* 3. Privacy & Security Section (List Format - Lines Only) */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>PRIVACY & SECURITY</Text>
          <View style={[styles.listContainer, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/settings/privacy-settings' as any);
              }}
              style={({ pressed }) => [
                styles.listRow,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <View style={styles.rowLeft}>
                <Ionicons name="shield-checkmark-outline" size={19} color={colors.mutedForeground} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Privacy Settings</Text>
              </View>
            </Pressable>
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/settings/connected-accounts' as any);
              }}
              style={({ pressed }) => [
                styles.listRow,
                styles.listRowLast,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <View style={styles.rowLeft}>
                <Ionicons name="share-social-outline" size={19} color={colors.mutedForeground} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Connected Accounts</Text>
              </View>
            </Pressable>
          </View>
        </View>

        {/* 4. Account Actions / Sign Out Section */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.destructive }]}>ACCOUNT ACTIONS</Text>
          <View style={[styles.listContainer, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>
            <Pressable
              onPress={handleSignOut}
              style={({ pressed }) => [
                styles.listRow,
                styles.listRowLast,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <View style={styles.rowLeft}>
                <Ionicons name="log-out-outline" size={19} color={colors.destructive} />
                <Text style={[styles.rowLabel, { color: colors.destructive, fontFamily: 'Inter_600SemiBold' }]}>
                  Sign Out of Account
                </Text>
              </View>
            </Pressable>
          </View>
        </View>

        {/* 5. Pro Footer with App Icon, Version, and Copyright */}
        <View style={styles.footerWrap}>
          <Image
            source={require('@/assets/images/icon.png')}
            style={styles.footerAppIcon}
            resizeMode="contain"
          />

          <Text style={[styles.footerAppName, { color: colors.foreground }]}>
            MiniChat Mobile
          </Text>

          <Text style={[styles.footerVersion, { color: colors.mutedForeground }]}>
            Version 1.2.0 · Build 2026.1
          </Text>

          <Text style={[styles.footerCopyright, { color: colors.mutedForeground }]}>
            © 2026 JI Corp. All rights reserved.
          </Text>
        </View>
      </ScrollView>

      {/* Action Sheet Menu */}
      <Modal visible={menuVisible} animationType="fade" transparent>
        <Pressable style={styles.menuOverlay} onPress={() => setMenuVisible(false)}>
          <Pressable
            style={[
              styles.menuCard,
              { top: topInset + 40, backgroundColor: colors.background, borderColor: colors.border },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <Pressable
              style={styles.menuItem}
              onPress={() => {
                setMenuVisible(false);
                router.push('/account/profile' as any);
              }}
            >
              <Ionicons name="person-outline" size={18} color={colors.foreground} />
              <Text style={[styles.menuItemText, { color: colors.foreground }]}>View Profile</Text>
            </Pressable>
            <Pressable
              style={styles.menuItem}
              onPress={() => {
                setMenuVisible(false);
                Alert.alert('Help & Support', 'Mini-Chat version 1.2.0 is up to date.');
              }}
            >
              <Ionicons name="help-circle-outline" size={18} color={colors.foreground} />
              <Text style={[styles.menuItemText, { color: colors.foreground }]}>Help & Support</Text>
            </Pressable>
            <Pressable
              style={styles.menuItem}
              onPress={handleSignOut}
            >
              <Ionicons name="log-out-outline" size={18} color="#EF4444" />
              <Text style={[styles.menuItemText, { color: '#EF4444' }]}>Sign Out</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    letterSpacing: -0.2,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 6,
  },

  /* Hero Profile Banner */
  heroPadding: {
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  heroCard: {
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
  },
  heroGradient: {
    padding: 16,
    position: 'relative',
    minHeight: 96,
    overflow: 'hidden',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    zIndex: 2,
  },
  avatarCircle: {
    width: 58,
    height: 58,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarImage: {
    width: 58,
    height: 58,
    borderRadius: 16,
  },
  avatarText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 20,
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  heroDetails: {
    flex: 1,
    gap: 2,
    zIndex: 2,
  },
  heroName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 17,
    letterSpacing: -0.2,
  },
  heroHandle: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
  },
  heroSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginTop: 1,
  },

  /* Clean Native List Sections (Lines Only, Inset From Edges) */
  sectionWrap: {
    marginTop: 22,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 1.2,
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  listContainer: {
    // No top/bottom container borders, just inner dividers
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 8,
  },
  listDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 40,
  },
  listRowLast: {
    // Keeping for backwards compatibility if needed, though no longer removes borders
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    flex: 1,
  },
  rowLabel: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
  },
  rowRightValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  valueText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },

  /* Footer */
  footerWrap: {
    alignItems: 'center',
    marginTop: 36,
    paddingHorizontal: 20,
    gap: 6,
  },
  footerAppIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    marginBottom: 6,
  },
  footerAppName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    letterSpacing: -0.2,
  },
  footerVersion: {
    fontFamily: 'RobotoMono_600SemiBold',
    fontSize: 11.5,
  },
  footerCopyright: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    marginTop: 2,
  },

  /* Action Sheet Menu */
  menuOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  menuCard: {
    position: 'absolute',
    right: 16,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 6,
    minWidth: 170,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 8,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  menuItemText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13.5,
  },
});
