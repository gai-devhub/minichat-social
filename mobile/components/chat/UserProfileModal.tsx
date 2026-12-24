import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from '@/context/theme-context';
import { Feather, Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import {
  Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CurvedCardBackground } from '@/components/CurvedCardBackground';
import { useAuth } from '@/context/auth-context';
import { Conversation, useChat } from '@/context/chat-context';
import { useCall } from '@/context/call-context';
import { useColors } from '@/hooks/useColors';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { UserAvatar } from '@/components/UserAvatar';
function parseCoffeeTopics(raw?: string | null): string[] {
  if (!raw) return [];
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

const getApiBaseUrl = () => {
  if (Platform.OS === 'android') return 'http://10.0.2.2:8000/api';
  return 'http://127.0.0.1:8000/api';
};

export interface UserProfileData {
  name: string;
  handle: string;
  avatarUrl?: string;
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
  const compact = colors.compactUi;
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 44);
  const { conversations, createConversation, markRead } = useChat();
  const { startCall } = useCall();
  const { user: currentUser } = useAuth();

  // Authentic database user state
  const [dbUser, setDbUser] = useState<any>(null);

  // Generate dynamic profile data based on conversation or fallback
  const contactName = conversation?.name || customProfile?.name || 'Contact';
  const contactUsername = conversation?.username || customProfile?.handle;
  const contactHandle = contactUsername || `@${contactName.toLowerCase().replace(/\s+/g, '.')}`;
  const avatarUrl = conversation?.avatarUrl || customProfile?.avatarUrl;
  const initials = conversation?.initials || customProfile?.initials || contactName.slice(0, 2).toUpperCase();
  const isOnline = conversation?.online ?? customProfile?.statusActive ?? true;

  const normalizeUsername = (username?: string) => username?.replace(/^@/, '').trim().toLowerCase();
  const isCurrentUser = Boolean(
    currentUser?.username &&
    contactUsername &&
    normalizeUsername(contactUsername) === normalizeUsername(currentUser.username)
  );

  // Fetch full authentic user details from database whenever modal opens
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
        const token = await AsyncStorage.getItem('@minichat_access_token');
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const res = await fetch(`${getApiBaseUrl()}/auth/users/${encodeURIComponent(identifier.trim())}`, {
          headers,
        });
        if (res.ok && isMounted) {
          const data = await res.json();
          setDbUser(data);
        }
      } catch (e) {
        console.warn('Failed to fetch user from DB:', e);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [visible, isCurrentUser, currentUser, contactUsername, conversation?.userId, conversation?.id]);

  const effectiveName = dbUser?.full_name || (isCurrentUser ? (currentUser?.fullName || contactName) : contactName);
  const effectiveHandle = dbUser?.username ? `@${dbUser.username}` : (isCurrentUser ? `@${currentUser?.username || contactHandle.replace(/^@/, '')}` : (contactHandle.startsWith('@') ? contactHandle : `@${contactHandle}`));
  const effectiveAvatar = dbUser?.avatar_url || (isCurrentUser ? (currentUser?.avatarUrl || avatarUrl) : avatarUrl);

  const defaultSkillsByDept: Record<string, string[]> = {
    'Software Engineering': ['TypeScript', 'React Native', 'FastAPI', 'PostgreSQL'],
    'Product & Design': ['UI/UX', 'Figma', 'Design Systems', 'User Research'],
    'Cloud & Infrastructure': ['AWS', 'Docker', 'Kubernetes', 'CI/CD'],
    'HR': ['Talent Acquisition', 'Leadership', 'Team Building', 'Employee Success'],
    'Finance': ['Budgeting', 'Financial Analysis', 'Auditing', 'Reporting'],
    'Marketing': ['Growth Strategy', 'SEO', 'Brand Positioning', 'Content'],
    'General': ['Team Collaboration', 'Leadership', 'Problem Solving', 'UI/UX'],
  };

  const effectiveDept = dbUser?.department || (isCurrentUser
    ? (currentUser?.department || 'General')
    : (customProfile?.department || (conversation as any)?.department || 'General'));

  const profile: UserProfileData = {
    name: effectiveName,
    handle: effectiveHandle,
    avatarUrl: effectiveAvatar,
    initials: initials || effectiveName.slice(0, 2).toUpperCase(),
    company: dbUser?.organization ? `${dbUser.organization} (JI Holdings)` : (customProfile?.company || (conversation as any)?.company || (conversation as any)?.organization || (isCurrentUser && currentUser?.organization ? `${currentUser.organization} (JI Holdings)` : 'JI Tech (JI Holdings)')),
    role: dbUser?.role || (isCurrentUser
      ? (currentUser?.role || 'Member')
      : (customProfile?.role || (conversation as any)?.role || 'Member')),
    department: effectiveDept,
    team: dbUser?.team || (isCurrentUser
      ? (currentUser?.team || 'Core Team')
      : (customProfile?.team || (conversation as any)?.team || 'Mobile Core')),
    status: isOnline ? 'Available' : 'Away',
    statusActive: isOnline,
    bio: dbUser?.bio || (isCurrentUser ? currentUser?.aboutMe : (customProfile?.bio || (conversation as any)?.bio)) ||
      `${effectiveName} is a member of the ${effectiveDept} team at ${dbUser?.organization || 'JI Tech'}. Focused on high-impact projects and seamless team collaboration.`,
    email: dbUser?.email || (isCurrentUser ? currentUser?.email : (customProfile?.email || (conversation as any)?.email)) ||
      `${effectiveName.toLowerCase().replace(/\s+/g, '.')}@ji-tech.com`,
    phone: dbUser?.phone || (isCurrentUser ? currentUser?.phone : (customProfile?.phone || (conversation as any)?.phone)) ||
      '+233 24 555 0192',
    location: dbUser?.location || (isCurrentUser ? currentUser?.location : (customProfile?.location || (conversation as any)?.location)) ||
      'Accra, Ghana',
    timezone: dbUser?.timezone || (isCurrentUser ? 'GMT (UTC+0)' : (customProfile?.timezone || 'GMT (UTC+0)')),
    joined: dbUser?.joined || (isCurrentUser ? currentUser?.joined : (customProfile?.joined || (conversation as any)?.joined)) ||
      'March 2026',
    reportsTo: dbUser?.reports_to || (isCurrentUser ? currentUser?.reportsTo : (customProfile?.reportsTo || (conversation as any)?.reportsTo)) ||
      (effectiveDept === 'HR' ? 'Clara Osei' : effectiveDept === 'Software Engineering' ? 'Sarah Jenkins' : effectiveDept === 'Product & Design' ? 'Maya Chen' : 'Clara Osei'),
    skills: (dbUser?.skills && dbUser.skills.length > 0)
      ? dbUser.skills
      : (isCurrentUser && currentUser?.skills && currentUser.skills.length > 0)
      ? currentUser.skills
      : (customProfile?.skills && customProfile.skills.length > 0)
      ? customProfile.skills
      : ((conversation as any)?.skills && (conversation as any).skills.length > 0)
      ? (conversation as any).skills
      : (defaultSkillsByDept[effectiveDept] || defaultSkillsByDept['General']),
    coffee: dbUser?.coffee_preference || (isCurrentUser ? currentUser?.coffeePreference : customProfile?.coffee) ||
      'Cappuccino',
    availability: dbUser?.availability_hours || customProfile?.availability || '10:00 – 16:00',
    breakStyle: dbUser?.break_style || customProfile?.breakStyle || 'Casual conversation',
    topics: dbUser?.topics || (isCurrentUser ? currentUser?.topics : customProfile?.topics) || '',
    stats: {
      messagesSent: dbUser?.messages_sent_count ?? (isCurrentUser ? currentUser?.messagesSentCount : customProfile?.stats?.messagesSent) ?? 0,
      coffeeBreaks: dbUser?.coffee_breaks_count ?? (isCurrentUser ? currentUser?.coffeeBreaksCount : customProfile?.stats?.coffeeBreaks) ?? 0,
      peopleConnected: dbUser?.people_connected_count ?? (isCurrentUser ? currentUser?.peopleConnectedCount : customProfile?.stats?.peopleConnected) ?? 0,
      rating: dbUser?.rating ?? (isCurrentUser ? currentUser?.averageRating : customProfile?.stats?.rating) ?? null,
    },
  };

  const handleOpenPrivateMessage = () => {
    Haptics.selectionAsync();
    onClose();

    // Find existing conversation
    const targetId = conversation?.id;
    const existing = conversations.find(
      (c) =>
        (targetId && c.id === targetId) ||
        (c.username && contactHandle && c.username.toLowerCase() === contactHandle.toLowerCase()) ||
        c.name.toLowerCase() === contactName.toLowerCase()
    );

    let finalId = existing ? existing.id : '';
    if (existing) {
      markRead(existing.id);
    } else {
      // Create new private chat thread
      const newConv = createConversation(contactName, avatarUrl, contactHandle);
      finalId = newConv.id;
    }

    if (onMessagePress) {
      onMessagePress(finalId);
    } else {
      router.push({ pathname: '/chat/[id]', params: { id: finalId } });
    }
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <Pressable
          style={styles.backdrop}
          onPress={() => {
            Haptics.selectionAsync();
            onClose();
          }}
        />

        <View
          style={[
            styles.sheetContainer,
            compact && styles.sheetContainerCompact,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
            },
          ]}
        >
          {/* Header Bar */}
          <View style={[styles.topBar, compact && styles.topBarCompact]}>
            <View style={{ width: compact ? 30 : 36 }} />

            <Text style={[styles.modalTitle, compact && styles.modalTitleCompact, { color: colors.foreground }]}>
              Profile
            </Text>

            <ModalCloseButton onPress={onClose} />
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.scrollContent,
              compact && styles.scrollContentCompact,
              { paddingBottom: Math.max(insets.bottom, compact ? 16 : 24) + (compact ? 14 : 20) },
            ]}
          >
            {/* Hero Profile Banner Card (NO EDIT BUTTON) */}
            <View
              style={[
                styles.heroCard,
                compact && styles.heroCardCompact,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
            <CurvedCardBackground borderRadius={compact ? 18 : 24} />
            <View style={[styles.heroRow, compact && styles.heroRowCompact]}>
              <UserAvatar
                url={profile.avatarUrl}
                name={profile.name}
                initials={profile.initials}
                isOnline={profile.statusActive}
                size={compact ? 52 : 64}
                shape="squircle"
              />

              <View style={[styles.heroInfo, compact && styles.heroInfoCompact]}>
                <Text style={[styles.heroName, compact && styles.heroNameCompact, { color: colors.foreground }]}>
                  {profile.name}
                </Text>
                <Text style={[styles.heroHandle, compact && styles.heroHandleCompact, { color: colors.primary }]}>
                  {profile.handle}
                </Text>
                <Text style={[styles.heroRole, compact && styles.heroRoleCompact, { color: colors.mutedForeground }]}>
                  {profile.role} · {profile.department}
                </Text>

                <View style={[styles.statusBadgeRow, compact && styles.statusBadgeRowCompact]}>
                  <Text
                    style={[
                      styles.statusText,
                      compact && styles.statusTextCompact,
                      { color: profile.statusActive ? '#2DD4BF' : colors.mutedForeground },
                    ]}
                  >
                    {profile.status}
                  </Text>
                </View>
              </View>
            </View>

            {/* Quick Contact Actions Row */}
            <View style={[styles.actionRow, compact && styles.actionRowCompact]}>
              <Pressable
                onPress={handleOpenPrivateMessage}
                style={({ pressed }) => [
                  styles.actionPill,
                  compact && styles.actionPillCompact,
                  { backgroundColor: colors.background, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Ionicons name="chatbubble-outline" size={compact ? 15 : 17} color={colors.foreground} />
                <Text style={[styles.actionPillText, compact && styles.actionPillTextCompact, { color: colors.foreground }]}>
                  Message
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  onClose();
                  startCall({
                    type: 'voice',
                    callerName: profile.name,
                    callerHandle: profile.handle,
                    callerAvatarUrl: profile.avatarUrl,
                  });
                }}
                style={({ pressed }) => [
                  styles.actionPill,
                  compact && styles.actionPillCompact,
                  { backgroundColor: colors.background, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Ionicons name="call-outline" size={compact ? 15 : 17} color={colors.foreground} />
                <Text style={[styles.actionPillText, compact && styles.actionPillTextCompact, { color: colors.foreground }]}>
                  Audio
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  onClose();
                  startCall({
                    type: 'video',
                    callerName: profile.name,
                    callerHandle: profile.handle,
                    callerAvatarUrl: profile.avatarUrl,
                  });
                }}
                style={({ pressed }) => [
                  styles.actionPill,
                  compact && styles.actionPillCompact,
                  { backgroundColor: colors.background, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Ionicons name="videocam-outline" size={compact ? 15 : 17} color={colors.foreground} />
                <Text style={[styles.actionPillText, compact && styles.actionPillTextCompact, { color: colors.foreground }]}>
                  Video
                </Text>
              </Pressable>
            </View>
          </View>

            {/* About Me Section */}
            <View style={[styles.section, compact && styles.sectionCompact]}>
              <Text
                style={[styles.sectionCardTitle, compact && styles.sectionCardTitleCompact, { color: colors.foreground }]}
              >
                About Me
              </Text>
              <Text style={[styles.bioText, compact && styles.bioTextCompact, { color: colors.foreground }]}>
                {profile.bio}
              </Text>
            </View>

            {/* Personal & Work Information Grid */}
            <View style={[styles.gridRow, compact && styles.gridRowCompact]}>
              {/* Personal Information */}
              <View style={[styles.colSection, compact && styles.colSectionCompact]}>
                <Text
                  style={[styles.sectionCardTitle, compact && styles.sectionCardTitleCompact, { color: colors.foreground }]}
                >
                  Personal Information
                </Text>

                <View style={[styles.infoItemList, compact && styles.infoItemListCompact]}>
                  <View style={[styles.infoItem, compact && styles.infoItemCompact]}>
                    <Ionicons name="person-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
                    <View style={[styles.infoItemCopy, compact && styles.infoItemCopyCompact]}>
                      <Text style={[styles.infoLabel, compact && styles.infoLabelCompact, { color: colors.mutedForeground }]}>
                        Full name
                      </Text>
                      <Text style={[styles.infoValue, compact && styles.infoValueCompact, { color: colors.foreground }]}>
                        {profile.name}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.infoItem, compact && styles.infoItemCompact]}>
                    <Ionicons name="at-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
                    <View style={[styles.infoItemCopy, compact && styles.infoItemCopyCompact]}>
                      <Text style={[styles.infoLabel, compact && styles.infoLabelCompact, { color: colors.mutedForeground }]}>
                        Username
                      </Text>
                      <Text style={[styles.infoValue, compact && styles.infoValueCompact, { color: colors.foreground }]}>
                        {profile.handle}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.infoItem, compact && styles.infoItemCompact]}>
                    <Ionicons name="mail-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
                    <View style={[styles.infoItemCopy, compact && styles.infoItemCopyCompact]}>
                      <Text style={[styles.infoLabel, compact && styles.infoLabelCompact, { color: colors.mutedForeground }]}>
                        Email
                      </Text>
                      <Text
                        style={[styles.infoValue, compact && styles.infoValueCompact, { color: colors.foreground }]}
                        numberOfLines={1}
                      >
                        {profile.email}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.infoItem, compact && styles.infoItemCompact]}>
                    <Ionicons name="call-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
                    <View style={[styles.infoItemCopy, compact && styles.infoItemCopyCompact]}>
                      <Text style={[styles.infoLabel, compact && styles.infoLabelCompact, { color: colors.mutedForeground }]}>
                        Phone
                      </Text>
                      <Text style={[styles.infoValue, compact && styles.infoValueCompact, { color: colors.foreground }]}>
                        {profile.phone}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.infoItem, compact && styles.infoItemCompact]}>
                    <Ionicons name="location-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
                    <View style={[styles.infoItemCopy, compact && styles.infoItemCopyCompact]}>
                      <Text style={[styles.infoLabel, compact && styles.infoLabelCompact, { color: colors.mutedForeground }]}>
                        Location
                      </Text>
                      <Text style={[styles.infoValue, compact && styles.infoValueCompact, { color: colors.foreground }]}>
                        {profile.location}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              {/* Work Information */}
              <View style={[styles.colSection, compact && styles.colSectionCompact]}>
                <Text
                  style={[styles.sectionCardTitle, compact && styles.sectionCardTitleCompact, { color: colors.foreground }]}
                >
                  Work Information
                </Text>

                <View style={[styles.infoItemList, compact && styles.infoItemListCompact]}>
                  {/* Company */}
                  <View style={[styles.infoItem, compact && styles.infoItemCompact]}>
                    <Ionicons name="business-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
                    <View style={[styles.infoItemCopy, compact && styles.infoItemCopyCompact]}>
                      <Text style={[styles.infoLabel, compact && styles.infoLabelCompact, { color: colors.mutedForeground }]}>
                        Company
                      </Text>
                      <Text
                        style={[
                          styles.infoValue,
                          compact && styles.infoValueCompact,
                          { color: colors.foreground, fontFamily: 'Inter_600SemiBold' },
                        ]}
                      >
                        {profile.company}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.infoItem, compact && styles.infoItemCompact]}>
                    <Ionicons name="briefcase-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
                    <View style={[styles.infoItemCopy, compact && styles.infoItemCopyCompact]}>
                      <Text style={[styles.infoLabel, compact && styles.infoLabelCompact, { color: colors.mutedForeground }]}>
                        Role
                      </Text>
                      <Text style={[styles.infoValue, compact && styles.infoValueCompact, { color: colors.foreground }]}>
                        {profile.role}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.infoItem, compact && styles.infoItemCompact]}>
                    <Ionicons name="grid-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
                    <View style={[styles.infoItemCopy, compact && styles.infoItemCopyCompact]}>
                      <Text style={[styles.infoLabel, compact && styles.infoLabelCompact, { color: colors.mutedForeground }]}>
                        Department
                      </Text>
                      <Text style={[styles.infoValue, compact && styles.infoValueCompact, { color: colors.foreground }]}>
                        {profile.department}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.infoItem, compact && styles.infoItemCompact]}>
                    <Ionicons name="people-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
                    <View style={[styles.infoItemCopy, compact && styles.infoItemCopyCompact]}>
                      <Text style={[styles.infoLabel, compact && styles.infoLabelCompact, { color: colors.mutedForeground }]}>
                        Team
                      </Text>
                      <Text style={[styles.infoValue, compact && styles.infoValueCompact, { color: colors.foreground }]}>
                        {profile.team}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.infoItem, compact && styles.infoItemCompact]}>
                    <Ionicons name="calendar-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
                    <View style={[styles.infoItemCopy, compact && styles.infoItemCopyCompact]}>
                      <Text style={[styles.infoLabel, compact && styles.infoLabelCompact, { color: colors.mutedForeground }]}>
                        Joined
                      </Text>
                      <Text style={[styles.infoValue, compact && styles.infoValueCompact, { color: colors.foreground }]}>
                        {profile.joined}
                      </Text>
                    </View>
                  </View>

                </View>
              </View>
            </View>

            {/* Skills Section */}
            <View style={[styles.section, compact && styles.sectionCompact]}>
              <Text
                style={[styles.sectionCardTitle, compact && styles.sectionCardTitleCompact, { color: colors.foreground }]}
              >
                Skills
              </Text>
              <View style={[styles.skillsWrap, compact && styles.skillsWrapCompact]}>
                {profile.skills.map((skill, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.skillPill,
                      compact && styles.skillPillCompact,
                      { backgroundColor: colors.secondary, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.skillPillText, compact && styles.skillPillTextCompact, { color: colors.foreground }]}>
                      {skill}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Bottom Side-by-Side: Interests & Activity */}
            <View style={[styles.twoColumnRow, compact && styles.twoColumnRowCompact]}>
              {/* Interests */}
              <View style={[styles.colSection, compact && styles.colSectionCompact]}>
                <View style={[styles.cardHeaderWithIcon, compact && styles.cardHeaderWithIconCompact]}>
                  <Ionicons name="sparkles-outline" size={compact ? 15 : 18} color="#F59E0B" />
                  <Text
                    style={[
                      styles.sectionTitleInline,
                      compact && styles.sectionTitleInlineCompact,
                      { color: colors.foreground },
                    ]}
                  >
                    Interests
                  </Text>
                </View>

                <View style={[styles.preferenceList, compact && styles.preferenceListCompact]}>
                  <View style={styles.prefItem}>
                    <Text style={[styles.prefLabel, compact && styles.prefLabelCompact, { color: colors.mutedForeground }]}>
                      Topics they enjoy
                    </Text>
                    {parseCoffeeTopics(profile.topics).length ? (
                      <View style={[styles.topicTags, compact && styles.topicTagsCompact]}>
                        {parseCoffeeTopics(profile.topics).map((topic: string) => (
                          <View
                            key={topic}
                            style={[
                              styles.topicTag,
                              compact && styles.topicTagCompact,
                              { backgroundColor: colors.secondary, borderColor: colors.border },
                            ]}
                          >
                            <Text
                              style={[
                                styles.topicTagText,
                                compact && styles.topicTagTextCompact,
                                { color: colors.foreground },
                              ]}
                            >
                              {topic}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : (
                      <Text style={[styles.prefValue, compact && styles.prefValueCompact, { color: colors.mutedForeground }]}>
                        No topics shared yet
                      </Text>
                    )}
                  </View>
                </View>
              </View>

              {/* Activity */}
              <View style={[styles.colSection, compact && styles.colSectionCompact]}>
                <View style={[styles.cardHeaderWithIcon, compact && styles.cardHeaderWithIconCompact]}>
                  <Ionicons name="rocket-outline" size={compact ? 15 : 18} color="#38BDF8" />
                  <Text
                    style={[
                      styles.sectionTitleInline,
                      compact && styles.sectionTitleInlineCompact,
                      { color: colors.foreground },
                    ]}
                  >
                    Activity
                  </Text>
                </View>

                <View style={[styles.activityList, compact && styles.activityListCompact]}>
                  <View style={styles.activityRow}>
                    <View style={[styles.activityLeft, compact && styles.activityLeftCompact]}>
                      <Ionicons name="cafe-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
                      <Text
                        style={[
                          styles.activityLabel,
                          compact && styles.activityLabelCompact,
                          { color: colors.mutedForeground },
                        ]}
                      >
                        Coffee breaks
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.activityValue,
                        compact && styles.activityValueCompact,
                        { color: colors.foreground },
                      ]}
                    >
                      {profile.stats.coffeeBreaks}
                    </Text>
                  </View>

                  <View style={styles.activityRow}>
                    <View style={[styles.activityLeft, compact && styles.activityLeftCompact]}>
                      <Ionicons name="people-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
                      <Text
                        style={[
                          styles.activityLabel,
                          compact && styles.activityLabelCompact,
                          { color: colors.mutedForeground },
                        ]}
                      >
                        People connected
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.activityValue,
                        compact && styles.activityValueCompact,
                        { color: colors.foreground },
                      ]}
                    >
                      {profile.stats.peopleConnected}
                    </Text>
                  </View>

                  <View style={styles.activityRow}>
                    <View style={[styles.activityLeft, compact && styles.activityLeftCompact]}>
                      <Ionicons name="disc-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
                      <Text
                        style={[
                          styles.activityLabel,
                          compact && styles.activityLabelCompact,
                          { color: colors.mutedForeground },
                        ]}
                      >
                        Average rating
                      </Text>
                    </View>
                    <View style={styles.ratingGroup}>
                      <Ionicons name="star" size={compact ? 12 : 13} color="#FBBF24" style={{ marginRight: 3 }} />
                      <Text
                        style={[
                          styles.activityValue,
                          compact && styles.activityValueCompact,
                          { color: colors.foreground },
                        ]}
                      >
                        {profile.stats.rating === null ? '—' : profile.stats.rating.toFixed(1)}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>
            </View>
        </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheetContainer: {
    height: '90%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 0,
  },
  handleContainer: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 2,
  },
  dragHandle: {
    width: 38,
    height: 4.5,
    borderRadius: 2.25,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 17,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    gap: 20,
  },
  heroCard: {
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    position: 'relative',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    gap: 16,
  },
  heroAvatar: {
    width: 72,
    height: 72,
    borderRadius: 20,
  },
  heroAvatarFallback: {
    width: 72,
    height: 72,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroAvatarInitials: {
    fontFamily: 'Inter_700Bold',
    fontSize: 26,
    color: '#FFF',
  },
  heroInfo: {
    flex: 1,
    gap: 3,
  },
  heroName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 20,
  },
  heroHandle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },
  heroRole: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    marginTop: 2,
  },
  statusBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  statusText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    paddingTop: 4,
    gap: 10,
  },
  actionPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 38,
    borderRadius: 12,
    gap: 6,
  },
  actionPillText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  section: {
    gap: 8,
    paddingVertical: 2,
  },
  sectionCardTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
  },
  bioText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 22,
    opacity: 0.9,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 16,
    alignItems: 'flex-start',
  },
  colSection: {
    flex: 1,
    gap: 12,
  },
  infoItemList: {
    gap: 12,
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  infoItemCopy: {
    flex: 1,
    gap: 2,
  },
  infoLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },
  infoValue: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12.5,
  },
  skillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  skillPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  skillPillText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
  },
  twoColumnRow: {
    flexDirection: 'row',
    gap: 16,
  },
  cardHeaderWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  sectionTitleInline: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14.5,
  },
  preferenceList: {
    gap: 8,
  },
  prefItem: {
    gap: 2,
  },
  prefLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },
  prefValue: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12.5,
  },
  topicTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  topicTag: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  topicTagText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 10,
  },
  activityList: {
    gap: 8,
  },
  activityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  activityLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  activityLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },
  activityValue: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12.5,
  },
  ratingGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  // Compact UI overrides
  sheetContainerCompact: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  topBarCompact: {
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  modalTitleCompact: {
    fontSize: 15.5,
  },
  scrollContentCompact: {
    paddingHorizontal: 14,
    paddingTop: 6,
    gap: 14,
  },
  heroCardCompact: {
    borderRadius: 18,
  },
  heroRowCompact: {
    padding: 14,
    gap: 12,
  },
  heroInfoCompact: {
    gap: 2,
  },
  heroNameCompact: {
    fontSize: 17.5,
  },
  heroHandleCompact: {
    fontSize: 12.5,
  },
  heroRoleCompact: {
    fontSize: 12,
    marginTop: 1,
  },
  statusBadgeRowCompact: {
    marginTop: 2,
  },
  statusTextCompact: {
    fontSize: 11,
  },
  actionRowCompact: {
    paddingHorizontal: 12,
    paddingBottom: 11,
    paddingTop: 2,
    gap: 8,
  },
  actionPillCompact: {
    height: 33,
    borderRadius: 10,
    gap: 5,
  },
  actionPillTextCompact: {
    fontSize: 12,
  },
  sectionCompact: {
    gap: 6,
  },
  sectionCardTitleCompact: {
    fontSize: 13.5,
  },
  bioTextCompact: {
    fontSize: 13,
    lineHeight: 19,
  },
  gridRowCompact: {
    gap: 12,
  },
  colSectionCompact: {
    gap: 8,
  },
  infoItemListCompact: {
    gap: 8,
  },
  infoItemCompact: {
    gap: 8,
  },
  infoItemCopyCompact: {
    gap: 1,
  },
  infoLabelCompact: {
    fontSize: 10,
  },
  infoValueCompact: {
    fontSize: 11.5,
  },
  skillsWrapCompact: {
    gap: 6,
  },
  skillPillCompact: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
  },
  skillPillTextCompact: {
    fontSize: 12,
  },
  twoColumnRowCompact: {
    gap: 12,
  },
  cardHeaderWithIconCompact: {
    gap: 6,
    marginBottom: 2,
  },
  sectionTitleInlineCompact: {
    fontSize: 13.5,
  },
  preferenceListCompact: {
    gap: 6,
  },
  prefLabelCompact: {
    fontSize: 10,
  },
  prefValueCompact: {
    fontSize: 11.5,
  },
  topicTagsCompact: {
    gap: 5,
  },
  topicTagCompact: {
    borderRadius: 9,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  topicTagTextCompact: {
    fontSize: 9.5,
  },
  activityListCompact: {
    gap: 6,
  },
  activityLeftCompact: {
    gap: 5,
  },
  activityLabelCompact: {
    fontSize: 10,
  },
  activityValueCompact: {
    fontSize: 11.5,
  },
});
