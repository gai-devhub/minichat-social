import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackButton } from '@/components/common/BackButton';
import { QrSvg } from '@/components/QrSvg';
import { UserAvatar } from '@/components/common/UserAvatar';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import { shareProfileCard } from '@/utils/shareProfile';

export default function ProfileQrCodePage() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 48);
  const { user, refreshUser } = useAuth();
  const [regenerating, setRegenerating] = useState(false);

  const handle = user?.username ? `@${user.username.replace(/^@/, '')}` : '@user';
  const qrPayload = user?.qrCode
    ? user.qrCode.startsWith('minichat:user:')
      ? user.qrCode
      : `minichat:user:${user.qrCode}`
    : `minichat:user:${handle.replace(/^@/, '')}`;

  const handleShare = async () => {
    Haptics.selectionAsync();
    try {
      await shareProfileCard({
        fullName: user?.fullName || 'MiniChat User',
        username: handle,
        aboutMe: user?.aboutMe || undefined,
      });
    } catch {
      // ignore
    }
  };

  const handleRegenerateQr = async () => {
    if (regenerating) return;
    Haptics.selectionAsync();
    setRegenerating(true);
    try {
      const token =
        (await AsyncStorage.getItem('@minichat_access_token')) ||
        (await AsyncStorage.getItem('@minichat_jwt_token'));
      const res = await fetch(`${getApiBaseUrl()}/auth/qr/regenerate`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Could not regenerate QR code.');
      await refreshUser();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      Alert.alert(
        'QR Code',
        err instanceof Error ? err.message : 'Could not reset QR code right now.',
      );
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: topInset }]}>
      {/* Top Header */}
      <View style={[styles.header, colors.compactUi && { paddingVertical: 8, paddingHorizontal: 12 }]}>
        <BackButton />
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>My QR Code</Text>
        <Pressable
          onPress={() => void handleShare()}
          style={({ pressed }) => [
            styles.headerCircleBtn,
            { backgroundColor: colors.card, opacity: pressed ? 0.7 : 1 },
          ]}
          hitSlop={8}
          accessibilityLabel="Share profile"
        >
          <Ionicons name="share-outline" size={20} color={colors.primary} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 36 }]}
        showsVerticalScrollIndicator={false}
      >
        <UserAvatar
          url={user?.avatarUrl}
          name={user?.fullName || 'User'}
          size={72}
          shape="squircle"
          showStatusDot={false}
        />

        <Text style={[styles.name, { color: colors.foreground }]}>
          {user?.fullName || 'User'}
        </Text>
        <Text style={[styles.handle, { color: colors.primary }]}>{handle}</Text>

        {/* High-contrast QR Code */}
        <View style={[styles.qrStage, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <QrSvg
            value={qrPayload}
            size={232}
            color={colors.foreground}
          />
        </View>

        <Text style={[styles.caption, { color: colors.mutedForeground }]}>
          Let friends scan this code with their MiniChat camera to add you or start a chat instantly.
        </Text>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => void handleShare()}
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Ionicons name="share-outline" size={18} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>Share Profile</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              router.push('/settings/scan-qr' as any);
            }}
            style={({ pressed }) => [
              styles.secondaryBtn,
              { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Ionicons name="scan-outline" size={18} color={colors.primary} />
            <Text style={[styles.secondaryBtnText, { color: colors.foreground }]}>Scan QR</Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => void handleRegenerateQr()}
          disabled={regenerating}
          style={({ pressed }) => [styles.resetLink, { opacity: pressed || regenerating ? 0.6 : 1 }]}
          hitSlop={8}
        >
          {regenerating ? (
            <ActivityIndicator size="small" color={colors.mutedForeground} />
          ) : (
            <>
              <Ionicons name="refresh-outline" size={15} color={colors.mutedForeground} />
              <Text style={[styles.resetText, { color: colors.mutedForeground }]}>
                Reset QR Code
              </Text>
            </>
          )}
        </Pressable>
      </ScrollView>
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
    paddingBottom: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  headerCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 20,
  },
  name: {
    fontSize: 22,
    fontWeight: '700',
    marginTop: 12,
  },
  handle: {
    fontSize: 14.5,
    fontWeight: '600',
    marginTop: 3,
  },
  qrStage: {
    marginTop: 24,
    padding: 24,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 20,
    maxWidth: 280,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 26,
    width: '100%',
    maxWidth: 320,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: 14,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '600',
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  secondaryBtnText: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  resetLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 22,
    paddingVertical: 8,
  },
  resetText: {
    fontSize: 13,
    fontWeight: '500',
  },
});
