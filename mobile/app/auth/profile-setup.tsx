import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  UIManager,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvailabilityPopover, normalizeAvailabilityValue } from '@/components/AvailabilityPopover';
import { useAuth } from '@/context/auth-context';
import { normalizeServerMediaUrl } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { detectDeviceLocation } from '@/services/locationService';
import { STORY_TOPICS } from '@/services/storyService';
import { uploadMediaFile } from '@/services/uploadService';
import { detectSocialPlatform, getSocialPlatformMeta } from '@/utils/socialLinks';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const AVAILABILITY_CHOICES = [
  { label: 'Show Active', color: '#22C55E' },
  { label: 'Do Not Disturb', color: '#EF4444' },
  { label: 'Away', color: '#F59E0B' },
  { label: 'Busy', color: '#F97316' },
  { label: 'Appear Offline', color: '#64748B' },
] as const;

export default function ProfileSetupScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user, updateProfileDetails } = useAuth();

  const initialName =
    user?.fullName && user.fullName !== 'MiniChat User' ? user.fullName : '';
  const hasRealEmail = Boolean(user?.email && !user.email.endsWith('@phone.minichat.local'));

  const [fullName, setFullName] = useState(initialName);
  const [username, setUsername] = useState(user?.username || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(hasRealEmail ? user?.email || '' : '');
  const [about, setAbout] = useState(user?.aboutMe || 'Hey there! I am using MiniChat.');
  const [location, setLocation] = useState(user?.location || '');
  const [detectingLoc, setDetectingLoc] = useState(false);
  const [website, setWebsite] = useState(user?.website || '');
  const [availabilityStatus, setAvailabilityStatus] = useState(
    normalizeAvailabilityValue(user?.availabilityStatus),
  );

  const [interests, setInterests] = useState<string[]>(Array.isArray(user?.interests) ? user.interests : []);
  const [showInterestEditor, setShowInterestEditor] = useState(false);
  const [interestDraft, setInterestDraft] = useState('');

  const [educationList, setEducationList] = useState<
    Array<{ id?: string; school: string; degree?: string; startYear?: string; endYear?: string }>
  >(Array.isArray(user?.education) ? user.education : []);
  const [showEducationEditor, setShowEducationEditor] = useState(false);
  const [school, setSchool] = useState('');
  const [degree, setDegree] = useState('');
  const [eduStartYear, setEduStartYear] = useState('');
  const [eduEndYear, setEduEndYear] = useState('');

  const [socialInput, setSocialInput] = useState('');
  const [showSocialEditor, setShowSocialEditor] = useState(false);
  const [socialLinks, setSocialLinks] = useState<Array<{ platform: string; url: string }>>(
    Array.isArray(user?.socialLinks) ? user.socialLinks : [],
  );
  const [avatarUri, setAvatarUri] = useState<string | null>(user?.avatarUrl || null);
  const [avatarPreviewUri, setAvatarPreviewUri] = useState<string | null>(
    user?.avatarUrl ? (normalizeServerMediaUrl(user.avatarUrl) || user.avatarUrl) : null,
  );

  const animateLayout = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  };
  const [coverUri, setCoverUri] = useState<string | null>(user?.coverUrl || null);
  const [coverPreviewUri, setCoverPreviewUri] = useState<string | null>(
    user?.coverUrl ? (normalizeServerMediaUrl(user.coverUrl) || user.coverUrl) : null,
  );
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  const [isInitializing, setIsInitializing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const uploadPickedPhoto = async (localUri: string) => {
    setAvatarPreviewUri(localUri);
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

  const uploadPickedCover = async (localUri: string) => {
    setCoverPreviewUri(localUri);
    setCoverUri(localUri);
    setUploadingCover(true);
    setErrorMessage('');
    try {
      const hostedUrl = await uploadMediaFile(localUri, { folder: 'avatars' });
      setCoverUri(hostedUrl);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not upload cover image. Please try again.',
      );
    } finally {
      setUploadingCover(false);
    }
  };

  const openCoverLibraryPicker = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.85,
      });
      if (!res.canceled && res.assets.length > 0) {
        await uploadPickedCover(res.assets[0].uri);
      }
    } catch {
      Alert.alert('Photo Library', 'Could not open your photo library. Please check permissions in Settings.');
    }
  };

  const openCoverCameraPicker = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Required', 'Camera access is needed to take a photo.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.85,
      });
      if (!res.canceled && res.assets.length > 0) {
        await uploadPickedCover(res.assets[0].uri);
      }
    } catch {
      Alert.alert('Camera', 'Could not open the camera.');
    }
  };

  const handleChooseCover = () => {
    if (uploadingCover) return;
    Haptics.selectionAsync();
    Alert.alert('Cover Image', 'Choose how you want to add a cover photo', [
      {
        text: 'Choose from Library',
        onPress: () => {
          setTimeout(() => {
            void openCoverLibraryPicker();
          }, 180);
        },
      },
      {
        text: 'Take Photo',
        onPress: () => {
          setTimeout(() => {
            void openCoverCameraPicker();
          }, 180);
        },
      },
      ...(coverUri
        ? [
            {
              text: 'Remove Cover',
              style: 'destructive' as const,
              onPress: () => {
                setCoverUri(null);
                setCoverPreviewUri(null);
              },
            },
          ]
        : []),
      { text: 'Cancel', style: 'cancel' },
    ]);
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
        ? [
            {
              text: 'Remove Photo',
              style: 'destructive' as const,
              onPress: () => {
                setAvatarUri(null);
                setAvatarPreviewUri(null);
              },
            },
          ]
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

    const trimmedPassword = password.trim();
    if (trimmedPassword.length < 6) {
      setErrorMessage('Create a password (at least 6 characters) so you can also sign in on Web & Desktop.');
      return;
    }
    if (trimmedPassword !== confirmPassword.trim()) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setIsInitializing(true);
    try {
      const trimmedSchool = school.trim();
      const trimmedDegree = degree.trim();
      const nextEducation = trimmedSchool
        ? [
            ...educationList,
            {
              id: `edu-${Date.now()}`,
              school: trimmedSchool,
              degree: trimmedDegree || undefined,
              startYear: eduStartYear.trim() || undefined,
              endYear: eduEndYear.trim() || undefined,
            },
          ]
        : educationList;

      await updateProfileDetails({
        fullName: trimmedName,
        username: cleanHandle || user?.username,
        password: trimmedPassword,
        phone: phone.trim() || undefined,
        ...(email.trim() ? { email: email.trim().toLowerCase() } : {}),
        aboutMe: about.trim() || 'Hey there! I am using MiniChat.',
        ...(location.trim() ? { location: location.trim() } : {}),
        ...(website.trim() ? { website: website.trim() } : {}),
        availabilityStatus,
        interests,
        ...(nextEducation.length > 0 ? { education: nextEducation } : {}),
        ...(socialLinks.length > 0 ? { socialLinks } : {}),
        ...(avatarUri ? { avatarUrl: avatarUri } : {}),
        ...(coverUri ? { coverUrl: coverUri } : {}),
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

  const topInset = Math.max(insets.top, 48);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[
        styles.screen,
        {
          backgroundColor: colors.background,
        },
      ]}
    >
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 24) + 16 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Edge-to-Edge Top Cover Banner (underneath title text at top) */}
        <View style={styles.heroMediaWrap}>
          <Pressable
            onPress={handleChooseCover}
            disabled={uploadingCover}
            style={({ pressed }) => [
              styles.coverBanner,
              {
                height: topInset + 134,
                backgroundColor: colors.card,
                opacity: pressed ? 0.92 : 1,
              },
            ]}
          >
            {coverPreviewUri ? (
              <>
                <Image
                  source={{ uri: coverPreviewUri }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={0}
                />
                <LinearGradient
                  colors={['rgba(0,0,0,0.48)', 'rgba(0,0,0,0.12)', 'rgba(0,0,0,0.32)']}
                  style={StyleSheet.absoluteFill}
                />
              </>
            ) : (
              <LinearGradient
                colors={
                  colors.scheme === 'dark'
                    ? [`${colors.primary}38`, '#132028']
                    : [`${colors.primary}28`, '#EFEAE2']
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
            )}

            {/* Title & Subtitle sitting cleanly at the top over the cover */}
            <View style={[styles.coverHeaderTextWrap, { paddingTop: topInset + 8 }]}>
              <Text style={[styles.title, { color: coverUri ? '#FFFFFF' : colors.foreground }]}>
                Profile info
              </Text>
              <Text
                style={[
                  styles.subtitle,
                  { color: coverUri ? 'rgba(255,255,255,0.86)' : colors.mutedForeground },
                ]}
              >
                Add your name, profile photo &amp; cover
              </Text>
            </View>

            <View style={styles.coverPill}>
              {uploadingCover ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="image-outline" size={13} color="#FFFFFF" />
                  <Text style={styles.coverPillText}>{coverUri ? 'Edit cover' : 'Add cover'}</Text>
                </>
              )}
            </View>
          </Pressable>

          {/* Left-Aligned Overlapping Squircle Profile Picture */}
          <Pressable
            onPress={handleChoosePhoto}
            disabled={uploadingAvatar}
            style={({ pressed }) => [
              styles.avatarSquircle,
              {
                backgroundColor: colors.card,
                borderColor: colors.background,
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
              <Ionicons name="camera" size={32} color={colors.mutedForeground} />
            )}
            <View style={[styles.camBadge, { backgroundColor: colors.primary }]}>
              {uploadingAvatar ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name={avatarUri ? 'pencil' : 'add'} size={14} color="#FFFFFF" />
              )}
            </View>
          </Pressable>
        </View>

        <View style={styles.content}>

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

          {/* 2-Column Flex: @Username + Phone/Email */}
          <View style={styles.flexRow}>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
                USERNAME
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

            {!user?.phone ? (
              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
                  PHONE (OPTIONAL)
                </Text>
                <View style={[styles.underlineInputWrap, { borderBottomColor: colors.border }]}>
                  <TextInput
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="+233 55..."
                    placeholderTextColor={colors.mutedForeground}
                    keyboardType="phone-pad"
                    style={[styles.textInput, { color: colors.foreground }]}
                  />
                </View>
              </View>
            ) : !hasRealEmail ? (
              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
                  EMAIL (BACKUPS)
                </Text>
                <View style={[styles.underlineInputWrap, { borderBottomColor: colors.border }]}>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@gmail.com"
                    placeholderTextColor={colors.mutedForeground}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[styles.textInput, { color: colors.foreground }]}
                  />
                </View>
              </View>
            ) : null}
          </View>

          {/* Create Password for Web & Desktop Login */}
          <View style={styles.flexRow}>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
                CREATE PASSWORD
              </Text>
              <View style={[styles.underlineInputWrap, { borderBottomColor: colors.border }]}>
                <TextInput
                  value={password}
                  onChangeText={(val) => {
                    setPassword(val);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="Min. 6 characters"
                  placeholderTextColor={colors.mutedForeground}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[styles.textInput, { color: colors.foreground }]}
                />
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setShowPassword((v) => !v);
                  }}
                  hitSlop={8}
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={colors.mutedForeground}
                  />
                </Pressable>
              </View>
            </View>

            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
                CONFIRM PASSWORD
              </Text>
              <View style={[styles.underlineInputWrap, { borderBottomColor: colors.border }]}>
                <TextInput
                  value={confirmPassword}
                  onChangeText={(val) => {
                    setConfirmPassword(val);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="Re-enter password"
                  placeholderTextColor={colors.mutedForeground}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[styles.textInput, { color: colors.foreground }]}
                />
              </View>
            </View>
          </View>
          <Text
            style={{
              fontSize: 12,
              color: colors.mutedForeground,
              marginTop: -10,
              marginBottom: 14,
            }}
          >
            Use this password with your @username or email to sign in on Web &amp; Desktop.
          </Text>

          {/* 2-Column Flex: Location (with GPS detect) + Website */}
          <View style={styles.flexRow}>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>LOCATION</Text>
              <View style={[styles.underlineInputWrap, { borderBottomColor: colors.border }]}>
                <TextInput
                  value={location}
                  onChangeText={setLocation}
                  placeholder="City, Country"
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.textInput, { color: colors.foreground }]}
                />
                <Pressable
                  onPress={() => {
                    if (detectingLoc) return;
                    Haptics.selectionAsync();
                    setDetectingLoc(true);
                    void detectDeviceLocation({ requestPermission: true })
                      .then((res) => {
                        if (res.data?.location) setLocation(res.data.location);
                      })
                      .finally(() => setDetectingLoc(false));
                  }}
                  hitSlop={8}
                  accessibilityLabel="Detect current location"
                >
                  {detectingLoc ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Ionicons name="locate-outline" size={18} color={colors.primary} />
                  )}
                </Pressable>
              </View>
            </View>

            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>WEBSITE</Text>
              <View style={[styles.underlineInputWrap, { borderBottomColor: colors.border }]}>
                <TextInput
                  value={website}
                  onChangeText={setWebsite}
                  placeholder="https://..."
                  placeholderTextColor={colors.mutedForeground}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[styles.textInput, { color: colors.foreground }]}
                />
              </View>
            </View>
          </View>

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

          {/* Availability Floating Popover (No duplicate top line — About already has bottom line) */}
          <View style={styles.availabilityRowWrap}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>AVAILABILITY</Text>
              <AvailabilityPopover
                value={availabilityStatus}
                onChange={setAvailabilityStatus}
                align="right"
              />
            </View>
          </View>

          {/* Interests & Topics (Matches Main Profile Page + Animated + Add) */}
          <View style={[styles.flatSection, { borderTopColor: colors.border }]}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>INTERESTS &amp; TOPICS</Text>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  animateLayout();
                  setShowInterestEditor((prev) => !prev);
                }}
                hitSlop={8}
              >
                <Text style={[styles.sectionAction, { color: colors.primary }]}>
                  {showInterestEditor ? 'Done' : '+ Add'}
                </Text>
              </Pressable>
            </View>

            {interests.length > 0 ? (
              <View style={styles.chipsFlexWrap}>
                {interests.map((topic) => (
                  <View
                    key={topic}
                    style={[
                      styles.chipPill,
                      {
                        backgroundColor: `${colors.primary}14`,
                        borderColor: `${colors.primary}30`,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                      },
                    ]}
                  >
                    <Text style={[styles.chipPillText, { color: colors.foreground }]}>{topic}</Text>
                    <Pressable
                      onPress={() => {
                        Haptics.selectionAsync();
                        animateLayout();
                        setInterests((prev) => prev.filter((item) => item !== topic));
                      }}
                      hitSlop={6}
                    >
                      <Ionicons name="close" size={13} color={colors.mutedForeground} />
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : !showInterestEditor ? (
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  animateLayout();
                  setShowInterestEditor(true);
                }}
                style={styles.emptyFlatRow}
              >
                <Ionicons name="rocket-outline" size={17} color={colors.mutedForeground} />
                <Text style={[styles.emptyFlatText, { color: colors.mutedForeground }]}>
                  Add your interests &amp; topics
                </Text>
                <Ionicons name="chevron-forward" size={15} color={colors.mutedForeground} />
              </Pressable>
            ) : null}

            {showInterestEditor && (
              <View style={styles.animatedEditorBox}>
                <View style={[styles.underlineInputWrap, { borderBottomColor: colors.border }]}>
                  <Ionicons name="rocket-outline" size={16} color={colors.primary} style={{ marginRight: 8 }} />
                  <TextInput
                    value={interestDraft}
                    onChangeText={setInterestDraft}
                    placeholder="Type an interest (e.g. Music, Tech)"
                    placeholderTextColor={colors.mutedForeground}
                    returnKeyType="done"
                    onSubmitEditing={() => {
                      const clean = interestDraft.trim();
                      if (!clean) return;
                      animateLayout();
                      if (!interests.includes(clean)) setInterests((prev) => [...prev, clean]);
                      setInterestDraft('');
                    }}
                    style={[styles.textInput, { color: colors.foreground, fontSize: 14.5 }]}
                  />
                  <Pressable
                    onPress={() => {
                      const clean = interestDraft.trim();
                      if (!clean) return;
                      Haptics.selectionAsync();
                      animateLayout();
                      if (!interests.includes(clean)) setInterests((prev) => [...prev, clean]);
                      setInterestDraft('');
                    }}
                    hitSlop={8}
                  >
                    <Ionicons name="add-circle" size={22} color={colors.primary} />
                  </Pressable>
                </View>
                <View style={styles.chipsFlexWrap}>
                  {STORY_TOPICS.filter((t) => !interests.includes(t.label)).map((topic) => (
                    <Pressable
                      key={topic.id}
                      onPress={() => {
                        Haptics.selectionAsync();
                        animateLayout();
                        setInterests((prev) => [...prev, topic.label]);
                      }}
                      style={[
                        styles.chipPill,
                        { backgroundColor: colors.card, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.chipPillText, { color: colors.foreground }]}>
                        + {topic.emoji} {topic.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
          </View>

          {/* Education (Matches Main Profile Page + Animated + Add) */}
          <View style={[styles.flatSection, { borderTopColor: colors.border }]}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>EDUCATION</Text>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  animateLayout();
                  setShowEducationEditor((prev) => !prev);
                }}
                hitSlop={8}
              >
                <Text style={[styles.sectionAction, { color: colors.primary }]}>
                  {showEducationEditor ? 'Done' : '+ Add'}
                </Text>
              </Pressable>
            </View>

            {educationList.length > 0 ? (
              <View style={{ gap: 8, marginTop: 6 }}>
                {educationList.map((edu) => (
                  <View key={edu.id} style={styles.savedItemRow}>
                    <Ionicons name="school-outline" size={17} color={colors.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.savedItemTitle, { color: colors.foreground }]}>{edu.school}</Text>
                      {Boolean(edu.degree || edu.startYear || edu.endYear) && (
                        <Text style={[styles.savedItemSub, { color: colors.mutedForeground }]}>
                          {[
                            edu.degree,
                            edu.startYear || edu.endYear
                              ? `${edu.startYear || ''}${edu.startYear && edu.endYear ? ' – ' : ''}${edu.endYear || ''}`
                              : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      )}
                    </View>
                    <Pressable
                      onPress={() => {
                        Haptics.selectionAsync();
                        animateLayout();
                        setEducationList((prev) => prev.filter((item) => item.id !== edu.id));
                      }}
                      hitSlop={8}
                    >
                      <Ionicons name="close-circle-outline" size={18} color={colors.mutedForeground} />
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : !showEducationEditor ? (
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  animateLayout();
                  setShowEducationEditor(true);
                }}
                style={styles.emptyFlatRow}
              >
                <Ionicons name="school-outline" size={17} color={colors.mutedForeground} />
                <Text style={[styles.emptyFlatText, { color: colors.mutedForeground }]}>
                  Add your school or university
                </Text>
                <Ionicons name="chevron-forward" size={15} color={colors.mutedForeground} />
              </Pressable>
            ) : null}

            {showEducationEditor && (
              <View style={styles.animatedEditorBox}>
                <View style={styles.flexRow}>
                  <View style={[styles.underlineInputWrap, { flex: 1, borderBottomColor: colors.border }]}>
                    <TextInput
                      value={school}
                      onChangeText={setSchool}
                      placeholder="School / University"
                      placeholderTextColor={colors.mutedForeground}
                      style={[styles.textInput, { color: colors.foreground, fontSize: 14.5 }]}
                    />
                  </View>
                  <View style={[styles.underlineInputWrap, { flex: 1, borderBottomColor: colors.border }]}>
                    <TextInput
                      value={degree}
                      onChangeText={setDegree}
                      placeholder="Degree / Field"
                      placeholderTextColor={colors.mutedForeground}
                      style={[styles.textInput, { color: colors.foreground, fontSize: 14.5 }]}
                    />
                  </View>
                </View>
                <View style={styles.flexRow}>
                  <View style={[styles.underlineInputWrap, { flex: 1, borderBottomColor: colors.border }]}>
                    <TextInput
                      value={eduStartYear}
                      onChangeText={setEduStartYear}
                      placeholder="Start year (e.g. 2020)"
                      placeholderTextColor={colors.mutedForeground}
                      keyboardType="number-pad"
                      maxLength={4}
                      style={[styles.textInput, { color: colors.foreground, fontSize: 14.5 }]}
                    />
                  </View>
                  <View style={[styles.underlineInputWrap, { flex: 1, borderBottomColor: colors.border }]}>
                    <TextInput
                      value={eduEndYear}
                      onChangeText={setEduEndYear}
                      placeholder="End / Present"
                      placeholderTextColor={colors.mutedForeground}
                      maxLength={10}
                      style={[styles.textInput, { color: colors.foreground, fontSize: 14.5 }]}
                    />
                  </View>
                  <Pressable
                    onPress={() => {
                      const cleanSchool = school.trim();
                      if (!cleanSchool) return;
                      Haptics.selectionAsync();
                      animateLayout();
                      setEducationList((prev) => [
                        ...prev,
                        {
                          id: `edu-${Date.now()}`,
                          school: cleanSchool,
                          degree: degree.trim() || undefined,
                          startYear: eduStartYear.trim() || undefined,
                          endYear: eduEndYear.trim() || undefined,
                        },
                      ]);
                      setSchool('');
                      setDegree('');
                      setEduStartYear('');
                      setEduEndYear('');
                    }}
                    style={{ alignSelf: 'center' }}
                    hitSlop={8}
                  >
                    <Ionicons name="add-circle" size={24} color={colors.primary} />
                  </Pressable>
                </View>
              </View>
            )}
          </View>

          {/* Social Links (Matches Main Profile Page + Animated + Add) */}
          <View style={[styles.flatSection, { borderTopColor: colors.border }]}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>SOCIAL LINKS</Text>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  animateLayout();
                  setShowSocialEditor((prev) => !prev);
                }}
                hitSlop={8}
              >
                <Text style={[styles.sectionAction, { color: colors.primary }]}>
                  {showSocialEditor ? 'Done' : '+ Add'}
                </Text>
              </Pressable>
            </View>

            {socialLinks.length > 0 ? (
              <View style={{ gap: 8, marginTop: 6 }}>
                {socialLinks.map((lnk, idx) => {
                  const meta = getSocialPlatformMeta(lnk.platform as any);
                  return (
                    <View key={`${lnk.url}-${idx}`} style={styles.savedItemRow}>
                      <Ionicons name={meta.icon as any} size={17} color={meta.color || colors.primary} />
                      <Text style={[styles.savedItemTitle, { color: colors.foreground, flex: 1 }]} numberOfLines={1}>
                        {lnk.url.replace(/^https?:\/\/(www\.)?/i, '')}
                      </Text>
                      <Pressable
                        onPress={() => {
                          Haptics.selectionAsync();
                          animateLayout();
                          setSocialLinks((prev) => prev.filter((_, i) => i !== idx));
                        }}
                        hitSlop={8}
                      >
                        <Ionicons name="close-circle-outline" size={18} color={colors.mutedForeground} />
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ) : !showSocialEditor ? (
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  animateLayout();
                  setShowSocialEditor(true);
                }}
                style={styles.emptyFlatRow}
              >
                <Ionicons name="link-outline" size={17} color={colors.mutedForeground} />
                <Text style={[styles.emptyFlatText, { color: colors.mutedForeground }]}>
                  Add your social links
                </Text>
                <Ionicons name="chevron-forward" size={15} color={colors.mutedForeground} />
              </Pressable>
            ) : null}

            {showSocialEditor && (
              <View style={styles.animatedEditorBox}>
                <View style={[styles.underlineInputWrap, { borderBottomColor: colors.border }]}>
                  <Ionicons name="link-outline" size={16} color={colors.primary} style={{ marginRight: 8 }} />
                  <TextInput
                    value={socialInput}
                    onChangeText={setSocialInput}
                    placeholder="Paste profile link (Instagram, X, GitHub...)"
                    placeholderTextColor={colors.mutedForeground}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="done"
                    onSubmitEditing={() => {
                      const trimmed = socialInput.trim();
                      if (!trimmed) return;
                      animateLayout();
                      const platform = detectSocialPlatform(trimmed);
                      setSocialLinks((prev) => [...prev, { platform, url: trimmed }]);
                      setSocialInput('');
                    }}
                    style={[styles.textInput, { color: colors.foreground, fontSize: 14.5 }]}
                  />
                  <Pressable
                    onPress={() => {
                      const trimmed = socialInput.trim();
                      if (!trimmed) return;
                      Haptics.selectionAsync();
                      animateLayout();
                      const platform = detectSocialPlatform(trimmed);
                      setSocialLinks((prev) => [...prev, { platform, url: trimmed }]);
                      setSocialInput('');
                    }}
                    hitSlop={8}
                  >
                    <Ionicons name="add-circle" size={22} color={colors.primary} />
                  </Pressable>
                </View>
              </View>
            )}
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
  screen: { flex: 1 },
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
    justifyContent: 'flex-start',
  },
  content: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingTop: 14,
    gap: 18,
  },
  coverHeaderTextWrap: {
    paddingHorizontal: 22,
    gap: 4,
    zIndex: 2,
  },
  title: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 25,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13.5,
  },
  heroMediaWrap: {
    width: '100%',
    alignItems: 'flex-start',
  },
  coverBanner: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  coverPill: {
    position: 'absolute',
    bottom: 12,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    zIndex: 3,
  },
  coverPillText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11.5,
  },
  avatarSquircle: {
    width: 96,
    height: 96,
    borderRadius: 22,
    borderWidth: 3.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -48,
    marginLeft: 22,
    position: 'relative',
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 4,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 18,
  },
  camBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 28,
    height: 28,
    borderRadius: 10,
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
  flexRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  chipsFlexWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  chipPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipPillText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  availabilityRowWrap: {
    width: '100%',
    paddingTop: 2,
  },
  flatSection: {
    width: '100%',
    borderTopWidth: 1.5,
    paddingTop: 14,
    gap: 6,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionAction: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  availabilityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  availabilityPillText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12.5,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dropdownMenu: {
    marginTop: 6,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  dropdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dropdownRowText: {
    flex: 1,
    fontFamily: 'Inter_500Medium',
    fontSize: 13.5,
  },
  emptyFlatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  emptyFlatText: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 13.5,
  },
  animatedEditorBox: {
    marginTop: 4,
    gap: 8,
  },
  savedItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  savedItemTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13.5,
  },
  savedItemSub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginTop: 1,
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
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 22,
    marginTop: 'auto',
    paddingTop: 32,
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
