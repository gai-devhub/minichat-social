import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackButton } from '@/components/common/BackButton';
import { isDoodlePreset } from '@/components/common/ChatDoodleBackground';
import { AttachMediaModal } from '@/components/chat/AttachMediaModal';
import { EmojiKeyboardDrawer, KeyboardGlyphIcon } from '@/components/common/EmojiKeyboardDrawer';
import { ExpandingMessageInput } from '@/components/common/ExpandingMessageInput';
import { MarkdownText } from '@/components/chat/MarkdownText';
import { StyledMessageBubble } from '@/components/chat/StyledMessageBubble';
import { useColors } from '@/hooks/useColors';
import { chatWithAi, fetchAiMessages } from '@/services/aiService';

let ExpoAudio: any;
try {
  ExpoAudio = require('expo-audio');
} catch {
  ExpoAudio = null;
}

type AISelectedFile = { uri: string; type: 'image' | 'video' | 'audio' | 'document' | 'contact'; name?: string };

export default function AIChatScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<Array<{ id: string; role: 'user' | 'assistant'; content: string; time?: string }>>([]);
  const [sending, setSending] = useState(false);
  const [file, setFile] = useState<AISelectedFile | null>(null);
  const [attachmentPickerVisible, setAttachmentPickerVisible] = useState(false);
  const [emojiModalVisible, setEmojiModalVisible] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const recorderRef = useRef<any>(null);
  const inputRef = useRef<any>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    let active = true;
    void fetchAiMessages()
      .then((history) => {
        if (!active || !history.length) return;
        setMessages(
          history.map((m, idx) => ({
            id: `ai-hist-${idx}`,
            role: m.role,
            content: m.content,
          })),
        );
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const handleVoiceRecord = async () => {
    if (isRecording) {
      try {
        const recorder = recorderRef.current;
        await recorder?.stop();
        const uri = recorder?.uri;
        recorderRef.current = null;
        setIsRecording(false);
        await ExpoAudio?.setAudioModeAsync?.({ allowsRecording: false, playsInSilentMode: true });
        if (uri) setFile({ uri, type: 'audio', name: 'Voice recording' });
      } catch (error) {
        recorderRef.current = null;
        setIsRecording(false);
        Alert.alert('Recording failed', 'The voice recording could not be saved. Please try again.');
        console.warn('Could not finish AI voice recording:', error);
      }
      return;
    }

    try {
      if (!ExpoAudio) throw new Error('Audio recording is unavailable');
      const permission = await ExpoAudio.requestRecordingPermissionsAsync();
      if (!permission?.granted) {
        Alert.alert('Microphone access needed', 'Allow microphone access to record a voice message.');
        return;
      }
      await ExpoAudio.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      const recorder = new ExpoAudio.AudioModule.AudioRecorder({
        ...ExpoAudio.RecordingPresets.HIGH_QUALITY,
        isMeteringEnabled: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      recorderRef.current = recorder;
      setIsRecording(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (error) {
      Alert.alert('Recording unavailable', 'Voice recording is not available on this device.');
      console.warn('Could not start AI voice recording:', error);
    }
  };

  const handleSend = async () => {
    const content = draft.trim() || (file ? `Attached: ${file.name || file.type}` : '');
    if (!content || sending) return;
    Haptics.selectionAsync();
    const nowTime = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const userMsg = { id: `ai-u-${Date.now()}`, role: 'user' as const, content, time: nowTime };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setDraft('');
    setFile(null);
    setSending(true);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    try {
      const res = await chatWithAi(nextHistory.map((m) => ({ role: m.role, content: m.content })));
      const replyTime = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      setMessages((prev) => [...prev, { id: `ai-a-${Date.now()}`, role: 'assistant', content: res.reply, time: replyTime }]);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    } catch (error) {
      Alert.alert('Gil could not reply', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSending(false);
    }
  };

  const canvasBackground = colors.canvas;
  const canSend = Boolean(draft.trim() || file);
  const composerBottomPadding = emojiModalVisible ? 0 : Math.max(insets.bottom, 10);
  const composerBaseHeight = 14 + 44 + composerBottomPadding + (file ? 48 : 0);
  const composerAreaHeight =
    composerBaseHeight + (emojiModalVisible ? 296 + Math.max(insets.bottom, 10) : 0);

  return (
    <View style={[styles.root, { backgroundColor: canvasBackground }]}>
      <KeyboardAvoidingView style={styles.keyboardAvoider} behavior="padding" keyboardVerticalOffset={0}>
        <View style={[styles.chatScene, { backgroundColor: colors.background, paddingTop: Math.max(insets.top, 48) + 4, overflow: 'hidden' }]}>
          {Boolean(colors.chatBackground) && !isDoodlePreset(colors.chatBackground) && (
            <>
              <Image
                source={{ uri: colors.chatBackground }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
              <View
                style={[StyleSheet.absoluteFill, { backgroundColor: colors.background, opacity: 0.7 }]}
                pointerEvents="none"
              />
            </>
          )}
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <BackButton />
            <View style={styles.headerIdentity}>
              <Image
                source={colors.scheme === 'dark' ? require('@/assets/ai/icon-white.png') : require('@/assets/ai/icon-black.png')}
                style={styles.headerLogo}
                contentFit="contain"
              />
              <View style={styles.headerCopy}>
                <Text style={[styles.headerTitle, { color: colors.foreground }]}>Gil</Text>
                <Text style={[styles.headerSubtitle, { color: colors.primary }]}>Assistant</Text>
              </View>
            </View>
            <View style={styles.headerSpacer} />
          </View>

          {messages.length === 0 ? (
            <View style={styles.conversation}>
              <Image
                source={colors.scheme === 'dark' ? require('@/assets/ai/icon-white.png') : require('@/assets/ai/icon-black.png')}
                style={styles.welcomeLogo}
                contentFit="contain"
              />
              <Text style={[styles.welcomeTitle, { color: colors.foreground }]}>Hi, I’m Gil</Text>
              <Text style={[styles.welcomeCopy, { color: colors.mutedForeground }]}>Ask me a question or share a file to get started.</Text>
            </View>
          ) : (
            <ScrollView
              ref={scrollRef}
              style={{ flex: 1 }}
              contentContainerStyle={{ padding: 16, gap: 12 }}
              showsVerticalScrollIndicator={false}
            >
              {messages.map((msg) => {
                const isMe = msg.role === 'user';
                return (
                  <View
                    key={msg.id}
                    style={{
                      width: '100%',
                      alignItems: isMe ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <StyledMessageBubble
                      bubbleStyle={colors.chatBubbleStyle}
                      mine={isMe}
                      text={isMe ? msg.content : ''}
                      customContent={!isMe ? <MarkdownText content={msg.content} /> : undefined}
                      time={msg.time || ''}
                      accentColor={colors.primary}
                      fontFamily={colors.chatFontFamily}
                      fontSize={colors.chatFontSize}
                      tickStyle={colors.chatTickStyle}
                      status="read"
                      maxWidth="88%"
                    />
                  </View>
                );
              })}
              {sending && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={{ fontSize: 13, color: colors.mutedForeground }}>Gil is thinking…</Text>
                </View>
              )}
            </ScrollView>
          )}
        </View>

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
          <View
            style={[
              styles.composerStack,
              {
                position: emojiModalVisible ? 'relative' : 'absolute',
                left: emojiModalVisible ? 0 : 16,
                right: emojiModalVisible ? 0 : 16,
                bottom: emojiModalVisible ? 0 : composerBottomPadding,
              },
            ]}
          >
            {file && (
              <View style={[styles.filePreview, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Ionicons name={file.type === 'audio' ? 'mic-outline' : file.type === 'image' ? 'image-outline' : 'document-outline'} size={17} color={colors.primary} />
                <Text style={[styles.fileName, { color: colors.foreground }]} numberOfLines={1}>{file.name || 'Attached file'}</Text>
                <Pressable onPress={() => setFile(null)} accessibilityLabel="Remove attachment" hitSlop={8}>
                  <Ionicons name="close-circle" size={19} color={colors.mutedForeground} />
                </Pressable>
              </View>
            )}

            <View style={styles.composerRow}>
              <Pressable
                accessibilityLabel="Attach a file"
                onPress={() => {
                  Haptics.selectionAsync();
                  Keyboard.dismiss();
                  setEmojiModalVisible(false);
                  setAttachmentPickerVisible(true);
                }}
                style={({ pressed }) => [styles.roundButton, { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}
              >
                <Ionicons name="attach-outline" size={20} color={colors.foreground} style={{ transform: [{ rotate: '40deg' }] }} />
              </Pressable>

              <ExpandingMessageInput
                ref={inputRef}
                value={draft}
                onChangeText={setDraft}
                onFocus={() => setEmojiModalVisible(false)}
                onSubmit={handleSend}
                placeholder={isRecording ? 'Recording voice message…' : file ? 'Add a message…' : 'Write a message…'}
                editable={!isRecording}
                accessibilityLabel="Message AI"
                rightAccessory={
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      if (emojiModalVisible) {
                        setEmojiModalVisible(false);
                        setTimeout(() => inputRef.current?.focus(), 60);
                      } else {
                        Keyboard.dismiss();
                        setEmojiModalVisible(true);
                      }
                    }}
                    hitSlop={6}
                    style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                  >
                    {emojiModalVisible ? (
                      <KeyboardGlyphIcon size={20} color={colors.primary} />
                    ) : (
                      <Ionicons name="happy-outline" size={20} color={colors.mutedForeground} />
                    )}
                  </Pressable>
                }
              />

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isRecording ? 'Stop voice recording' : canSend ? 'Send message' : 'Record voice message'}
                onPress={canSend ? handleSend : handleVoiceRecord}
                style={({ pressed }) => [
                  styles.roundButton,
                  {
                    backgroundColor: isRecording ? '#E5484D' : colors.card,
                    borderColor: isRecording ? '#E5484D' : colors.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Ionicons
                  name={isRecording ? 'stop' : canSend ? 'send' : 'mic-outline'}
                  size={20}
                  color={isRecording ? '#FFFFFF' : canSend ? colors.primary : colors.foreground}
                />
              </Pressable>
            </View>
          </View>

          <EmojiKeyboardDrawer
            visible={emojiModalVisible}
            activeAccent={colors.primary}
            onInsertEmoji={(emoji) => setDraft((prev) => `${prev}${emoji}`)}
            onBackspace={() => {
              setDraft((prev) => {
                const chars = Array.from(prev);
                chars.pop();
                return chars.join('');
              });
            }}
          />
        </View>
      </KeyboardAvoidingView>

      <AttachMediaModal
        visible={attachmentPickerVisible}
        onClose={() => setAttachmentPickerVisible(false)}
        onSelectMedia={(uri, type, name) => {
          setFile({ uri, type, name });
          setAttachmentPickerVisible(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  keyboardAvoider: { flex: 1 },
  chatScene: { flex: 1, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, overflow: 'hidden' },
  header: { minHeight: 68, paddingHorizontal: 16, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, gap: 12 },
  headerIdentity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerLogo: { width: 43, height: 43 },
  headerCopy: { flex: 1, gap: 2 },
  headerTitle: { fontFamily: 'Inter_700Bold', fontSize: 16 },
  headerSubtitle: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  headerSpacer: { width: 38 },
  conversation: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 28 },
  welcomeLogo: { width: 76, height: 76, marginBottom: 20 },
  welcomeTitle: { fontFamily: 'Inter_700Bold', fontSize: 20, textAlign: 'center' },
  welcomeCopy: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 8 },
  availability: { fontFamily: 'Inter_400Regular', fontSize: 12, textAlign: 'center', marginTop: 16 },
  composerArea: { paddingHorizontal: 16, paddingTop: 14, overflow: 'visible', zIndex: 20 },
  composerStack: { zIndex: 20 },
  filePreview: { minHeight: 40, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingHorizontal: 10, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  fileName: { flex: 1, fontFamily: 'Inter_500Medium', fontSize: 12 },
  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  roundButton: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  inputPill: { flex: 1, minHeight: 44, maxHeight: 112, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, paddingLeft: 15, paddingRight: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, maxHeight: 88, minHeight: 24, fontFamily: 'Inter_400Regular', fontSize: 14, paddingVertical: 8, textAlignVertical: 'center' },
});
