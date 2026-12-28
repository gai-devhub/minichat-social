import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Contacts from 'expo-contacts/legacy';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  getAvailabilityMeta,
  PHONE_CHECK_KEY,
  ProfileAvailabilityModal,
  ProfileBioAndSocials,
  ProfileCommunitiesSection,
  ProfileCoverHeader,
  ProfileEditModal,
  ProfileEducationSection,
  ProfileHighlightsSection,
  ProfileInterestsSection,
  ProfileOptionsMenu,
  ProfilePersonalInfoSection,
  profileStyles as styles,
  THIRTY_DAYS_MS,
  type ProfileState,
} from '@/components/account/profile';
import { StatusStory, StoryViewerModal } from '@/components/stories';
import { useAuth } from '@/context/auth-context';
import { useChat } from '@/context/chat-context';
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
import { normalizeSocialUrl } from '@/utils/socialLinks';

export default function HubProfilePage() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 48);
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

  // Modals & Monthly Phone Check-in (every 30 days)
  const [availabilityDropdownOpen, setAvailabilityDropdownOpen] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [showPhoneCheck, setShowPhoneCheck] = useState(false);
  const [editingPhoneInline, setEditingPhoneInline] = useState(false);
  const [inlinePhoneDraft, setInlinePhoneDraft] = useState('');
  const [savingInlinePhone, setSavingInlinePhone] = useState(false);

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

  const handleAddInlineInterest = async (rawValue: string) => {
    const cleaned = rawValue.trim();
    if (!cleaned) return;
    if (profile.interests.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const prevInterests = profile.interests;
    const nextInterests = [...prevInterests, cleaned];
    setProfile((prev) => ({ ...prev, interests: nextInterests }));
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

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: insets.bottom + 44 }}
        showsVerticalScrollIndicator={false}
      >
        <ProfileCoverHeader
          profile={profile}
          topInset={topInset}
          uploadingCover={uploadingCover}
          uploadingAvatar={uploadingAvatar}
          onPickCover={() => void pickAndUploadImage('cover', true)}
          onPickAvatar={() => void pickAndUploadImage('avatar', true)}
          onShareProfile={() => void handleShareProfile()}
          onOpenEdit={handleOpenEdit}
          onOpenMenu={() => setMenuVisible(true)}
          onSelectAvailability={(val) => void handleSelectAvailability(val)}
        />

        <ProfileBioAndSocials
          bio={profile.bio}
          socialLinks={profile.socialLinks}
          contactsCount={Math.max(onAppContactsCount ?? 0, user?.peopleConnectedCount ?? 0)}
          groupsCount={userGroups.length}
          channelsCount={userChannels.length}
          messagesSentCount={user?.messagesSentCount ?? 0}
          onOpenSocialUrl={(url) => void handleOpenSocialUrl(url)}
          onOpenEdit={handleOpenEdit}
        />

        <ProfilePersonalInfoSection
          profile={profile}
          detectingLocation={detectingLocation}
          showPhoneCheck={showPhoneCheck}
          editingPhoneInline={editingPhoneInline}
          inlinePhoneDraft={inlinePhoneDraft}
          savingInlinePhone={savingInlinePhone}
          onDetectLocation={() => void handleDetectLocation('profile')}
          onOpenWebsite={(url) => void handleOpenSocialUrl(url)}
          onChangeInlinePhoneDraft={setInlinePhoneDraft}
          onStartEditPhoneInline={() => {
            Haptics.selectionAsync();
            setInlinePhoneDraft(profile.phone);
            setEditingPhoneInline(true);
          }}
          onCancelEditPhoneInline={() => setEditingPhoneInline(false)}
          onConfirmPhoneYes={() => void handleConfirmPhoneYes()}
          onSaveInlinePhone={() => void handleSaveInlinePhone()}
        />

        <ProfileHighlightsSection
          highlights={highlights}
          fallbackAvatarUrl={profile.avatarUrl}
          onOpenHighlight={(h) => {
            setHighlightViewerStories(h.stories);
            setHighlightViewerOpen(true);
          }}
          onDeleteHighlight={(highlightId) => {
            void deleteStoryHighlight(highlightId).then((ok) => {
              if (ok) setHighlights((prev) => prev.filter((item) => item.id !== highlightId));
            });
          }}
        />

        <ProfileInterestsSection
          interests={profile.interests}
          onAddInterest={(val) => void handleAddInlineInterest(val)}
          onRemoveInterest={(topic) => void handleRemoveInlineInterest(topic)}
        />

        <ProfileEducationSection
          education={profile.education}
          onOpenEdit={handleOpenEdit}
        />

        <ProfileCommunitiesSection communities={communities} />
      </ScrollView>

      <ProfileEditModal
        visible={isEditing}
        bottomInset={insets.bottom}
        editForm={editForm}
        setEditForm={setEditForm}
        savingProfile={savingProfile}
        uploadingCover={uploadingCover}
        uploadingAvatar={uploadingAvatar}
        detectingLocation={detectingLocation}
        onClose={() => setIsEditing(false)}
        onSave={() => void handleSaveEdit()}
        onPickCover={() => void pickAndUploadImage('cover', false)}
        onPickAvatar={() => void pickAndUploadImage('avatar', false)}
        onDetectLocation={() => void handleDetectLocation('edit')}
      />

      <StoryViewerModal
        visible={highlightViewerOpen}
        stories={highlightViewerStories}
        initialIndex={0}
        onClose={() => setHighlightViewerOpen(false)}
        onUpdateStories={setHighlightViewerStories}
      />

      <ProfileAvailabilityModal
        visible={availabilityDropdownOpen}
        availabilityStatus={profile.availabilityStatus}
        onClose={() => setAvailabilityDropdownOpen(false)}
        onSelect={(val) => void handleSelectAvailability(val)}
      />

      <ProfileOptionsMenu
        visible={menuVisible}
        topInset={topInset}
        onClose={() => setMenuVisible(false)}
        onEditProfile={handleOpenEdit}
      />
    </View>
  );
}
