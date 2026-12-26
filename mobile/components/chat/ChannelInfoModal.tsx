import React, { useEffect, useMemo, useState } from 'react';
import { Text, useThemePreference } from '@/context/theme-context';
import {
  ActivityIndicator,
  Alert,
  Clipboard,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MiniChatAppIcon, resolveAppIconId } from '@/components/AppIcons';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { QrSvg } from '@/components/QrSvg';
import { useActiveOccasion } from '@/components/SeasonalDecor';
import { UserAvatar } from '@/components/UserAvatar';
import { useAuth } from '@/context/auth-context';
import { Conversation, normalizeServerMediaUrl, useChat } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { generateCommunityInviteLink } from '@/services/socialService';

interface ChannelInfoModalProps {
  visible: boolean;
  onClose: () => void;
  conversation: Conversation;
  onOpenSearch?: () => void;
  onOpenSharedMedia?: () => void;
}

const COVER_TONES: Record<string, [string, string]> = {
  coral: ['#F05A47', '#F97316'],
  blue: ['#2563EB', '#06B6D4'],
  mint: ['#10B981', '#0D9488'],
  gold: ['#F59E0B', '#D97706'],
  purple: ['#8B5CF6', '#EC4899'],
};

export function ChannelInfoModal({
  visible,
  onClose,
  conversation,
  onOpenSearch,
  onOpenSharedMedia,
}: ChannelInfoModalProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { systemPrefs } = useThemePreference();
  const activeOccasion = useActiveOccasion();
  const resolvedAppIcon = resolveAppIconId(
    systemPrefs.appIcon ?? 'auto',
    activeOccasion?.id ?? null,
  );
  const {
    updateConversationSettings,
    updateTeamPolicies,
    leaveConversation,
    refreshChatsFromDatabase,
  } = useChat();

  const [inviteCode, setInviteCode] = useState(conversation.inviteCode || '');
  const [generatingLink, setGeneratingLink] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [showInviteQr, setShowInviteQr] = useState(false);
  const [muted, setMuted] = useState(Boolean(conversation.isMuted));
  const [allowComments, setAllowComments] = useState(
    conversation.allowComments ?? true,
  );
  const [mediaSharing, setMediaSharing] = useState(
    conversation.teamPolicies?.mediaSharing ?? true,
  );

  useEffect(() => {
    setInviteCode(conversation.inviteCode || '');
    setMuted(Boolean(conversation.isMuted));
    setAllowComments(conversation.allowComments ?? true);
    setMediaSharing(conversation.teamPolicies?.mediaSharing ?? true);
  }, [conversation]);

  const isOfficial =
    conversation.handle?.toLowerCase() === 'minichat' ||
    conversation.username?.replace(/^@/, '').toLowerCase() === 'minichat' ||
    conversation.name.trim().toLowerCase() === 'minichat updates';

  const members = useMemo(() => conversation.teamMembers ?? [], [conversation.teamMembers]);
  const admins = useMemo(
    () => members.filter((m) => m.role === 'admin' || (m.role as string) === 'owner'),
    [members],
  );
  const isAdmin = useMemo(() => {
    const myUname = user?.username?.replace(/^@/, '').toLowerCase();
    return admins.some(
      (a) =>
        (user?.id && a.id === user.id) ||
        (myUname && a.username?.replace(/^@/, '').toLowerCase() === myUname),
    );
  }, [admins, user?.id, user?.username]);

  const subscriberCount = members.length;
  const coverUri = conversation.coverUrl
    ? normalizeServerMediaUrl(conversation.coverUrl) || conversation.coverUrl
    : '';
  const avatarUri = conversation.avatarUrl
    ? normalizeServerMediaUrl(conversation.avatarUrl) || conversation.avatarUrl
    : '';

  const gradientColors = COVER_TONES[conversation.avatarTone || 'blue'] || COVER_TONES.blue;
  const publicHandle = conversation.handle
    ? `@${conversation.handle.replace(/^@/, '')}`
    : conversation.username
      ? `@${conversation.username.replace(/^@/, '')}`
      : '';

  const inviteUrl = inviteCode
    ? `https://minichat.app/join/${inviteCode}`
    : publicHandle
      ? `https://minichat.app/${publicHandle.replace(/^@/, '')}`
      : '';

  const sharedCounts = useMemo(() => {
    let media = 0;
    let files = 0;
    let links = 0;
    for (const msg of conversation.messages || []) {
      if (msg.isDeleted) continue;
      if (msg.mediaType === 'image' || msg.mediaType === 'video') media += 1;
      else if (msg.mediaType === 'document') files += 1;
      if (msg.text && /https?:\/\/\S+/i.test(msg.text)) links += 1;
    }
    return { media, files, links, total: media + files + links };
  }, [conversation.messages]);

  const handleToggleMute = async () => {
    Haptics.selectionAsync();
    const next = !muted;
    setMuted(next);
    try {
      await updateConversationSettings(conversation.id, {
        isMuted: next,
        disappearingSeconds: (conversation.disappearingSeconds ?? 0) as 0 | 86400 | 604800,
      });
    } catch {
      setMuted(!next);
    }
  };

  const handleCopyInvite = () => {
    if (!inviteUrl) return;
    Haptics.selectionAsync();
    Clipboard.setString(inviteUrl);
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 1800);
  };

  const handleShareChannel = async () => {
    Haptics.selectionAsync();
    const link = inviteUrl || publicHandle || conversation.name;
    try {
      await Share.share({
        message: `Subscribe to ${conversation.name} on MiniChat: ${link}`,
        url: inviteUrl || undefined,
      });
    } catch {
      // cancelled
    }
  };

  const handleGenerateInvite = async () => {
    if (generatingLink) return;
    Haptics.selectionAsync();
    setGeneratingLink(true);
    try {
      const res = await generateCommunityInviteLink(conversation.id);
      if (res?.invite_code) {
        setInviteCode(res.invite_code);
        await refreshChatsFromDatabase();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch {
      Alert.alert('Invite Link', 'Could not generate a new invite link right now.');
    } finally {
      setGeneratingLink(false);
    }
  };

  const handleLeaveChannel = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    Alert.alert(
      'Leave Channel',
      `Unsubscribe from "${conversation.name}"? You can rejoin anytime${conversation.isPublic ? '' : ' with an invite link'}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave Channel',
          style: 'destructive',
          onPress: async () => {
            try {
              await leaveConversation(conversation.id);
              onClose();
              if (router.canGoBack()) router.back();
            } catch {
              Alert.alert('Error', 'Could not leave channel right now.');
            }
          },
        },
      ],
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.background },
          ]}
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            bounces
            contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 16 }}
          >
            {/* Full-Bleed Cover Banner */}
            <View style={styles.coverBanner}>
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
                  colors={[`${gradientColors[0]}CC`, `${gradientColors[1]}99`]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
              )}
              <View style={styles.coverCloseWrap}>
                <ModalCloseButton onPress={onClose} />
              </View>
            </View>

            {/* Overlapping Squircle Avatar + Channel Identity */}
            <View style={styles.identitySection}>
              <View style={[styles.avatarFrame, { borderColor: colors.background, backgroundColor: colors.card }]}>
                {isOfficial ? (
                  <MiniChatAppIcon iconId={resolvedAppIcon} size={68} />
                ) : avatarUri ? (
                  <UserAvatar url={avatarUri} name={conversation.name} size={68} shape="squircle" showStatusDot={false} />
                ) : (
                  <View style={[styles.fallbackAvatar, { backgroundColor: `${colors.primary}1F` }]}>
                    <Ionicons name="megaphone" size={30} color={colors.primary} />
                  </View>
                )}
              </View>

              <View style={styles.titleRow}>
                <Text style={[styles.channelName, { color: colors.foreground }]}>
                  {conversation.name}
                </Text>
                {isOfficial && (
                  <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
                )}
              </View>

              <View style={styles.metaRow}>
                <Text style={[styles.metaText, { color: colors.mutedForeground }]}>
                  {isOfficial
                    ? 'Official Channel'
                    : conversation.isPublic
                      ? 'Public Channel'
                      : 'Private Channel'}
                </Text>
                <Text style={[styles.metaDot, { color: colors.mutedForeground }]}>·</Text>
                <Text style={[styles.metaText, { color: colors.mutedForeground }]}>
                  {subscriberCount} {subscriberCount === 1 ? 'subscriber' : 'subscribers'}
                </Text>
              </View>
            </View>

            {/* Telegram-style Quick Actions Row */}
            <View style={styles.quickActionsRow}>
              <Pressable
                onPress={() => void handleToggleMute()}
                style={({ pressed }) => [
                  styles.quickActionBtn,
                  { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.72 : 1 },
                ]}
              >
                <Ionicons
                  name={muted ? 'notifications-off-outline' : 'notifications-outline'}
                  size={20}
                  color={muted ? colors.mutedForeground : colors.primary}
                />
                <Text style={[styles.quickActionLabel, { color: colors.foreground }]}>
                  {muted ? 'Unmute' : 'Mute'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => void handleShareChannel()}
                style={({ pressed }) => [
                  styles.quickActionBtn,
                  { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.72 : 1 },
                ]}
              >
                <Ionicons name="share-outline" size={20} color={colors.primary} />
                <Text style={[styles.quickActionLabel, { color: colors.foreground }]}>Share</Text>
              </Pressable>

              {onOpenSearch && (
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    onClose();
                    onOpenSearch();
                  }}
                  style={({ pressed }) => [
                    styles.quickActionBtn,
                    { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.72 : 1 },
                  ]}
                >
                  <Ionicons name="search-outline" size={20} color={colors.primary} />
                  <Text style={[styles.quickActionLabel, { color: colors.foreground }]}>Search</Text>
                </Pressable>
              )}

              <Pressable
                onPress={handleLeaveChannel}
                style={({ pressed }) => [
                  styles.quickActionBtn,
                  { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.72 : 1 },
                ]}
              >
                <Ionicons name="exit-outline" size={20} color="#EF4444" />
                <Text style={[styles.quickActionLabel, { color: '#EF4444' }]}>Leave</Text>
              </Pressable>
            </View>

            {/* About / Channel Details */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.primary }]}>CHANNEL DETAILS</Text>

              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.mutedForeground }]}>Description</Text>
                <Text style={[styles.detailValue, { color: colors.foreground }]}>
                  {conversation.teamAbout?.trim() ||
                    (isOfficial
                      ? 'Official announcements, release notes, and new features from MiniChat.'
                      : 'Broadcast channel on MiniChat.')}
                </Text>
              </View>

              {Boolean(publicHandle) && (
                <>
                  <View style={[styles.divider, { backgroundColor: colors.border }]} />
                  <Pressable
                    onPress={handleCopyInvite}
                    style={({ pressed }) => [styles.detailRow, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={[styles.detailLabel, { color: colors.mutedForeground }]}>Public Handle</Text>
                    <Text style={[styles.detailLink, { color: colors.primary }]}>{publicHandle}</Text>
                  </Pressable>
                </>
              )}

              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <View style={styles.detailRow}>
                <View style={styles.inviteHeaderRow}>
                  <Text style={[styles.detailLabel, { color: colors.mutedForeground }]}>Invite Link</Text>
                  <View style={styles.inviteHeaderRight}>
                    {copiedNotice && (
                      <Text style={[styles.copiedTag, { color: colors.primary }]}>Copied</Text>
                    )}
                    {isAdmin && (
                      <Pressable
                        onPress={() => void handleGenerateInvite()}
                        disabled={generatingLink}
                        hitSlop={8}
                        style={({ pressed }) => [
                          styles.regenBtn,
                          { opacity: pressed || generatingLink ? 0.6 : 1 },
                        ]}
                      >
                        {generatingLink ? (
                          <ActivityIndicator size="small" color={colors.primary} />
                        ) : (
                          <>
                            <Ionicons name="refresh-outline" size={14} color={colors.primary} />
                            <Text style={[styles.regenBtnText, { color: colors.primary }]}>
                              {inviteCode ? 'Regenerate' : 'Generate'}
                            </Text>
                          </>
                        )}
                      </Pressable>
                    )}
                  </View>
                </View>
                <View style={styles.inviteLinkLine}>
                  <Text
                    style={[styles.detailLink, { color: colors.primary, flex: 1 }]}
                    numberOfLines={1}
                    ellipsizeMode="middle"
                  >
                    {inviteUrl || 'No invite link generated yet'}
                  </Text>
                  {Boolean(inviteUrl) && (
                    <View style={styles.inviteIconRow}>
                      <Pressable
                        onPress={handleCopyInvite}
                        hitSlop={8}
                        accessibilityLabel="Copy invite link"
                        style={({ pressed }) => [
                          styles.inviteIconBtn,
                          { opacity: pressed ? 0.6 : 1 },
                        ]}
                      >
                        <Ionicons
                          name={copiedNotice ? 'checkmark' : 'copy-outline'}
                          size={18}
                          color={copiedNotice ? '#10B981' : colors.foreground}
                        />
                      </Pressable>
                      <Pressable
                        onPress={() => void handleShareChannel()}
                        hitSlop={8}
                        accessibilityLabel="Share invite link"
                        style={({ pressed }) => [
                          styles.inviteIconBtn,
                          { opacity: pressed ? 0.6 : 1 },
                        ]}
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
                        style={({ pressed }) => [
                          styles.inviteIconBtn,
                          { opacity: pressed ? 0.6 : 1 },
                        ]}
                      >
                        <Ionicons
                          name="qr-code-outline"
                          size={18}
                          color={showInviteQr ? colors.primary : colors.foreground}
                        />
                      </Pressable>
                    </View>
                  )}
                </View>
                {showInviteQr && Boolean(inviteUrl) && (
                  <View
                    style={{
                      alignItems: 'center',
                      marginTop: 14,
                      paddingVertical: 16,
                      paddingHorizontal: 14,
                      borderRadius: 16,
                      backgroundColor: colors.card,
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: colors.border,
                      gap: 10,
                    }}
                  >
                    <View style={{ padding: 10, borderRadius: 14, backgroundColor: '#FFFFFF' }}>
                      <QrSvg value={inviteUrl} size={168} color="#0F172A" backgroundColor="#FFFFFF" />
                    </View>
                    <Text style={{ fontSize: 12, color: colors.mutedForeground, textAlign: 'center' }}>
                      Scan with MiniChat to subscribe to {conversation.name}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* Shared Media & Notifications */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.primary }]}>MEDIA &amp; ALERTS</Text>

              {onOpenSharedMedia && (
                <>
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      onClose();
                      onOpenSharedMedia();
                    }}
                    style={({ pressed }) => [styles.actionRow, pressed && { opacity: 0.7 }]}
                  >
                    <View style={styles.actionRowLeft}>
                      <Ionicons name="images-outline" size={19} color={colors.mutedForeground} />
                      <Text style={[styles.actionRowLabel, { color: colors.foreground }]}>Shared Media</Text>
                    </View>
                    <View style={styles.actionRowRight}>
                      <Text style={[styles.actionRowMeta, { color: colors.mutedForeground }]}>
                        {sharedCounts.total}
                      </Text>
                      <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
                    </View>
                  </Pressable>
                  <View style={[styles.divider, { backgroundColor: colors.border }]} />
                </>
              )}

              <View style={styles.actionRow}>
                <View style={styles.actionRowLeft}>
                  <Ionicons name="notifications-outline" size={19} color={colors.mutedForeground} />
                  <Text style={[styles.actionRowLabel, { color: colors.foreground }]}>Notifications</Text>
                </View>
                <Switch
                  value={!muted}
                  onValueChange={() => void handleToggleMute()}
                  trackColor={{ false: colors.border, true: colors.primary }}
                />
              </View>
            </View>

            {/* Admin Permissions */}
            {isAdmin && (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: colors.primary }]}>PERMISSIONS</Text>
                <View style={styles.actionRow}>
                  <View style={[styles.actionRowLeft, { flex: 1, marginRight: 12 }]}>
                    <Ionicons name="chatbubble-outline" size={19} color={colors.mutedForeground} />
                    <Text style={[styles.actionRowLabel, { color: colors.foreground }]}>Allow subscriber comments</Text>
                  </View>
                  <Switch
                    value={allowComments}
                    onValueChange={(v) => {
                      Haptics.selectionAsync();
                      setAllowComments(v);
                      void updateTeamPolicies(conversation.id, {
                        membersCanMessage: false,
                        mediaSharing,
                        requireAdminApproval: false,
                      });
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
                <View style={styles.actionRow}>
                  <View style={[styles.actionRowLeft, { flex: 1, marginRight: 12 }]}>
                    <Ionicons name="images-outline" size={19} color={colors.mutedForeground} />
                    <Text style={[styles.actionRowLabel, { color: colors.foreground }]}>Media &amp; file broadcasts</Text>
                  </View>
                  <Switch
                    value={mediaSharing}
                    onValueChange={(v) => {
                      Haptics.selectionAsync();
                      setMediaSharing(v);
                      void updateTeamPolicies(conversation.id, {
                        membersCanMessage: false,
                        mediaSharing: v,
                        requireAdminApproval: false,
                      });
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                  />
                </View>
              </View>
            )}

            {/* Administrators & Subscribers */}
            {admins.length > 0 && (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: colors.primary }]}>
                  ADMINISTRATORS ({admins.length})
                </Text>
                {admins.map((admin, idx) => (
                  <React.Fragment key={admin.id}>
                    <View style={styles.memberRow}>
                      <UserAvatar
                        url={admin.avatarUrl}
                        name={admin.name}
                        size={36}
                        shape="squircle"
                        showStatusDot={false}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.memberName, { color: colors.foreground }]}>{admin.name}</Text>
                        {Boolean(admin.username) && (
                          <Text style={[styles.memberHandle, { color: colors.mutedForeground }]}>
                            @{admin.username?.replace(/^@/, '')}
                          </Text>
                        )}
                      </View>
                      <Text style={[styles.roleBadge, { color: colors.primary }]}>
                        {(admin.role as string) === 'owner' ? 'Owner' : 'Admin'}
                      </Text>
                    </View>
                    {idx < admins.length - 1 && (
                      <View style={[styles.divider, { backgroundColor: colors.border }]} />
                    )}
                  </React.Fragment>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.42)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '86%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  coverBanner: {
    height: 180,
    width: '100%',
    position: 'relative',
  },
  coverCloseWrap: {
    position: 'absolute',
    top: 14,
    right: 14,
  },
  identitySection: {
    alignItems: 'center',
    paddingHorizontal: 20,
    marginTop: -36,
    marginBottom: 16,
  },
  avatarFrame: {
    width: 74,
    height: 74,
    borderRadius: 20,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fallbackAvatar: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  channelName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 20,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  metaText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
  metaDot: {
    fontSize: 13,
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 18,
    marginBottom: 20,
  },
  quickActionBtn: {
    flex: 1,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  quickActionLabel: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
  },
  section: {
    paddingHorizontal: 20,
    marginBottom: 22,
  },
  sectionTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 1.1,
    marginBottom: 10,
  },
  detailRow: {
    paddingVertical: 10,
    gap: 4,
  },
  detailLabel: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
  },
  detailValue: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14.5,
    lineHeight: 20,
  },
  detailLink: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
  },
  inviteHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inviteHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  regenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  regenBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  copiedTag: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11.5,
  },
  inviteLinkLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 2,
  },
  inviteIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexShrink: 0,
  },
  inviteIconBtn: {
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
  },
  actionRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  actionRowLabel: {
    fontFamily: 'Inter_500Medium',
    fontSize: 15,
  },
  actionRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionRowMeta: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  memberName: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14.5,
  },
  memberHandle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
  },
  roleBadge: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
});
