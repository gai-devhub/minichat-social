import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import {
  Modal, Platform, Pressable, ScrollView, StyleSheet, View, Alert, Dimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CurvedCardBackground } from '@/components/CurvedCardBackground';
import { Conversation, useChat } from '@/context/chat-context';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { UserAvatar, Avatar } from '@/components/UserAvatar';
import { UserProfileModal } from '@/components/chat/UserProfileModal';

interface GroupProfileModalProps {
  visible: boolean;
  onClose: () => void;
  conversation?: Partial<Conversation>;
}

export function GroupProfileModal({
  visible,
  onClose,
  conversation,
}: GroupProfileModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const insets = useSafeAreaInsets();
  const { promoteToAdmin, removeTeamMember, blockTeamMember } = useChat();
  const { user } = useAuth();
  const [selectedMember, setSelectedMember] = useState<any>(null);
  const [profileMember, setProfileMember] = useState<any>(null);
  const [popoverPos, setPopoverPos] = useState({ top: 0, right: 0 });

  const teamName = conversation?.name || 'Team';
  const teamAbout = conversation?.teamAbout || 'No description provided.';
  
  // Date created - we can guess from the first message
  const dateCreated = useMemo(() => {
    if (conversation?.messages && conversation.messages.length > 0) {
      const firstMsgDate = conversation.messages[0].createdAt;
      return new Date(firstMsgDate).toLocaleDateString([], {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
    }
    return 'Unknown';
  }, [conversation?.messages]);

  const members = conversation?.teamMembers || [];
  
  // Current user's role
  const currentUsername = user?.username?.replace(/^@/, '').toLowerCase();
  const currentUser = members.find((member) =>
    (user?.id && member.id === user.id) ||
    (currentUsername && member.username.replace(/^@/, '').toLowerCase() === currentUsername)
  );
  const isAdmin = currentUser?.role === 'admin';
  const isCurrentMember = (member: any) =>
    (user?.id && member.id === user.id) ||
    (currentUsername && member.username.replace(/^@/, '').toLowerCase() === currentUsername);

  const handleMakeAdmin = (memberId: string, memberName: string) => {
    Alert.alert(
      'Promote to Admin',
      `Are you sure you want to make ${memberName} an admin?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Promote',
          onPress: () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            if (conversation?.id) promoteToAdmin(conversation.id, memberId);
          },
        },
      ]
    );
  };

  const handleRemoveMember = (memberId: string, memberName: string) => {
    Alert.alert(
      'Remove Member',
      `Are you sure you want to remove ${memberName} from the team?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            if (conversation?.id) removeTeamMember(conversation.id, memberId);
          },
        },
      ]
    );
  };

  const handleBlockMember = (member: any) => {
    Alert.alert(
      'Block and remove member',
      `Block ${member.name} and remove them from this team?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block and remove',
          style: 'destructive',
          onPress: () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            if (conversation?.id) blockTeamMember(conversation.id, member.id);
          },
        },
      ],
    );
  };

  const profileConversation: Partial<Conversation> | undefined = profileMember
    ? {
        id: profileMember.id,
        userId: profileMember.id,
        name: profileMember.name,
        username: profileMember.username,
        initials: profileMember.name
          .split(/\s+/)
          .map((part: string) => part[0] || '')
          .join('')
          .slice(0, 2)
          .toUpperCase(),
        avatarUrl: profileMember.avatarUrl,
        avatarTone: 'coral',
        online: false,
        messages: [],
      }
    : undefined;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, { backgroundColor: 'rgba(0,0,0,0.5)' }]}>
        <View
          style={[
            styles.sheet,
            compact && styles.sheetCompact,
            {
              backgroundColor: colors.background,
              paddingTop: Platform.OS === 'android' ? insets.top : 0,
              borderColor: colors.border,
            },
          ]}
        >
          {/* Header Bar */}
          <View style={[styles.topBar, compact && styles.topBarCompact]}>
            <View style={{ width: compact ? 30 : 36 }} />

            <Text style={[styles.modalTitle, compact && styles.modalTitleCompact, { color: colors.foreground }]}>
              Team Profile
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
            {/* Hero Profile Banner Card */}
            <View
              style={[
                styles.heroCard,
                compact && styles.heroCardCompact,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <CurvedCardBackground borderRadius={compact ? 18 : 24} />
              <View style={styles.heroRow}>
                {conversation && (
                  <View style={{ marginRight: compact ? 12 : 16 }}>
                    <Avatar conversation={conversation as Conversation} size={compact ? 56 : 70} showStatusDot={false} />
                  </View>
                )}
                <View style={styles.heroInfo}>
                  <Text style={[styles.heroName, compact && styles.heroNameCompact, { color: colors.foreground }]}>
                    {teamName}
                  </Text>
                  <Text
                    style={[
                      styles.heroRole,
                      compact && styles.heroRoleCompact,
                      { color: colors.mutedForeground, marginTop: compact ? 2 : 4 },
                    ]}
                  >
                    {members.length} member{members.length !== 1 && 's'}
                  </Text>
                  <Text
                    style={[
                      styles.heroRole,
                      compact && styles.heroRoleCompact,
                      { color: colors.mutedForeground, marginTop: compact ? 1 : 2 },
                    ]}
                  >
                    Created {dateCreated}
                  </Text>
                </View>
              </View>
            </View>

            {/* About Section */}
            <View style={[styles.card, compact && styles.cardCompact, { borderColor: colors.border }]}>
              <Text style={[styles.cardTitle, compact && styles.cardTitleCompact, { color: colors.foreground }]}>
                About
              </Text>
              <Text style={[styles.bodyText, compact && styles.bodyTextCompact, { color: colors.mutedForeground }]}>
                {teamAbout}
              </Text>
            </View>

            {/* Members Section */}
            <View style={[styles.membersSection, compact && styles.membersSectionCompact]}>
              <Text
                style={[styles.sectionTitle, compact && styles.sectionTitleCompact, { color: colors.mutedForeground }]}
              >
                MEMBERS
              </Text>
              {members.map((member, index) => (
                <View
                  key={member.id}
                  style={[
                    styles.memberRow,
                    compact && styles.memberRowCompact,
                    index !== members.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: colors.border,
                    },
                  ]}
                >
                  <View style={[styles.memberInfo, compact && styles.memberInfoCompact]}>
                    <UserAvatar
                      url={member.avatarUrl}
                      name={member.name}
                      size={compact ? 34 : 40}
                      shape="squircle"
                      showStatusDot={false}
                    />
                    <View style={styles.memberText}>
                      <Text style={[styles.memberName, compact && styles.memberNameCompact, { color: colors.foreground }]}>
                        {member.name} {isCurrentMember(member) && '(You)'}
                      </Text>
                      <Text
                        style={[
                          styles.memberRole,
                          compact && styles.memberRoleCompact,
                          { color: colors.mutedForeground },
                        ]}
                      >
                        {member.role === 'admin' ? 'Admin' : 'Member'}
                      </Text>
                    </View>
                  </View>
                  {/* Action Menu Trigger */}
                  <Pressable
                    onPress={(e) => {
                      Haptics.selectionAsync();
                      setSelectedMember(member);
                      const screenWidth = Dimensions.get('window').width;
                      // Place the popover slightly below and to the left of the button
                      setPopoverPos({ 
                        top: e.nativeEvent.pageY + 10, 
                        right: screenWidth - e.nativeEvent.pageX - 20 
                      });
                    }}
                    style={{ padding: compact ? 6 : 8 }}
                    hitSlop={12}
                  >
                    <Ionicons name="ellipsis-vertical" size={compact ? 17 : 20} color={colors.mutedForeground} />
                  </Pressable>
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      </View>

      {/* Member Action Overlay */}
      {selectedMember && (
        <View style={StyleSheet.absoluteFill}>
          <Pressable 
            style={styles.menuBackdrop} 
            onPress={() => setSelectedMember(null)}
          >
            <Pressable 
              style={[
                styles.actionMenu,
                compact && styles.actionMenuCompact,
                { 
                  backgroundColor: colors.background, 
                  borderColor: colors.border,
                  position: 'absolute',
                  top: popoverPos.top,
                  right: popoverPos.right
                }
              ]} 
              onPress={(e) => e.stopPropagation()}
            >
              <Text
                style={[
                  styles.actionMenuTitle,
                  compact && styles.actionMenuTitleCompact,
                  { color: colors.mutedForeground },
                ]}
              >
                {selectedMember.name}
              </Text>
              
              <Pressable 
                style={[styles.actionMenuItem, compact && styles.actionMenuItemCompact]} 
                onPress={() => {
                  Haptics.selectionAsync();
                  setSelectedMember(null);
                  setProfileMember(selectedMember);
                }}
              >
                <Ionicons name="person-outline" size={compact ? 14 : 16} color={colors.foreground} />
                <Text
                  style={[styles.actionMenuText, compact && styles.actionMenuTextCompact, { color: colors.foreground }]}
                >
                  View Profile
                </Text>
              </Pressable>

              {isAdmin && !isCurrentMember(selectedMember) && selectedMember.role !== 'admin' && (
                <Pressable 
                  style={[styles.actionMenuItem, compact && styles.actionMenuItemCompact]} 
                  onPress={() => {
                    setSelectedMember(null);
                    handleMakeAdmin(selectedMember.id, selectedMember.name);
                  }}
                >
                  <Ionicons name="shield-outline" size={compact ? 14 : 16} color={colors.primary} />
                  <Text
                    style={[styles.actionMenuText, compact && styles.actionMenuTextCompact, { color: colors.primary }]}
                  >
                    Make Admin
                  </Text>
                </Pressable>
              )}

              {isAdmin && !isCurrentMember(selectedMember) && selectedMember.role !== 'admin' && (
                <Pressable 
                  style={[styles.actionMenuItem, compact && styles.actionMenuItemCompact]} 
                  onPress={() => {
                    setSelectedMember(null);
                    handleRemoveMember(selectedMember.id, selectedMember.name);
                  }}
                >
                  <Ionicons name="person-remove-outline" size={compact ? 14 : 16} color="#EF4444" />
                  <Text style={[styles.actionMenuText, compact && styles.actionMenuTextCompact, { color: '#EF4444' }]}>
                    Remove
                  </Text>
                </Pressable>
              )}
              {isAdmin && !isCurrentMember(selectedMember) && selectedMember.role !== 'admin' && (
                <Pressable
                  style={[styles.actionMenuItem, compact && styles.actionMenuItemCompact]}
                  onPress={() => {
                    setSelectedMember(null);
                    handleBlockMember(selectedMember);
                  }}
                >
                  <Ionicons name="ban-outline" size={compact ? 14 : 16} color="#EF4444" />
                  <Text style={[styles.actionMenuText, compact && styles.actionMenuTextCompact, { color: '#EF4444' }]}>
                    Block and Remove
                  </Text>
                </Pressable>
              )}
            </Pressable>
          </Pressable>
        </View>
      )}

      <UserProfileModal
        visible={Boolean(profileMember)}
        onClose={() => setProfileMember(null)}
        conversation={profileConversation}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    flex: 1,
    marginTop: 60,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    overflow: 'hidden',
  },
  handleContainer: {
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 4,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  modalTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 17,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  heroCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    marginBottom: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroInfo: {
    flex: 1,
  },
  heroName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 22,
    marginBottom: 4,
  },
  heroRole: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    marginBottom: 16,
  },
  cardTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    marginBottom: 8,
  },
  bodyText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    lineHeight: 22,
  },
  membersSection: {
    paddingHorizontal: 12,
    marginTop: 8,
  },
  sectionTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 1.2,
    marginBottom: 8,
    marginLeft: 4,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  memberInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  memberText: { flex: 1, minWidth: 0 },
  memberAvatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    marginRight: 12,
  },
  memberAvatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 14,
    marginRight: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatarInitials: {
    color: '#fff',
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
  },
  memberName: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
  },
  memberRole: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    marginTop: 2,
  },
  adminControls: {
    flexDirection: 'row',
    gap: 8,
  },
  adminBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  adminBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.2)', // Add a very subtle dimming if preferred, or transparent
  },
  actionMenu: {
    width: 160,
    borderRadius: 16,
    borderWidth: 1,
    padding: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
  },
  actionMenuTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
    letterSpacing: 0.5,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  actionMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginHorizontal: 4,
    borderRadius: 8,
    gap: 10,
  },
  actionMenuText: {
    flex: 1,
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
  },
  // Compact UI overrides
  sheetCompact: {
    marginTop: 48,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
  },
  topBarCompact: {
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  modalTitleCompact: {
    fontSize: 15.5,
  },
  scrollContentCompact: {
    paddingHorizontal: 12,
    paddingTop: 6,
  },
  heroCardCompact: {
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
  },
  heroNameCompact: {
    fontSize: 18.5,
    marginBottom: 2,
  },
  heroRoleCompact: {
    fontSize: 12.5,
  },
  cardCompact: {
    borderRadius: 15,
    padding: 14,
    marginBottom: 12,
  },
  cardTitleCompact: {
    fontSize: 14.5,
    marginBottom: 6,
  },
  bodyTextCompact: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  membersSectionCompact: {
    paddingHorizontal: 8,
    marginTop: 4,
  },
  sectionTitleCompact: {
    fontSize: 10,
    marginBottom: 6,
  },
  memberRowCompact: {
    paddingVertical: 8,
  },
  memberInfoCompact: {
    gap: 9,
  },
  memberNameCompact: {
    fontSize: 13.5,
  },
  memberRoleCompact: {
    fontSize: 11.5,
    marginTop: 1,
  },
  actionMenuCompact: {
    width: 148,
    borderRadius: 12,
    padding: 6,
  },
  actionMenuTitleCompact: {
    fontSize: 11,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  actionMenuItemCompact: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 7,
    gap: 8,
  },
  actionMenuTextCompact: {
    fontSize: 12,
  },
});
