import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Text } from '@/context/theme-context';
import type { Conversation, TeamPolicies } from '@/context/chat-context';
import { AppSwitch } from '@/components/common/AppSwitch';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { ModalSheetHandle } from '@/components/common/ModalSheetHeader';
import { UserAvatar } from '@/components/common/UserAvatar';
import { styles } from '@/components/chat/chat-thread-styles';
import { useColors } from '@/hooks/useColors';
import {
  bundledChatTones,
  ChatTone,
  ChatToneSelection,
  getChatToneLabel,
  playChatTone,
} from '@/services/chatToneService';

export interface ChatSettingsModalProps {
  visible: boolean;
  onClose: () => void;
  conversation: Conversation;
  activeAccent: string;
  isTeamAdmin: boolean;
  teamPolicySaving: boolean;
  teamPolicySettings: TeamPolicies;
  onSaveTeamPolicy: (key: keyof TeamPolicies, value: boolean) => void;
  isMuted: boolean;
  onToggleMute: (muted: boolean) => void;
  soundTone: ChatToneSelection;
  ringtone: ChatToneSelection;
  disappearingMsg: 'Off' | '24h' | '7d';
  onChangeDisappearing: (opt: 'Off' | '24h' | '7d') => void;
  autoDownload: boolean;
  onToggleAutoDownload: (val: boolean) => void;
  tonePickerType: 'notificationTone' | 'ringtone' | null;
  previewTone: ChatTone | null;
  onOpenTonePicker: (type: 'notificationTone' | 'ringtone') => void;
  onCloseTonePicker: () => void;
  onSelectPreviewTone: (tone: ChatTone) => void;
  onConfirmTone: (type: 'notificationTone' | 'ringtone', tone: ChatTone) => void;
}

export function ChatSettingsModal({
  visible,
  onClose,
  conversation,
  activeAccent,
  isTeamAdmin,
  teamPolicySaving,
  teamPolicySettings,
  onSaveTeamPolicy,
  isMuted,
  onToggleMute,
  soundTone,
  ringtone,
  disappearingMsg,
  onChangeDisappearing,
  autoDownload,
  onToggleAutoDownload,
  tonePickerType,
  previewTone,
  onOpenTonePicker,
  onCloseTonePicker,
  onSelectPreviewTone,
  onConfirmTone,
}: ChatSettingsModalProps) {
  const colors = useColors();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.settingsModalOverlay, { backgroundColor: 'rgba(17, 32, 42, 0.55)' }]}>
        <View
          style={[
            styles.settingsModalSheet,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              maxHeight: '88%',
              paddingTop: 0,
            },
          ]}
        >
          <ModalSheetHandle />
          <View style={styles.settingsHeader}>
            <View>
              <Text style={[styles.settingsEyebrow, { color: activeAccent }]}>CONVERSATION</Text>
              <Text style={[styles.settingsTitle, { color: colors.foreground }]}>Chat Settings</Text>
            </View>
            <ModalCloseButton onPress={onClose} />
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.settingsScrollContent}>
            <View style={[styles.settingsUserCard, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <View style={styles.settingsUserAvatarWrap}>
                <UserAvatar conversation={conversation} size={44} shape="squircle" showStatusDot={false} />
              </View>
              <View style={styles.settingsUserMeta}>
                <Text style={[styles.settingsUserName, { color: colors.foreground }]}>{conversation.name}</Text>
                <Text style={[styles.settingsUserHandle, { color: activeAccent }]}>
                  {conversation.username || `@${conversation.name.toLowerCase().replace(/\s+/g, '.')}`}
                </Text>
              </View>
            </View>

            {conversation.isTeam && isTeamAdmin && (
              <>
                <Text style={[styles.settingsSectionHeader, { color: colors.mutedForeground }]}>
                  TEAM PERMISSIONS
                </Text>
                <View style={[styles.settingsBlock, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <View style={[styles.settingsRow, { borderBottomColor: colors.border }]}>
                    <View style={styles.settingsRowLeft}>
                      <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.foreground} />
                      <View>
                        <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>
                          Members can send messages
                        </Text>
                        <Text style={[styles.settingsRowSub, { color: colors.mutedForeground }]}>
                          Admins can always send messages
                        </Text>
                      </View>
                    </View>
                    <AppSwitch
                      accessibilityLabel="Allow team members to send messages"
                      disabled={teamPolicySaving}
                      value={teamPolicySettings.membersCanMessage}
                      onValueChange={(value) => onSaveTeamPolicy('membersCanMessage', value)}
                    />
                  </View>

                  <View style={[styles.settingsRow, { borderBottomColor: colors.border }]}>
                    <View style={styles.settingsRowLeft}>
                      <Ionicons name="images-outline" size={18} color={colors.foreground} />
                      <View>
                        <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>
                          Allow media & file sharing
                        </Text>
                        <Text style={[styles.settingsRowSub, { color: colors.mutedForeground }]}>
                          Photos, videos, audio, and files
                        </Text>
                      </View>
                    </View>
                    <AppSwitch
                      accessibilityLabel="Allow media and file sharing in this team"
                      disabled={teamPolicySaving}
                      value={teamPolicySettings.mediaSharing}
                      onValueChange={(value) => onSaveTeamPolicy('mediaSharing', value)}
                    />
                  </View>

                  <View style={styles.settingsRow}>
                    <View style={styles.settingsRowLeft}>
                      <Ionicons name="person-add-outline" size={18} color={colors.foreground} />
                      <View>
                        <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>
                          Require admin approval to join
                        </Text>
                        <Text style={[styles.settingsRowSub, { color: colors.mutedForeground }]}>
                          Only admins can add members
                        </Text>
                      </View>
                    </View>
                    <AppSwitch
                      accessibilityLabel="Require admin approval for new team members"
                      disabled={teamPolicySaving}
                      value={teamPolicySettings.requireAdminApproval}
                      onValueChange={(value) => onSaveTeamPolicy('requireAdminApproval', value)}
                    />
                  </View>
                </View>
              </>
            )}

            <Text style={[styles.settingsSectionHeader, { color: colors.mutedForeground }]}>
              NOTIFICATIONS & SOUNDS
            </Text>
            <View style={[styles.settingsBlock, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <View style={[styles.settingsRow, { borderBottomColor: colors.border }]}>
                <View style={styles.settingsRowLeft}>
                  <Ionicons name="notifications-outline" size={18} color={colors.foreground} />
                  <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>Mute Chat</Text>
                </View>
                <AppSwitch
                  value={isMuted}
                  onValueChange={(val) => {
                    Haptics.selectionAsync();
                    onToggleMute(val);
                  }}
                />
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Choose notification tone, current tone ${getChatToneLabel(soundTone)}`}
                onPress={() => onOpenTonePicker('notificationTone')}
                style={({ pressed }) => [styles.settingsRow, pressed && { backgroundColor: colors.muted }]}
              >
                <View style={styles.settingsRowLeft}>
                  <Ionicons name="volume-medium-outline" size={18} color={colors.foreground} />
                  <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>Notification Tone</Text>
                </View>
                <View style={styles.toneSelectionSummary}>
                  <Text style={[styles.toneSelectionText, { color: colors.mutedForeground }]} numberOfLines={1}>
                    {getChatToneLabel(soundTone)}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
                </View>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Choose ringtone, current tone ${getChatToneLabel(ringtone)}`}
                onPress={() => onOpenTonePicker('ringtone')}
                style={({ pressed }) => [styles.settingsRow, pressed && { backgroundColor: colors.muted }]}
              >
                <View style={styles.settingsRowLeft}>
                  <Ionicons name="call-outline" size={18} color={colors.foreground} />
                  <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>Ringtone</Text>
                </View>
                <View style={styles.toneSelectionSummary}>
                  <Text style={[styles.toneSelectionText, { color: colors.mutedForeground }]} numberOfLines={1}>
                    {getChatToneLabel(ringtone)}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
                </View>
              </Pressable>
            </View>

            <Text style={[styles.settingsSectionHeader, { color: colors.mutedForeground }]}>
              PRIVACY & SECURITY
            </Text>
            <View style={[styles.settingsBlock, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <View style={[styles.settingsRow, { borderBottomColor: colors.border }]}>
                <View style={styles.settingsRowLeft}>
                  <Ionicons name="timer-outline" size={18} color={colors.foreground} />
                  <View>
                    <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>
                      Disappearing Messages
                    </Text>
                    <Text style={[styles.settingsRowSub, { color: colors.mutedForeground }]}>
                      Auto delete sent messages
                    </Text>
                  </View>
                </View>
                <View style={styles.disappearPills}>
                  {(['Off', '24h', '7d'] as const).map((opt) => (
                    <Pressable
                      key={opt}
                      onPress={() => {
                        Haptics.selectionAsync();
                        onChangeDisappearing(opt);
                      }}
                      style={[
                        styles.disappearPill,
                        {
                          backgroundColor: disappearingMsg === opt ? activeAccent : colors.card,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.disappearPillText,
                          { color: disappearingMsg === opt ? '#FFFFFF' : colors.mutedForeground },
                        ]}
                      >
                        {opt}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.settingsRow}>
                <View style={styles.settingsRowLeft}>
                  <Ionicons name="lock-closed-outline" size={18} color={colors.mutedForeground} />
                  <View>
                    <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>Encryption</Text>
                    <Text style={[styles.settingsRowSub, { color: colors.mutedForeground }]}>
                      Messages are not end-to-end encrypted
                    </Text>
                  </View>
                </View>
                <View style={[styles.badgePill, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
                  <Text style={[styles.badgePillText, { color: '#10B981' }]}>Verified</Text>
                </View>
              </View>
            </View>

            <Text style={[styles.settingsSectionHeader, { color: colors.mutedForeground }]}>
              DATA & ATTACHMENTS
            </Text>
            <View style={[styles.settingsBlock, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <View style={styles.settingsRow}>
                <View style={styles.settingsRowLeft}>
                  <Ionicons name="cloud-download-outline" size={18} color={colors.foreground} />
                  <Text style={[styles.settingsRowLabel, { color: colors.foreground }]}>Auto-Download Media</Text>
                </View>
                <AppSwitch
                  value={autoDownload}
                  onValueChange={(val) => {
                    Haptics.selectionAsync();
                    onToggleAutoDownload(val);
                  }}
                />
              </View>
            </View>
          </ScrollView>
        </View>

        {tonePickerType !== null && (
          <View
            style={[
              styles.tonePickerOverlay,
              StyleSheet.absoluteFill,
              { backgroundColor: 'rgba(17, 32, 42, 0.55)' },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close tone picker"
              onPress={onCloseTonePicker}
              style={StyleSheet.absoluteFill}
            />
            <View
              style={[
                styles.tonePickerSheet,
                { backgroundColor: colors.background, borderColor: colors.border, paddingTop: 0 },
              ]}
            >
              <ModalSheetHandle />
              <View style={styles.tonePickerHeader}>
                <View style={styles.tonePickerHeading}>
                  <Text style={[styles.settingsEyebrow, { color: activeAccent }]}>SOUND</Text>
                  <Text style={[styles.settingsTitle, { color: colors.foreground }]}>
                    {tonePickerType === 'ringtone' ? 'Choose ringtone' : 'Choose notification tone'}
                  </Text>
                  <Text style={[styles.tonePickerDescription, { color: colors.mutedForeground }]}>
                    Choose a sound included with Mini Chat.
                  </Text>
                </View>
                <ModalCloseButton onPress={onCloseTonePicker} />
              </View>

              <ScrollView style={styles.tonePickerOptions} bounces={false} showsVerticalScrollIndicator>
                {bundledChatTones.map((tone, index) => {
                  const selectedTone = tonePickerType === 'ringtone' ? ringtone : soundTone;
                  const isSelected = selectedTone === tone;
                  const isPreviewing = previewTone === tone;
                  return (
                    <Pressable
                      key={tone}
                      accessibilityRole="button"
                      accessibilityLabel={`Preview ${tone} tone${isPreviewing ? ', currently previewing' : ''}`}
                      onPress={() => {
                        Haptics.selectionAsync();
                        onSelectPreviewTone(tone);
                        playChatTone(tone);
                      }}
                      style={({ pressed }) => [
                        styles.tonePickerOption,
                        index < bundledChatTones.length - 1 && {
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: colors.border,
                        },
                        isPreviewing && { backgroundColor: colors.muted },
                        pressed && { backgroundColor: colors.muted },
                      ]}
                    >
                      <Text style={[styles.tonePickerOptionText, { color: colors.foreground }]}>
                        {tone}
                      </Text>
                      {isSelected && <Ionicons name="checkmark-circle" size={20} color={activeAccent} />}
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: previewTone === null }}
                disabled={previewTone === null}
                onPress={() => {
                  if (!tonePickerType || !previewTone) return;
                  onConfirmTone(tonePickerType, previewTone);
                }}
                style={({ pressed }) => [
                  styles.tonePickerConfirmButton,
                  { backgroundColor: previewTone ? activeAccent : colors.muted },
                  pressed && previewTone && { opacity: 0.85 },
                ]}
              >
                <Text
                  style={[
                    styles.tonePickerConfirmText,
                    { color: previewTone ? '#FFFFFF' : colors.mutedForeground },
                  ]}
                >
                  {tonePickerType === 'ringtone' ? 'Set ringtone' : 'Set notification tone'}
                </Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}
