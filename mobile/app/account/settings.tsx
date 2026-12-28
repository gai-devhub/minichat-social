import { AppSwitch } from '@/components/common/AppSwitch';
import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import React, { useState, useCallback } from 'react';
import { Image } from 'expo-image';
import {
  Alert, Linking, Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackButton } from '@/components/common/BackButton';
import { MiniChatAppIcon, resolveAppIconId } from '@/components/common/AppIcons';
import { useActiveOccasion } from '@/components/common/SeasonalDecor';
import { UserAvatar } from '@/components/common/UserAvatar';
import { useAuth } from '@/context/auth-context';
import { normalizeServerMediaUrl } from '@/context/chat-context';
import { useThemePreference } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import { useTranslation } from '@/i18n/translations';
import {
  getOfflineSendMode,
  OFFLINE_MONTHLY_LIMIT,
  setOfflineSendMode,
  syncOfflineQuota,
  type OfflineQuotaState,
} from '@/services/offlineMessagingService';

const BACKUP_PROVIDER_LABELS: Record<string, string> = {
  icloud: 'iCloud',
  google_drive: 'Google Drive',
  onedrive: 'OneDrive',
  local: 'Local Device',
  none: 'Off',
};

export default function HubSettingsPage() {
  const colors = useColors();
  const { t } = useTranslation();
  const { theme, systemPrefs, setAppLanguage } = useThemePreference();
  const activeOccasion = useActiveOccasion();
  const resolvedAppIcon = resolveAppIconId(
    systemPrefs.appIcon ?? 'auto',
    activeOccasion?.id ?? null,
  );
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 48);
  const { user, signOut } = useAuth();
  const coverUri = user?.coverUrl ? (normalizeServerMediaUrl(user.coverUrl) || user.coverUrl) : '';
  const isDark = colors.scheme === 'dark';

  const appVersion = Constants.expoConfig?.version || '1.2.0';
  const appBuild =
    Constants.expoConfig?.ios?.buildNumber ||
    (Constants.expoConfig?.android?.versionCode ? String(Constants.expoConfig.android.versionCode) : '2026.1');

  // Settings states
  const [menuVisible, setMenuVisible] = useState(false);
  const [statusExpiryText, setStatusExpiryText] = useState('24h Expiry');
  const [backupProviderLabel, setBackupProviderLabel] = useState('Not configured');
  const [offlineSendEnabled, setOfflineSendEnabled] = useState(false);
  const [offlineQuota, setOfflineQuota] = useState<OfflineQuotaState>({
    month: '',
    used: 0,
    limit: OFFLINE_MONTHLY_LIMIT,
    remaining: OFFLINE_MONTHLY_LIMIT,
  });

  useFocusEffect(
    useCallback(() => {
      void getOfflineSendMode().then(setOfflineSendEnabled);
      void syncOfflineQuota().then(setOfflineQuota);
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

          const baseUrl = getApiBaseUrl();
          const [statusRes, backupRes, langRes] = await Promise.all([
            fetch(`${baseUrl}/status/settings`, { headers }).catch(() => null),
            fetch(`${baseUrl}/auth/backup/settings`, { headers }).catch(() => null),
            fetch(`${baseUrl}/auth/language`, { headers }).catch(() => null),
          ]);

          if (statusRes?.ok) {
            const data = await statusRes.json();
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
          if (backupRes?.ok) {
            const bData = await backupRes.json();
            const label = BACKUP_PROVIDER_LABELS[bData?.provider] || 'Not configured';
            setBackupProviderLabel(label);
          }
          if (langRes?.ok) {
            const lData = await langRes.json();
            if (lData?.language) setAppLanguage(lData.language);
          }
        } catch {}
      })();
    }, [setAppLanguage])
  );

  const getThemeLabel = () => {
    if (theme === 'system') return t('common.system');
    if (theme === 'dark') return t('common.dark');
    if (theme === 'light') return t('common.light');
    return t('common.system');
  };

  const getInitials = (name?: string) => {
    if (!name) return 'U';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const handleHelpAndSupport = () => {
    setMenuVisible(false);
    Haptics.selectionAsync();
    Alert.alert(
      'Help & Support',
      `MiniChat v${appVersion} (Build ${appBuild})\nNeed assistance or want to report a bug?`,
      [
        { text: 'Close', style: 'cancel' },
        {
          text: 'Contact Support',
          onPress: () => {
            const subject = encodeURIComponent(`MiniChat Support (${user?.username || 'User'})`);
            void Linking.openURL(`mailto:support@minichat.app?subject=${subject}`).catch(() => {});
          },
        },
      ],
    );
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
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          colors.compactUi && { gap: 10 },
          { paddingTop: 0, paddingBottom: insets.bottom + 40 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Full-Bleed Cover Image + Floating Top Header */}
        <View style={[styles.settingsCover, { height: topInset + 132 }]}>
          {coverUri ? (
            <Image
              source={{ uri: coverUri }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={0}
            />
          ) : (
            <LinearGradient
              colors={
                isDark
                  ? ['#1E293B', '#334155', '#0F172A']
                  : ['#1F2937', '#374151', '#111827']
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          )}
          <LinearGradient
            colors={['rgba(0,0,0,0.42)', 'rgba(0,0,0,0.08)', 'rgba(0,0,0,0.48)']}
            locations={[0, 0.5, 1]}
            style={StyleSheet.absoluteFill}
          />

          <View style={[styles.header, { paddingTop: topInset }]}>
            <BackButton backgroundColor="rgba(15, 23, 42, 0.45)" />
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setMenuVisible(true);
              }}
              style={({ pressed }) => [
                styles.headerBtn,
                { backgroundColor: 'rgba(15, 23, 42, 0.45)', opacity: pressed ? 0.7 : 1 },
              ]}
              hitSlop={10}
            >
              <Ionicons name="ellipsis-vertical" size={20} color={colors.primary} />
            </Pressable>
          </View>
        </View>

        {/* Overlapping Centered Squircle Profile Header */}
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            router.push('/account/profile' as any);
          }}
          style={({ pressed }) => [
            styles.heroPadding,
            { alignItems: 'center', marginTop: -50, paddingBottom: 10, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <View
            style={{
              borderRadius: 20,
              borderWidth: 3.5,
              borderColor: colors.background,
              backgroundColor: colors.card,
              overflow: 'hidden',
            }}
          >
            <UserAvatar
              url={user?.avatarUrl}
              name={user?.fullName}
              size={76}
              shape="squircle"
              borderRadius={16}
              showStatusDot={false}
            />
          </View>
          <Text style={[styles.heroName, { color: colors.foreground, marginTop: 10, fontSize: 21 }]}>
            {user?.fullName || 'User'}
          </Text>
          <Text style={[styles.heroSubtitle, { color: colors.mutedForeground, marginTop: 3 }]}>
            {user?.phone || user?.username ? (
              <>
                {user?.phone ? user.phone : null}
                {user?.phone && user?.username ? ' · ' : null}
                {user?.username ? (
                  <Text style={{ color: colors.primary, fontWeight: '600' }}>@{user.username}</Text>
                ) : null}
              </>
            ) : (
              'Manage your account and preferences'
            )}
          </Text>
        </Pressable>

        {/* 1. Account Section (List Format - Lines Only) */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>{t('settings.section.account')}</Text>
          <View style={[styles.listContainer, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>

            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/account/profile' as any);
              }}
              style={({ pressed }) => [
                styles.listRow,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <View style={styles.rowLeft}>
                <Ionicons name="person-outline" size={19} color={colors.mutedForeground} style={styles.rowIcon} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>{t('settings.myProfile')}</Text>
              </View>
            </Pressable>
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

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
                <Ionicons name="qr-code-outline" size={19} color={colors.mutedForeground} style={styles.rowIcon} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>{t('settings.linkedDevices')}</Text>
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
                <Ionicons name="mail-outline" size={19} color={colors.mutedForeground} style={styles.rowIcon} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>{t('settings.notifications')}</Text>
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
                <Ionicons name="cloud-upload-outline" size={19} color={colors.mutedForeground} style={styles.rowIcon} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>{t('settings.chatBackup')}</Text>
              </View>
              <Text style={[styles.valueText, { color: colors.mutedForeground }]}>{backupProviderLabel}</Text>
            </Pressable>
          </View>
        </View>

        {/* 2. Preferences Section (Includes Appearance) */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>{t('settings.section.preferences')}</Text>
          <View style={[styles.listContainer, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>

            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/settings/story-settings' as any);
              }}
              style={({ pressed }) => [
                styles.listRow,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <View style={styles.rowLeft}>
                <Ionicons name="radio-outline" size={19} color={colors.mutedForeground} style={styles.rowIcon} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>{t('settings.storySettings')}</Text>
              </View>
              <Text style={[styles.valueText, { color: colors.mutedForeground }]}>{statusExpiryText}</Text>
            </Pressable>
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <View style={[styles.listRow, colors.compactUi && { paddingVertical: 8 }]}>
              <View style={[styles.rowLeft, { flex: 1, marginRight: 12 }]}>
                <Ionicons name="cloud-offline-outline" size={19} color={colors.mutedForeground} style={styles.rowIcon} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowLabel, { color: colors.foreground }]}>{t('settings.offlineTexts')}</Text>
                  <Text
                    style={{
                      fontSize: 11.5,
                      color: colors.mutedForeground,
                      marginTop: 2,
                      lineHeight: 16,
                    }}
                  >
                    Send without coming online · {offlineQuota.remaining}/{offlineQuota.limit} left this month
                  </Text>
                </View>
              </View>
              <AppSwitch
                value={offlineSendEnabled}
                onValueChange={(val) => {
                  Haptics.selectionAsync();
                  setOfflineSendEnabled(val);
                  void setOfflineSendMode(val);
                }}
              />
            </View>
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
                <Ionicons name="moon-outline" size={19} color={colors.mutedForeground} style={styles.rowIcon} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>{t('settings.appearance')}</Text>
              </View>
              <Text style={[styles.valueText, { color: colors.mutedForeground }]}>{getThemeLabel()}</Text>
            </Pressable>
          </View>
        </View>

        {/* 3. Privacy & Security Section (List Format - Lines Only) */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>{t('settings.section.privacySecurity')}</Text>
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
                <Ionicons name="shield-checkmark-outline" size={19} color={colors.mutedForeground} style={styles.rowIcon} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>{t('settings.privacySettings')}</Text>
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
                <Ionicons name="share-social-outline" size={19} color={colors.mutedForeground} style={styles.rowIcon} />
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>{t('settings.connectedAccounts')}</Text>
              </View>
            </Pressable>
          </View>
        </View>

        {/* 4. Account Actions / Sign Out Section */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: colors.destructive }]}>{t('settings.section.accountActions')}</Text>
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
                <Ionicons name="log-out-outline" size={19} color={colors.destructive} style={styles.rowIcon} />
                <Text style={[styles.rowLabel, { color: colors.destructive, fontFamily: 'Inter_600SemiBold' }]}>
                  {t('settings.signOut')}
                </Text>
              </View>
            </Pressable>
          </View>
        </View>

        {/* 5. Pro Footer with Active App Icon, Version, and Copyright */}
        <View style={styles.footerWrap}>
          <View style={styles.footerAppIcon}>
            <MiniChatAppIcon iconId={resolvedAppIcon} size={52} />
          </View>

          <Text style={[styles.footerAppName, { color: colors.foreground }]}>
            MiniChat Mobile
          </Text>

          <Text style={[styles.footerVersion, { color: colors.mutedForeground }]}>
            Version {appVersion} · Build {appBuild}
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
              { top: topInset + 46, backgroundColor: colors.card, borderColor: colors.border },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <Pressable
              style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: colors.muted }]}
              onPress={() => {
                setMenuVisible(false);
                router.push('/account/profile' as any);
              }}
            >
              <Ionicons name="person-outline" size={15} color={colors.foreground} />
              <Text style={[styles.menuItemText, { color: colors.foreground }]}>{t('settings.menu.viewProfile')}</Text>
            </Pressable>
            <View style={[styles.menuDivider, { backgroundColor: colors.border }]} />
            <Pressable
              style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: colors.muted }]}
              onPress={handleHelpAndSupport}
            >
              <Ionicons name="help-circle-outline" size={15} color={colors.foreground} />
              <Text style={[styles.menuItemText, { color: colors.foreground }]}>{t('settings.menu.helpSupport')}</Text>
            </Pressable>
            <View style={[styles.menuDivider, { backgroundColor: colors.border }]} />
            <Pressable
              style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: colors.muted }]}
              onPress={handleSignOut}
            >
              <Ionicons name="log-out-outline" size={15} color="#EF4444" />
              <Text style={[styles.menuItemText, { color: '#EF4444' }]}>{t('settings.menu.signOut')}</Text>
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
  settingsCover: {
    width: '100%',
    position: 'relative',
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
    borderRadius: 19,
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
  rowIcon: {
    width: 22,
    textAlign: 'center',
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
    backgroundColor: 'transparent',
  },
  menuCard: {
    position: 'absolute',
    right: 16,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 4,
    minWidth: 168,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 10,
    overflow: 'hidden',
  },
  menuDivider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 12,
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
