import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { BackButton } from '@/components/BackButton';
import { CurvedCardBackground } from '@/components/CurvedCardBackground';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { QrSvg } from '@/components/QrSvg';
import { shareProfileCard } from '@/utils/shareProfile';
import { CoffeeMatchingGender, useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import * as ImagePicker from 'expo-image-picker';
import { UserAvatar } from '@/components/UserAvatar';
import type { UserProfileData } from '@/components/chat/UserProfileModal';
import { uploadMediaFile } from '@/services/uploadService';
function parseCoffeeTopics(raw?: string | null): string[] {
  if (!raw) return [];
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

type HubProfile = UserProfileData & { coffeeMatchingGender: CoffeeMatchingGender };

export default function HubProfilePage() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 48);
  const { user, updateProfileDetails, refreshUser } = useAuth();

  useFocusEffect(
    useCallback(() => {
      void refreshUser();
    }, [refreshUser]),
  );

  const getInitials = (name?: string) => {
    if (!name) return 'U';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  // Profile data state initialized from live authenticated user
  const [profile, setProfile] = useState<HubProfile>({
    name: user?.fullName || '',
    handle: user?.username ? `@${user.username}` : '',
    avatarUrl: user?.avatarUrl || '',
    role: user?.role || '',
    department: user?.department || '',
    team: user?.team || '',
    company: user?.organization || '',
    status: 'Available',
    statusActive: true,
    bio: user?.aboutMe || '',
    email: user?.email || '',
    phone: user?.phone || '',
    location: user?.location || '',
    timezone: 'GMT',
    joined: user?.joined || '',
    reportsTo: user?.reportsTo || '',
    skills: user?.skills && user.skills.length > 0 ? user.skills : [],
    coffee: '',
    coffeeMatchingGender: user?.coffeeMatchingGender || '',
    availability: '10:00 – 16:00',
    breakStyle: 'Casual conversation',
    topics: user?.topics || '',
    stats: {
      messagesSent: user?.messagesSentCount ?? 0,
      coffeeBreaks: user?.coffeeBreaksCount ?? 0,
      peopleConnected: user?.peopleConnectedCount ?? 0,
      rating: user?.averageRating ?? null,
    },
  });

  useEffect(() => {
    if (user) {
      setProfile((prev) => ({
        ...prev,
        name: user.fullName || prev.name,
        handle: user.username ? `@${user.username}` : prev.handle,
        avatarUrl: user.avatarUrl || prev.avatarUrl,
        role: user.role || prev.role,
        department: user.department || prev.department,
        team: user.team || prev.team,
        company: user.organization || prev.company,
        bio: user.aboutMe || prev.bio,
        email: user.email || prev.email,
        phone: user.phone || prev.phone,
        joined: user.joined || prev.joined,
        reportsTo: user.reportsTo || prev.reportsTo,
        skills: user.skills && user.skills.length > 0 ? user.skills : prev.skills,
        coffeeMatchingGender: user.coffeeMatchingGender ?? prev.coffeeMatchingGender,
        topics: user.topics ?? prev.topics,
        stats: {
          messagesSent: user.messagesSentCount ?? 0,
          coffeeBreaks: user.coffeeBreaksCount ?? 0,
          peopleConnected: user.peopleConnectedCount ?? 0,
          rating: user.averageRating ?? null,
        },
      }));
    }
  }, [user]);

  // Edit modal state
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState(profile);
  const [newSkill, setNewSkill] = useState('');
  const [menuVisible, setMenuVisible] = useState(false);
  const selectedTopics = parseCoffeeTopics(editForm.topics);

  const handleOpenEdit = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setEditForm(profile);
    setNewSkill('');
    setIsEditing(true);
  };

  const handleAddSkill = () => {
    const trimmed = newSkill.trim();
    if (!trimmed) return;
    if (editForm.skills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setNewSkill('');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditForm((p) => ({
      ...p,
      skills: [...p.skills, trimmed],
    }));
    setNewSkill('');
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditForm((p) => ({
      ...p,
      skills: p.skills.filter((s) => s !== skillToRemove),
    }));
  };

  const handlePickAvatar = async () => {
    Haptics.selectionAsync();
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!result.canceled && result.assets.length > 0) {
        const localUri = result.assets[0].uri;
        setEditForm((p) => ({ ...p, avatarUrl: localUri }));
        try {
          const uploadedUrl = await uploadMediaFile(localUri, { folder: 'avatars' });
          setEditForm((p) => ({ ...p, avatarUrl: uploadedUrl }));
        } catch (e) {
          console.warn('Could not upload profile photo:', e);
          setEditForm((p) => ({ ...p, avatarUrl: user?.avatarUrl || '' }));
          Alert.alert(
            'Could not upload photo',
            e instanceof Error ? e.message : 'Please try again when the server is available.'
          );
        }
      }
    } catch {
      Alert.alert('Photo', 'Could not open photo library.');
    }
  };

  const [savingProfile, setSavingProfile] = useState(false);
  const hasGenderSet = Boolean(user?.coffeeMatchingGender?.trim());

  const handleSaveEdit = async () => {
    if (savingProfile) return;
    setSavingProfile(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    try {
      await updateProfileDetails({
        fullName: editForm.name,
        username: editForm.handle?.replace(/^@/, ''),
        role: editForm.role,
        department: editForm.department,
        organization: editForm.company,
        team: editForm.team,
        joined: editForm.joined,
        aboutMe: editForm.bio,
        skills: editForm.skills,
        avatarUrl: editForm.avatarUrl,
        location: editForm.location,
        topics: editForm.topics,
        ...(!hasGenderSet ? { coffeeMatchingGender: editForm.coffeeMatchingGender } : {}),
      });
      setProfile(editForm);
      setIsEditing(false);
    } catch (error) {
      Alert.alert('Could not save profile', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSavingProfile(false);
    }
  };

  const [showProfileQr, setShowProfileQr] = useState(false);
  const [regeneratingQr, setRegeneratingQr] = useState(false);

  const handleRegenerateQr = async () => {
    setRegeneratingQr(true);
    try {
      const baseUrl = Platform.OS === 'android' ? 'http://10.0.2.2:8000/api' : 'http://127.0.0.1:8000/api';
      const token = await AsyncStorage.getItem('@minichat_access_token');
      const res = await fetch(`${baseUrl}/auth/qr/regenerate`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        await refreshUser();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        Alert.alert('Error', 'Could not regenerate QR code.');
      }
    } catch {
      Alert.alert('Network Error', 'Could not regenerate QR code.');
    } finally {
      setRegeneratingQr(false);
    }
  };

  const handleShareProfile = async () => {
    try {
      await shareProfileCard({
        username: user?.username || profile.handle,
        fullName: user?.fullName || profile.name,
        role: user?.role || profile.role,
        department: user?.department || profile.department,
        organization: user?.organization || profile.company,
        aboutMe: user?.aboutMe || profile.bio,
      });
    } catch {
      Alert.alert('Share Profile', 'Could not open share sheet right now.');
    }
  };

  const myQrValue = user?.qrCode
    ? user.qrCode
    : user?.username
      ? `minichat:user:${user.username}`
      : '';

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: topInset }]}>
      {/* Top Header */}
      <View style={[styles.header, colors.compactUi && { paddingHorizontal: 14, paddingVertical: 8 }]}>
        <BackButton />
        <Text pointerEvents="none" style={[styles.headerTitle, { color: colors.foreground }]}>Profile</Text>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              setShowProfileQr((prev) => !prev);
            }}
            style={({ pressed }) => [
              styles.headerBtn,
              colors.compactUi && { width: 32, height: 32, borderRadius: 10 },
              { backgroundColor: colors.card, opacity: pressed ? 0.7 : 1 },
            ]}
            hitSlop={10}
            accessibilityLabel="Profile QR Code"
          >
            <Ionicons
              name="qr-code-outline"
              size={colors.compactUi ? 17 : 20}
              color={showProfileQr ? colors.primary : colors.foreground}
            />
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              setMenuVisible(true);
            }}
            style={({ pressed }) => [
              styles.headerBtn,
              colors.compactUi && { width: 32, height: 32, borderRadius: 10 },
              { backgroundColor: colors.card, opacity: pressed ? 0.7 : 1 },
            ]}
            hitSlop={10}
          >
            <Ionicons name="ellipsis-vertical" size={colors.compactUi ? 17 : 20} color={colors.foreground} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          colors.compactUi && { paddingHorizontal: 14, paddingTop: 2, gap: 13 },
          { paddingBottom: insets.bottom + 32 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {showProfileQr && myQrValue ? (
          <View style={styles.qrSection}>
            <QrSvg value={myQrValue} size={196} color={colors.foreground} />
            <Text style={[styles.qrHandle, { color: colors.foreground }]}>@{user?.username}</Text>
            <Text style={[styles.qrHint, { color: colors.mutedForeground }]}>
              Scan this QR code to view my profile and connect.
            </Text>
            <View style={styles.qrActionsRow}>
              <Pressable
                onPress={() => void handleShareProfile()}
                style={[styles.regenBtn, { borderColor: colors.border }]}
              >
                <Ionicons name="share-outline" size={15} color={colors.primary} />
                <Text style={[styles.regenText, { color: colors.primary }]}>Share Profile</Text>
              </Pressable>
              <Pressable
                disabled={regeneratingQr}
                onPress={() => void handleRegenerateQr()}
                style={[styles.regenBtn, { borderColor: colors.border, opacity: regeneratingQr ? 0.6 : 1 }]}
              >
                <Ionicons name="refresh-outline" size={15} color={colors.primary} />
                <Text style={[styles.regenText, { color: colors.primary }]}>
                  {regeneratingQr ? 'Regenerating…' : 'Regenerate QR'}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* 1. Hero Card with Single Curved Line and Blending Gradient */}
        <View style={[styles.heroCard, colors.compactUi && { borderRadius: 16 }, { borderColor: colors.border, backgroundColor: colors.card }]}>
          <LinearGradient
            colors={[colors.card, colors.secondary]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.heroGradient, colors.compactUi && { padding: 12, minHeight: 112 }]}
          >
            {/* Single curved line and blending background */}
            <CurvedCardBackground borderRadius={colors.compactUi ? 16 : 20} />

            <View style={[styles.heroTopRow, colors.compactUi && { gap: 12 }]}>
              {/* User Avatar */}
              <UserAvatar
                url={profile.avatarUrl || user?.avatarUrl}
                name={profile.name}
                isOnline={profile.statusActive}
                size={colors.compactUi ? 54 : 68}
                shape="squircle"
              />

              {/* User details */}
              <View style={styles.heroDetails}>
                <Text style={[styles.heroName, { color: colors.foreground }]}>{profile.name}</Text>
                <Text style={[styles.heroHandle, { color: colors.primary }]}>{profile.handle}</Text>
                <Text style={[styles.heroSubtitle, { color: colors.mutedForeground }]}>
                  {profile.role} · {profile.department}
                </Text>
                <View style={styles.statusRow}>
                  <Text style={styles.statusText}>{profile.status}</Text>
                </View>
              </View>
            </View>

            {/* Edit Profile Button (Bottom Right) */}
            <View style={[styles.editBtnContainer, colors.compactUi && { marginTop: 4 }]}>
              <Pressable
                onPress={handleOpenEdit}
                style={({ pressed }) => [
                  styles.editProfileBtn,
                  { opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
                ]}
              >
                <LinearGradient
                  colors={[colors.primary, '#f05a47']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.editProfileBtnGradient, colors.compactUi && { paddingHorizontal: 13, paddingVertical: 5.5 }]}
                >
                  <Text style={styles.editProfileBtnText}>Edit Profile</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </LinearGradient>
        </View>

        {/* 2. About Me Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>About Me</Text>
          <Text style={[styles.bioText, { color: colors.mutedForeground }]}>{profile.bio}</Text>
        </View>

        {/* 3. Side-by-Side 2-Column: Personal Information & Work Information */}
        <View style={styles.twoColumnRow}>
          {/* Personal Information */}
          <View style={styles.colSection}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Personal Information</Text>

            <View style={styles.infoItemList}>
              {/* Full Name */}
              <View style={styles.infoItem}>
                <Ionicons name="person-outline" size={16} color={colors.mutedForeground} style={styles.infoIcon} />
                <View style={styles.infoTextGroup}>
                  <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>Full name</Text>
                  <Text style={[styles.infoValue, { color: colors.foreground }]}>{profile.name}</Text>
                </View>
              </View>

              {/* Username */}
              <View style={styles.infoItem}>
                <Ionicons name="at-outline" size={16} color={colors.mutedForeground} style={styles.infoIcon} />
                <View style={styles.infoTextGroup}>
                  <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>Username</Text>
                  <Text style={[styles.infoValue, { color: colors.foreground }]}>{profile.handle}</Text>
                </View>
              </View>

              {/* Email */}
              <View style={styles.infoItem}>
                <Ionicons name="mail-outline" size={16} color={colors.mutedForeground} style={styles.infoIcon} />
                <View style={styles.infoTextGroup}>
                  <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>Email</Text>
                  <Text style={[styles.infoValue, { color: colors.foreground }]} numberOfLines={1} ellipsizeMode="tail">
                    {profile.email}
                  </Text>
                </View>
              </View>

              {/* Phone */}
              <View style={styles.infoItem}>
                <Ionicons name="call-outline" size={16} color={colors.mutedForeground} style={styles.infoIcon} />
                <View style={styles.infoTextGroup}>
                  <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>Phone</Text>
                  <Text style={[styles.infoValue, { color: colors.foreground }]}>{profile.phone}</Text>
                </View>
              </View>

              {/* Location */}
              <View style={styles.infoItem}>
                <Ionicons name="location-outline" size={16} color={colors.mutedForeground} style={styles.infoIcon} />
                <View style={styles.infoTextGroup}>
                  <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>Location</Text>
                  <Text style={[styles.infoValue, { color: colors.foreground }]}>{profile.location}</Text>
                </View>
              </View>
            </View>
          </View>

          {/* Work Information */}
          <View style={styles.colSection}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Work Information</Text>

            <View style={styles.infoItemList}>
              {/* Company */}
              <View style={styles.infoItem}>
                <Ionicons name="business-outline" size={16} color={colors.mutedForeground} style={styles.infoIcon} />
                <View style={styles.infoTextGroup}>
                  <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>Company</Text>
                  <Text style={[styles.infoValue, { color: colors.foreground, fontFamily: 'Inter_600SemiBold' }]}>
                    {user?.organization || 'JI Tech'} (JI Holdings)
                  </Text>
                </View>
              </View>

              {/* Role */}
              <View style={styles.infoItem}>
                <Ionicons name="briefcase-outline" size={16} color={colors.mutedForeground} style={styles.infoIcon} />
                <View style={styles.infoTextGroup}>
                  <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>Role</Text>
                  <Text style={[styles.infoValue, { color: colors.foreground }]}>{profile.role}</Text>
                </View>
              </View>

              {/* Department */}
              <View style={styles.infoItem}>
                <Ionicons name="grid-outline" size={16} color={colors.mutedForeground} style={styles.infoIcon} />
                <View style={styles.infoTextGroup}>
                  <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>Department</Text>
                  <Text style={[styles.infoValue, { color: colors.foreground }]}>{profile.department}</Text>
                </View>
              </View>

              {/* Team */}
              <View style={styles.infoItem}>
                <Ionicons name="people-outline" size={16} color={colors.mutedForeground} style={styles.infoIcon} />
                <View style={styles.infoTextGroup}>
                  <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>Team</Text>
                  <Text style={[styles.infoValue, { color: colors.foreground }]}>{profile.team}</Text>
                </View>
              </View>

              {/* Joined */}
              <View style={styles.infoItem}>
                <Ionicons name="calendar-outline" size={16} color={colors.mutedForeground} style={styles.infoIcon} />
                <View style={styles.infoTextGroup}>
                  <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>Joined</Text>
                  <Text style={[styles.infoValue, { color: colors.foreground }]}>{profile.joined}</Text>
                </View>
              </View>

            </View>
          </View>
        </View>

        {/* 4. Skills Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, colors.compactUi && { marginBottom: 6 }, { color: colors.foreground }]}>Skills</Text>
          <View style={[styles.skillsWrapper, colors.compactUi && { gap: 6 }]}>
            {profile.skills.map((skill, index) => (
              <View
                key={index}
                style={[
                  styles.skillChip,
                  colors.compactUi && { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
                  { backgroundColor: colors.secondary, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.skillChipText, colors.compactUi && { fontSize: 11.5 }, { color: colors.foreground }]}>{skill}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* 5. Bottom Side-by-Side: Interests & Activity */}
        <View style={styles.twoColumnRow}>
          {/* Interests */}
          <View style={styles.colSection}>
            <View style={styles.cardHeaderWithIcon}>
              <Ionicons name="sparkles-outline" size={18} color="#F59E0B" />
              <Text style={[styles.sectionTitleInline, { color: colors.foreground }]}>Interests</Text>
            </View>

            <View style={styles.preferenceList}>
              <View style={styles.prefItem}>
                <Text style={[styles.prefLabel, { color: colors.mutedForeground }]}>Topics I enjoy</Text>
                {parseCoffeeTopics(profile.topics).length ? (
                  <View style={styles.profileTopics}>
                    {parseCoffeeTopics(profile.topics).map((topic: string) => (
                      <View key={topic} style={[styles.profileTopicChip, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
                        <Text style={[styles.profileTopicText, { color: colors.foreground }]}>{topic}</Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={[styles.prefValue, { color: colors.mutedForeground }]}>Add a few topics you enjoy</Text>
                )}
              </View>
            </View>
          </View>

          {/* Activity */}
          <View style={styles.colSection}>
            <View style={styles.cardHeaderWithIcon}>
              <Ionicons name="rocket-outline" size={18} color="#38BDF8" />
              <Text style={[styles.sectionTitleInline, { color: colors.foreground }]}>Activity</Text>
            </View>

            <View style={styles.activityList}>
              <View style={styles.activityRow}>
                <View style={styles.activityLeft}>
                  <Ionicons name="chatbox-ellipses-outline" size={16} color={colors.mutedForeground} />
                  <Text style={[styles.activityLabel, { color: colors.mutedForeground }]}>Messages sent</Text>
                </View>
                <Text style={[styles.activityValue, { color: colors.foreground }]}>{profile.stats.messagesSent}</Text>
              </View>

              <View style={styles.activityRow}>
                <View style={styles.activityLeft}>
                  <Ionicons name="cafe-outline" size={16} color={colors.mutedForeground} />
                  <Text style={[styles.activityLabel, { color: colors.mutedForeground }]}>Coffee breaks</Text>
                </View>
                <Text style={[styles.activityValue, { color: colors.foreground }]}>{profile.stats.coffeeBreaks}</Text>
              </View>

              <View style={styles.activityRow}>
                <View style={styles.activityLeft}>
                  <Ionicons name="people-outline" size={16} color={colors.mutedForeground} />
                  <Text style={[styles.activityLabel, { color: colors.mutedForeground }]}>People connected</Text>
                </View>
                <Text style={[styles.activityValue, { color: colors.foreground }]}>{profile.stats.peopleConnected}</Text>
              </View>

              <View style={styles.activityRow}>
                <View style={styles.activityLeft}>
                  <Ionicons name="disc-outline" size={16} color={colors.mutedForeground} />
                  <Text style={[styles.activityLabel, { color: colors.mutedForeground }]}>Average rating</Text>
                </View>
                <View style={styles.ratingGroup}>
                  <Ionicons name="star" size={13} color="#FBBF24" style={{ marginRight: 3 }} />
                  <Text style={[styles.activityValue, { color: colors.foreground }]}>
                    {profile.stats.rating === null ? '—' : profile.stats.rating.toFixed(1)}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal visible={isEditing} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>Edit Profile</Text>
              <ModalCloseButton onPress={() => setIsEditing(false)} />
            </View>

            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) + 64 }}
              showsVerticalScrollIndicator={false}
            >
              {/* Profile Avatar Picker */}
              <View style={styles.modalAvatarPickRow}>
                <Pressable onPress={handlePickAvatar} style={styles.modalAvatarPickWrap}>
                  <UserAvatar
                    url={editForm.avatarUrl || user?.avatarUrl}
                    name={editForm.name || 'User'}
                    size={72}
                    shape="squircle"
                  />
                  <View style={[styles.avatarCameraBadge, { backgroundColor: colors.primary }]}>
                    <Ionicons name="camera" size={14} color="#FFF" />
                  </View>
                </Pressable>
              </View>

              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Full Name</Text>
              <TextInput
                style={[styles.textInput, { backgroundColor: colors.secondary, borderColor: colors.border, color: colors.foreground }]}
                value={editForm.name}
                onChangeText={(text) => setEditForm((p) => ({ ...p, name: text }))}
                placeholder="Full name"
                placeholderTextColor={colors.mutedForeground}
              />

              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Username</Text>
              <TextInput
                style={[styles.textInput, { backgroundColor: colors.secondary, borderColor: colors.border, color: colors.foreground }]}
                value={editForm.handle}
                onChangeText={(text) => setEditForm((p) => ({ ...p, handle: text }))}
                placeholder="@username"
                placeholderTextColor={colors.mutedForeground}
              />

              {([
                ['Company', editForm.company, 'business-outline'],
                ['Role', editForm.role, 'person-outline'],
                ['Department', editForm.department, 'grid-outline'],
              ] as const).map(([label, value, icon]) => (
                <React.Fragment key={label}>
                  <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>{label}</Text>
                  <View
                    accessibilityRole="text"
                    accessibilityLabel={`${label}, not editable`}
                    style={[
                      styles.profileDropdown,
                      {
                        backgroundColor: colors.secondary,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <View style={styles.profileDropdownValue}>
                      <Ionicons name={icon} size={18} color={colors.primary} />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.profileDropdownText,
                          { color: value ? colors.foreground : colors.mutedForeground },
                        ]}
                      >
                        {value || `Select ${label}`}
                      </Text>
                      {label === 'Company' && value ? (
                        <Text style={[styles.companyParentLabel, { color: colors.primary }]}>
                          JI Holdings
                        </Text>
                      ) : null}
                    </View>
                    <Ionicons name="lock-closed" size={16} color={colors.mutedForeground} />
                  </View>
                </React.Fragment>
              ))}

              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>About Me</Text>
              <TextInput
                style={[
                  styles.textInput,
                  styles.textArea,
                  { backgroundColor: colors.secondary, borderColor: colors.border, color: colors.foreground },
                ]}
                value={editForm.bio}
                onChangeText={(text) => setEditForm((p) => ({ ...p, bio: text }))}
                placeholder="Tell others about yourself..."
                placeholderTextColor={colors.mutedForeground}
                multiline
                numberOfLines={4}
              />

              {/* Skills Section */}
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Skills</Text>
              <View style={styles.modalSkillsContainer}>
                <View style={styles.modalSkillsList}>
                  {editForm.skills.map((skill, index) => (
                    <View
                      key={index}
                      style={[
                        styles.modalSkillChip,
                        { backgroundColor: colors.background, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.modalSkillChipText, { color: colors.foreground }]}>{skill}</Text>
                      <Pressable
                        onPress={() => handleRemoveSkill(skill)}
                        hitSlop={8}
                        style={styles.modalSkillRemoveBtn}
                      >
                        <Ionicons name="close-circle" size={16} color={colors.mutedForeground} />
                      </Pressable>
                    </View>
                  ))}
                </View>

                {/* Add new skill input */}
                <View style={styles.addSkillRow}>
                  <TextInput
                    style={[
                      styles.addSkillInput,
                      { backgroundColor: colors.secondary, borderColor: colors.border, color: colors.foreground },
                    ]}
                    value={newSkill}
                    onChangeText={setNewSkill}
                    placeholder="Add a new skill..."
                    placeholderTextColor={colors.mutedForeground}
                    onSubmitEditing={handleAddSkill}
                    returnKeyType="done"
                  />
                  <Pressable
                    onPress={handleAddSkill}
                    style={({ pressed }) => [
                      styles.addSkillBtn,
                      { backgroundColor: colors.primary, opacity: pressed ? 0.7 : 1 },
                    ]}
                  >
                    <Ionicons name="add" size={18} color="#FFFFFF" />
                  </Pressable>
                </View>
              </View>

              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Location</Text>
              <TextInput
                style={[styles.textInput, { backgroundColor: colors.secondary, borderColor: colors.border, color: colors.foreground }]}
                value={editForm.location}
                onChangeText={(text) => setEditForm((p) => ({ ...p, location: text }))}
                placeholder="Location"
                placeholderTextColor={colors.mutedForeground}
              />

              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                Interests &amp; topics (comma-separated)
              </Text>
              <TextInput
                style={[styles.textInput, { backgroundColor: colors.secondary, borderColor: colors.border, color: colors.foreground }]}
                value={editForm.topics || ''}
                onChangeText={(text) => setEditForm((current) => ({ ...current, topics: text }))}
                placeholder="Music, Travel, Photography"
                placeholderTextColor={colors.mutedForeground}
              />

              {!hasGenderSet && (
                <>
                  <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                    Gender for coffee matching
                  </Text>
                  <Text style={[styles.matchingGenderNote, { color: colors.mutedForeground }]}>
                    Self-reported and used only to form weekly coffee groups.
                  </Text>
                  <View style={styles.modalSkillsList}>
                    {([
                      ['male', 'Male'],
                      ['female', 'Female'],
                      ['non_binary', 'Non-binary'],
                      ['other', 'Other'],
                      ['prefer_not_to_say', 'Prefer not to say'],
                      ['', 'Not set'],
                    ] as const).map(([value, label]) => {
                      const selected = editForm.coffeeMatchingGender === value;
                      return (
                        <Pressable
                          key={value || 'not-set'}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          onPress={() => setEditForm((p) => ({ ...p, coffeeMatchingGender: value }))}
                          style={[
                            styles.matchingGenderOption,
                            {
                              backgroundColor: selected ? colors.primary : colors.secondary,
                              borderColor: selected ? colors.primary : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.matchingGenderOptionText,
                              { color: selected ? colors.primaryForeground : colors.foreground },
                            ]}
                          >
                            {label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              )}
            </ScrollView>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Save profile"
              disabled={savingProfile}
              onPress={handleSaveEdit}
              style={({ pressed }) => [
                styles.saveProfileButton,
                {
                  bottom: Math.max(insets.bottom, 18),
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  opacity: pressed || savingProfile ? 0.75 : 1,
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                },
              ]}
            >
              {savingProfile ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Ionicons name="checkmark" size={20} color={colors.primary} />
              )}
            </Pressable>
          </View>
        </View>
      </Modal>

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
                void handleShareProfile();
              }}
            >
              <Ionicons name="share-outline" size={18} color={colors.foreground} />
              <Text style={[styles.menuItemText, { color: colors.foreground }]}>Share Profile</Text>
            </Pressable>
            <Pressable
              style={styles.menuItem}
              onPress={() => {
                setMenuVisible(false);
                handleOpenEdit();
              }}
            >
              <Ionicons name="create-outline" size={18} color={colors.foreground} />
              <Text style={[styles.menuItemText, { color: colors.foreground }]}>Edit Profile</Text>
            </Pressable>
            <Pressable
              style={styles.menuItem}
              onPress={() => {
                setMenuVisible(false);
                router.push('/account/settings' as any);
              }}
            >
              <Ionicons name="settings-outline" size={18} color={colors.foreground} />
              <Text style={[styles.menuItemText, { color: colors.foreground }]}>Hub Settings</Text>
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
    position: 'relative',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    letterSpacing: -0.2,
  },
  qrSection: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  qrHandle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
  },
  qrHint: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    textAlign: 'center',
  },
  qrActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 2,
  },
  regenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 2,
  },
  regenText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
    gap: 20,
  },

  /* 1. Hero Card & Static Curved Line Background */
  heroCard: {
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
  },
  heroGradient: {
    padding: 16,
    position: 'relative',
    minHeight: 140,
    overflow: 'hidden',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    zIndex: 2,
  },
  avatarCircle: {
    width: 70,
    height: 70,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarImage: {
    width: 70,
    height: 70,
    borderRadius: 20,
  },
  avatarText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 24,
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
    fontSize: 19,
    letterSpacing: -0.3,
  },
  heroHandle: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13.5,
  },
  heroSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    marginTop: 1,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#10B981',
  },
  statusText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12.5,
    color: '#34D399',
  },
  editBtnContainer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 6,
    zIndex: 2,
  },
  editProfileBtn: {
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#FF6B55',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 4,
  },
  editProfileBtnGradient: {
    paddingHorizontal: 16,
    paddingVertical: 7.5,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  editProfileBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12.5,
    color: '#FFFFFF',
  },

  /* Base Section */
  section: {
    paddingVertical: 2,
  },
  sectionTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14.5,
    marginBottom: 8,
    letterSpacing: -0.2,
  },
  sectionTitleInline: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    letterSpacing: -0.2,
  },
  cardHeaderWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 10,
  },

  /* About Me */
  bioText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 20,
  },

  /* Two Column Layout */
  twoColumnRow: {
    flexDirection: 'row',
    gap: 16,
    alignItems: 'flex-start',
  },
  colSection: {
    flex: 1,
  },

  /* Info Item List (Personal & Work) */
  infoItemList: {
    gap: 12,
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  infoIcon: {
    marginTop: 2,
  },
  infoTextGroup: {
    flex: 1,
    gap: 1,
  },
  infoLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },
  infoValue: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12.5,
  },

  /* Skills */
  skillsWrapper: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  skillChip: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
  },
  skillChipText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12.5,
  },

  /* Profile interests */
  preferenceList: {
    gap: 10,
  },
  prefItem: {
    gap: 1,
  },
  prefLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },
  prefValue: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12.5,
  },
  profileTopics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  profileTopicChip: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  profileTopicText: {
    fontSize: 10,
    fontFamily: 'Inter_500Medium',
  },

  /* Activity */
  activityList: {
    gap: 11,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  activityLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  activityLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11.5,
  },
  activityValue: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12.5,
  },
  ratingGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  /* Edit Modal */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 20,
    maxHeight: '85%',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  modalTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
  },
  modalScroll: {
    maxHeight: 400,
  },
  inputLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    marginBottom: 6,
    marginTop: 10,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
  },
  profileDropdown: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  profileDropdownValue: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  profileDropdownText: {
    flex: 1,
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
  },
  companyParentLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  modalSkillsContainer: {
    gap: 8,
  },
  modalSkillsList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  modalSkillChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 14,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 6,
  },
  modalSkillChipText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12.5,
  },
  modalSkillRemoveBtn: {
    padding: 2,
  },
  matchingGenderNote: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    marginBottom: 8,
  },
  matchingGenderOption: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  matchingGenderOptionText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
  },
  addSkillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  addSkillInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
  addSkillBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveProfileButton: {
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
  modalAvatarPickRow: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 12,
    gap: 8,
  },
  modalAvatarPickWrap: {
    position: 'relative',
  },
  avatarCameraBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
});
