import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import { uploadMediaFile } from '@/services/uploadService';

export default function ProfileSetupScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user, updateProfileDetails } = useAuth();

  const initialName =
    user?.fullName && user.fullName !== 'MiniChat User' ? user.fullName : '';
  const hasRealEmail = Boolean(user?.email && !user.email.endsWith('@phone.minichat.local'));

  const [fullName, setFullName] = useState(initialName);
  const [username, setUsername] = useState(user?.username || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(hasRealEmail ? user?.email || '' : '');
  const [about, setAbout] = useState(user?.aboutMe || 'Hey there! I am using MiniChat.');
  const [avatarUri, setAvatarUri] = useState<string | null>(user?.avatarUrl || null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [isInitializing, setIsInitializing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const uploadPickedPhoto = async (localUri: string) => {
    setAvatarUri(localUri);
    setUploadingAvatar(true);
    setErrorMessage('');
    try {
      const hostedUrl = await uploadMediaFile(localUri, { folder: 'avatars' });
      setAvatarUri(hostedUrl);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not upload profile photo. Please try again.',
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
      Alert.alert('Photo Library', 'Could not open your photo library. Please check permissions in Settings.');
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
    Alert.alert('Profile Photo', 'Choose how you want to add your photo', [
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
      ...(avatarUri
        ? [{ text: 'Remove Photo', style: 'destructive' as const, onPress: () => setAvatarUri(null) }]
        : []),
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleFinish = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setErrorMessage('');

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setErrorMessage('Please enter your name so friends can recognize you.');
      return;
    }

    const cleanHandle = username.trim().replace(/^@/, '').toLowerCase();
    if (cleanHandle && cleanHandle.length < 3) {
      setErrorMessage('Username must be at least 3 characters.');
      return;
    }

    setIsInitializing(true);
    try {
      await updateProfileDetails({
        fullName: trimmedName,
        username: cleanHandle || user?.username,
        phone: phone.trim() || undefined,
        ...(email.trim() ? { email: email.trim().toLowerCase() } : {}),
        aboutMe: about.trim() || 'Hey there! I am using MiniChat.',
        ...(avatarUri ? { avatarUrl: avatarUri } : {}),
      });

      // Brief "Initializing..." moment before entering chats
      setTimeout(() => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.replace('/(tabs)/messages' as any);
      }, 850);
    } catch (err: any) {
      setIsInitializing(false);
      setErrorMessage(err?.message || 'Could not save your profile. Please try again.');
    }
  };

  if (isInitializing) {
    return (
      <View
        style={[
          styles.initScreen,
          { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom },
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

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[
        styles.screen,
        {
          backgroundColor: colors.background,
          paddingTop: Math.max(insets.top, 24),
          paddingBottom: Math.max(insets.bottom, 20),
        },
      ]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          <Text style={[styles.title, { color: colors.foreground }]}>Profile info</Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            Please provide your name and an optional profile photo
          </Text>

          {/* Squircle Avatar Picker */}
          <Pressable
            onPress={handleChoosePhoto}
            disabled={uploadingAvatar}
            style={({ pressed }) => [
              styles.avatarSquircle,
              {
                backgroundColor: colors.card,
                borderColor: avatarUri ? colors.primary : colors.border,
                opacity: pressed ? 0.88 : 1,
              },
            ]}
          >
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatarImage} resizeMode="cover" />
            ) : (
              <Ionicons name="camera" size={38} color={colors.mutedForeground} />
            )}
            <View style={[styles.camBadge, { backgroundColor: colors.primary }]}>
              {uploadingAvatar ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name={avatarUri ? 'pencil' : 'add'} size={15} color="#FFFFFF" />
              )}
            </View>
          </Pressable>

          {/* Display Name */}
          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>YOUR NAME</Text>
              <Text style={[styles.counterText, { color: colors.mutedForeground }]}>
                {Math.max(0, 35 - fullName.length)}
              </Text>
            </View>
            <View
              style={[
                styles.underlineInputWrap,
                { borderBottomColor: errorMessage ? colors.destructive : colors.border },
              ]}
            >
              <TextInput
                value={fullName}
                onChangeText={(val) => {
                  setFullName(val.slice(0, 35));
                  if (errorMessage) setErrorMessage('');
                }}
                placeholder="Type your name here"
                placeholderTextColor={colors.mutedForeground}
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

          {/* @Username */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
              USERNAME (@HANDLE)
            </Text>
            <View style={[styles.underlineInputWrap, { borderBottomColor: colors.border }]}>
              <Text style={[styles.atPrefix, { color: colors.primary }]}>@</Text>
              <TextInput
                value={username}
                onChangeText={(val) => setUsername(val.replace(/[^a-zA-Z0-9._]/g, '').toLowerCase())}
                placeholder="yourhandle"
                placeholderTextColor={colors.mutedForeground}
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.textInput, { color: colors.foreground }]}
              />
            </View>
          </View>

          {/* Phone Number (when registered via email or editable) */}
          {!user?.phone ? (
            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
                PHONE NUMBER (OPTIONAL)
              </Text>
              <View style={[styles.underlineInputWrap, { borderBottomColor: colors.border }]}>
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="e.g. +233 55 123 4567"
                  placeholderTextColor={colors.mutedForeground}
                  keyboardType="phone-pad"
                  style={[styles.textInput, { color: colors.foreground }]}
                />
              </View>
            </View>
          ) : null}

          {/* Email (when registered via phone, for backups & recovery) */}
          {!hasRealEmail ? (
            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
                EMAIL ADDRESS (OPTIONAL, FOR BACKUPS)
              </Text>
              <View style={[styles.underlineInputWrap, { borderBottomColor: colors.border }]}>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="e.g. you@gmail.com"
                  placeholderTextColor={colors.mutedForeground}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[styles.textInput, { color: colors.foreground }]}
                />
              </View>
            </View>
          ) : null}

          {/* About */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>ABOUT</Text>
            <View style={[styles.underlineInputWrap, { borderBottomColor: colors.border }]}>
              <TextInput
                value={about}
                onChangeText={(val) => setAbout(val.slice(0, 120))}
                placeholder="Hey there! I am using MiniChat."
                placeholderTextColor={colors.mutedForeground}
                style={[styles.textInput, { color: colors.foreground }]}
              />
            </View>
          </View>
        </View>

        <View style={styles.footer}>
          <Pressable
            onPress={handleFinish}
            style={({ pressed }) => [styles.nextBtn, { opacity: pressed ? 0.88 : 1 }]}
          >
            <LinearGradient
              colors={[colors.primary, '#f05a47']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.nextBtnGradient}
            >
              <Text style={styles.nextBtnText}>Next</Text>
            </LinearGradient>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 24 },
  initScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  initTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 26,
    letterSpacing: -0.4,
  },
  initSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 14,
  },
  content: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    alignItems: 'center',
    gap: 18,
  },
  title: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 24,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13.5,
    textAlign: 'center',
    marginTop: -10,
  },
  avatarSquircle: {
    width: 118,
    height: 118,
    borderRadius: 22,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 8,
    position: 'relative',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
  },
  camBadge: {
    position: 'absolute',
    right: -6,
    bottom: -6,
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineError: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12.5,
    marginTop: 4,
  },
  fieldGroup: {
    width: '100%',
    gap: 4,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fieldLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 0.9,
  },
  counterText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
  },
  underlineInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1.5,
    height: 44,
  },
  atPrefix: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    marginRight: 4,
  },
  textInput: {
    flex: 1,
    fontFamily: 'Inter_500Medium',
    fontSize: 16,
    height: '100%',
  },
  footer: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    marginTop: 26,
  },
  nextBtn: {
    height: 50,
    borderRadius: 14,
    overflow: 'hidden',
  },
  nextBtnGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBtnText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15.5,
    color: '#FFFFFF',
  },
});
