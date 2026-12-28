import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth-context';
import { normalizeServerMediaUrl } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { uploadMediaFile } from '@/services/uploadService';

export default function RestoreProfileScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user, updateProfileDetails } = useAuth();

  const [username, setUsername] = useState(user?.username || '');
  const [avatarUri, setAvatarUri] = useState<string | null>(user?.avatarUrl || null);
  const [avatarPreviewUri, setAvatarPreviewUri] = useState<string | null>(
    user?.avatarUrl ? normalizeServerMediaUrl(user.avatarUrl) || user.avatarUrl : null
  );
  const [avatarChanged, setAvatarChanged] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Sync if user refreshes in background after restore
  useEffect(() => {
    if (!username && user?.username) {
      setUsername(user.username);
    }
    if (!avatarChanged && user?.avatarUrl && !avatarUri) {
      setAvatarUri(user.avatarUrl);
      setAvatarPreviewUri(normalizeServerMediaUrl(user.avatarUrl) || user.avatarUrl);
    }
  }, [user?.username, user?.avatarUrl]);

  const uploadPickedPhoto = async (localUri: string) => {
    setAvatarPreviewUri(localUri);
    setAvatarUri(localUri);
    setAvatarChanged(true);
    setUploadingAvatar(true);
    setErrorMessage('');
    try {
      const hostedUrl = await uploadMediaFile(localUri, { folder: 'avatars' });
      setAvatarUri(hostedUrl);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not upload profile photo. Please try again.'
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const openLibraryPicker = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!res.canceled && res.assets.length > 0) {
        await uploadPickedPhoto(res.assets[0].uri);
      }
    } catch {
      Alert.alert(
        'Photo Library',
        'Could not open your photo library. Please check permissions in Settings.'
      );
    }
  };

  const openCameraPicker = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Required', 'Camera access is needed to take a photo.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!res.canceled && res.assets.length > 0) {
        await uploadPickedPhoto(res.assets[0].uri);
      }
    } catch {
      Alert.alert('Camera', 'Could not open the camera.');
    }
  };

  const handleChoosePhoto = () => {
    if (uploadingAvatar) return;
    Haptics.selectionAsync();
    Alert.alert('Profile Photo', 'Update your profile photo', [
      {
        text: 'Choose from Library',
        onPress: () => {
          setTimeout(() => {
            void openLibraryPicker();
          }, 180);
        },
      },
      {
        text: 'Take Photo',
        onPress: () => {
          setTimeout(() => {
            void openCameraPicker();
          }, 180);
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleFinish = async () => {
    if (uploadingAvatar) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setErrorMessage('');

    const cleanHandle = username.trim().replace(/^@/, '').toLowerCase();
    if (!cleanHandle || cleanHandle.length < 3) {
      setErrorMessage('Username must be at least 3 characters.');
      return;
    }

    const usernameChanged = cleanHandle !== (user?.username || '').toLowerCase();

    setIsInitializing(true);
    try {
      if (usernameChanged || (avatarChanged && avatarUri)) {
        await updateProfileDetails({
          ...(usernameChanged ? { username: cleanHandle } : {}),
          ...(avatarChanged && avatarUri ? { avatarUrl: avatarUri } : {}),
        });
      }

      setTimeout(() => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.replace('/(tabs)/messages' as any);
      }, 850);
    } catch (err: any) {
      setIsInitializing(false);
      setErrorMessage(err?.message || 'Could not update your profile. Please try again.');
    }
  };

  if (isInitializing) {
    return (
      <View
        style={[
          styles.initScreen,
          { backgroundColor: colors.background, paddingTop: insets.top },
        ]}
      >
        <Text style={[styles.initTitle, { color: colors.foreground }]}>Initializing...</Text>
        <Text style={[styles.initSubtitle, { color: colors.mutedForeground }]}>
          Please wait a moment while we set up your chats
        </Text>
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 28 }} />
      </View>
    );
  }

  const displayName =
    user?.fullName && user.fullName !== 'MiniChat User' ? user.fullName : null;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[
        styles.screen,
        {
          backgroundColor: colors.background,
          paddingTop: Math.max(insets.top, 28),
          paddingBottom: Math.max(insets.bottom, 24),
        },
      ]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerSection}>
          <Text style={[styles.title, { color: colors.foreground }]}>Profile info</Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            Confirm your restored profile and edit your username if you&apos;d like.
          </Text>
        </View>

        <View style={styles.content}>
          {/* Profile Avatar */}
          <Pressable
            onPress={handleChoosePhoto}
            disabled={uploadingAvatar}
            style={({ pressed }) => [
              styles.avatarWrap,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: pressed ? 0.88 : 1,
              },
            ]}
          >
            {avatarPreviewUri ? (
              <Image
                source={{ uri: avatarPreviewUri }}
                style={styles.avatarImage}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={0}
              />
            ) : (
              <Ionicons name="person" size={46} color={colors.mutedForeground} />
            )}
            <View style={[styles.camBadge, { backgroundColor: colors.primary, borderColor: colors.background }]}>
              {uploadingAvatar ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="camera" size={14} color="#FFFFFF" />
              )}
            </View>
          </Pressable>

          {displayName ? (
            <Text style={[styles.displayName, { color: colors.foreground }]}>{displayName}</Text>
          ) : null}

          {/* Username Field Only */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>USERNAME</Text>
            <View
              style={[
                styles.underlineInputWrap,
                { borderBottomColor: errorMessage ? colors.destructive : colors.border },
              ]}
            >
              <Text style={[styles.atPrefix, { color: colors.primary }]}>@</Text>
              <TextInput
                value={username}
                onChangeText={(val) => {
                  setUsername(val.replace(/[^a-zA-Z0-9._]/g, '').toLowerCase());
                  if (errorMessage) setErrorMessage('');
                }}
                placeholder="yourhandle"
                placeholderTextColor={colors.mutedForeground}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                onSubmitEditing={() => void handleFinish()}
                style={[styles.textInput, { color: colors.foreground }]}
              />
            </View>
            {errorMessage ? (
              <Text style={[styles.inlineError, { color: colors.destructive }]}>
                {errorMessage}
              </Text>
            ) : (
              <Text style={[styles.helperText, { color: colors.mutedForeground }]}>
                You can keep your existing username or edit it before finishing.
              </Text>
            )}
          </View>
        </View>

        <View style={styles.footer}>
          <Pressable
            onPress={() => void handleFinish()}
            disabled={uploadingAvatar}
            style={({ pressed }) => [
              styles.primaryBtn,
              { opacity: uploadingAvatar ? 0.65 : pressed ? 0.88 : 1 },
            ]}
          >
            <LinearGradient
              colors={[colors.primary, '#f05a47']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.primaryBtnGradient}
            >
              <Text style={styles.primaryBtnText}>Finish</Text>
            </LinearGradient>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 28,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingVertical: 16,
  },
  headerSection: {
    alignItems: 'center',
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    paddingTop: 20,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    paddingBottom: 62,
  },
  title: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 26,
    letterSpacing: -0.4,
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 310,
  },
  avatarWrap: {
    width: 112,
    height: 112,
    borderRadius: 34,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 14,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 32,
  },
  camBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  displayName: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 20,
    marginBottom: 28,
    textAlign: 'center',
  },
  fieldGroup: {
    width: '100%',
    marginTop: 4,
  },
  fieldLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 1,
    marginBottom: 6,
  },
  underlineInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1.5,
    height: 46,
    gap: 4,
  },
  atPrefix: {
    fontFamily: 'Inter_700Bold',
    fontSize: 17,
  },
  textInput: {
    flex: 1,
    fontFamily: 'Inter_500Medium',
    fontSize: 16,
    paddingVertical: 8,
  },
  helperText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 8,
  },
  inlineError: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12.5,
    marginTop: 8,
  },
  footer: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    paddingTop: 24,
  },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    overflow: 'hidden',
  },
  primaryBtnGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: '#FFFFFF',
  },
  initScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  initTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 24,
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  initSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
    maxWidth: 280,
  },
});
