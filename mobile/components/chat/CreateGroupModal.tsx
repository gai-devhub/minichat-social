import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { ChatContextValue, TeamPolicies } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { UserAvatar } from '@/components/UserAvatar';
import { uploadMediaFile } from '@/services/uploadService';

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

  const [dbContacts, setDbContacts] = useState<ContactPickerItem[]>([]);
  const [step, setStep] = useState<Step>(1);
  const [teamName, setTeamName] = useState('');
  const [teamAbout, setTeamAbout] = useState('');
  const [teamAvatarUrl, setTeamAvatarUrl] = useState<string | undefined>();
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
      setTeamAbout('');
      setTeamAvatarUrl(undefined);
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
      Alert.alert('Photo', 'Could not access the photo library.');
    }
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

  const handleCreate = () => {
    if (!teamName.trim()) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // Build full member objects from available database contacts
    const selectedMembers = availableContacts.filter((c) => selectedIds.has(c.id));
    const newTeam = createTeam(teamName, teamAbout, policies, selectedMembers, teamAvatarUrl);
    handleClose();
    router.push(`/chat/${newTeam.id}` as any);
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

        <View style={[s.sheet, compact && s.sheetCompact, { backgroundColor: colors.background, borderColor: colors.border }]}>
          {/* Header */}
          <View style={s.header}>
            <View>
              <Text style={[s.eyebrow, compact && s.eyebrowCompact, { color: colors.primary }]}>NEW TEAM</Text>
              <Text style={[s.title, compact && s.titleCompact, { color: colors.foreground }]}>
                {step === 1 ? 'Team Details' : step === 2 ? 'Team Policies' : 'Add Members'}
              </Text>
            </View>
            <ModalCloseButton onPress={handleClose} />
          </View>

          {/* Step indicator */}
          <View style={s.stepsRow}>
            <StepDot current={step} step={1} label="Details" />
            <View
              style={[
                s.stepLine,
                compact && s.stepLineCompact,
                { backgroundColor: step > 1 ? colors.primary : colors.border },
              ]}
            />
            <StepDot current={step} step={2} label="Policies" />
            <View
              style={[
                s.stepLine,
                compact && s.stepLineCompact,
                { backgroundColor: step > 2 ? colors.primary : colors.border },
              ]}
            />
            <StepDot current={step} step={3} label="Members" />
          </View>

          {/* ── STEP 1: Details ── */}
          {step === 1 && (
            <ScrollView
              style={s.body}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* ── Avatar Picker ── */}
              <View style={[s.avatarPickerWrap, compact && s.avatarPickerWrapCompact]}>
                <View style={[s.avatarCircleOuter, compact && s.avatarCircleOuterCompact]}>
                  {teamAvatarUrl ? (
                    <>
                      <Image
                        source={{ uri: teamAvatarUrl }}
                        style={[s.avatarCircleImg, compact && s.avatarCircleImgCompact]}
                        contentFit="cover"
                      />
                      <Pressable
                        onPress={handlePickAvatar}
                        style={[s.avatarEditBadge, compact && s.avatarEditBadgeCompact, { backgroundColor: colors.primary }]}
                      >
                        <Ionicons name="pencil" size={compact ? 11 : 13} color="#fff" />
                      </Pressable>
                    </>
                  ) : (
                    <View
                      style={[
                        s.avatarCirclePlaceholder,
                        compact && s.avatarCirclePlaceholderCompact,
                        { backgroundColor: colors.muted },
                      ]}
                    >
                      <Ionicons name="people-outline" size={compact ? 26 : 32} color={colors.mutedForeground} />
                    </View>
                  )}
                </View>

                <View style={[s.avatarActions, compact && s.avatarActionsCompact]}>
                  <Pressable
                    onPress={handlePickAvatar}
                    style={[
                      s.avatarActionBtn,
                      compact && s.avatarActionBtnCompact,
                      { backgroundColor: colors.background, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="images-outline" size={compact ? 13 : 15} color={colors.primary} />
                    <Text style={[s.avatarActionText, compact && s.avatarActionTextCompact, { color: colors.foreground }]}>
                      Gallery
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={handleTakeAvatarPhoto}
                    style={[
                      s.avatarActionBtn,
                      compact && s.avatarActionBtnCompact,
                      { backgroundColor: colors.background, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="camera-outline" size={compact ? 13 : 15} color={colors.primary} />
                    <Text style={[s.avatarActionText, compact && s.avatarActionTextCompact, { color: colors.foreground }]}>
                      Camera
                    </Text>
                  </Pressable>
                  {teamAvatarUrl && (
                    <Pressable
                      onPress={() => setTeamAvatarUrl(undefined)}
                      style={[
                        s.avatarActionBtn,
                        compact && s.avatarActionBtnCompact,
                        { backgroundColor: colors.background, borderColor: colors.border },
                      ]}
                    >
                      <Ionicons name="trash-outline" size={compact ? 13 : 15} color="#EF4444" />
                      <Text style={[s.avatarActionText, compact && s.avatarActionTextCompact, { color: '#EF4444' }]}>
                        Remove
                      </Text>
                    </Pressable>
                  )}
                </View>

                <Text style={[s.avatarHint, compact && s.avatarHintCompact, { color: colors.mutedForeground }]}>
                  {teamAvatarUrl
                    ? 'Team photo selected'
                    : 'Optional · member photos will stack if none set'}
                </Text>
              </View>

              <View style={[s.field, compact && s.fieldCompact]}>
                <Text style={[s.fieldLabel, compact && s.fieldLabelCompact, { color: colors.mutedForeground }]}>
                  TEAM NAME *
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
                    placeholder="e.g. Design Team"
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
                  ABOUT <Text style={{ fontFamily: 'Inter_400Regular' }}>(optional)</Text>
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
                    placeholder="What is this team about? Add a short description..."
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
                  You will be the team admin and can manage members, roles, and policies.
                </Text>
              </View>
            </ScrollView>
          )}

          {/* ── STEP 2: Policies ── */}
          {step === 2 && (
            <ScrollView
              style={s.body}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ gap: compact ? 8 : 12 }}
            >
              <Text style={[s.sectionHint, compact && s.sectionHintCompact, { color: colors.mutedForeground }]}>
                As admin, you control what members can do in this team. You can change these anytime.
              </Text>

              <PolicyRow
                icon="chatbubble-ellipses-outline"
                title="Members can send messages"
                description="When off, only admins can post in this team."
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
            <>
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
            </>
          )}

          {/* Footer navigation */}
          <View style={s.footer}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={step < 3 ? 'Next step' : 'Create team'}
              disabled={step === 1 && !teamName.trim()}
              onPress={() => {
                if (step === 3) {
                  handleCreate();
                  return;
                }
                Haptics.selectionAsync();
                setStep((st) => (st + 1) as Step);
              }}
              style={({ pressed }) => [
                s.nextBtn,
                compact && s.nextBtnCompact,
                {
                  opacity: step === 1 && !teamName.trim() ? 0.35 : pressed ? 0.65 : 1,
                },
              ]}
            >
              <Ionicons
                name={step === 3 ? 'checkmark' : 'arrow-forward'}
                size={compact ? 19 : 22}
                color={colors.primary}
              />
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
    maxHeight: '92%',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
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
    flexGrow: 0,
    maxHeight: 420,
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
    height: 46,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
  },
  textAreaWrap: {
    height: 100,
    alignItems: 'flex-start',
    paddingVertical: 12,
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingTop: 0,
    gap: 12,
  },
  nextBtn: {
    width: 48,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
  },
  // Compact UI overrides
  sheetCompact: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 24 : 14,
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
