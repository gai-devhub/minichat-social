import { Text, TextInput, useThemePreference } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Contacts from 'expo-contacts/legacy';
import * as ImagePicker from 'expo-image-picker';

import { MiniChatAppIcon, resolveAppIconId } from '@/components/common/AppIcons';
import { AvailabilityPopover } from '@/components/AvailabilityPopover';
import { FloatingSaveButton } from '@/components/FloatingSaveButton';
import { useActiveOccasion } from '@/components/common/SeasonalDecor';
import { StatusStory, StoryViewerModal } from '@/components/stories';
import { UserAvatar } from '@/components/common/UserAvatar';
import {
  EducationEntry,
  SocialLinkEntry,
  useAuth,
} from '@/context/auth-context';
import { normalizeServerMediaUrl, useChat } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { detectDeviceLocation } from '@/services/locationService';
import { matchPhoneContacts } from '@/services/socialService';
import {
  deleteStoryHighlight,
  fetchStoryHighlights,
  type StoryHighlightItem,
} from '@/services/storyService';
import { uploadMediaFile } from '@/services/uploadService';
import { shareProfileCard } from '@/utils/shareProfile';
import {
  detectSocialPlatform,
  formatSocialDisplayHost,
  getSocialPlatformMeta,
  normalizeSocialUrl,
  SOCIAL_PLATFORMS,
} from '@/utils/socialLinks';

const AVAILABILITY_OPTIONS = [
  { value: 'Show Active', label: 'Show Active', desc: 'Let others see when you are online', color: '#22C55E' },
  { value: 'Do Not Disturb', label: 'Do Not Disturb', desc: 'Mute notifications while focusing', color: '#EF4444' },
  { value: 'Away', label: 'Away', desc: 'Temporarily away from chat', color: '#F59E0B' },
  { value: 'Busy', label: 'Busy', desc: 'Occupied, may reply slowly', color: '#F97316' },
  { value: 'Appear Offline', label: 'Appear Offline', desc: 'Hide your active status', color: '#94A3B8' },
] as const;

const SUGGESTED_INTERESTS = [
  'Music',
  'Technology',
  'Travel',
  'Sports',
  'Gaming',
  'Art & Design',
  'Food',
  'Movies',
  'Fitness',
  'Photography',
  'Books',
  'Startups',
];

function getAvailabilityMeta(raw?: string | null) {
  const normalized = !raw || raw === 'Available' ? 'Show Active' : raw;
  return (
    AVAILABILITY_OPTIONS.find((opt) => opt.value.toLowerCase() === normalized.toLowerCase()) ?? {
      value: normalized,
      label: normalized,
      desc: 'Custom availability status',
      color: '#22C55E',
    }
  );
}

interface ProfileState {
  name: string;
  handle: string;
  avatarUrl: string;
  coverUrl: string;
  bio: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  availabilityStatus: string;
  interests: string[];
  education: EducationEntry[];
  socialLinks: SocialLinkEntry[];
}

export default function HubProfilePage() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 48);
  const { systemPrefs } = useThemePreference();
  const activeOccasion = useActiveOccasion();
  const { user, updateProfileDetails, refreshUser } = useAuth();
  const { conversations } = useChat();

  const [highlights, setHighlights] = useState<StoryHighlightItem[]>([]);
  const [highlightViewerStories, setHighlightViewerStories] = useState<StatusStory[]>([]);
  const [highlightViewerOpen, setHighlightViewerOpen] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void refreshUser();
      void fetchStoryHighlights(user?.avatarUrl || '').then(setHighlights);
    }, [refreshUser, user?.avatarUrl]),
  );

  const [profile, setProfile] = useState<ProfileState>({
    name: user?.fullName || '',
    handle: user?.username ? `@${user.username}` : '',
    avatarUrl: user?.avatarUrl || '',
    coverUrl: user?.coverUrl || '',
    bio: user?.aboutMe || '',
    email: user?.email || '',
    phone: user?.phone || '',
    location: user?.location || '',
    website: user?.website || '',
    availabilityStatus: getAvailabilityMeta(user?.availabilityStatus).value,
    interests: Array.isArray(user?.interests) ? user.interests : [],
    education: user?.education || [],
    socialLinks: user?.socialLinks || [],
  });

  useEffect(() => {
    if (!user) return;
    setProfile({
      name: user.fullName || '',
      handle: user.username ? `@${user.username}` : '',
      avatarUrl: user.avatarUrl || '',
      coverUrl: user.coverUrl || '',
      bio: user.aboutMe || '',
      email: user.email || '',
      phone: user.phone || '',
      location: user.location || '',
      website: user.website || '',
      availabilityStatus: getAvailabilityMeta(user.availabilityStatus).value,
      interests: Array.isArray(user.interests) ? user.interests : [],
      education: Array.isArray(user.education) ? user.education : [],
      socialLinks: Array.isArray(user.socialLinks) ? user.socialLinks : [],
    });
  }, [user]);

  const userGroups = useMemo(
    () =>
      conversations.filter(
        (c) => c.conversationType === 'group' || (Boolean(c.isTeam) && c.conversationType !== 'channel'),
      ),
    [conversations],
  );

  const userChannels = useMemo(
    () => conversations.filter((c) => c.conversationType === 'channel'),
    [conversations],
  );

  const communities = useMemo(
    () => [...userChannels, ...userGroups],
    [userChannels, userGroups],
  );

  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<ProfileState>(profile);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [onAppContactsCount, setOnAppContactsCount] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'web') return;
      let cancelled = false;
      (async () => {
        try {
          const perm = await Contacts.getPermissionsAsync();
          if (perm.status !== 'granted') return;
          const { data } = await Contacts.getContactsAsync({
            fields: [Contacts.Fields.PhoneNumbers],
          });
          const numbers = Array.from(
            new Set(
              (data || [])
                .flatMap((c) => (c.phoneNumbers || []).map((p) => (p.number || '').trim()))
                .filter(Boolean),
            ),
          );
          if (numbers.length === 0) {
            if (!cancelled) setOnAppContactsCount(0);
            return;
          }
          const matched = await matchPhoneContacts(numbers);
          const uniqueUserIds = new Set(
            Object.values(matched || {})
              .map((u) => u?.id)
              .filter(Boolean),
          );
          if (!cancelled) {
            setOnAppContactsCount(uniqueUserIds.size);
          }
        } catch {
          // ignore
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  // Education draft inputs inside Edit Modal
  const [showEduForm, setShowEduForm] = useState(false);
  const [eduSchool, setEduSchool] = useState('');
  const [eduDegree, setEduDegree] = useState('');
  const [eduYear, setEduYear] = useState('');

  // Social link draft inputs inside Edit Modal
  const [showSocialForm, setShowSocialForm] = useState(false);
  const [socialUrlDraft, setSocialUrlDraft] = useState('');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('instagram');

  // Inline Availability dropdown & Interests manager on My Profile
  const [availabilityDropdownOpen, setAvailabilityDropdownOpen] = useState(false);
  const [editAvailabilityDropdownOpen, setEditAvailabilityDropdownOpen] = useState(false);
  const [showInlineInterestInput, setShowInlineInterestInput] = useState(false);
  const [inlineInterestDraft, setInlineInterestDraft] = useState('');
  const [editInterestDraft, setEditInterestDraft] = useState('');

  // Modals & Monthly Phone Check-in (every 30 days)
  const [menuVisible, setMenuVisible] = useState(false);
  const [showPhoneCheck, setShowPhoneCheck] = useState(false);
  const [editingPhoneInline, setEditingPhoneInline] = useState(false);
  const [inlinePhoneDraft, setInlinePhoneDraft] = useState('');
  const [savingInlinePhone, setSavingInlinePhone] = useState(false);

  const PHONE_CHECK_KEY = '@minichat_phone_check_ts';
  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

  useEffect(() => {
    if (!profile.phone) {
      setShowPhoneCheck(false);
      return;
    }
    let active = true;
    AsyncStorage.getItem(PHONE_CHECK_KEY)
      .then((raw) => {
        if (!active) return;
        const last = raw ? Number(raw) : 0;
        if (!last || Date.now() - last >= THIRTY_DAYS_MS) {
          setShowPhoneCheck(true);
        } else {
          setShowPhoneCheck(false);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [profile.phone]);

  const handleConfirmPhoneYes = async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setShowPhoneCheck(false);
    setEditingPhoneInline(false);
    await AsyncStorage.setItem(PHONE_CHECK_KEY, String(Date.now())).catch(() => {});
  };

  const handleSaveInlinePhone = async () => {
    const cleaned = inlinePhoneDraft.trim();
    if (!cleaned || savingInlinePhone) return;
    setSavingInlinePhone(true);
    try {
      await updateProfileDetails({ phone: cleaned });
      setProfile((prev) => ({ ...prev, phone: cleaned }));
      await AsyncStorage.setItem(PHONE_CHECK_KEY, String(Date.now())).catch(() => {});
      setEditingPhoneInline(false);
      setShowPhoneCheck(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      Alert.alert(
        'Could not update phone number',
        err instanceof Error ? err.message : 'Please try again.',
      );
    } finally {
      setSavingInlinePhone(false);
    }
  };

  const handleDetectLocation = async (target: 'profile' | 'edit') => {
    if (detectingLocation) return;
    Haptics.selectionAsync();
    setDetectingLocation(true);
    try {
      const result = await detectDeviceLocation({ requestPermission: true });
      if (!result.data?.location) {
        Alert.alert(
          'Location',
          result.error || 'Could not detect your current location.',
        );
        return;
      }
      const detected = result.data.location;
      if (target === 'edit') {
        setEditForm((prev) => ({ ...prev, location: detected }));
      } else {
        setProfile((prev) => ({ ...prev, location: detected }));
        await updateProfileDetails({ location: detected });
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      Alert.alert(
        'Could not update location',
        err instanceof Error ? err.message : 'Please try again.',
      );
    } finally {
      setDetectingLocation(false);
    }
  };

  const handleOpenEdit = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setEditForm(profile);
    setEditAvailabilityDropdownOpen(false);
    setEditInterestDraft('');
    setShowEduForm(false);
    setEduSchool('');
    setEduDegree('');
    setEduYear('');
    setShowSocialForm(false);
    setSocialUrlDraft('');
    setSelectedPlatform('instagram');
    setIsEditing(true);
  };

  const handleSelectAvailability = async (nextStatus: string) => {
    Haptics.selectionAsync();
    const prevStatus = profile.availabilityStatus;
    setAvailabilityDropdownOpen(false);
    if (nextStatus === prevStatus) return;
    setProfile((prev) => ({ ...prev, availabilityStatus: nextStatus }));
    try {
      await updateProfileDetails({ availabilityStatus: nextStatus });
    } catch (err) {
      setProfile((prev) => ({ ...prev, availabilityStatus: prevStatus }));
      Alert.alert(
        'Could not update availability',
        err instanceof Error ? err.message : 'Please try again.',
      );
    }
  };

  const handleAddInlineInterest = async (rawValue?: string) => {
    const cleaned = (rawValue ?? inlineInterestDraft).trim();
    if (!cleaned) return;
    if (profile.interests.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
      setInlineInterestDraft('');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const prevInterests = profile.interests;
    const nextInterests = [...prevInterests, cleaned];
    setProfile((prev) => ({ ...prev, interests: nextInterests }));
    if (rawValue === undefined) setInlineInterestDraft('');
    try {
      await updateProfileDetails({ interests: nextInterests });
    } catch (err) {
      setProfile((prev) => ({ ...prev, interests: prevInterests }));
      Alert.alert(
        'Could not save interest',
        err instanceof Error ? err.message : 'Please try again.',
      );
    }
  };

  const handleRemoveInlineInterest = async (interestToRemove: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const prevInterests = profile.interests;
    const nextInterests = prevInterests.filter((item) => item !== interestToRemove);
    setProfile((prev) => ({ ...prev, interests: nextInterests }));
    try {
      await updateProfileDetails({ interests: nextInterests });
    } catch (err) {
      setProfile((prev) => ({ ...prev, interests: prevInterests }));
      Alert.alert(
        'Could not remove interest',
        err instanceof Error ? err.message : 'Please try again.',
      );
    }
  };

  const handleAddEditInterest = (rawValue?: string) => {
    const cleaned = (rawValue ?? editInterestDraft).trim();
    if (!cleaned) return;
    if (editForm.interests.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
      setEditInterestDraft('');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditForm((prev) => ({ ...prev, interests: [...prev.interests, cleaned] }));
    if (rawValue === undefined) setEditInterestDraft('');
  };

  const handleRemoveEditInterest = (interestToRemove: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditForm((prev) => ({
      ...prev,
      interests: prev.interests.filter((item) => item !== interestToRemove),
    }));
  };

  const pickAndUploadImage = async (
    kind: 'avatar' | 'cover',
    immediateSave: boolean,
  ) => {
    Haptics.selectionAsync();
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: kind === 'avatar' ? [1, 1] : [16, 9],
        quality: 0.85,
      });
      if (result.canceled || result.assets.length === 0) return;

      const localUri = result.assets[0].uri;
      if (kind === 'avatar') setUploadingAvatar(true);
      else setUploadingCover(true);

      try {
        const uploadedUrl = await uploadMediaFile(localUri, { folder: 'avatars' });
        if (immediateSave) {
          await updateProfileDetails(
            kind === 'avatar' ? { avatarUrl: uploadedUrl } : { coverUrl: uploadedUrl },
          );
          setProfile((prev) =>
            kind === 'avatar'
              ? { ...prev, avatarUrl: uploadedUrl }
              : { ...prev, coverUrl: uploadedUrl },
          );
        } else {
          setEditForm((prev) =>
            kind === 'avatar'
              ? { ...prev, avatarUrl: uploadedUrl }
              : { ...prev, coverUrl: uploadedUrl },
          );
        }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (e) {
        Alert.alert(
          kind === 'avatar' ? 'Could not upload profile photo' : 'Could not upload cover photo',
          e instanceof Error ? e.message : 'Please try again when the server is available.',
        );
      } finally {
        if (kind === 'avatar') setUploadingAvatar(false);
        else setUploadingCover(false);
      }
    } catch {
      Alert.alert('Photo', 'Could not open photo library.');
    }
  };

  const handleAddEducation = () => {
    const school = eduSchool.trim();
    if (!school) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditForm((prev) => ({
      ...prev,
      education: [
        ...prev.education,
        {
          school,
          degree: eduDegree.trim() || undefined,
          year: eduYear.trim() || undefined,
        },
      ],
    }));
    setEduSchool('');
    setEduDegree('');
    setEduYear('');
    setShowEduForm(false);
  };

  const handleRemoveEducation = (index: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditForm((prev) => ({
      ...prev,
      education: prev.education.filter((_, idx) => idx !== index),
    }));
  };

  const handleSocialUrlChange = (text: string) => {
    setSocialUrlDraft(text);
    const detected = detectSocialPlatform(text);
    if (detected !== 'website' || text.includes('.')) {
      setSelectedPlatform(detected);
    }
  };

  const handleAddSocialLink = () => {
    const normalized = normalizeSocialUrl(socialUrlDraft);
    if (!normalized) return;
    const detected = detectSocialPlatform(normalized);
    const platform = detected !== 'website' ? detected : selectedPlatform;
    const meta = getSocialPlatformMeta(platform, normalized);

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditForm((prev) => {
      const next = prev.socialLinks.filter(
        (item) => item.url.toLowerCase() !== normalized.toLowerCase(),
      );
      return {
        ...prev,
        socialLinks: [...next, { platform: meta.id, url: normalized, label: meta.label }],
      };
    });
    setSocialUrlDraft('');
    setShowSocialForm(false);
  };

  const handleRemoveSocialLink = (index: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditForm((prev) => ({
      ...prev,
      socialLinks: prev.socialLinks.filter((_, idx) => idx !== index),
    }));
  };

  const handleSaveEdit = async () => {
    if (savingProfile) return;
    setSavingProfile(true);
    try {
      await updateProfileDetails({
        fullName: editForm.name.trim(),
        username: editForm.handle.replace(/^@/, '').trim(),
        avatarUrl: editForm.avatarUrl,
        coverUrl: editForm.coverUrl,
        aboutMe: editForm.bio.trim(),
        location: editForm.location.trim(),
        phone: editForm.phone.trim(),
        email: editForm.email.trim(),
        website: editForm.website.trim(),
        availabilityStatus: editForm.availabilityStatus,
        interests: editForm.interests,
        education: editForm.education,
        socialLinks: editForm.socialLinks,
      });
      setProfile(editForm);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setIsEditing(false);
    } catch (err) {
      Alert.alert(
        'Could not save profile',
        err instanceof Error ? err.message : 'Please try again.',
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleOpenSocialUrl = async (rawUrl: string) => {
    Haptics.selectionAsync();
    const url = normalizeSocialUrl(rawUrl);
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert('Cannot open link', url);
      }
    } catch {
      Alert.alert('Cannot open link', url);
    }
  };

  const handleShareProfile = async () => {
    Haptics.selectionAsync();
    try {
      await shareProfileCard({
        fullName: profile.name || 'MiniChat User',
        username: profile.handle || '@user',
        aboutMe: profile.bio || undefined,
      });
    } catch {
      // ignore
    }
  };

  const coverHeight = topInset + 156;
  const isDark = colors.scheme === 'dark';
  const currentAvailability = getAvailabilityMeta(profile.availabilityStatus);
  const editAvailability = getAvailabilityMeta(editForm.availabilityStatus);
  const availableInlineSuggestions = useMemo(
    () =>
      SUGGESTED_INTERESTS.filter(
        (topic) => !profile.interests.some((existing) => existing.toLowerCase() === topic.toLowerCase()),
      ),
    [profile.interests],
  );
  const availableEditSuggestions = useMemo(
    () =>
      SUGGESTED_INTERESTS.filter(
        (topic) => !editForm.interests.some((existing) => existing.toLowerCase() === topic.toLowerCase()),
      ),
    [editForm.interests],
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: insets.bottom + 44 }}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Full-bleed Cover / Background Image */}
        <View style={[styles.coverContainer, { height: coverHeight }]}>
          {profile.coverUrl ? (
            <Image
              source={{ uri: normalizeServerMediaUrl(profile.coverUrl) || profile.coverUrl }}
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
            colors={['rgba(0,0,0,0.36)', 'rgba(0,0,0,0.05)', 'rgba(0,0,0,0.52)']}
            locations={[0, 0.45, 1]}
            style={StyleSheet.absoluteFill}
          />

          {/* Floating Top Controls */}
          <View style={[styles.floatingTopBar, { paddingTop: topInset }]}>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.back();
              }}
              style={({ pressed }) => [styles.glassCircleBtn, { opacity: pressed ? 0.7 : 1 }]}
              hitSlop={8}
            >
              <Ionicons name="chevron-back" size={22} color={colors.primary} />
            </Pressable>

            <View style={styles.floatingRightGroup}>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push('/account/qr-code' as any);
                }}
                style={({ pressed }) => [styles.glassCircleBtn, { opacity: pressed ? 0.7 : 1 }]}
                hitSlop={6}
              >
                <Ionicons name="qr-code-outline" size={18} color={colors.primary} />
              </Pressable>

              <Pressable
                onPress={() => void handleShareProfile()}
                style={({ pressed }) => [styles.glassCircleBtn, { opacity: pressed ? 0.7 : 1 }]}
                hitSlop={6}
              >
                <Ionicons name="share-outline" size={18} color={colors.primary} />
              </Pressable>

              <Pressable
                onPress={handleOpenEdit}
                style={({ pressed }) => [styles.glassCircleBtn, { opacity: pressed ? 0.7 : 1 }]}
                hitSlop={6}
                accessibilityLabel="Edit profile"
              >
                <Ionicons name="pencil" size={18} color={colors.primary} />
              </Pressable>

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setMenuVisible(true);
                }}
                style={({ pressed }) => [styles.glassCircleBtn, { opacity: pressed ? 0.7 : 1 }]}
                hitSlop={6}
              >
                <Ionicons name="ellipsis-horizontal" size={18} color={colors.primary} />
              </Pressable>
            </View>
          </View>

          {/* Cover Upload Pill */}
          <Pressable
            onPress={() => void pickAndUploadImage('cover', true)}
            disabled={uploadingCover}
            style={({ pressed }) => [
              styles.changeCoverBtn,
              { opacity: pressed ? 0.75 : 1 },
            ]}
          >
            {uploadingCover ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="camera-outline" size={13} color="#FFFFFF" />
                <Text style={styles.changeCoverText}>
                  {profile.coverUrl ? 'Edit cover' : 'Add cover'}
                </Text>
              </>
            )}
          </Pressable>
        </View>

        {/* 2. Squircle Profile Picture & Identity (No Cards) */}
        <View style={styles.contentPad}>
          <View style={styles.avatarRow}>
            <Pressable
              onPress={() => void pickAndUploadImage('avatar', true)}
              disabled={uploadingAvatar}
              style={styles.squircleAvatarRing}
            >
              <View
                style={[
                  styles.squircleAvatarFrame,
                  { borderColor: colors.background, backgroundColor: colors.card },
                ]}
              >
                <UserAvatar
                  url={profile.avatarUrl}
                  name={profile.name || 'User'}
                  size={84}
                  shape="squircle"
                  borderRadius={18}
                  showStatusDot={false}
                />
              </View>
              <View style={[styles.avatarCameraBadge, { backgroundColor: colors.primary, borderColor: colors.background }]}>
                {uploadingAvatar ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="camera" size={13} color="#FFFFFF" />
                )}
              </View>
            </Pressable>

            <View style={styles.availabilityUnderCover}>
              <AvailabilityPopover
                value={profile.availabilityStatus}
                onChange={(val) => void handleSelectAvailability(val)}
                align="right"
              />
            </View>
          </View>

          <View style={styles.nameBlock}>
            <Text style={[styles.displayName, { color: colors.foreground }]}>
              {profile.name || 'Your Name'}
            </Text>
            <View style={styles.metaInlineRow}>
              <Text style={[styles.handleText, { color: colors.primary }]} numberOfLines={1}>
                {profile.handle || '@username'}
              </Text>
              {Boolean(profile.location) && (
                <>
                  <Text style={[styles.dotSep, { color: colors.mutedForeground }]}>·</Text>
                  <View style={styles.metaLocationWrap}>
                    <Ionicons name="location-outline" size={13} color={colors.mutedForeground} />
                    <Text
                      style={[styles.metaInlineText, { color: colors.mutedForeground }]}
                      numberOfLines={1}
                      ellipsizeMode="tail"
                    >
                      {profile.location}
                    </Text>
                  </View>
                </>
              )}
            </View>
          </View>
        </View>

        <View style={[styles.bioSection, { borderTopColor: colors.border }]}>
          <Text style={[styles.bioLabel, { color: colors.primary }]}>BIO</Text>
          <Text style={[styles.bioText, { color: profile.bio ? colors.foreground : colors.mutedForeground }]}>
            {profile.bio || 'Hey there! I am using MiniChat.'}
          </Text>
        </View>

        {/* 3. Social Accounts Icon Strip (Icons Only, Borderless) */}
        <View style={[styles.socialsSection, { borderTopColor: colors.border }]}>
          <View style={styles.socialsRow}>
            {profile.socialLinks.map((item, idx) => {
              const meta = getSocialPlatformMeta(item.platform, item.url);
              const iconColor =
                isDark && (meta.color === '#111827' || meta.color === '#24292F')
                  ? '#F8FAFC'
                  : meta.color;
              return (
                <Pressable
                  key={`${item.platform}-${idx}`}
                  onPress={() => void handleOpenSocialUrl(item.url)}
                  accessibilityLabel={meta.label}
                  style={({ pressed }) => [
                    styles.socialIconBtn,
                    {
                      backgroundColor: `${iconColor}16`,
                      opacity: pressed ? 0.7 : 1,
                      transform: [{ scale: pressed ? 0.94 : 1 }],
                    },
                  ]}
                >
                  <Ionicons name={meta.icon} size={20} color={iconColor} />
                </Pressable>
              );
            })}

            <Pressable
              onPress={handleOpenEdit}
              style={({ pressed }) => [styles.socialAddInline, { opacity: pressed ? 0.7 : 1 }]}
              hitSlop={6}
            >
              <Ionicons name="add-circle-outline" size={18} color={colors.primary} />
              {profile.socialLinks.length === 0 && (
                <Text style={[styles.socialAddText, { color: colors.primary }]}>
                  Add social accounts
                </Text>
              )}
            </Pressable>
          </View>
        </View>

        {/* 4. Flat Flex Stats Strip */}
        <View
          style={[
            styles.statsStrip,
            { borderTopColor: colors.border, borderBottomColor: colors.border },
          ]}
        >
          <View style={styles.statCell}>
            <Text style={[styles.statNumber, { color: colors.foreground }]}>
              {Math.max(onAppContactsCount ?? 0, user?.peopleConnectedCount ?? 0)}
            </Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Contacts</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
          <View style={styles.statCell}>
            <Text style={[styles.statNumber, { color: colors.foreground }]}>
              {userGroups.length}
            </Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Groups</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
          <View style={styles.statCell}>
            <Text style={[styles.statNumber, { color: colors.foreground }]}>
              {userChannels.length}
            </Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Channels</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
          <View style={styles.statCell}>
            <Text style={[styles.statNumber, { color: colors.foreground }]}>
              {user?.messagesSentCount ?? 0}
            </Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Messages</Text>
          </View>
        </View>

        {/* 5. Two-Column Flexbox Details (No Cards!) */}
        <View style={[styles.flatSection, { borderBottomColor: colors.border }]}>
          <Text style={[styles.sectionEyebrow, { color: colors.primary }]}>PERSONAL INFO</Text>
          <View style={styles.flexGrid}>
            <View style={styles.flexGridRow}>
              {Boolean(profile.phone) && (
                <View style={styles.flexGridItemLeft}>
                  <View style={styles.flexItemHeader}>
                    <Ionicons name="call-outline" size={14} color={colors.mutedForeground} />
                    <Text style={[styles.flexItemLabel, { color: colors.mutedForeground }]}>Mobile</Text>
                  </View>
                  <Text style={[styles.flexItemValue, { color: colors.foreground }]} numberOfLines={1}>
                    {profile.phone}
                  </Text>
                </View>
              )}

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push('/account/qr-code' as any);
                }}
                style={profile.phone ? styles.flexGridItemRight : styles.flexGridItemLeft}
              >
                <View style={styles.flexItemHeader}>
                  <Ionicons name="at-outline" size={14} color={colors.mutedForeground} />
                  <Text style={[styles.flexItemLabel, { color: colors.mutedForeground }]}>Username</Text>
                  <Ionicons name="qr-code-outline" size={13} color={colors.mutedForeground} style={{ marginLeft: 4 }} />
                </View>
                <Text
                  style={[
                    styles.flexItemValue,
                    { color: colors.foreground },
                  ]}
                  numberOfLines={1}
                >
                  {profile.handle || '@username'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.flexGridRow}>
              {Boolean(profile.email) && (
                <View style={styles.flexGridItemLeft}>
                  <View style={styles.flexItemHeader}>
                    <Ionicons name="mail-outline" size={14} color={colors.mutedForeground} />
                    <Text style={[styles.flexItemLabel, { color: colors.mutedForeground }]}>Email</Text>
                  </View>
                  <Text style={[styles.flexItemValue, { color: colors.foreground }]} numberOfLines={1}>
                    {profile.email}
                  </Text>
                </View>
              )}

              <Pressable
                onPress={() => void handleDetectLocation('profile')}
                disabled={detectingLocation}
                style={profile.email ? styles.flexGridItemRight : styles.flexGridItemLeft}
                accessibilityLabel="Detect current location"
              >
                <View style={styles.flexItemHeader}>
                  <Ionicons name="location-outline" size={14} color={colors.mutedForeground} />
                  <Text style={[styles.flexItemLabel, { color: colors.mutedForeground }]}>Location</Text>
                  {detectingLocation ? (
                    <ActivityIndicator size="small" color={colors.primary} style={{ marginLeft: 4, transform: [{ scale: 0.7 }] }} />
                  ) : (
                    <Ionicons name="locate-outline" size={13} color={colors.mutedForeground} style={{ marginLeft: 4 }} />
                  )}
                </View>
                <Text
                  style={[
                    styles.flexItemValue,
                    { color: profile.location ? colors.foreground : colors.primary },
                  ]}
                  numberOfLines={1}
                >
                  {detectingLocation ? 'Detecting…' : profile.location || 'Use current location'}
                </Text>
              </Pressable>
            </View>

            {Boolean(profile.website) && (
              <Pressable
                onPress={() => void handleOpenSocialUrl(profile.website)}
                style={styles.flexGridItemFull}
              >
                <View style={styles.flexItemHeader}>
                  <Ionicons name="globe-outline" size={14} color={colors.mutedForeground} />
                  <Text style={[styles.flexItemLabel, { color: colors.mutedForeground }]}>Website</Text>
                </View>
                <Text style={[styles.flexItemValue, { color: colors.primary }]} numberOfLines={1}>
                  {formatSocialDisplayHost(profile.website)}
                </Text>
              </Pressable>
            )}
          </View>

          {/* Monthly Phone Number Check-in */}
          {showPhoneCheck && Boolean(profile.phone) && (
            <View style={[styles.phoneCheckStrip, { borderTopColor: colors.border }]}>
              {editingPhoneInline ? (
                <View style={[styles.phoneInlineEditRow, { borderBottomColor: colors.border }]}>
                  <Ionicons name="call-outline" size={16} color={colors.primary} />
                  <TextInput
                    style={[styles.phoneInlineInput, { color: colors.foreground }]}
                    value={inlinePhoneDraft}
                    onChangeText={setInlinePhoneDraft}
                    placeholder="Enter new phone number"
                    placeholderTextColor={colors.mutedForeground}
                    keyboardType="phone-pad"
                    autoFocus
                  />
                  <Pressable
                    onPress={() => setEditingPhoneInline(false)}
                    hitSlop={8}
                    style={{ paddingHorizontal: 4 }}
                  >
                    <Ionicons name="close" size={18} color={colors.mutedForeground} />
                  </Pressable>
                  <Pressable
                    onPress={() => void handleSaveInlinePhone()}
                    disabled={savingInlinePhone || !inlinePhoneDraft.trim()}
                    style={[
                      styles.inlineAddBtn,
                      {
                        backgroundColor: inlinePhoneDraft.trim() ? colors.primary : colors.border,
                        marginBottom: 0,
                      },
                    ]}
                  >
                    {savingInlinePhone ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                    )}
                  </Pressable>
                </View>
              ) : (
                <View style={styles.phoneCheckRow}>
                  <Text style={[styles.phoneCheckText, { color: colors.mutedForeground }]}>
                    Still using <Text style={{ color: colors.foreground, fontWeight: '600' }}>{profile.phone}</Text>?
                  </Text>
                  <View style={styles.phoneCheckActions}>
                    <Pressable onPress={() => void handleConfirmPhoneYes()} hitSlop={8}>
                      <Text style={[styles.phoneCheckYes, { color: colors.primary }]}>Yes</Text>
                    </Pressable>
                    <Text style={{ color: colors.border }}>·</Text>
                    <Pressable
                      onPress={() => {
                        Haptics.selectionAsync();
                        setInlinePhoneDraft(profile.phone);
                        setEditingPhoneInline(true);
                      }}
                      hitSlop={8}
                    >
                      <Text style={[styles.phoneCheckNo, { color: colors.mutedForeground }]}>Update</Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Story Highlights (Instagram-style permanent circles) */}
        <View style={[styles.flatSection, { borderBottomColor: colors.border }]}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionEyebrow, { color: colors.primary, marginBottom: 0 }]}>
              STORY HIGHLIGHTS
            </Text>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/(tabs)/stories' as any);
              }}
              hitSlop={8}
            >
              <Text style={[styles.sectionAction, { color: colors.primary }]}>+ New</Text>
            </Pressable>
          </View>

          {highlights.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 14, paddingVertical: 2 }}
            >
              {highlights.map((h) => (
                <Pressable
                  key={h.id}
                  onPress={() => {
                    if (h.stories.length > 0) {
                      Haptics.selectionAsync();
                      setHighlightViewerStories(h.stories);
                      setHighlightViewerOpen(true);
                    } else {
                      Alert.alert(h.title, 'No active stories in this highlight yet.');
                    }
                  }}
                  onLongPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    Alert.alert('Delete Highlight', `Remove "${h.title}" from your profile?`, [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: () => {
                          void deleteStoryHighlight(h.id).then((ok) => {
                            if (ok) setHighlights((prev) => prev.filter((item) => item.id !== h.id));
                          });
                        },
                      },
                    ]);
                  }}
                  style={{ width: 68, alignItems: 'center', gap: 5 }}
                >
                  <View
                    style={{
                      width: 62,
                      height: 62,
                      borderRadius: 14,
                      borderWidth: 1.5,
                      borderColor: colors.primary,
                      padding: 2,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <UserAvatar
                      url={h.coverUrl || profile.avatarUrl}
                      name={h.title}
                      size={54}
                      shape="squircle"
                      showStatusDot={false}
                    />
                  </View>
                  <Text style={{ fontSize: 11.5, fontWeight: '600', color: colors.foreground }} numberOfLines={1}>
                    {h.title}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/(tabs)/stories' as any);
              }}
              style={styles.emptyFlatRow}
            >
              <Ionicons name="bookmark-outline" size={18} color={colors.mutedForeground} />
              <Text style={[styles.emptyFlatText, { color: colors.mutedForeground }]}>
                Pin favorite stories as Highlights on your profile
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
            </Pressable>
          )}
        </View>

        {/* 6. Interests & Topics (Inline Add + Chips) */}
        <View style={[styles.flatSection, { borderBottomColor: colors.border }]}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionEyebrow, { color: colors.primary, marginBottom: 0 }]}>
              INTERESTS &amp; TOPICS
            </Text>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setShowInlineInterestInput((prev) => !prev);
              }}
              hitSlop={8}
            >
              <Text style={[styles.sectionAction, { color: colors.primary }]}>
                {showInlineInterestInput ? 'Done' : '+ Add'}
              </Text>
            </Pressable>
          </View>

          {profile.interests.length > 0 ? (
            <View style={styles.interestsWrap}>
              {profile.interests.map((topic) => (
                <View
                  key={topic}
                  style={[
                    styles.interestChip,
                    {
                      backgroundColor: `${colors.primary}14`,
                      borderColor: `${colors.primary}30`,
                    },
                  ]}
                >
                  <Text style={[styles.interestChipText, { color: colors.foreground }]}>{topic}</Text>
                  <Pressable
                    onPress={() => void handleRemoveInlineInterest(topic)}
                    hitSlop={6}
                    accessibilityLabel={`Remove ${topic}`}
                  >
                    <Ionicons name="close" size={13} color={colors.mutedForeground} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : !showInlineInterestInput ? (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setShowInlineInterestInput(true);
              }}
              style={styles.emptyFlatRow}
            >
              <Ionicons name="rocket-outline" size={18} color={colors.mutedForeground} />
              <Text style={[styles.emptyFlatText, { color: colors.mutedForeground }]}>
                Add your interests &amp; topics
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
            </Pressable>
          ) : null}

          {showInlineInterestInput && (
            <View style={styles.interestEditorBox}>
              <View style={[styles.interestInputRow, { borderBottomColor: colors.border }]}>
                <Ionicons name="rocket-outline" size={16} color={colors.primary} />
                <TextInput
                  style={[styles.interestInput, { color: colors.foreground }]}
                  value={inlineInterestDraft}
                  onChangeText={setInlineInterestDraft}
                  placeholder="Type an interest (e.g. Music, Tech, Travel)"
                  placeholderTextColor={colors.mutedForeground}
                  returnKeyType="done"
                  onSubmitEditing={() => void handleAddInlineInterest()}
                />
                <Pressable
                  onPress={() => void handleAddInlineInterest()}
                  disabled={!inlineInterestDraft.trim()}
                  style={[
                    styles.inlineAddBtn,
                    {
                      backgroundColor: inlineInterestDraft.trim() ? colors.primary : colors.border,
                      marginBottom: 0,
                    },
                  ]}
                >
                  <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                </Pressable>
              </View>

              {availableInlineSuggestions.length > 0 && (
                <View style={styles.suggestedInterestsWrap}>
                  {availableInlineSuggestions.slice(0, 8).map((topic) => (
                    <Pressable
                      key={topic}
                      onPress={() => void handleAddInlineInterest(topic)}
                      style={({ pressed }) => [
                        styles.suggestedChip,
                        {
                          borderColor: colors.border,
                          backgroundColor: pressed ? colors.card : 'transparent',
                        },
                      ]}
                    >
                      <Ionicons name="add" size={13} color={colors.primary} />
                      <Text style={[styles.suggestedChipText, { color: colors.mutedForeground }]}>
                        {topic}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          )}
        </View>

        {/* 7. Education (Borderless Flex List) */}
        <View style={[styles.flatSection, { borderBottomColor: colors.border }]}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionEyebrow, { color: colors.primary, marginBottom: 0 }]}>EDUCATION</Text>
            <Pressable onPress={handleOpenEdit} hitSlop={8}>
              <Text style={[styles.sectionAction, { color: colors.primary }]}>
                {profile.education.length > 0 ? 'Edit' : '+ Add'}
              </Text>
            </Pressable>
          </View>

          {profile.education.length > 0 ? (
            <View style={styles.flatList}>
              {profile.education.map((edu, idx) => (
                <View
                  key={`${edu.school}-${idx}`}
                  style={[
                    styles.flatRow,
                    idx < profile.education.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: colors.border,
                    },
                  ]}
                >
                  <Ionicons name="school-outline" size={19} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.flatRowTitle, { color: colors.foreground }]}>
                      {edu.school}
                    </Text>
                    {(edu.degree || edu.year) && (
                      <Text style={[styles.flatRowSub, { color: colors.mutedForeground }]}>
                        {[edu.degree, edu.year].filter(Boolean).join(' · ')}
                      </Text>
                    )}
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <Pressable onPress={handleOpenEdit} style={styles.emptyFlatRow}>
              <Ionicons name="school-outline" size={18} color={colors.mutedForeground} />
              <Text style={[styles.emptyFlatText, { color: colors.mutedForeground }]}>
                Add your school, university, or degree
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
            </Pressable>
          )}
        </View>

        {/* 7. Groups & Channels (Borderless Flex Section) */}
        <View style={styles.flatSectionNoBorder}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionEyebrow, { color: colors.primary, marginBottom: 0 }]}>
              GROUPS &amp; CHANNELS
            </Text>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/(tabs)/channels' as any);
              }}
              hitSlop={8}
            >
              <Text style={[styles.sectionAction, { color: colors.primary }]}>Explore</Text>
            </Pressable>
          </View>

          {communities.length > 0 ? (
            <View style={styles.flatList}>
              {communities.map((item, idx) => {
                const isChannel = item.conversationType === 'channel';
                const isOfficialMiniChat = Boolean(
                  isChannel &&
                    (item.username?.replace(/^@/, '').toLowerCase() === 'minichat' ||
                      item.name?.trim().toLowerCase() === 'minichat updates'),
                );
                const memberCount = item.teamMembers?.length ?? 0;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      Haptics.selectionAsync();
                      router.push(`/chat/${item.id}` as any);
                    }}
                    style={({ pressed }) => [
                      styles.flatRow,
                      idx < communities.length - 1 && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: colors.border,
                      },
                      { opacity: pressed ? 0.7 : 1 },
                    ]}
                  >
                    {isOfficialMiniChat ? (
                      <MiniChatAppIcon
                        iconId={resolveAppIconId(systemPrefs.appIcon ?? 'auto', activeOccasion?.id ?? null)}
                        size={40}
                      />
                    ) : isChannel && !item.avatarUrl ? (
                      <View
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 10,
                          backgroundColor: colors.primary + '1C',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Ionicons name="megaphone" size={19} color={colors.primary} />
                      </View>
                    ) : (
                      <UserAvatar
                        url={item.avatarUrl}
                        name={item.name}
                        size={40}
                        shape="squircle"
                        showStatusDot={false}
                      />
                    )}
                    <View style={{ flex: 1 }}>
                      <View style={styles.communityTitleRow}>
                        <Text style={[styles.flatRowTitle, { color: colors.foreground }]} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Ionicons
                          name={isChannel ? 'megaphone-outline' : 'people-outline'}
                          size={13}
                          color={colors.primary}
                        />
                      </View>
                      <Text style={[styles.flatRowSub, { color: colors.mutedForeground }]} numberOfLines={1}>
                        {isChannel ? 'Channel' : 'Group'}
                        {memberCount > 0
                          ? ` · ${memberCount} ${isChannel ? 'subscribers' : 'members'}`
                          : ''}
                        {item.username ? ` · ${item.username}` : ''}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/(tabs)/channels' as any);
              }}
              style={styles.emptyFlatRow}
            >
              <Ionicons name="megaphone-outline" size={18} color={colors.mutedForeground} />
              <Text style={[styles.emptyFlatText, { color: colors.mutedForeground }]}>
                Join or create groups and channels
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
            </Pressable>
          )}
        </View>
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal visible={isEditing} animationType="slide" presentationStyle="pageSheet">
        <KeyboardAvoidingView
          style={{ flex: 1, backgroundColor: colors.background }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Full-Bleed Cover to the Very Top + Floating Header + Borderless Squircle Avatar */}
            <View style={styles.editMediaPreview}>
              <Pressable
                onPress={() => void pickAndUploadImage('cover', false)}
                style={styles.editCoverBox}
              >
                {editForm.coverUrl ? (
                  <Image
                    source={{ uri: normalizeServerMediaUrl(editForm.coverUrl) || editForm.coverUrl }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    transition={0}
                  />
                ) : (
                  <LinearGradient
                    colors={isDark ? ['#1E293B', '#334155'] : ['#1F2937', '#374151']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                )}
                <LinearGradient
                  colors={['rgba(0,0,0,0.42)', 'rgba(0,0,0,0.08)', 'rgba(0,0,0,0.38)']}
                  locations={[0, 0.5, 1]}
                  style={StyleSheet.absoluteFill}
                />

                {/* Floating Title & Close Button on Top of Cover */}
                <View style={styles.editFloatingHeader}>
                  <Text style={styles.editFloatingTitle}>Edit Profile</Text>
                  <View style={styles.floatingRightGroup}>
                    {Boolean(editForm.coverUrl) && (
                      <Pressable
                        onPress={() => setEditForm((p) => ({ ...p, coverUrl: '' }))}
                        style={styles.glassCircleBtn}
                        hitSlop={8}
                      >
                        <Ionicons name="trash-outline" size={16} color={colors.primary} />
                      </Pressable>
                    )}
                    <Pressable
                      onPress={() => setIsEditing(false)}
                      style={({ pressed }) => [styles.glassCircleBtn, { opacity: pressed ? 0.7 : 1 }]}
                      hitSlop={8}
                      accessibilityLabel="Close"
                    >
                      <Ionicons name="close" size={20} color={colors.primary} />
                    </Pressable>
                  </View>
                </View>

                <View style={styles.editCoverOverlay}>
                  {uploadingCover ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="image-outline" size={17} color="#FFFFFF" />
                      <Text style={styles.editCoverOverlayText}>
                        {editForm.coverUrl ? 'Change background image' : 'Add background image'}
                      </Text>
                    </>
                  )}
                </View>
              </Pressable>

              <Pressable
                onPress={() => void pickAndUploadImage('avatar', false)}
                style={styles.editSquircleAvatarWrap}
              >
                <View
                  style={[
                    styles.squircleAvatarFrame,
                    { borderColor: colors.background, backgroundColor: colors.card },
                  ]}
                >
                  <UserAvatar
                    url={editForm.avatarUrl}
                    name={editForm.name || 'User'}
                    size={84}
                    shape="squircle"
                    borderRadius={18}
                    showStatusDot={false}
                  />
                </View>
                <View style={[styles.avatarCameraBadge, { backgroundColor: colors.primary, borderColor: colors.background }]}>
                  {uploadingAvatar ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Ionicons name="camera" size={13} color="#FFFFFF" />
                  )}
                </View>
              </Pressable>
            </View>

            {/* Basic Identity Fields */}
            <View style={styles.formSection}>
              <Text style={[styles.formSectionTitle, { color: colors.mutedForeground }]}>
                PROFILE DETAILS
              </Text>

              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Full Name</Text>
                <TextInput
                  style={[styles.lineInput, { borderBottomColor: colors.border, color: colors.foreground }]}
                  value={editForm.name}
                  onChangeText={(name) => setEditForm((p) => ({ ...p, name }))}
                  placeholder="Your full name"
                  placeholderTextColor={colors.mutedForeground}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Username</Text>
                <TextInput
                  style={[styles.lineInput, { borderBottomColor: colors.border, color: colors.foreground }]}
                  value={editForm.handle}
                  onChangeText={(handle) => setEditForm((p) => ({ ...p, handle }))}
                  placeholder="@username"
                  autoCapitalize="none"
                  placeholderTextColor={colors.mutedForeground}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Bio</Text>
                <View style={[styles.bioInputWrap, { borderBottomColor: colors.border }]}>
                  <TextInput
                    style={[styles.lineInputNoBorder, styles.textArea, { color: colors.foreground }]}
                    value={editForm.bio}
                    onChangeText={(bio) => setEditForm((p) => ({ ...p, bio: bio.slice(0, 200) }))}
                    placeholder="Write a short bio about yourself"
                    placeholderTextColor={colors.mutedForeground}
                    multiline
                    maxLength={200}
                  />
                  <Text style={[styles.bioCounter, { color: colors.mutedForeground }]}>
                    {editForm.bio.length}/200
                  </Text>
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Phone Number</Text>
                <TextInput
                  style={[styles.lineInput, { borderBottomColor: colors.border, color: colors.foreground }]}
                  value={editForm.phone}
                  onChangeText={(phone) => setEditForm((p) => ({ ...p, phone }))}
                  placeholder="+233 ..."
                  keyboardType="phone-pad"
                  placeholderTextColor={colors.mutedForeground}
                />
              </View>

              <View style={styles.fieldGroup}>
                <View style={styles.fieldLabelRow}>
                  <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Location</Text>
                  <Pressable
                    onPress={() => void handleDetectLocation('edit')}
                    disabled={detectingLocation}
                    style={styles.detectLocationBtn}
                    hitSlop={8}
                  >
                    {detectingLocation ? (
                      <ActivityIndicator size="small" color={colors.primary} style={{ transform: [{ scale: 0.75 }] }} />
                    ) : (
                      <Ionicons name="locate-outline" size={14} color={colors.mutedForeground} />
                    )}
                    <Text style={[styles.detectLocationBtnText, { color: colors.primary }]}>
                      {detectingLocation ? 'Detecting…' : 'Use current'}
                    </Text>
                  </Pressable>
                </View>
                <TextInput
                  style={[styles.lineInput, { borderBottomColor: colors.border, color: colors.foreground }]}
                  value={editForm.location}
                  onChangeText={(location) => setEditForm((p) => ({ ...p, location }))}
                  placeholder="City, Country"
                  placeholderTextColor={colors.mutedForeground}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Website</Text>
                <TextInput
                  style={[styles.lineInput, { borderBottomColor: colors.border, color: colors.foreground }]}
                  value={editForm.website}
                  onChangeText={(website) => setEditForm((p) => ({ ...p, website }))}
                  placeholder="https://yoursite.com"
                  autoCapitalize="none"
                  keyboardType="url"
                  placeholderTextColor={colors.mutedForeground}
                />
              </View>

              <View style={styles.fieldGroup}>
                <View style={[styles.dropdownTriggerRow, { borderBottomColor: colors.border }]}>
                  <Text style={[styles.fieldLabel, { color: colors.mutedForeground, marginBottom: 0 }]}>
                    Availability
                  </Text>
                  <AvailabilityPopover
                    value={editForm.availabilityStatus}
                    onChange={(next) => setEditForm((p) => ({ ...p, availabilityStatus: next }))}
                    align="right"
                  />
                </View>
              </View>
            </View>

            {/* Interests & Topics Editor */}
            <View style={styles.formSection}>
              <Text style={[styles.formSectionTitle, { color: colors.mutedForeground }]}>
                INTERESTS &amp; TOPICS
              </Text>

              {editForm.interests.length > 0 && (
                <View style={styles.interestsWrap}>
                  {editForm.interests.map((topic) => (
                    <View
                      key={topic}
                      style={[
                        styles.interestChip,
                        {
                          backgroundColor: `${colors.primary}14`,
                          borderColor: `${colors.primary}30`,
                        },
                      ]}
                    >
                      <Text style={[styles.interestChipText, { color: colors.foreground }]}>{topic}</Text>
                      <Pressable onPress={() => handleRemoveEditInterest(topic)} hitSlop={6}>
                        <Ionicons name="close" size={13} color={colors.mutedForeground} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}

              <View style={[styles.interestInputRow, { borderBottomColor: colors.border }]}>
                <Ionicons name="rocket-outline" size={16} color={colors.primary} />
                <TextInput
                  style={[styles.interestInput, { color: colors.foreground }]}
                  value={editInterestDraft}
                  onChangeText={setEditInterestDraft}
                  placeholder="Add an interest or topic"
                  placeholderTextColor={colors.mutedForeground}
                  returnKeyType="done"
                  onSubmitEditing={() => handleAddEditInterest()}
                />
                <Pressable
                  onPress={() => handleAddEditInterest()}
                  disabled={!editInterestDraft.trim()}
                  style={[
                    styles.inlineAddBtn,
                    {
                      backgroundColor: editInterestDraft.trim() ? colors.primary : colors.border,
                      marginBottom: 0,
                    },
                  ]}
                >
                  <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                </Pressable>
              </View>

              {availableEditSuggestions.length > 0 && (
                <View style={styles.suggestedInterestsWrap}>
                  {availableEditSuggestions.slice(0, 8).map((topic) => (
                    <Pressable
                      key={topic}
                      onPress={() => handleAddEditInterest(topic)}
                      style={[styles.suggestedChip, { borderColor: colors.border }]}
                    >
                      <Ionicons name="add" size={13} color={colors.primary} />
                      <Text style={[styles.suggestedChipText, { color: colors.mutedForeground }]}>
                        {topic}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>

            {/* Education Editor */}
            <View style={styles.formSection}>
              <View style={styles.formSectionHeaderRow}>
                <Text style={[styles.formSectionTitle, { color: colors.mutedForeground }]}>
                  EDUCATION
                </Text>
                {!showEduForm && (
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setShowEduForm(true);
                    }}
                    style={styles.addToggleBtn}
                    hitSlop={8}
                  >
                    <Ionicons name="add" size={18} color={colors.primary} />
                    <Text style={[styles.addToggleText, { color: colors.primary }]}>Add</Text>
                  </Pressable>
                )}
              </View>

              {editForm.education.map((edu, idx) => (
                <View
                  key={`${edu.school}-${idx}`}
                  style={[styles.addedChipRow, { borderBottomColor: colors.border }]}
                >
                  <Ionicons name="school-outline" size={18} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.flatRowTitle, { color: colors.foreground }]}>{edu.school}</Text>
                    {(edu.degree || edu.year) && (
                      <Text style={[styles.flatRowSub, { color: colors.mutedForeground }]}>
                        {[edu.degree, edu.year].filter(Boolean).join(' · ')}
                      </Text>
                    )}
                  </View>
                  <Pressable onPress={() => handleRemoveEducation(idx)} hitSlop={8}>
                    <Ionicons name="close-circle" size={20} color={colors.mutedForeground} />
                  </Pressable>
                </View>
              ))}

              {showEduForm && (
                <View style={styles.subFormWrap}>
                  <TextInput
                    style={[styles.lineInput, { borderBottomColor: colors.border, color: colors.foreground }]}
                    value={eduSchool}
                    onChangeText={setEduSchool}
                    placeholder="School or University"
                    placeholderTextColor={colors.mutedForeground}
                    autoFocus
                  />
                  <TextInput
                    style={[styles.lineInput, { borderBottomColor: colors.border, color: colors.foreground }]}
                    value={eduDegree}
                    onChangeText={setEduDegree}
                    placeholder="Degree or Field of Study (optional)"
                    placeholderTextColor={colors.mutedForeground}
                  />
                  <View style={[styles.subInputRow, { borderBottomColor: colors.border }]}>
                    <TextInput
                      style={[styles.lineInputNoBorder, { flex: 1, color: colors.foreground }]}
                      value={eduYear}
                      onChangeText={setEduYear}
                      placeholder="Year (e.g. 2021 – 2025)"
                      placeholderTextColor={colors.mutedForeground}
                    />
                    <Pressable
                      onPress={() => {
                        setShowEduForm(false);
                        setEduSchool('');
                        setEduDegree('');
                        setEduYear('');
                      }}
                      hitSlop={8}
                      style={{ paddingHorizontal: 6, marginBottom: 4 }}
                    >
                      <Ionicons name="close" size={18} color={colors.mutedForeground} />
                    </Pressable>
                    <Pressable
                      onPress={handleAddEducation}
                      disabled={!eduSchool.trim()}
                      style={[
                        styles.inlineAddBtn,
                        { backgroundColor: eduSchool.trim() ? colors.primary : colors.border },
                      ]}
                    >
                      <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                    </Pressable>
                  </View>
                </View>
              )}
            </View>

            {/* Social Accounts Editor */}
            <View style={styles.formSection}>
              <View style={styles.formSectionHeaderRow}>
                <Text style={[styles.formSectionTitle, { color: colors.mutedForeground }]}>
                  SOCIAL ACCOUNTS
                </Text>
                {!showSocialForm && (
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setShowSocialForm(true);
                    }}
                    style={styles.addToggleBtn}
                    hitSlop={8}
                  >
                    <Ionicons name="add" size={18} color={colors.primary} />
                    <Text style={[styles.addToggleText, { color: colors.primary }]}>Add</Text>
                  </Pressable>
                )}
              </View>

              {editForm.socialLinks.map((item, idx) => {
                const meta = getSocialPlatformMeta(item.platform, item.url);
                const iconColor =
                  isDark && (meta.color === '#111827' || meta.color === '#24292F')
                    ? '#F8FAFC'
                    : meta.color;
                return (
                  <View
                    key={`${item.platform}-${idx}`}
                    style={[styles.addedChipRow, { borderBottomColor: colors.border }]}
                  >
                    <Ionicons name={meta.icon} size={20} color={iconColor} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.flatRowTitle, { color: colors.foreground }]}>{meta.label}</Text>
                      <Text style={[styles.flatRowSub, { color: colors.mutedForeground }]} numberOfLines={1}>
                        {formatSocialDisplayHost(item.url)}
                      </Text>
                    </View>
                    <Pressable onPress={() => handleRemoveSocialLink(idx)} hitSlop={8}>
                      <Ionicons name="close-circle" size={20} color={colors.mutedForeground} />
                    </Pressable>
                  </View>
                );
              })}

              {showSocialForm && (
                <>
                  <Text style={[styles.helperHint, { color: colors.mutedForeground }]}>
                    Paste any social profile link — only the app icon appears on your profile.
                  </Text>

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.platformChipsRow}
                  >
                    {SOCIAL_PLATFORMS.map((plat) => {
                      const active = selectedPlatform === plat.id;
                      const iconColor =
                        active
                          ? '#FFFFFF'
                          : isDark && (plat.color === '#111827' || plat.color === '#24292F')
                            ? '#F8FAFC'
                            : plat.color;
                      return (
                        <Pressable
                          key={plat.id}
                          onPress={() => {
                            Haptics.selectionAsync();
                            setSelectedPlatform(plat.id);
                          }}
                          style={[
                            styles.platformChip,
                            {
                              backgroundColor: active ? colors.primary : colors.card,
                              borderColor: active ? colors.primary : colors.border,
                            },
                          ]}
                        >
                          <Ionicons name={plat.icon} size={15} color={iconColor} />
                          <Text
                            style={[
                              styles.platformChipText,
                              { color: active ? '#FFFFFF' : colors.foreground },
                            ]}
                          >
                            {plat.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  <View style={[styles.socialInputRow, { borderBottomColor: colors.border }]}>
                    <Ionicons
                      name={getSocialPlatformMeta(selectedPlatform, socialUrlDraft).icon}
                      size={18}
                      color={colors.primary}
                    />
                    <TextInput
                      style={[styles.socialInput, { color: colors.foreground }]}
                      value={socialUrlDraft}
                      onChangeText={handleSocialUrlChange}
                      placeholder={getSocialPlatformMeta(selectedPlatform).placeholder}
                      placeholderTextColor={colors.mutedForeground}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="url"
                      returnKeyType="done"
                      onSubmitEditing={handleAddSocialLink}
                      autoFocus
                    />
                    <Pressable
                      onPress={() => {
                        setShowSocialForm(false);
                        setSocialUrlDraft('');
                      }}
                      hitSlop={8}
                      style={{ paddingHorizontal: 4 }}
                    >
                      <Ionicons name="close" size={18} color={colors.mutedForeground} />
                    </Pressable>
                    <Pressable
                      onPress={handleAddSocialLink}
                      disabled={!socialUrlDraft.trim()}
                      style={[
                        styles.inlineAddBtn,
                        { backgroundColor: socialUrlDraft.trim() ? colors.primary : colors.border },
                      ]}
                    >
                      <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                    </Pressable>
                  </View>
                </>
              )}
            </View>
          </ScrollView>

          {/* Floating Bottom-Right Checkmark Save Button */}
          <FloatingSaveButton
            loading={savingProfile}
            onPress={() => void handleSaveEdit()}
            accessibilityLabel="Save profile"
          />
        </KeyboardAvoidingView>
      </Modal>

      {/* Highlight Story Viewer */}
      <StoryViewerModal
        visible={highlightViewerOpen}
        stories={highlightViewerStories}
        initialIndex={0}
        onClose={() => setHighlightViewerOpen(false)}
        onUpdateStories={setHighlightViewerStories}
      />

      {/* Availability Status Dropdown Modal */}
      <Modal
        visible={availabilityDropdownOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAvailabilityDropdownOpen(false)}
      >
        <Pressable
          style={styles.availabilityBackdrop}
          onPress={() => setAvailabilityDropdownOpen(false)}
        >
          <Pressable
            style={[
              styles.availabilitySheet,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={[styles.availabilitySheetHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.availabilitySheetTitle, { color: colors.foreground }]}>
                Availability
              </Text>
              <Pressable onPress={() => setAvailabilityDropdownOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={18} color={colors.mutedForeground} />
              </Pressable>
            </View>
            {AVAILABILITY_OPTIONS.map((opt, idx) => {
              const active = currentAvailability.value === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => void handleSelectAvailability(opt.value)}
                  style={({ pressed }) => [
                    styles.availabilityOptionRow,
                    idx < AVAILABILITY_OPTIONS.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: colors.border,
                    },
                    { opacity: pressed ? 0.7 : 1 },
                  ]}
                >
                  <View style={[styles.statusDotLg, { backgroundColor: opt.color }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.availabilityOptionLabel, { color: colors.foreground }]}>
                      {opt.label}
                    </Text>
                    <Text style={[styles.availabilityOptionDesc, { color: colors.mutedForeground }]}>
                      {opt.desc}
                    </Text>
                  </View>
                  {active && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Anchored Top-Right Dropdown Menu (right under the ... button) */}
      <Modal visible={menuVisible} transparent animationType="fade" onRequestClose={() => setMenuVisible(false)}>
        <Pressable
          style={[styles.menuBackdrop, { paddingTop: topInset + 44 }]}
          onPress={() => setMenuVisible(false)}
        >
          <View style={[styles.menuSheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Pressable
              onPress={() => {
                setMenuVisible(false);
                handleOpenEdit();
              }}
              style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: colors.muted }]}
            >
              <Ionicons name="pencil-outline" size={15} color={colors.foreground} />
              <Text style={[styles.menuItemText, { color: colors.foreground }]}>Edit Profile</Text>
            </Pressable>
            <View style={[styles.menuDivider, { backgroundColor: colors.border }]} />
            <Pressable
              onPress={() => {
                setMenuVisible(false);
                router.push('/account/qr-code' as any);
              }}
              style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: colors.muted }]}
            >
              <Ionicons name="qr-code-outline" size={15} color={colors.foreground} />
              <Text style={[styles.menuItemText, { color: colors.foreground }]}>Show QR Code</Text>
            </Pressable>
            <View style={[styles.menuDivider, { backgroundColor: colors.border }]} />
            <Pressable
              onPress={() => {
                setMenuVisible(false);
                router.push('/account/settings' as any);
              }}
              style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: colors.muted }]}
            >
              <Ionicons name="settings-outline" size={15} color={colors.foreground} />
              <Text style={[styles.menuItemText, { color: colors.foreground }]}>Settings</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flex: 1 },
  coverContainer: {
    width: '100%',
    position: 'relative',
    justifyContent: 'space-between',
  },
  floatingTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  floatingRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  glassCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  changeCoverBtn: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginRight: 16,
    marginBottom: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  changeCoverText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  contentPad: {
    paddingHorizontal: 20,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: -44,
  },
  availabilityUnderCover: {
    marginBottom: 14,
  },
  squircleAvatarRing: {
    position: 'relative',
  },
  squircleAvatarFrame: {
    borderRadius: 22,
    borderWidth: 3.5,
    overflow: 'hidden',
  },
  avatarCameraBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 28,
    height: 28,
    borderRadius: 9,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editProfilePill: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  editProfilePillText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '600',
  },
  nameBlock: {
    marginTop: 12,
  },
  displayName: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  metaInlineRow: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  metaPopoverWrap: {
    flexShrink: 0,
  },
  metaLocationWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flex: 1,
    minWidth: 0,
  },
  handleText: {
    fontSize: 13.5,
    fontWeight: '600',
    flexShrink: 0,
  },
  dotSep: {
    fontSize: 13.5,
    flexShrink: 0,
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#22C55E',
  },
  metaInlineText: {
    fontSize: 12.5,
    flexShrink: 1,
  },
  bioSection: {
    marginTop: 14,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  bioLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 4,
  },
  bioText: {
    fontSize: 14.5,
    lineHeight: 21,
  },
  socialsSection: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  socialsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  socialIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  socialAddInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
  },
  socialAddText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  // Flat Flex Stats Strip
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    marginHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statNumber: {
    fontSize: 17,
    fontWeight: '700',
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 24,
  },
  // Flat Borderless Sections
  flatSection: {
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  flatSectionNoBorder: {
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionEyebrow: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 12,
  },
  sectionAction: {
    fontSize: 13,
    fontWeight: '600',
  },
  // Two-column Flex Grid for Personal Info
  flexGrid: {
    gap: 16,
  },
  flexGridRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    columnGap: 28,
  },
  flexGridItemLeft: {
    flex: 1.35,
    minWidth: 0,
    gap: 3,
  },
  flexGridItemRight: {
    flex: 0.95,
    minWidth: 0,
    alignItems: 'flex-start',
    gap: 3,
  },
  flexGridItemFull: {
    width: '100%',
    gap: 3,
  },
  flexItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  flexItemLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  flexItemValue: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  phoneCheckStrip: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  phoneCheckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  phoneCheckText: {
    fontSize: 13,
    flex: 1,
  },
  phoneCheckActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  phoneCheckYes: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  phoneCheckNo: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  phoneInlineEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: 1.5,
    paddingBottom: 6,
  },
  phoneInlineInput: {
    flex: 1,
    fontSize: 14.5,
    paddingVertical: 4,
  },
  // Flat Lists (Education, Groups & Channels)
  flatList: {
    gap: 0,
  },
  flatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
  },
  flatRowTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  flatRowSub: {
    fontSize: 12.5,
    marginTop: 2,
  },
  communityTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  emptyFlatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  emptyFlatText: {
    flex: 1,
    fontSize: 14,
  },
  // Edit Modal
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  saveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 14,
    minWidth: 68,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  editMediaPreview: {
    marginBottom: 52,
    position: 'relative',
  },
  editCoverBox: {
    height: 204,
    width: '100%',
    justifyContent: 'space-between',
    paddingTop: 18,
    paddingBottom: 56,
    position: 'relative',
  },
  editFloatingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  editFloatingTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  editCoverOverlay: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
  },
  editCoverOverlayText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  editSquircleAvatarWrap: {
    position: 'absolute',
    left: 20,
    bottom: -42,
  },
  formSection: {
    paddingHorizontal: 20,
    marginTop: 18,
    gap: 12,
  },
  formSectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  addToggleText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  formSectionTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  helperHint: {
    fontSize: 12.5,
    marginTop: -6,
  },
  fieldGroup: {
    gap: 2,
  },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detectLocationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  detectLocationBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  lineInput: {
    borderBottomWidth: 1,
    paddingHorizontal: 0,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: 'transparent',
  },
  lineInputNoBorder: {
    paddingHorizontal: 0,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: 'transparent',
  },
  bioInputWrap: {
    borderBottomWidth: 1,
    paddingBottom: 4,
  },
  textArea: {
    minHeight: 36,
    paddingBottom: 2,
    textAlignVertical: 'top',
  },
  bioCounter: {
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'right',
    marginTop: 2,
  },
  addedChipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  subFormWrap: {
    gap: 6,
  },
  subInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 1,
  },
  inlineAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    marginBottom: 4,
  },
  inlineAddBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  platformChipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  platformChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  platformChipText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  socialInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
    borderBottomWidth: 1,
  },
  socialInput: {
    flex: 1,
    fontSize: 14.5,
    paddingVertical: 8,
  },
  floatingSaveFab: {
    position: 'absolute',
    right: 20,
    zIndex: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 10,
  },
  // Anchored Top-Right Dropdown Menu
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'transparent',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    paddingRight: 16,
  },
  menuSheet: {
    minWidth: 168,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 10,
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
    fontSize: 14.5,
    fontWeight: '500',
  },
  // Availability Dropdown Pill & Modal
  availabilityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  availabilityPillText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  availabilityBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.32)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  availabilitySheet: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 18,
    elevation: 12,
  },
  availabilitySheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  availabilitySheetTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  availabilityOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  availabilityOptionLabel: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  availabilityOptionDesc: {
    fontSize: 12,
    marginTop: 1,
  },
  statusDotLg: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  dropdownTriggerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    paddingVertical: 11,
  },
  dropdownTriggerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  dropdownTriggerText: {
    fontSize: 15,
    fontWeight: '500',
  },
  inlineDropdownList: {
    marginTop: 8,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  // Interests & Topics Chips & Inline Editor
  interestsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  interestChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  interestChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  interestEditorBox: {
    marginTop: 12,
    gap: 10,
  },
  interestInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: 1,
    paddingBottom: 6,
  },
  interestInput: {
    flex: 1,
    fontSize: 14.5,
    paddingVertical: 6,
  },
  suggestedInterestsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  suggestedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  suggestedChipText: {
    fontSize: 12.5,
    fontWeight: '500',
  },
});
