import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text, useThemePreference } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo, useState } from 'react';
import { Image } from 'expo-image';
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MiniChatAppIcon, resolveAppIconId } from '@/components/common/AppIcons';
import { useActiveOccasion } from '@/components/common/SeasonalDecor';
import { UserAvatar } from '@/components/common/UserAvatar';
import {
  EducationEntry,
  SocialLinkEntry,
  useAuth,
} from '@/context/auth-context';
import { useCall } from '@/context/call-context';
import { Conversation, normalizeServerMediaUrl, useChat } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import {
  formatSocialDisplayHost,
  getSocialPlatformMeta,
  normalizeSocialUrl,
} from '@/utils/socialLinks';

export interface UserProfileData {
  name: string;
  handle: string;
  avatarUrl?: string;
  coverUrl?: string;
  initials?: string;
  role: string;
  department: string;
  team: string;
  company: string;
  status: string;
  statusActive: boolean;
  bio: string;
  email: string;
  phone: string;
  location: string;
  timezone: string;
  website?: string;
  education?: EducationEntry[];
  socialLinks?: SocialLinkEntry[];
  joined: string;
  reportsTo: string;
  skills: string[];
  coffee: string;
  availability: string;
  breakStyle: string;
  topics: string;
  stats: {
    messagesSent: number;
    coffeeBreaks: number;
    peopleConnected: number;
    rating: number | null;
  };
}

interface UserProfileModalProps {
  visible: boolean;
  onClose: () => void;
  conversation?: Partial<Conversation>;
  customProfile?: Partial<UserProfileData>;
  onMessagePress?: (conversationId: string) => void;
}

export function UserProfileModal({
  visible,
  onClose,
  conversation,
  customProfile,
  onMessagePress,
}: UserProfileModalProps) {
  const colors = useColors();
  const isDark = colors.scheme === 'dark';
  const insets = useSafeAreaInsets();
  const { systemPrefs } = useThemePreference();
  const activeOccasion = useActiveOccasion();
  const { conversations, createConversation, markRead } = useChat();
  const { startCall } = useCall();
  const { user: currentUser } = useAuth();

  const [dbUser, setDbUser] = useState<any>(null);

  const contactName = conversation?.name || customProfile?.name || 'Contact';
  const contactUsername = conversation?.username || customProfile?.handle;
  const contactHandle = contactUsername || `@${contactName.toLowerCase().replace(/\s+/g, '.')}`;
  const avatarUrl = conversation?.avatarUrl || customProfile?.avatarUrl;
  const initials = conversation?.initials || customProfile?.initials || contactName.slice(0, 2).toUpperCase();
  const isOnline = conversation?.online ?? customProfile?.statusActive ?? false;

  const normalizeUsername = (username?: string) => username?.replace(/^@/, '').trim().toLowerCase();
  const isCurrentUser = Boolean(
    currentUser?.username &&
    contactUsername &&
    normalizeUsername(contactUsername) === normalizeUsername(currentUser.username),
  );

  // Fetch authentic user details from backend whenever modal opens
  useEffect(() => {
    if (!visible) {
      setDbUser(null);
      return;
    }

    const identifier = contactUsername?.replace(/^@/, '') || conversation?.userId || conversation?.id;
    if (!identifier) return;

    let isMounted = true;
    setDbUser(null);
    (async () => {
      try {
        const token =
          (await AsyncStorage.getItem('@minichat_access_token')) ||
          (await AsyncStorage.getItem('@minichat_jwt_token'));
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch(
          `${getApiBaseUrl()}/auth/users/${encodeURIComponent(identifier.trim())}`,
          { headers },
        );
        if (res.ok && isMounted) {
          setDbUser(await res.json());
        }
      } catch (e) {
        console.warn('Failed to fetch user profile from DB:', e);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [visible, contactUsername, conversation?.userId, conversation?.id]);

  const effectiveName =
    dbUser?.full_name ||
    (isCurrentUser ? currentUser?.fullName || contactName : contactName);
  const effectiveHandle = dbUser?.username
    ? `@${dbUser.username}`
    : isCurrentUser
      ? `@${currentUser?.username || contactHandle.replace(/^@/, '')}`
      : contactHandle.startsWith('@')
        ? contactHandle
        : `@${contactHandle}`;
  const effectiveAvatar =
    dbUser?.avatar_url ||
    (isCurrentUser ? currentUser?.avatarUrl || avatarUrl : avatarUrl);
  const rawCover =
    dbUser?.cover_url ||
    (isCurrentUser ? currentUser?.coverUrl : customProfile?.coverUrl) ||
    '';
  const coverUri = rawCover ? normalizeServerMediaUrl(rawCover) || rawCover : '';
  const effectiveBio =
    dbUser?.bio ||
    (isCurrentUser ? currentUser?.aboutMe : customProfile?.bio) ||
    '';
  const effectiveEmail =
    dbUser?.email ||
    (isCurrentUser ? currentUser?.email : customProfile?.email) ||
    '';
  const effectivePhone =
    dbUser?.phone ||
    (isCurrentUser ? currentUser?.phone : customProfile?.phone) ||
    '';
  const effectiveLocation =
    dbUser?.location ||
    (isCurrentUser ? currentUser?.location : customProfile?.location) ||
    '';
  const effectiveWebsite =
    dbUser?.website ||
    (isCurrentUser ? currentUser?.website : customProfile?.website) ||
    '';
  const effectiveEducation: EducationEntry[] = Array.isArray(dbUser?.education)
    ? dbUser.education
    : isCurrentUser && Array.isArray(currentUser?.education)
      ? currentUser.education
      : customProfile?.education || [];
  const effectiveSocials: SocialLinkEntry[] = Array.isArray(dbUser?.social_links)
    ? dbUser.social_links
    : isCurrentUser && Array.isArray(currentUser?.socialLinks)
      ? currentUser.socialLinks
      : customProfile?.socialLinks || [];

  const contactsCount =
    dbUser?.people_connected_count ??
    (isCurrentUser ? currentUser?.peopleConnectedCount : customProfile?.stats?.peopleConnected) ??
    0;
  const messagesCount =
    dbUser?.messages_sent_count ??
    (isCurrentUser ? currentUser?.messagesSentCount : customProfile?.stats?.messagesSent) ??
    0;
  const onlineNow = dbUser?.is_online !== undefined ? Boolean(dbUser.is_online) : isOnline;

  const parseTopics = (raw?: string | null): string[] =>
    (raw || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const effectiveTopics = useMemo<string[]>(() => {
    if (Array.isArray(dbUser?.interests) && dbUser.interests.length > 0) {
      return (dbUser.interests as unknown[]).map((v) => String(v || '').trim()).filter(Boolean);
    }
    if (isCurrentUser && Array.isArray(currentUser?.interests) && currentUser.interests.length > 0) {
      return currentUser.interests.filter(Boolean);
    }
    const raw =
      dbUser?.topics ??
      (isCurrentUser ? currentUser?.topics : customProfile?.topics) ??
      '';
    return parseTopics(raw);
  }, [dbUser?.interests, dbUser?.topics, isCurrentUser, currentUser?.interests, currentUser?.topics, customProfile?.topics]);

  const myTopicsSet = useMemo(() => {
    const mine = [
      ...(Array.isArray(currentUser?.interests) ? currentUser.interests : []),
      ...parseTopics(currentUser?.topics),
    ];
    return new Set(mine.map((t) => t.toLowerCase()));
  }, [currentUser?.interests, currentUser?.topics]);

  // Mutual groups & channels that both the current user and this peer belong to
  const mutualCommunities = useMemo(() => {
    const peerId = dbUser?.id ? String(dbUser.id) : conversation?.userId ? String(conversation.userId) : '';
    const peerHandleClean = normalizeUsername(effectiveHandle);

    return conversations.filter((c) => {
      const isCommunity =
        c.conversationType === 'group' ||
        c.conversationType === 'channel' ||
        Boolean(c.isTeam);
      if (!isCommunity) return false;
      if (isCurrentUser) return true;

      const members = c.teamMembers || [];
      return members.some((m) => {
        if (peerId && String(m.id) === peerId) return true;
        if (peerHandleClean && normalizeUsername(m.username) === peerHandleClean) return true;
        return false;
      });
    });
  }, [conversations, dbUser?.id, conversation?.userId, effectiveHandle, isCurrentUser]);

  const handleOpenPrivateMessage = () => {
    Haptics.selectionAsync();
    onClose();

    const targetId = conversation?.id;
    const existing = conversations.find(
      (c) =>
        (targetId && c.id === targetId) ||
        (c.username && effectiveHandle && c.username.toLowerCase() === effectiveHandle.toLowerCase()) ||
        c.name.toLowerCase() === effectiveName.toLowerCase(),
    );

    let finalId = existing ? existing.id : '';
    if (existing) {
      markRead(existing.id);
    } else {
      const newConv = createConversation(effectiveName, effectiveAvatar, effectiveHandle);
      finalId = newConv.id;
    }

    if (onMessagePress) {
      onMessagePress(finalId);
    } else {
      router.push({ pathname: '/chat/[id]', params: { id: finalId } });
    }
  };

  const handleStartCall = (type: 'voice' | 'video') => {
    Haptics.selectionAsync();
    onClose();
    void startCall({
      type,
      callerName: effectiveName,
      callerHandle: effectiveHandle,
      callerAvatarUrl: effectiveAvatar,
      conversationId: conversation?.id,
    });
  };

  const handleOpenLink = async (rawUrl: string) => {
    Haptics.selectionAsync();
    const url = normalizeSocialUrl(rawUrl);
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) await Linking.openURL(url);
      else Alert.alert('Cannot open link', url);
    } catch {
      Alert.alert('Cannot open link', url);
    }
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) + 24 }}
        >
          {/* 1. Full-bleed Cover Image to the Very Top + Floating Close Button */}
          <View style={styles.coverBox}>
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
                colors={isDark ? ['#1E293B', '#334155', '#0F172A'] : ['#1F2937', '#374151', '#111827']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
            )}
            <LinearGradient
              colors={['rgba(0,0,0,0.4)', 'rgba(0,0,0,0.06)', 'rgba(0,0,0,0.48)']}
              locations={[0, 0.5, 1]}
              style={StyleSheet.absoluteFill}
            />

            <View style={styles.floatingTopBar}>
              <View style={{ width: 38 }} />
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  onClose();
                }}
                style={({ pressed }) => [styles.glassCircleBtn, { opacity: pressed ? 0.7 : 1 }]}
                hitSlop={8}
                accessibilityLabel="Close profile"
              >
                <Ionicons name="close" size={20} color={colors.primary} />
              </Pressable>
            </View>
          </View>

          {/* 2. Squircle Avatar & Under-Cover Quick Actions */}
          <View style={styles.contentPad}>
            <View style={styles.avatarRow}>
              <View
                style={[
                  styles.avatarFrame,
                  { borderColor: colors.background, backgroundColor: colors.card },
                ]}
              >
                <UserAvatar
                  url={effectiveAvatar}
                  name={effectiveName}
                  initials={initials}
                  size={84}
                  shape="squircle"
                  borderRadius={18}
                  showStatusDot={false}
                />
              </View>
              {!isCurrentUser && (
                <View style={styles.quickActions}>
                  <Pressable
                    onPress={handleOpenPrivateMessage}
                    style={({ pressed }) => [
                      styles.actionCircleBtn,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                        opacity: pressed ? 0.72 : 1,
                        transform: [{ scale: pressed ? 0.94 : 1 }],
                      },
                    ]}
                    hitSlop={6}
                    accessibilityLabel="Message"
                  >
                    <Ionicons name="chatbubble-outline" size={18} color={colors.primary} />
                  </Pressable>
                  <Pressable
                    onPress={() => handleStartCall('voice')}
                    style={({ pressed }) => [
                      styles.actionCircleBtn,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                        opacity: pressed ? 0.72 : 1,
                        transform: [{ scale: pressed ? 0.94 : 1 }],
                      },
                    ]}
                    hitSlop={6}
                    accessibilityLabel="Audio call"
                  >
                    <Ionicons name="call-outline" size={18} color={colors.primary} />
                  </Pressable>
                  <Pressable
                    onPress={() => handleStartCall('video')}
                    style={({ pressed }) => [
                      styles.actionCircleBtn,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                        opacity: pressed ? 0.72 : 1,
                        transform: [{ scale: pressed ? 0.94 : 1 }],
                      },
                    ]}
                    hitSlop={6}
                    accessibilityLabel="Video call"
                  >
                    <Ionicons name="videocam-outline" size={18} color={colors.primary} />
                  </Pressable>
                </View>
              )}
            </View>

            <View style={styles.nameBlock}>
              <Text style={[styles.displayName, { color: colors.foreground }]}>
                {effectiveName}
              </Text>
              <View style={styles.metaInlineRow}>
                <Text style={[styles.handleText, { color: colors.primary }]}>
                  {effectiveHandle}
                </Text>
                <Text style={[styles.dotSep, { color: colors.mutedForeground }]}>·</Text>
                <View
                  style={[
                    styles.statusDot,
                    { backgroundColor: onlineNow ? '#22C55E' : colors.mutedForeground },
                  ]}
                />
                <Text style={[styles.metaInlineText, { color: colors.mutedForeground }]}>
                  {onlineNow ? 'Online' : 'Offline'}
                </Text>
                {Boolean(effectiveLocation) && (
                  <>
                    <Text style={[styles.dotSep, { color: colors.mutedForeground }]}>·</Text>
                    <Ionicons name="location-outline" size={13} color={colors.mutedForeground} />
                    <Text style={[styles.metaInlineText, { color: colors.mutedForeground }]} numberOfLines={1}>
                      {effectiveLocation}
                    </Text>
                  </>
                )}
              </View>
            </View>
          </View>

          <View style={[styles.bioSection, { borderTopColor: colors.border }]}>
            <Text style={[styles.bioLabel, { color: colors.primary }]}>BIO</Text>
            <Text style={[styles.bioText, { color: effectiveBio ? colors.foreground : colors.mutedForeground }]}>
              {effectiveBio || 'Hey there! I am using MiniChat.'}
            </Text>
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
                {messagesCount}
              </Text>
              <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Messages</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statCell}>
              <Text style={[styles.statNumber, { color: colors.foreground }]}>
                {mutualCommunities.length}
              </Text>
              <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
                {isCurrentUser ? 'Communities' : 'In Common'}
              </Text>
            </View>
          </View>

          {/* 5. Two-Column Flexbox Personal Info (Borderless, No Cards) */}
          <View style={[styles.flatSection, { borderBottomColor: colors.border }]}>
            <Text style={[styles.sectionEyebrow, { color: colors.primary }]}>PERSONAL INFO</Text>
            <View style={styles.flexGrid}>
              <View style={styles.flexGridRow}>
                {Boolean(effectivePhone) && (
                  <View style={styles.flexGridItemLeft}>
                    <View style={styles.flexItemHeader}>
                      <Ionicons name="call-outline" size={14} color={colors.mutedForeground} />
                      <Text style={[styles.flexItemLabel, { color: colors.mutedForeground }]}>Mobile</Text>
                    </View>
                    <Text style={[styles.flexItemValue, { color: colors.foreground }]} numberOfLines={1}>
                      {effectivePhone}
                    </Text>
                  </View>
                )}

                <View style={effectivePhone ? styles.flexGridItemRight : styles.flexGridItemLeft}>
                  <View style={styles.flexItemHeader}>
                    <Ionicons name="at-outline" size={14} color={colors.mutedForeground} />
                    <Text style={[styles.flexItemLabel, { color: colors.mutedForeground }]}>Username</Text>
                  </View>
                  <Text
                    style={[
                      styles.flexItemValue,
                      { color: colors.foreground },
                    ]}
                    numberOfLines={1}
                  >
                    {effectiveHandle}
                  </Text>
                </View>
              </View>

              <View style={styles.flexGridRow}>
                {Boolean(effectiveEmail) && (
                  <View style={styles.flexGridItemLeft}>
                    <View style={styles.flexItemHeader}>
                      <Ionicons name="mail-outline" size={14} color={colors.mutedForeground} />
                      <Text style={[styles.flexItemLabel, { color: colors.mutedForeground }]}>Email</Text>
                    </View>
                    <Text style={[styles.flexItemValue, { color: colors.foreground }]} numberOfLines={1}>
                      {effectiveEmail}
                    </Text>
                  </View>
                )}

                <View style={effectiveEmail ? styles.flexGridItemRight : styles.flexGridItemLeft}>
                  <View style={styles.flexItemHeader}>
                    <Ionicons name="location-outline" size={14} color={colors.mutedForeground} />
                    <Text style={[styles.flexItemLabel, { color: colors.mutedForeground }]}>Location</Text>
                  </View>
                  <Text
                    style={[
                      styles.flexItemValue,
                      { color: effectiveLocation ? colors.foreground : colors.mutedForeground },
                    ]}
                    numberOfLines={1}
                  >
                    {effectiveLocation || 'Not set'}
                  </Text>
                </View>
              </View>

              {Boolean(effectiveWebsite) && (
                <Pressable
                  onPress={() => void handleOpenLink(effectiveWebsite)}
                  style={styles.flexGridItemFull}
                >
                  <View style={styles.flexItemHeader}>
                    <Ionicons name="globe-outline" size={14} color={colors.mutedForeground} />
                    <Text style={[styles.flexItemLabel, { color: colors.mutedForeground }]}>Website</Text>
                  </View>
                  <Text style={[styles.flexItemValue, { color: colors.primary }]} numberOfLines={1}>
                    {formatSocialDisplayHost(effectiveWebsite)}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>

          {/* 6. Education (Borderless Flat List) */}
          <View style={[styles.flatSection, { borderBottomColor: colors.border }]}>
            <Text style={[styles.sectionEyebrow, { color: colors.primary }]}>EDUCATION</Text>
            {effectiveEducation.length > 0 ? (
              effectiveEducation.map((edu, idx) => (
                <View
                  key={`${edu.school}-${idx}`}
                  style={[
                    styles.flatRow,
                    idx < effectiveEducation.length - 1 && {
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
              ))
            ) : (
              <Text style={[styles.emptySectionText, { color: colors.mutedForeground }]}>
                No education listed yet
              </Text>
            )}
          </View>

          {/* 7. Socials (Icons Only) */}
          <View style={[styles.flatSection, { borderBottomColor: colors.border }]}>
            <Text style={[styles.sectionEyebrow, { color: colors.primary }]}>SOCIALS</Text>
            {effectiveSocials.length > 0 ? (
              <View style={styles.socialsRowSection}>
                {effectiveSocials.map((item, idx) => {
                  const meta = getSocialPlatformMeta(item.platform, item.url);
                  const iconColor =
                    isDark && (meta.color === '#111827' || meta.color === '#24292F')
                      ? '#F8FAFC'
                      : meta.color;
                  return (
                    <Pressable
                      key={`sec-${item.platform}-${idx}`}
                      onPress={() => void handleOpenLink(item.url)}
                      accessibilityLabel={meta.label}
                      style={({ pressed }) => [
                        styles.socialIconBtn,
                        { backgroundColor: `${iconColor}16`, opacity: pressed ? 0.7 : 1 },
                      ]}
                    >
                      <Ionicons name={meta.icon} size={20} color={iconColor} />
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <Text style={[styles.emptySectionText, { color: colors.mutedForeground }]}>
                No social accounts linked yet
              </Text>
            )}
          </View>

          {/* 8. Topics & Interests (Highlights Shared Similarities) */}
          <View style={[styles.flatSection, { borderBottomColor: colors.border }]}>
            <Text style={[styles.sectionEyebrow, { color: colors.primary }]}>TOPICS &amp; INTERESTS</Text>
            {effectiveTopics.length > 0 ? (
              <View style={styles.topicsWrap}>
                {effectiveTopics.map((topic, idx) => {
                  const isShared = !isCurrentUser && myTopicsSet.has(topic.toLowerCase());
                  return (
                    <View
                      key={`${topic}-${idx}`}
                      style={[
                        styles.topicTag,
                        {
                          backgroundColor: isShared
                            ? `${colors.primary}1C`
                            : isDark
                              ? 'rgba(255,255,255,0.07)'
                              : 'rgba(15,23,42,0.05)',
                        },
                      ]}
                    >
                      {isShared && (
                        <Ionicons name="sparkles" size={11} color={colors.primary} />
                      )}
                      <Text
                        style={[
                          styles.topicTagText,
                          { color: isShared ? colors.primary : colors.foreground },
                        ]}
                      >
                        {topic}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ) : (
              <Text style={[styles.emptySectionText, { color: colors.mutedForeground }]}>
                No topics added yet
              </Text>
            )}
          </View>

          {/* 9. Groups & Channels in Common */}
          <View style={styles.flatSectionNoBorder}>
            <Text style={[styles.sectionEyebrow, { color: colors.primary }]}>
              {isCurrentUser ? 'GROUPS & CHANNELS' : 'GROUPS & CHANNELS IN COMMON'}
            </Text>
            {mutualCommunities.length > 0 ? (
              mutualCommunities.map((item, idx) => {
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
                      onClose();
                      router.push(`/chat/${item.id}` as any);
                    }}
                    style={({ pressed }) => [
                      styles.flatRow,
                      idx < mutualCommunities.length - 1 && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: colors.border,
                      },
                      { opacity: pressed ? 0.7 : 1 },
                    ]}
                  >
                    {isOfficialMiniChat ? (
                      <MiniChatAppIcon
                        iconId={resolveAppIconId(systemPrefs.appIcon ?? 'auto', activeOccasion?.id ?? null)}
                        size={38}
                      />
                    ) : isChannel && !item.avatarUrl ? (
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 10,
                          backgroundColor: colors.primary + '1C',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Ionicons name="megaphone" size={18} color={colors.primary} />
                      </View>
                    ) : (
                      <UserAvatar
                        url={item.avatarUrl}
                        name={item.name}
                        size={38}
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
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
                  </Pressable>
                );
              })
            ) : (
              <Text style={[styles.emptySectionText, { color: colors.mutedForeground }]}>
                {isCurrentUser
                  ? 'No groups or channels joined yet'
                  : 'No groups or channels in common yet'}
              </Text>
            )}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  coverBox: {
    height: 186,
    width: '100%',
    position: 'relative',
    justifyContent: 'space-between',
  },
  floatingTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  coverQuickActions: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 8,
    paddingRight: 16,
    paddingBottom: 12,
  },
  glassCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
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
  avatarFrame: {
    borderRadius: 22,
    borderWidth: 3.5,
    overflow: 'hidden',
  },
  quickActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: -4,
  },
  actionCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameBlock: {
    marginTop: 12,
  },
  displayName: {
    fontSize: 23,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  metaInlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  handleText: {
    fontSize: 14,
    fontWeight: '600',
  },
  dotSep: {
    fontSize: 14,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  metaInlineText: {
    fontSize: 13,
  },
  bioSection: {
    marginTop: 14,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 2,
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
  socialsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  socialIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    marginHorizontal: 20,
    marginTop: 18,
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
  flatSection: {
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  flatSectionNoBorder: {
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  sectionEyebrow: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 12,
  },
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
  emptySectionText: {
    fontSize: 13.5,
  },
  socialsRowSection: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  topicsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  topicTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
  },
  topicTagText: {
    fontSize: 13,
    fontWeight: '500',
  },
  communityTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});
