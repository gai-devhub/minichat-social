import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  Alert, Image, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';

export default function AvatarUploadPage() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 24);
  const { user, updateAvatar } = useAuth();

  const [avatarUri, setAvatarUri] = useState<string | null>(user?.avatarUrl || null);
  const [isSaving, setIsSaving] = useState(false);

  const handlePickFromGallery = async () => {
    Haptics.selectionAsync();
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        Alert.alert('Permission Required', 'Please grant access to your photo library.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (!result.canceled && result.assets.length > 0) {
        setAvatarUri(result.assets[0].uri);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch {
      Alert.alert('Photo Error', 'Could not open photo library.');
    }
  };

  const handleTakePhoto = async () => {
    Haptics.selectionAsync();
    try {
      const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
      if (!permissionResult.granted) {
        Alert.alert('Permission Required', 'Camera permission is required.');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (!result.canceled && result.assets.length > 0) {
        setAvatarUri(result.assets[0].uri);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch {
      Alert.alert('Camera Error', 'Could not open camera.');
    }
  };

  const handleSelectPreset = (uri: string) => {
    Haptics.selectionAsync();
    setAvatarUri(uri);
  };

  const handleContinue = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setIsSaving(true);

    if (avatarUri) {
      await updateAvatar(avatarUri);
    }

    setIsSaving(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.push('/auth/details' as any);
  };

  const handleSkip = () => {
    Haptics.selectionAsync();
    router.push('/auth/details' as any);
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: topInset + 12, paddingBottom: insets.bottom + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.centerContainer}>
          {/* App Brand Header */}
          <View style={styles.brandSection}>
            <View style={[styles.iconContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Image
                source={require('@/assets/images/icon.png')}
                style={styles.appIcon}
                resizeMode="contain"
              />
            </View>

            <Text style={[styles.title, { color: colors.foreground }]}>Profile Picture</Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              Add a photo so your team can easily recognize you across MiniChat
            </Text>
          </View>

          {/* Dedicated Non-Circle Squircle Avatar Preview */}
          <View style={styles.avatarMainSection}>
            <Pressable
              onPress={handlePickFromGallery}
              style={({ pressed }) => [
                styles.squircleFrameOuter,
                {
                  borderColor: avatarUri ? colors.primary : colors.border,
                  backgroundColor: colors.card,
                  opacity: pressed ? 0.9 : 1,
                },
              ]}
            >
              {avatarUri ? (
                <>
                  <Image source={{ uri: avatarUri }} style={styles.squircleImage} resizeMode="cover" />
                  <View style={[styles.badgeContainer, { backgroundColor: colors.primary }]}>
                    <Ionicons name="pencil" size={16} color="#FFFFFF" />
                  </View>
                </>
              ) : (
                <LinearGradient
                  colors={[colors.primary + '20', colors.card]}
                  style={styles.squirclePlaceholder}
                >
                  <Ionicons name="person" size={56} color={colors.primary} />
                  <View style={[styles.badgeContainer, { backgroundColor: colors.primary }]}>
                    <Ionicons name="camera" size={16} color="#FFFFFF" />
                  </View>
                </LinearGradient>
              )}
            </Pressable>

            <Text style={[styles.avatarTipText, { color: colors.mutedForeground }]}>
              {avatarUri ? 'Tap image to replace photo' : 'Tap above or choose an option below'}
            </Text>
          </View>

          {/* Bottom Actions */}
          <View style={styles.bottomSection}>
            <Pressable
              onPress={handleContinue}
              disabled={isSaving}
              style={({ pressed }) => [
                styles.primaryBtn,
                { opacity: pressed || isSaving ? 0.85 : 1 },
              ]}
            >
              <LinearGradient
                colors={[colors.primary, '#f05a47']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.btnGradient}
              >
                <Text style={styles.primaryBtnText}>
                  {isSaving ? 'Saving Photo...' : 'Continue to Bio & Skills'}
                </Text>
                <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
              </LinearGradient>
            </Pressable>

            <Pressable onPress={handleSkip} style={styles.skipBtn}>
              <Text style={[styles.skipBtnText, { color: colors.mutedForeground }]}>
                Skip for now
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  centerContainer: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  brandSection: {
    alignItems: 'center',
    marginBottom: 20,
  },
  iconContainer: {
    width: 68,
    height: 68,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
    marginBottom: 12,
  },
  appIcon: {
    width: 50,
    height: 50,
    borderRadius: 14,
  },
  title: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 24,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 310,
    lineHeight: 18,
  },
  avatarMainSection: {
    alignItems: 'center',
    marginVertical: 14,
  },
  squircleFrameOuter: {
    width: 136,
    height: 136,
    borderRadius: 10,
    borderWidth: 2,
    position: 'relative',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
  },
  squircleImage: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
  },
  squirclePlaceholder: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeContainer: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  avatarTipText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginTop: 10,
  },
  bottomSection: {
    marginTop: 14,
    gap: 10,
  },
  primaryBtn: {
    height: 52,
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
    fontSize: 15.5,
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  skipBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  skipBtnText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13.5,
  },
});
