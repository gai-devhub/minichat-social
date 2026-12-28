import React from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Text } from '@/context/theme-context';
import type { Message } from '@/context/chat-context';
import { ExpandingMessageInput } from '@/components/common/ExpandingMessageInput';
import { LiveRecordingField, VoicePreviewField } from '@/components/chat/ChatMediaAttachments';
import { EmojiKeyboardDrawer, KeyboardGlyphIcon } from '@/components/common/EmojiKeyboardDrawer';
import { styles } from '@/components/chat/chat-thread-styles';
import { useColors } from '@/hooks/useColors';
import { useTranslation } from '@/i18n/translations';

export interface PendingVoiceNote {
  uri: string;
  waveform: number[];
  duration: number;
}

export interface ChatComposerProps {
  canvasBackground: string;
  composerAreaHeight: number;
  composerBottomPadding: number;
  canSendTeamMessages: boolean;
  canShareTeamMedia: boolean;
  isBlocked: boolean;
  isChannel: boolean;
  activeAccent: string;
  draft: string;
  editingMessage: Message | null;
  selectedMedia: string | null;
  pendingVoiceNote: PendingVoiceNote | null;
  isRecordingVoice: boolean;
  canSend: boolean;
  emojiModalVisible: boolean;
  inputRef: React.RefObject<any>;
  voiceRecorderRef: React.MutableRefObject<any>;
  voiceWaveformRef: React.MutableRefObject<number[]>;
  onCancelEditing: () => void;
  onDiscardPendingVoice: () => void;
  onOpenMediaSheet: () => void;
  onInputFocus: () => void;
  onInputBlur: () => void;
  onChangeDraft: (text: string) => void;
  onSend: () => void;
  onSendPendingVoice: () => void;
  onToggleVoiceRecord: () => void;
  onToggleEmojiDrawer: () => void;
  onInsertEmoji: (emoji: string) => void;
  onSendSticker: (sticker: string) => void;
  onSendGif: (url: string) => void;
  onEmojiBackspace: () => void;
}

export function ChatComposer({
  canvasBackground,
  composerAreaHeight,
  composerBottomPadding,
  canSendTeamMessages,
  canShareTeamMedia,
  isBlocked,
  isChannel,
  activeAccent,
  draft,
  editingMessage,
  selectedMedia,
  pendingVoiceNote,
  isRecordingVoice,
  canSend,
  emojiModalVisible,
  inputRef,
  voiceRecorderRef,
  voiceWaveformRef,
  onCancelEditing,
  onDiscardPendingVoice,
  onOpenMediaSheet,
  onInputFocus,
  onInputBlur,
  onChangeDraft,
  onSend,
  onSendPendingVoice,
  onToggleVoiceRecord,
  onToggleEmojiDrawer,
  onInsertEmoji,
  onSendSticker,
  onSendGif,
  onEmojiBackspace,
}: ChatComposerProps) {
  const colors = useColors();
  const { t } = useTranslation();

  return (
    <View
      style={[
        styles.composerArea,
        {
          backgroundColor: canvasBackground,
          height: composerAreaHeight,
          paddingBottom: composerBottomPadding,
        },
      ]}
    >
      {!canSendTeamMessages ? (
        <View style={styles.restrictedComposerNotice}>
          <Text style={[styles.restrictedComposerText, { color: colors.mutedForeground }]}>
            {isBlocked
              ? 'You blocked this contact. Unblock them to send messages.'
              : isChannel
                ? 'Only channel admins can post updates'
                : 'Only team admins can send messages'}
          </Text>
        </View>
      ) : (
        <>
          <View
            style={[
              styles.composerRow,
              {
                position: emojiModalVisible ? 'relative' : 'absolute',
                left: emojiModalVisible ? 0 : 16,
                right: emojiModalVisible ? 0 : 16,
                bottom: emojiModalVisible ? 0 : composerBottomPadding,
              },
            ]}
          >
            {/* Left Standalone Attachment / Cancel / Discard Button */}
            <Pressable
              testID="add-media-button"
              accessibilityLabel={editingMessage ? 'Cancel editing' : 'Attach media'}
              onPress={() => {
                Haptics.selectionAsync();
                if (editingMessage) {
                  onCancelEditing();
                  return;
                }
                if (pendingVoiceNote) {
                  onDiscardPendingVoice();
                  return;
                }
                if (!canSendTeamMessages || !canShareTeamMedia) return;
                onOpenMediaSheet();
              }}
              disabled={!canSendTeamMessages || !canShareTeamMedia}
              style={({ pressed }) => [
                styles.attachRoundBtn,
                {
                  backgroundColor: selectedMedia ? activeAccent : colors.card,
                  borderColor: colors.border,
                  opacity: !canSendTeamMessages || !canShareTeamMedia ? 0.35 : pressed ? 0.75 : 1,
                },
              ]}
              hitSlop={6}
            >
              <Ionicons
                name={pendingVoiceNote ? 'trash-outline' : editingMessage ? 'close-outline' : 'attach-outline'}
                size={20}
                color={pendingVoiceNote ? '#E5484D' : selectedMedia ? '#FFFFFF' : colors.foreground}
                style={!editingMessage && !pendingVoiceNote ? { transform: [{ rotate: '40deg' }] } : undefined}
              />
            </Pressable>

            {/* Middle Auto-Expanding Rounded Pill Input */}
            <ExpandingMessageInput
              ref={inputRef}
              testID="message-input"
              value={draft}
              compact={colors.compactUi}
              editable={canSendTeamMessages && !isRecordingVoice}
              onFocus={onInputFocus}
              onBlur={onInputBlur}
              onChangeText={onChangeDraft}
              onSubmit={onSend}
              placeholder={
                isRecordingVoice
                  ? 'Recording voice message…'
                  : !canSendTeamMessages
                    ? isChannel
                      ? 'Only channel admins can post updates'
                      : 'Only team admins can send messages'
                    : editingMessage
                      ? 'Edit message...'
                      : selectedMedia
                        ? 'Add a caption...'
                        : t('messages.writePlaceholder')
              }
              overlayContent={
                isRecordingVoice ? (
                  <LiveRecordingField recorder={voiceRecorderRef.current} samplesRef={voiceWaveformRef} />
                ) : pendingVoiceNote ? (
                  <VoicePreviewField
                    uri={pendingVoiceNote.uri}
                    waveform={pendingVoiceNote.waveform}
                    duration={pendingVoiceNote.duration}
                    accentColor={activeAccent}
                  />
                ) : undefined
              }
              rightAccessory={
                !isRecordingVoice && !pendingVoiceNote ? (
                  <Pressable
                    accessibilityLabel={emojiModalVisible ? 'Close emoji picker' : 'Open emoji picker'}
                    accessibilityRole="button"
                    onPress={() => {
                      if (!canSendTeamMessages) return;
                      Haptics.selectionAsync();
                      if (emojiModalVisible) {
                        onToggleEmojiDrawer();
                        inputRef.current?.focus();
                      } else {
                        Keyboard.dismiss();
                        onToggleEmojiDrawer();
                      }
                    }}
                    style={({ pressed }) => ({
                      width: 30,
                      height: 30,
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: !canSendTeamMessages ? 0.35 : pressed ? 0.6 : 1,
                    })}
                    disabled={!canSendTeamMessages}
                    hitSlop={6}
                  >
                    {emojiModalVisible ? (
                      <KeyboardGlyphIcon size={20} color={activeAccent} />
                    ) : (
                      <Ionicons name="happy-outline" size={20} color={colors.mutedForeground} />
                    )}
                  </Pressable>
                ) : undefined
              }
            />

            {/* Primary Action: Send or Record Voice */}
            {canSend ? (
              <Pressable
                testID="send-button"
                accessibilityLabel={
                  pendingVoiceNote
                    ? 'Send voice message'
                    : editingMessage
                      ? 'Save edited message'
                      : 'Send message'
                }
                onPress={pendingVoiceNote ? onSendPendingVoice : onSend}
                disabled={!canSendTeamMessages || (Boolean(selectedMedia) && !canShareTeamMedia)}
                style={({ pressed }) => [
                  styles.sendRoundBtn,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
                hitSlop={6}
              >
                <Ionicons
                  name={editingMessage ? 'checkmark' : 'send'}
                  size={20}
                  color={activeAccent}
                />
              </Pressable>
            ) : (
              <Pressable
                testID="voice-record-button"
                accessibilityRole="button"
                accessibilityLabel={
                  isRecordingVoice ? 'Stop and send voice message' : 'Record voice message'
                }
                onPress={onToggleVoiceRecord}
                disabled={!canSendTeamMessages || !canShareTeamMedia}
                style={({ pressed }) => [
                  styles.sendRoundBtn,
                  {
                    backgroundColor: isRecordingVoice ? '#E5484D' : colors.card,
                    borderColor: isRecordingVoice ? '#E5484D' : colors.border,
                    opacity: !canSendTeamMessages || !canShareTeamMedia ? 0.35 : pressed ? 0.75 : 1,
                  },
                ]}
                hitSlop={6}
              >
                <Ionicons
                  name={isRecordingVoice ? 'stop' : 'mic-outline'}
                  size={20}
                  color={isRecordingVoice ? '#FFFFFF' : colors.foreground}
                />
              </Pressable>
            )}
          </View>

          <EmojiKeyboardDrawer
            visible={emojiModalVisible}
            activeAccent={activeAccent}
            onInsertEmoji={onInsertEmoji}
            onSendSticker={onSendSticker}
            onSendGif={onSendGif}
            onBackspace={onEmojiBackspace}
          />
        </>
      )}
    </View>
  );
}
