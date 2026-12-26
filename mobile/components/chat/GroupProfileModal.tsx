import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Clipboard,
  Dimensions,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Conversation, useChat } from '@/context/chat-context';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { QrSvg } from '@/components/QrSvg';
import { UserAvatar, Avatar } from '@/components/UserAvatar';
import { UserProfileModal } from '@/components/chat/UserProfileModal';
import { generateCommunityInviteLink } from '@/services/socialService';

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
  const {
    promoteToAdmin,
    removeTeamMember,
    blockTeamMember,
    updateTeamPolicies,
    refreshChatsFromDatabase,
  } = useChat();
  const { user } = useAuth();
  const [selectedMember, setSelectedMember] = useState<any>(null);
  const [profileMember, setProfileMember] = useState<any>(null);
  const [popoverPos, setPopoverPos] = useState({ top: 0, right: 0 });
  const [inviteCode, setInviteCode] = useState<string | undefined>(conversation?.inviteCode);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showInviteQr, setShowInviteQr] = useState(false);

  useEffect(() => {
    setInviteCode(conversation?.inviteCode);
  }, [conversation?.inviteCode, conversation?.id]);

  const isChannel = conversation?.conversationType === 'channel';
  const communityKindLabel = isChannel ? 'Channel' : 'Group';
  const groupName = conversation?.name || communityKindLabel;
  const groupAbout = conversation?.teamAbout || 'No description provided.';
  const inviteUrl = inviteCode ? `https://minichat.social/join/${inviteCode}` : '';

  const handleGenerateInviteLink = async () => {
    if (!conversation?.id || generatingLink) return;
    setGeneratingLink(true);
    Haptics.selectionAsync();
    try {
      const res = await generateCommunityInviteLink(conversation.id);
      setInviteCode(res.invite_code);
      await refreshChatsFromDatabase();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err: any) {
      Alert.alert('Could not generate link', err?.message || 'Only admins can generate invite links.');
    } finally {
      setGeneratingLink(false);
    }
  };

  const handleCopyInviteLink = () => {
    if (!inviteUrl) return;
    Haptics.selectionAsync();
    Clipboard.setString(inviteUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleShareInviteLink = async () => {
    if (!inviteUrl) return;
    Haptics.selectionAsync();
    try {
      await Share.share({
        message: `Join ${groupName} on MiniChat: ${inviteUrl}`,
        url: inviteUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const handleTogglePolicy = async (
    key: 'membersCanMessage' | 'mediaSharing' | 'requireAdminApproval',
    val: boolean,
  ) => {
    if (!conversation?.id || !isAdmin) return;
    Haptics.selectionAsync();
    const current = conversation.teamPolicies || {
      membersCanMessage: !isChannel,
      mediaSharing: true,
      requireAdminApproval: false,
    };
    try {
      await updateTeamPolicies(conversation.id, { ...current, [key]: val });
    } catch (err: any) {
      Alert.alert('Permissions', err?.message || 'Could not update permissions.');
    }
  };
  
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
      `Are you sure you want to remove ${memberName} from this group?`,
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
      `Block ${member.name} and remove them from this group?`,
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
              paddingTop: 0,
              borderColor: colors.border,
              overflow: 'hidden',
            },
          ]}
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingBottom: Math.max(insets.bottom, compact ? 16 : 24) + (compact ? 14 : 20),
            }}
          >
            {/* Full-Bleed Cover Image Banner + Floating Close + Overlapping Squircle Avatar */}
            <View style={{ marginBottom: 14 }}>
              <View style={{ height: 180, width: '100%', position: 'relative', overflow: 'hidden' }}>
                {conversation?.coverUrl ? (
                  <>
                    <Image
                      source={{ uri: conversation.coverUrl }}
                      style={StyleSheet.absoluteFill}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      transition={0}
                    />
                    <LinearGradient
                      colors={['rgba(0,0,0,0.44)', 'rgba(0,0,0,0.08)', 'rgba(0,0,0,0.36)']}
                      style={StyleSheet.absoluteFill}
                    />
                  </>
                ) : (
                  <LinearGradient
                    colors={
                      colors.scheme === 'dark'
                        ? [`${colors.primary}40`, '#132028']
                        : [`${colors.primary}2E`, '#EFEAE2']
                    }
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                )}

                <View
                  style={{
                    position: 'absolute',
                    top: Platform.OS === 'android' ? insets.top + 10 : 14,
                    left: 16,
                    right: 16,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <Text
                    style={[
                      styles.modalTitle,
                      compact && styles.modalTitleCompact,
                      { color: conversation?.coverUrl ? '#FFFFFF' : colors.foreground },
                    ]}
                  >
                    {isChannel ? 'Channel Info' : 'Group Info'}
                  </Text>
                  <ModalCloseButton onPress={onClose} />
                </View>
              </View>

              <View style={{ paddingHorizontal: 18, marginTop: -36 }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                  {conversation && (
                    <View
                      style={{
                        borderRadius: 20,
                        borderWidth: 3,
                        borderColor: colors.background,
                        backgroundColor: colors.card,
                        overflow: 'hidden',
                      }}
                    >
                      <Avatar conversation={conversation as Conversation} size={compact ? 62 : 74} showStatusDot={false} />
                    </View>
                  )}
                  <View
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: 12,
                      backgroundColor: colors.card,
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: colors.border,
                      marginBottom: 6,
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '600', color: colors.mutedForeground }}>
                      {conversation?.isPublic ? 'Public' : 'Private'} {communityKindLabel}
                    </Text>
                  </View>
                </View>

                <Text style={[styles.heroName, compact && styles.heroNameCompact, { color: colors.foreground, marginTop: 10 }]}>
                  {groupName}
                </Text>
                <Text
                  style={[
                    styles.heroRole,
                    compact && styles.heroRoleCompact,
                    { color: colors.mutedForeground, marginTop: 3 },
                  ]}
                  numberOfLines={1}
                >
                  {[
                    conversation?.handle ? `@${conversation.handle}` : null,
                    `${members.length} ${isChannel ? (members.length === 1 ? 'subscriber' : 'subscribers') : (members.length === 1 ? 'member' : 'members')}`,
                    `Created ${dateCreated}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
            </View>

            <View style={[styles.scrollContent, compact && styles.scrollContentCompact, { paddingTop: 0 }]}>

            {/* About Section */}
            <View style={[styles.card, compact && styles.cardCompact, { borderColor: colors.border }]}>
              <Text style={[styles.cardTitle, compact && styles.cardTitleCompact, { color: colors.foreground }]}>
                About
              </Text>
              <Text style={[styles.bodyText, compact && styles.bodyTextCompact, { color: colors.mutedForeground }]}>
                {groupAbout}
              </Text>
            </View>

            {/* Invite Link Section (Publicly accessible to all members; admins can generate/regenerate) */}
            <View style={[styles.card, compact && styles.cardCompact, { borderColor: colors.border }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <Text style={[styles.cardTitle, compact && styles.cardTitleCompact, { color: colors.foreground, marginBottom: 0 }]}>
                  Invite Link
                </Text>
                {isAdmin && (
                  <Pressable
                    onPress={() => void handleGenerateInviteLink()}
                    disabled={generatingLink}
                    hitSlop={8}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      opacity: pressed || generatingLink ? 0.6 : 1,
                    })}
                  >
                    {generatingLink ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <>
                        <Ionicons name="refresh-outline" size={14} color={colors.primary} />
                        <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.primary }}>
                          {inviteUrl ? 'Regenerate' : 'Generate'}
                        </Text>
                      </>
                    )}
                  </Pressable>
                )}
              </View>

              {inviteUrl ? (
                <View style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <Text
                      style={{ flex: 1, fontSize: 13.5, fontWeight: '500', color: colors.primary }}
                      numberOfLines={1}
                      ellipsizeMode="middle"
                    >
                      {inviteUrl}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 0 }}>
                      <Pressable
                        onPress={() => void handleCopyInviteLink()}
                        hitSlop={8}
                        accessibilityLabel="Copy invite link"
                        style={({ pressed }) => ({
                          padding: 4,
                          opacity: pressed ? 0.6 : 1,
                        })}
                      >
                        <Ionicons
                          name={copiedLink ? 'checkmark' : 'copy-outline'}
                          size={18}
                          color={copiedLink ? '#10B981' : colors.foreground}
                        />
                      </Pressable>
                      <Pressable
                        onPress={() => void handleShareInviteLink()}
                        hitSlop={8}
                        accessibilityLabel="Share invite link"
                        style={({ pressed }) => ({
                          padding: 4,
                          opacity: pressed ? 0.6 : 1,
                        })}
                      >
                        <Ionicons name="share-social-outline" size={18} color={colors.foreground} />
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          Haptics.selectionAsync();
                          setShowInviteQr((prev) => !prev);
                        }}
                        hitSlop={8}
                        accessibilityLabel="Show invite QR code"
                        style={({ pressed }) => ({
                          padding: 4,
                          opacity: pressed ? 0.6 : 1,
                        })}
                      >
                        <Ionicons
                          name="qr-code-outline"
                          size={18}
                          color={showInviteQr ? colors.primary : colors.foreground}
                        />
                      </Pressable>
                    </View>
                  </View>
                  {showInviteQr && (
                    <View
                      style={{
                        alignItems: 'center',
                        marginTop: 10,
                        paddingVertical: 14,
                        paddingHorizontal: 12,
                        borderRadius: 16,
                        backgroundColor: colors.card,
                        borderWidth: StyleSheet.hairlineWidth,
                        borderColor: colors.border,
                        gap: 8,
                      }}
                    >
                      <View style={{ padding: 10, borderRadius: 14, backgroundColor: '#FFFFFF' }}>
                        <QrSvg value={inviteUrl} size={168} color="#0F172A" backgroundColor="#FFFFFF" />
                      </View>
                      <Text style={{ fontSize: 12, color: colors.mutedForeground, textAlign: 'center' }}>
                        Scan with MiniChat to join this {communityKindLabel.toLowerCase()}
                      </Text>
                    </View>
                  )}
                  <Text style={{ fontSize: 11.5, color: colors.mutedForeground }}>
                    Visible to all {isChannel ? 'subscribers' : 'members'}. Anyone with this link can join this {communityKindLabel.toLowerCase()}.
                  </Text>
                </View>
              ) : (
                <Text style={{ fontSize: 12.5, color: colors.mutedForeground }}>
                  {isAdmin
                    ? `Tap Generate above to create a working invite link for this ${communityKindLabel.toLowerCase()}.`
                    : 'No invite link has been generated by an admin yet.'}
                </Text>
              )}
            </View>

            {/* Permissions Section */}
            <View style={[styles.card, compact && styles.cardCompact, { borderColor: colors.border }]}>
              <Text style={[styles.cardTitle, compact && styles.cardTitleCompact, { color: colors.foreground }]}>
                Permissions
              </Text>
              {!isChannel && (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 }}>
                  <View style={{ flex: 1, marginRight: 10 }}>
                    <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.foreground }}>
                      Members can send messages
                    </Text>
                    <Text style={{ fontSize: 11.5, color: colors.mutedForeground }}>
                      {conversation?.teamPolicies?.membersCanMessage !== false ? 'All members can chat' : 'Only admins can post'}
                    </Text>
                  </View>
                  <Switch
                    value={conversation?.teamPolicies?.membersCanMessage !== false}
                    disabled={!isAdmin}
                    onValueChange={(v) => void handleTogglePolicy('membersCanMessage', v)}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>
              )}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 }}>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.foreground }}>
                    Allow media &amp; file sharing
                  </Text>
                  <Text style={{ fontSize: 11.5, color: colors.mutedForeground }}>
                    {conversation?.teamPolicies?.mediaSharing !== false ? 'Photos, videos & files enabled' : 'Text only'}
                  </Text>
                </View>
                <Switch
                  value={conversation?.teamPolicies?.mediaSharing !== false}
                  disabled={!isAdmin}
                  onValueChange={(v) => void handleTogglePolicy('mediaSharing', v)}
                  trackColor={{ false: colors.border, true: colors.primary }}
                />
              </View>
              {!isChannel && (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 }}>
                  <View style={{ flex: 1, marginRight: 10 }}>
                    <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.foreground }}>
                      Admin approval to join
                    </Text>
                    <Text style={{ fontSize: 11.5, color: colors.mutedForeground }}>
                      {conversation?.teamPolicies?.requireAdminApproval ? 'Admins approve join requests' : 'Open via invite link'}
                    </Text>
                  </View>
                  <Switch
                    value={Boolean(conversation?.teamPolicies?.requireAdminApproval)}
                    disabled={!isAdmin}
                    onValueChange={(v) => void handleTogglePolicy('requireAdminApproval', v)}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>
              )}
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
                  backgroundColor: colors.card, 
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
              <View style={[styles.actionMenuDivider, { backgroundColor: colors.border }]} />
              
              <Pressable 
                style={({ pressed }) => [
                  styles.actionMenuItem,
                  compact && styles.actionMenuItemCompact,
                  pressed && { backgroundColor: colors.muted },
                ]} 
                onPress={() => {
                  Haptics.selectionAsync();
                  setSelectedMember(null);
                  setProfileMember(selectedMember);
                }}
              >
                <Ionicons name="person-outline" size={compact ? 14 : 15} color={colors.foreground} />
                <Text
                  style={[styles.actionMenuText, compact && styles.actionMenuTextCompact, { color: colors.foreground }]}
                >
                  View Profile
                </Text>
              </Pressable>

              {isAdmin && !isCurrentMember(selectedMember) && selectedMember.role !== 'admin' && (
                <>
                  <View style={[styles.actionMenuDivider, { backgroundColor: colors.border }]} />
                  <Pressable 
                    style={({ pressed }) => [
                      styles.actionMenuItem,
                      compact && styles.actionMenuItemCompact,
                      pressed && { backgroundColor: colors.muted },
                    ]} 
                    onPress={() => {
                      setSelectedMember(null);
                      handleMakeAdmin(selectedMember.id, selectedMember.name);
                    }}
                  >
                    <Ionicons name="shield-outline" size={compact ? 14 : 15} color={colors.primary} />
                    <Text
                      style={[styles.actionMenuText, compact && styles.actionMenuTextCompact, { color: colors.primary }]}
                    >
                      Make Admin
                    </Text>
                  </Pressable>
                </>
              )}

              {isAdmin && !isCurrentMember(selectedMember) && selectedMember.role !== 'admin' && (
                <>
                  <View style={[styles.actionMenuDivider, { backgroundColor: colors.border }]} />
                  <Pressable 
                    style={({ pressed }) => [
                      styles.actionMenuItem,
                      compact && styles.actionMenuItemCompact,
                      pressed && { backgroundColor: colors.muted },
                    ]} 
                    onPress={() => {
                      setSelectedMember(null);
                      handleRemoveMember(selectedMember.id, selectedMember.name);
                    }}
                  >
                    <Ionicons name="person-remove-outline" size={compact ? 14 : 15} color="#EF4444" />
                    <Text style={[styles.actionMenuText, compact && styles.actionMenuTextCompact, { color: '#EF4444' }]}>
                      Remove
                    </Text>
                  </Pressable>
                </>
              )}
              {isAdmin && !isCurrentMember(selectedMember) && selectedMember.role !== 'admin' && (
                <>
                  <View style={[styles.actionMenuDivider, { backgroundColor: colors.border }]} />
                  <Pressable
                    style={({ pressed }) => [
                      styles.actionMenuItem,
                      compact && styles.actionMenuItemCompact,
                      pressed && { backgroundColor: colors.muted },
                    ]}
                    onPress={() => {
                      setSelectedMember(null);
                      handleBlockMember(selectedMember);
                    }}
                  >
                    <Ionicons name="ban-outline" size={compact ? 14 : 15} color="#EF4444" />
                    <Text style={[styles.actionMenuText, compact && styles.actionMenuTextCompact, { color: '#EF4444' }]}>
                      Block and Remove
                    </Text>
                  </Pressable>
                </>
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
    backgroundColor: 'transparent',
  },
  actionMenu: {
    minWidth: 168,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 10,
    overflow: 'hidden',
  },
  actionMenuTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11.5,
    letterSpacing: 0.3,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  actionMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 10,
  },
  actionMenuDivider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 12,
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
