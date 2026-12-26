import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { ChatContextValue, TeamPolicies, useChat } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { UserAvatar } from '@/components/UserAvatar';
import { createGroup } from '@/services/socialService';
import { uploadMediaFile } from '@/services/uploadService';

const GROUP_TONES = [
  { id: 'coral', color: '#F05A47' },
  { id: 'blue', color: '#3B82F6' },
  { id: 'mint', color: '#10B981' },
  { id: 'gold', color: '#F59E0B' },
  { id: 'purple', color: '#8B5CF6' },
] as const;

// ─── Suggested contacts for member picking ────────────────────────────────────
export interface ContactPickerItem {
  id: string;
  name: string;
  username: string;
  role: string;
  avatarUrl?: string;
}

// ─── Step indicator ───────────────────────────────────────────────────────────
type Step = 1 | 2 | 3;

interface StepDotProps {
  current: Step;
  step: Step;
  label: string;
}

function StepDot({ current, step, label }: StepDotProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const done = current > step;
  const active = current === step;
  return (
    <View style={[s.stepItem, compact && s.stepItemCompact]}>
      <View
        style={[
          s.stepDot,
          compact && s.stepDotCompact,
          {
            backgroundColor: done
              ? colors.primary
              : active
                ? colors.primary + '33'
                : colors.muted,
            borderColor: active || done ? colors.primary : 'transparent',
            borderWidth: active ? 2 : 0,
          },
        ]}
      >
        {done ? (
          <Ionicons name="checkmark" size={compact ? 11 : 12} color={colors.primaryForeground} />
        ) : (
          <Text
            style={[
              s.stepNum,
              compact && s.stepNumCompact,
              { color: active ? colors.primary : colors.mutedForeground },
            ]}
          >
            {step}
          </Text>
        )}
      </View>
      <Text
        style={[
          s.stepLabel,
          compact && s.stepLabelCompact,
          { color: active ? colors.foreground : colors.mutedForeground },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

// ─── Policy toggle row ────────────────────────────────────────────────────────
interface PolicyRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  value: boolean;
  onChange: (v: boolean) => void;
}

function PolicyRow({ icon, title, description, value, onChange }: PolicyRowProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  return (
    <View style={[s.policyRow, compact && s.policyRowCompact, { borderColor: colors.border }]}>
      <View style={[s.policyIconWrap, compact && s.policyIconWrapCompact, { backgroundColor: colors.primary + '18' }]}>
        <Ionicons name={icon} size={compact ? 15 : 18} color={colors.primary} />
      </View>
      <View style={s.policyText}>
        <Text style={[s.policyTitle, compact && s.policyTitleCompact, { color: colors.foreground }]}>{title}</Text>
        <Text style={[s.policyDesc, compact && s.policyDescCompact, { color: colors.mutedForeground }]}>
          {description}
        </Text>
      </View>
      <Switch
        value={value}
        onValueChange={(v) => {
          Haptics.selectionAsync();
          onChange(v);
        }}
        trackColor={{ false: colors.muted, true: colors.primary }}
        thumbColor="#fff"
      />
    </View>
  );
}

// ─── Main modal ───────────────────────────────────────────────────────────────
export interface CreateGroupModalProps {
  visible: boolean;
  onClose: () => void;
  conversations: ChatContextValue['conversations'];
  createTeam: ChatContextValue['createTeam'];
}

export function CreateGroupModal({ visible, onClose, conversations, createTeam }: CreateGroupModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const { refreshChatsFromDatabase } = useChat();

  const [dbContacts, setDbContacts] = useState<ContactPickerItem[]>([]);
  const [step, setStep] = useState<Step>(1);
  const [teamName, setTeamName] = useState('');
  const [groupHandle, setGroupHandle] = useState('');
  const [teamAbout, setTeamAbout] = useState('');
  const [groupTone, setGroupTone] = useState<string>('coral');
  const [isPublicGroup, setIsPublicGroup] = useState(false);
  const [teamAvatarUrl, setTeamAvatarUrl] = useState<string | undefined>();
  const [teamAvatarPreview, setTeamAvatarPreview] = useState<string | undefined>();
  const [groupCoverUrl, setGroupCoverUrl] = useState<string | undefined>();
  const [groupCoverPreview, setGroupCoverPreview] = useState<string | undefined>();
  const [uploadingCover, setUploadingCover] = useState(false);
  const [creating, setCreating] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [policies, setPolicies] = useState<TeamPolicies>({
    membersCanMessage: true,
    mediaSharing: true,
    requireAdminApproval: false,
  });

  useEffect(() => {
    if (visible) {
      (async () => {
        try {
          const baseUrl = Platform.OS === 'android' ? 'http://10.0.2.2:8000/api' : 'http://127.0.0.1:8000/api';
          const token = await AsyncStorage.getItem('@minichat_access_token');
          const headers: Record<string, string> = {};
          if (token) headers['Authorization'] = `Bearer ${token}`;

          const res = await fetch(`${baseUrl}/org/directory`, { headers });
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data)) {
              const formatted: ContactPickerItem[] = data.map((u: any) => ({
                id: String(u.id),
                name: u.full_name,
                username: u.username.startsWith('@') ? u.username : `@${u.username}`,
                role: u.role || 'Member',
                avatarUrl: u.avatar_url,
              }));
              setDbContacts(formatted);
            }
          }
        } catch (err) {
          console.warn('Could not fetch directory for team modal from db:', err);
        }
      })();
    }
  }, [visible]);

  const availableContacts = useMemo(() => {
    const contactMap = new Map<string, ContactPickerItem>();

    // 1. Add database directory contacts
    dbContacts.forEach((c) => {
      const key = (c.username || c.name).toLowerCase().replace(/^@/, '');
      if (key) contactMap.set(key, c);
    });

    // 2. Add contacts from existing 1-on-1 conversations if not already present
    conversations
      .filter((c) => !c.isTeam)
      .forEach((conv) => {
        const key = (conv.username || conv.name).toLowerCase().replace(/^@/, '');
        if (key && !contactMap.has(key)) {
          contactMap.set(key, {
            id: conv.id,
            name: conv.name,
            username: conv.username || `@${conv.name.toLowerCase().replace(/\s+/g, '.')}`,
            role: 'Team Member',
            avatarUrl: conv.avatarUrl,
          });
        }
      });

    return Array.from(contactMap.values());
  }, [dbContacts, conversations]);

  const handleClose = () => {
    onClose();
    setTimeout(() => {
      setStep(1);
      setTeamName('');
      setGroupHandle('');
      setTeamAbout('');
      setGroupTone('coral');
      setIsPublicGroup(false);
      setTeamAvatarUrl(undefined);
      setTeamAvatarPreview(undefined);
      setGroupCoverUrl(undefined);
      setGroupCoverPreview(undefined);
      setUploadingCover(false);
      setCreating(false);
      setMemberSearch('');
      setSelectedIds(new Set());
      setPolicies({ membersCanMessage: true, mediaSharing: true, requireAdminApproval: false });
    }, 300);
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
        setTeamAvatarPreview(localUri);
        setTeamAvatarUrl(localUri);
        try {
          const uploadedUrl = await uploadMediaFile(localUri, { folder: 'avatars' });
          setTeamAvatarUrl(uploadedUrl);
        } catch {
          setTeamAvatarUrl(undefined);
          setTeamAvatarPreview(undefined);
          Alert.alert('Could not upload group photo', 'Please try again when the server is available.');
        }
      }
    } catch {
      Alert.alert('Photo', 'Could not access the photo library.');
    }
  };

  const handlePickCover = async () => {
    Haptics.selectionAsync();
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.85,
      });
      if (!result.canceled && result.assets.length > 0) {
        const localUri = result.assets[0].uri;
        setGroupCoverPreview(localUri);
        setGroupCoverUrl(localUri);
        setUploadingCover(true);
        try {
          const uploadedUrl = await uploadMediaFile(localUri, { folder: 'avatars' });
          setGroupCoverUrl(uploadedUrl);
        } catch {
          setGroupCoverUrl(undefined);
          setGroupCoverPreview(undefined);
          Alert.alert('Could not upload cover image', 'Please try again.');
        } finally {
          setUploadingCover(false);
        }
      }
    } catch {
      Alert.alert('Cover Image', 'Could not access the photo library.');
    }
  };

  const handleChooseGroupAvatar = () => {
    Haptics.selectionAsync();
    Alert.alert('Group Photo', 'Choose how you want to add a photo', [
      { text: 'Choose from Library', onPress: () => setTimeout(() => void handlePickAvatar(), 150) },
      { text: 'Take Photo', onPress: () => setTimeout(() => void handleTakeAvatarPhoto(), 150) },
      ...(teamAvatarPreview
        ? [
            {
              text: 'Remove Photo',
              style: 'destructive' as const,
              onPress: () => {
                setTeamAvatarUrl(undefined);
                setTeamAvatarPreview(undefined);
              },
            },
          ]
        : []),
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleTakeAvatarPhoto = async () => {
    Haptics.selectionAsync();
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Camera', 'Camera permission is required.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!result.canceled && result.assets.length > 0) {
        const localUri = result.assets[0].uri;
        setTeamAvatarUrl(localUri);
        try {
          const uploadedUrl = await uploadMediaFile(localUri, { folder: 'avatars' });
          setTeamAvatarUrl(uploadedUrl);
        } catch (e) {
          setTeamAvatarUrl(undefined);
          Alert.alert('Could not upload team photo', 'Please try again when the server is available.');
        }
      }
    } catch {
      Alert.alert('Camera', 'Could not open camera.');
    }
  };

  const handleCreate = async () => {
    if (!teamName.trim() || creating) return;
    setCreating(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const selectedMembers = availableContacts.filter((c) => selectedIds.has(c.id));
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const participantIds = selectedMembers.map((m) => m.id).filter((id) => uuidRegex.test(id));
    try {
      const created = await createGroup({
        name: teamName.trim(),
        handle: groupHandle.trim().replace(/^@/, '') || undefined,
        description: teamAbout.trim() || undefined,
        avatar_url: teamAvatarUrl,
        cover_url: groupCoverUrl,
        avatar_tone: groupTone,
        is_public: isPublicGroup,
        members_can_message: policies.membersCanMessage,
        media_sharing: policies.mediaSharing,
        require_admin_approval: policies.requireAdminApproval,
        participant_ids: participantIds,
      });
      await refreshChatsFromDatabase();
      handleClose();
      router.push(`/chat/${created.id}` as any);
    } catch {
      const fallback = createTeam(teamName, teamAbout, policies, selectedMembers, teamAvatarUrl);
      handleClose();
      router.push(`/chat/${fallback.id}` as any);
    } finally {
      setCreating(false);
    }
  };

  const toggleMember = (id: string) => {
    Haptics.selectionAsync();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const filteredContacts = useMemo(() => {
    const q = memberSearch.trim().toLowerCase().replace(/^@/, '');
    if (!q) return availableContacts;
    return availableContacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.username.toLowerCase().replace(/^@/, '').includes(q) ||
        c.role.toLowerCase().includes(q)
    );
  }, [availableContacts, memberSearch]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={s.backdrop}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />

        <View style={[s.sheet, compact && s.sheetCompact, { backgroundColor: colors.background, borderColor: colors.border, paddingHorizontal: 0, paddingTop: 0 }]}>
          {step !== 1 && (
            <View style={[s.header, { paddingHorizontal: 20, paddingTop: 16 }]}>
              <Text style={[s.title, compact && s.titleCompact, { color: colors.foreground }]}>
                {step === 2 ? 'Group Settings' : 'Add Members'}
              </Text>
              <ModalCloseButton onPress={handleClose} />
            </View>
          )}

          {/* ── STEP 1: Details with Edge-to-Edge Cover Banner ── */}
          {step === 1 && (
            <ScrollView
              style={s.body}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 96 }}
            >
              {/* Full-Bleed Cover Banner + Overlapping Left Squircle Avatar */}
              <View style={{ marginBottom: 44 }}>
                <Pressable
                  onPress={() => void handlePickCover()}
                  disabled={uploadingCover}
                  style={{ height: 146, width: '100%', overflow: 'hidden', position: 'relative' }}
                >
                  {groupCoverPreview ? (
                    <>
                      <Image source={{ uri: groupCoverPreview }} style={StyleSheet.absoluteFill} contentFit="cover" />
                      <LinearGradient
                        colors={['rgba(0,0,0,0.48)', 'rgba(0,0,0,0.12)', 'rgba(0,0,0,0.34)']}
                        style={StyleSheet.absoluteFill}
                      />
                    </>
                  ) : (
                    <LinearGradient
                      colors={[
                        (GROUP_TONES.find((t) => t.id === groupTone)?.color || colors.primary) + '42',
                        colors.scheme === 'dark' ? '#16202A' : '#EFEAE2',
                      ]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={StyleSheet.absoluteFill}
                    />
                  )}

                  {/* Top Title + Close */}
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 18,
                      paddingTop: 14,
                    }}
                  >
                    <Text
                      style={[
                        s.title,
                        compact && s.titleCompact,
                        { color: groupCoverPreview ? '#FFFFFF' : colors.foreground },
                      ]}
                    >
                      New Group
                    </Text>
                    <ModalCloseButton onPress={handleClose} />
                  </View>

                  {/* Add / Edit Cover Pill */}
                  <View
                    style={{
                      position: 'absolute',
                      right: 14,
                      bottom: 10,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 14,
                      backgroundColor: 'rgba(15,23,42,0.58)',
                    }}
                  >
                    {uploadingCover ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="image-outline" size={13} color="#FFFFFF" />
                        <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '600' }}>
                          {groupCoverPreview ? 'Edit cover' : 'Add cover'}
                        </Text>
                      </>
                    )}
                  </View>
                </Pressable>

                {/* Left-Aligned Overlapping Squircle Group Avatar + Tone Swatches */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'flex-end',
                    justifyContent: 'space-between',
                    paddingHorizontal: 20,
                    marginTop: -38,
                  }}
                >
                  <Pressable
                    onPress={handleChooseGroupAvatar}
                    style={{
                      width: 74,
                      height: 74,
                      borderRadius: 20,
                      backgroundColor: colors.card,
                      borderWidth: 3,
                      borderColor: colors.background,
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'visible',
                    }}
                  >
                    {teamAvatarPreview ? (
                      <Image
                        source={{ uri: teamAvatarPreview }}
                        style={{ width: '100%', height: '100%', borderRadius: 17 }}
                        contentFit="cover"
                      />
                    ) : (
                      <Ionicons
                        name="people-outline"
                        size={28}
                        color={GROUP_TONES.find((t) => t.id === groupTone)?.color || colors.primary}
                      />
                    )}
                    <View
                      style={{
                        position: 'absolute',
                        right: -5,
                        bottom: -5,
                        width: 26,
                        height: 26,
                        borderRadius: 8,
                        borderWidth: 2.5,
                        borderColor: colors.background,
                        backgroundColor: colors.primary,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name={teamAvatarPreview ? 'pencil' : 'camera'} size={12} color="#FFFFFF" />
                    </View>
                  </Pressable>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    {GROUP_TONES.map((tone) => {
                      const active = groupTone === tone.id;
                      return (
                        <Pressable
                          key={tone.id}
                          onPress={() => {
                            Haptics.selectionAsync();
                            setGroupTone(tone.id);
                          }}
                          style={{
                            width: 22,
                            height: 22,
                            borderRadius: 11,
                            backgroundColor: tone.color,
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderWidth: active ? 2 : 0,
                            borderColor: colors.foreground,
                          }}
                        >
                          {active && <Ionicons name="checkmark" size={11} color="#FFFFFF" />}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </View>

              <View style={{ paddingHorizontal: 20 }}>

              <View style={[s.field, compact && s.fieldCompact]}>
                <Text style={[s.fieldLabel, compact && s.fieldLabelCompact, { color: colors.mutedForeground }]}>
                  GROUP NAME *
                </Text>
                <View
                  style={[
                    s.inputWrap,
                    compact && s.inputWrapCompact,
                    { backgroundColor: colors.background, borderColor: colors.border },
                  ]}
                >
                  <Ionicons name="people-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
                  <TextInput
                    value={teamName}
                    onChangeText={setTeamName}
                    placeholder="e.g. Weekend Squad"
                    placeholderTextColor={colors.mutedForeground}
                    style={[s.input, compact && s.inputCompact, { color: colors.foreground }]}
                    maxLength={50}
                    autoFocus
                  />
                  {teamName.length > 0 && (
                    <Text style={[s.charCount, compact && s.charCountCompact, { color: colors.mutedForeground }]}>
                      {teamName.length}/50
                    </Text>
                  )}
                </View>
              </View>

              <View style={[s.field, compact && s.fieldCompact]}>
                <Text style={[s.fieldLabel, compact && s.fieldLabelCompact, { color: colors.mutedForeground }]}>
                  PUBLIC @HANDLE <Text style={{ fontFamily: 'Inter_400Regular' }}>(optional)</Text>
                </Text>
                <View
                  style={[
                    s.inputWrap,
                    compact && s.inputWrapCompact,
                    { backgroundColor: colors.background, borderColor: colors.border },
                  ]}
                >
                  <Ionicons name="at-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
                  <TextInput
                    value={groupHandle}
                    onChangeText={(t) => setGroupHandle(t.replace(/\s+/g, '').toLowerCase())}
                    placeholder="weekendsquad"
                    placeholderTextColor={colors.mutedForeground}
                    autoCapitalize="none"
                    style={[s.input, compact && s.inputCompact, { color: colors.foreground }]}
                    maxLength={32}
                  />
                </View>
              </View>

              <View style={[s.field, compact && s.fieldCompact]}>
                <Text style={[s.fieldLabel, compact && s.fieldLabelCompact, { color: colors.mutedForeground }]}>
                  DESCRIPTION <Text style={{ fontFamily: 'Inter_400Regular' }}>(optional)</Text>
                </Text>
                <View
                  style={[
                    s.inputWrap,
                    compact && s.inputWrapCompact,
                    s.textAreaWrap,
                    compact && s.textAreaWrapCompact,
                    { backgroundColor: colors.background, borderColor: colors.border },
                  ]}
                >
                  <TextInput
                    value={teamAbout}
                    onChangeText={setTeamAbout}
                    placeholder="What is this group about? Add a short description..."
                    placeholderTextColor={colors.mutedForeground}
                    style={[s.input, s.textArea, compact && s.textAreaCompact, { color: colors.foreground }]}
                    multiline
                    maxLength={200}
                  />
                </View>
                <Text
                  style={[
                    s.charCount,
                    compact && s.charCountCompact,
                    { color: colors.mutedForeground, textAlign: 'right', marginTop: compact ? 3 : 4 },
                  ]}
                >
                  {teamAbout.length}/200
                </Text>
              </View>

              <View
                style={[
                  s.adminNotice,
                  compact && s.adminNoticeCompact,
                  { backgroundColor: colors.primary + '15', borderColor: colors.primary + '40' },
                ]}
              >
                <Ionicons name="shield-checkmark-outline" size={compact ? 14 : 16} color={colors.primary} />
                <Text style={[s.adminNoticeText, compact && s.adminNoticeTextCompact, { color: colors.primary }]}>
                  You will be the group admin and can manage members, invite links, and permissions.
                </Text>
              </View>
              </View>
            </ScrollView>
          )}

          {/* ── STEP 2: Policies ── */}
          {step === 2 && (
            <ScrollView
              style={[s.body, { paddingHorizontal: 20 }]}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ gap: compact ? 8 : 12, paddingBottom: 96 }}
            >
              <Text style={[s.sectionHint, compact && s.sectionHintCompact, { color: colors.mutedForeground }]}>
                As admin, you control who can find and participate in this group. You can change these anytime.
              </Text>

              <PolicyRow
                icon="globe-outline"
                title="Publicly discoverable"
                description="Allow anyone to find and join via search or invite link."
                value={isPublicGroup}
                onChange={setIsPublicGroup}
              />

              <PolicyRow
                icon="chatbubble-ellipses-outline"
                title="Members can send messages"
                description="When off, only admins can post in this group."
                value={policies.membersCanMessage}
                onChange={(v) => setPolicies((p) => ({ ...p, membersCanMessage: v }))}
              />

              <PolicyRow
                icon="image-outline"
                title="Allow media & file sharing"
                description="When off, members cannot send photos, videos, or files."
                value={policies.mediaSharing}
                onChange={(v) => setPolicies((p) => ({ ...p, mediaSharing: v }))}
              />

              <PolicyRow
                icon="person-add-outline"
                title="Require admin approval to join"
                description="New members must be approved by an admin before joining."
                value={policies.requireAdminApproval}
                onChange={(v) => setPolicies((p) => ({ ...p, requireAdminApproval: v }))}
              />
            </ScrollView>
          )}

          {/* ── STEP 3: Add Members ── */}
          {step === 3 && (
            <View style={{ flex: 1, paddingHorizontal: 20 }}>
              <View
                style={[
                  s.memberSearch,
                  compact && s.memberSearchCompact,
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}
              >
                <Ionicons name="search-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
                <TextInput
                  value={memberSearch}
                  onChangeText={setMemberSearch}
                  placeholder="Search by name or @username..."
                  placeholderTextColor={colors.mutedForeground}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[s.memberSearchInput, compact && s.memberSearchInputCompact, { color: colors.foreground }]}
                />
                {memberSearch.length > 0 && (
                  <Pressable onPress={() => setMemberSearch('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={compact ? 13 : 14} color={colors.mutedForeground} />
                  </Pressable>
                )}
              </View>

              {selectedIds.size > 0 && (
                <View style={[s.selectedPill, compact && s.selectedPillCompact, { backgroundColor: colors.primary + '20' }]}>
                  <Ionicons name="people" size={compact ? 12 : 13} color={colors.primary} />
                  <Text style={[s.selectedPillText, compact && s.selectedPillTextCompact, { color: colors.primary }]}>
                    {selectedIds.size} member{selectedIds.size !== 1 ? 's' : ''} selected
                  </Text>
                </View>
              )}

              <ScrollView style={s.memberList} showsVerticalScrollIndicator={false}>
                {filteredContacts.map((contact) => {
                  const isSelected = selectedIds.has(contact.id);
                  return (
                    <Pressable
                      key={contact.id}
                      onPress={() => toggleMember(contact.id)}
                      style={[
                        s.memberRow,
                        compact && s.memberRowCompact,
                        {
                          backgroundColor: isSelected ? colors.primary + '12' : 'transparent',
                          borderColor: isSelected ? colors.primary + '40' : colors.border,
                        },
                      ]}
                    >
                      <UserAvatar
                        url={contact.avatarUrl}
                        name={contact.name}
                        size={compact ? 32 : 38}
                        shape="squircle"
                      />

                      <View style={[s.memberInfo, compact && s.memberInfoCompact]}>
                        <Text
                          style={[s.memberName, compact && s.memberNameCompact, { color: colors.foreground }]}
                          numberOfLines={1}
                        >
                          {contact.username}
                        </Text>
                        <Text
                          style={[s.memberMeta, compact && s.memberMetaCompact, { color: colors.mutedForeground }]}
                          numberOfLines={1}
                        >
                          {contact.role}
                        </Text>
                      </View>

                      <View
                        style={[
                          s.memberCheckbox,
                          compact && s.memberCheckboxCompact,
                          {
                            backgroundColor: isSelected ? colors.primary : 'transparent',
                            borderColor: isSelected ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        {isSelected && <Ionicons name="checkmark" size={compact ? 11 : 13} color="#fff" />}
                      </View>
                    </Pressable>
                  );
                })}

                {filteredContacts.length === 0 && (
                  <View style={[s.emptySearch, compact && s.emptySearchCompact]}>
                    <Ionicons name="person-outline" size={compact ? 24 : 28} color={colors.mutedForeground} />
                    <Text
                      style={[s.emptySearchText, compact && s.emptySearchTextCompact, { color: colors.mutedForeground }]}
                    >
                      No contacts found for "{memberSearch}"
                    </Text>
                  </View>
                )}
              </ScrollView>
            </View>
          )}

          {/* Hovering Floating Navigation (No Footer Bar) */}
          <View
            pointerEvents="box-none"
            style={[s.footer, { justifyContent: step > 1 ? 'space-between' : 'flex-end' }]}
          >
            {step > 1 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous step"
                onPress={() => {
                  Haptics.selectionAsync();
                  setStep((st) => (st - 1) as Step);
                }}
                style={({ pressed }) => [
                  s.nextBtn,
                  compact && s.nextBtnCompact,
                  {
                    backgroundColor: colors.card,
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: colors.border,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Ionicons name="arrow-back" size={compact ? 18 : 20} color={colors.foreground} />
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={step < 3 ? 'Next step' : 'Create group'}
              disabled={(step === 1 && !teamName.trim()) || creating}
              onPress={() => {
                if (step === 3) {
                  void handleCreate();
                  return;
                }
                Haptics.selectionAsync();
                setStep((st) => (st + 1) as Step);
              }}
              style={({ pressed }) => [
                s.nextBtn,
                compact && s.nextBtnCompact,
                {
                  backgroundColor: colors.card,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.border,
                  shadowColor: '#000',
                  shadowOffset: { width: 2, height: 4 },
                  shadowOpacity: 0.16,
                  shadowRadius: 6,
                  elevation: 5,
                  opacity: (step === 1 && !teamName.trim()) || creating ? 0.4 : pressed ? 0.72 : 1,
                },
              ]}
            >
              {creating ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Ionicons
                  name={step === 3 ? 'checkmark' : 'arrow-forward'}
                  size={compact ? 19 : 21}
                  color={colors.primary}
                />
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    height: '71%',
    maxHeight: '81%',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 0,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
    gap: 16,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eyebrow: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1.2,
    marginBottom: 2,
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 20,
    letterSpacing: -0.3,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepItem: {
    alignItems: 'center',
    gap: 4,
  },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepNum: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
  },
  stepLabel: {
    fontFamily: 'Inter_500Medium',
    fontSize: 10,
    letterSpacing: 0.2,
  },
  stepLine: {
    flex: 1,
    height: 2,
    borderRadius: 1,
    marginBottom: 16,
    marginHorizontal: 4,
  },
  body: {
    flex: 1,
  },
  // ── Avatar picker ───────────────────────────────────────────────────────────
  avatarPickerWrap: {
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
    paddingTop: 4,
  },
  avatarCircleOuter: {
    width: 84,
    height: 84,
    borderRadius: 26,
    overflow: 'hidden',
    position: 'relative',
  },
  avatarCircleImg: {
    width: 84,
    height: 84,
  },
  avatarCirclePlaceholder: {
    width: 84,
    height: 84,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 26,
  },
  avatarEditBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 24,
    height: 24,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarActions: {
    flexDirection: 'row',
    gap: 8,
  },
  avatarActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  avatarActionText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12.5,
  },
  avatarHint: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11.5,
  },

  field: {
    gap: 8,
    marginBottom: 16,
  },
  fieldLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1.1,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 44,
    borderBottomWidth: 1.5,
    paddingHorizontal: 2,
    backgroundColor: 'transparent',
  },
  textAreaWrap: {
    height: 88,
    alignItems: 'flex-start',
    paddingVertical: 10,
  },
  input: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    padding: 0,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as any) : {}),
  },
  textArea: {
    height: 75,
    textAlignVertical: 'top',
  },
  charCount: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },
  adminNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 20,
  },
  adminNoticeText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12.5,
    flex: 1,
    lineHeight: 18,
  },
  sectionHint: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 4,
  },
  policyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  policyIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  policyText: {
    flex: 1,
    gap: 2,
  },
  policyTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13.5,
  },
  policyDesc: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11.5,
    lineHeight: 16,
  },
  memberSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 42,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
  },
  memberSearchInput: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    padding: 0,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as any) : {}),
  },
  selectedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  selectedPillText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  memberList: {
    maxHeight: 320,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
  },
  memberAvatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    overflow: 'hidden',
    flexShrink: 0,
  },
  memberAvatarImg: {
    width: 40,
    height: 40,
  },
  memberAvatarFallback: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  memberAvatarLetter: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
  },
  memberInfo: {
    flex: 1,
    gap: 2,
  },
  memberName: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },
  memberMeta: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
  },
  memberCheckbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  emptySearch: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 32,
  },
  emptySearchText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    textAlign: 'center',
  },
  footer: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: Platform.OS === 'ios' ? 28 : 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    zIndex: 20,
  },
  nextBtn: {
    width: 44,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  // Compact UI overrides
  sheetCompact: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 0,
    gap: 11,
  },
  eyebrowCompact: {
    fontSize: 9,
    marginBottom: 1,
  },
  titleCompact: {
    fontSize: 17,
  },
  stepItemCompact: {
    gap: 3,
  },
  stepDotCompact: {
    width: 24,
    height: 24,
    borderRadius: 8,
  },
  stepNumCompact: {
    fontSize: 11,
  },
  stepLabelCompact: {
    fontSize: 9.5,
  },
  stepLineCompact: {
    marginBottom: 13,
  },
  avatarPickerWrapCompact: {
    gap: 8,
    marginBottom: 14,
    paddingTop: 2,
  },
  avatarCircleOuterCompact: {
    width: 68,
    height: 68,
    borderRadius: 20,
  },
  avatarCircleImgCompact: {
    width: 68,
    height: 68,
  },
  avatarCirclePlaceholderCompact: {
    width: 68,
    height: 68,
    borderRadius: 20,
  },
  avatarEditBadgeCompact: {
    width: 20,
    height: 20,
    borderRadius: 6,
  },
  avatarActionsCompact: {
    gap: 6,
  },
  avatarActionBtnCompact: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 4,
  },
  avatarActionTextCompact: {
    fontSize: 11.5,
  },
  avatarHintCompact: {
    fontSize: 10.5,
  },
  fieldCompact: {
    gap: 6,
    marginBottom: 12,
  },
  fieldLabelCompact: {
    fontSize: 9.5,
  },
  inputWrapCompact: {
    height: 38,
    borderRadius: 11,
    paddingHorizontal: 11,
    gap: 8,
  },
  textAreaWrapCompact: {
    height: 82,
    paddingVertical: 9,
  },
  inputCompact: {
    fontSize: 13.5,
    paddingVertical: 0,
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  textAreaCompact: {
    height: 62,
    fontSize: 13.5,
  },
  charCountCompact: {
    fontSize: 10,
  },
  adminNoticeCompact: {
    gap: 8,
    padding: 10,
    borderRadius: 11,
    marginBottom: 14,
  },
  adminNoticeTextCompact: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  sectionHintCompact: {
    fontSize: 12,
    lineHeight: 17,
  },
  policyRowCompact: {
    gap: 9,
    paddingVertical: 10,
    paddingHorizontal: 11,
    borderRadius: 12,
  },
  policyIconWrapCompact: {
    width: 30,
    height: 30,
    borderRadius: 8,
  },
  policyTitleCompact: {
    fontSize: 12.5,
  },
  policyDescCompact: {
    fontSize: 11,
    lineHeight: 14.5,
  },
  memberSearchCompact: {
    height: 36,
    borderRadius: 11,
    paddingHorizontal: 11,
    gap: 8,
  },
  memberSearchInputCompact: {
    fontSize: 13,
    paddingVertical: 0,
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  selectedPillCompact: {
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  selectedPillTextCompact: {
    fontSize: 11,
  },
  memberRowCompact: {
    gap: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 11,
    marginBottom: 6,
  },
  memberInfoCompact: {
    gap: 1,
  },
  memberNameCompact: {
    fontSize: 13,
  },
  memberMetaCompact: {
    fontSize: 11,
  },
  memberCheckboxCompact: {
    width: 19,
    height: 19,
    borderRadius: 6,
  },
  emptySearchCompact: {
    gap: 6,
    paddingVertical: 22,
  },
  emptySearchTextCompact: {
    fontSize: 12,
  },
  nextBtnCompact: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
});
