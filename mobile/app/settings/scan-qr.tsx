import React, { useEffect, useState } from 'react';
import { Text } from '@/context/theme-context';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UserProfileData, UserProfileModal } from '@/components/chat/UserProfileModal';
import { Conversation, useChat } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import { joinByInviteCode } from '@/services/socialService';

function extractCommunityInviteCode(raw: string): string | null {
  const trimmed = raw.trim();
  const urlMatch = trimmed.match(/^https?:\/\/(?:www\.)?minichat\.(?:app|social)\/join\/([A-Za-z0-9_-]+)/i);
  if (urlMatch?.[1]) return urlMatch[1];
  const schemeMatch = trimmed.match(/^minichat:join:([A-Za-z0-9_-]+)/i);
  if (schemeMatch?.[1]) return schemeMatch[1];
  return null;
}

export default function ScanQrScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { conversations, createConversation, refreshChatsFromDatabase } = useChat();
  const [permission, requestPermission] = useCameraPermissions();

  const [cameraReady, setCameraReady] = useState(false);
  const [scannerActive, setScannerActive] = useState(true);
  const [approving, setApproving] = useState(false);
  const [scannedProfile, setScannedProfile] = useState<Partial<UserProfileData> | null>(null);
  const [scannedConversation, setScannedConversation] = useState<Partial<Conversation> | undefined>(undefined);

  useEffect(() => {
    if (!permission?.granted || cameraReady) return;
    const timer = setTimeout(() => {
      setCameraReady(true);
    }, 1500);
    return () => clearTimeout(timer);
  }, [permission?.granted, cameraReady]);

  const handleBarcodeScanned = async ({ data }: { data: string }) => {
    const trimmed = data?.trim();
    if (!scannerActive || approving || !trimmed) return;
    setScannerActive(false);
    setApproving(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');

      const inviteCode = extractCommunityInviteCode(trimmed);
      if (inviteCode) {
        try {
          const joined = await joinByInviteCode(inviteCode);
          await refreshChatsFromDatabase();
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          router.replace(`/chat/${joined.id}` as any);
        } catch (err: any) {
          Alert.alert('Join Failed', err?.message || 'This group or channel invite link is invalid or expired.', [
            { text: 'Scan Again', onPress: () => setScannerActive(true) },
          ]);
        }
        return;
      }

      if (trimmed.startsWith('minichat:user:')) {
        const res = await fetch(
          `${getApiBaseUrl()}/auth/qr/profile?code=${encodeURIComponent(trimmed)}`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          },
        );
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          Alert.alert('Scan Failed', body.detail || 'Profile not found for this QR code.', [
            { text: 'Scan Again', onPress: () => setScannerActive(true) },
          ]);
        } else {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          const fullName = body.full_name || body.username || 'Teammate';
          const handle = body.username || '';
          setScannedProfile({
            name: fullName,
            handle,
            avatarUrl: body.avatar_url || undefined,
            role: body.role || 'Team member',
            department: body.department || '',
            team: body.team || '',
            company: body.organization || '',
            bio: body.bio || '',
            email: body.email || '',
            phone: body.phone || '',
            location: body.location || '',
            timezone: body.timezone || '',
            joined: body.joined || '',
            reportsTo: body.reports_to || '',
            skills: Array.isArray(body.skills) ? body.skills : [],
            coffee: body.coffee_preference || '',
            availability: body.availability_hours || '',
            breakStyle: body.break_style || '',
            topics: body.topics || '',
            stats: {
              messagesSent: body.messages_sent_count ?? 0,
              coffeeBreaks: body.coffee_breaks_count ?? 0,
              peopleConnected: body.people_connected_count ?? 0,
              rating: body.rating ?? null,
            },
          });
          const existing = conversations.find(
            (c) =>
              (handle && c.username?.toLowerCase() === handle.toLowerCase()) ||
              c.name.toLowerCase() === fullName.toLowerCase(),
          );
          setScannedConversation(
            existing ?? {
              id: String(body.id || handle || fullName),
              name: fullName,
              username: handle,
              initials: fullName.slice(0, 2).toUpperCase(),
              avatarUrl: body.avatar_url || undefined,
              online: true,
              messages: [],
            },
          );
        }
        return;
      }

      const res = await fetch(`${getApiBaseUrl()}/auth/qr/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ qr_payload: trimmed }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        Alert.alert('Scan Failed', body.detail || 'Invalid or expired QR code.', [
          { text: 'Scan Again', onPress: () => setScannerActive(true) },
        ]);
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert('Device Linked', 'The new device has been signed in.', [
          { text: 'OK', onPress: () => router.back() },
        ]);
      }
    } catch {
      Alert.alert('Network Error', 'Could not process QR code right now.', [
        { text: 'Try Again', onPress: () => setScannerActive(true) },
      ]);
    } finally {
      setApproving(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: 'Link New Device' }} />

      {!permission ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.stateText, { color: colors.mutedForeground }]}>Checking camera permission…</Text>
        </View>
      ) : !permission.granted ? (
        <View style={styles.centerState}>
          <Ionicons name="camera-outline" size={44} color={colors.mutedForeground} />
          <Text style={[styles.stateText, { color: colors.mutedForeground }]}>
            Camera access is needed to scan the QR code on MiniChat Web or Desktop.
          </Text>
          <Pressable
            onPress={() => void requestPermission()}
            style={[styles.permBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.permBtnText}>Allow Camera</Text>
          </Pressable>
        </View>
      ) : (
        <View style={[styles.cameraStage, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.cameraSquare}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onCameraReady={() => setCameraReady(true)}
              onBarcodeScanned={(result) => void handleBarcodeScanned(result)}
            />
            <View pointerEvents="none" style={styles.cameraShade} />
            {(!cameraReady || approving) && (
              <View style={styles.loadingOverlay}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={styles.loadingText}>
                  {approving ? 'Linking device…' : 'Starting camera…'}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.promptBox}>
            <Text style={[styles.promptText, { color: colors.foreground }]}>
              Point your camera at the QR code on MiniChat Web or Desktop
            </Text>
            <Text style={[styles.promptSub, { color: colors.mutedForeground }]}>
              Keep the QR code inside the frame to link and sign in to your new device automatically.
            </Text>
          </View>
        </View>
      )}

      <UserProfileModal
        visible={Boolean(scannedProfile)}
        onClose={() => {
          setScannedProfile(null);
          setScannedConversation(undefined);
          setScannerActive(true);
        }}
        conversation={scannedConversation}
        customProfile={scannedProfile ?? undefined}
        onMessagePress={() => {
          if (!scannedProfile) return;
          const targetName = scannedProfile.name || 'Teammate';
          const targetHandle = scannedProfile.handle;
          const existing = conversations.find(
            (c) =>
              (targetHandle && c.username?.toLowerCase() === targetHandle.toLowerCase()) ||
              c.name.toLowerCase() === targetName.toLowerCase(),
          );
          const conv = existing ?? createConversation(targetName, undefined, targetHandle);
          setScannedProfile(null);
          setScannedConversation(undefined);
          router.replace(`/chat/${conv.id}` as any);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 14,
  },
  stateText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  permBtn: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 999,
    marginTop: 4,
  },
  permBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: '#FFFFFF',
  },
  cameraStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 24,
  },
  cameraSquare: {
    width: 260,
    height: 260,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#000000',
    position: 'relative',
  },
  cameraShade: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  promptBox: {
    alignItems: 'center',
    gap: 6,
    maxWidth: 300,
  },
  promptText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    textAlign: 'center',
  },
  promptSub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    color: '#FFFFFF',
  },
});
