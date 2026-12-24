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
import { BackButton } from '@/components/BackButton';
import { isDoodlePreset } from '@/components/ChatDoodleBackground';
import { AttachMediaModal } from '@/components/chat/AttachMediaModal';
import { MarkdownText } from '@/components/chat/MarkdownText';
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
  const [messages, setMessages] = useState<Array<{ id: string; role: 'user' | 'assistant'; content: string }>>([]);
  const [sending, setSending] = useState(false);
  const [file, setFile] = useState<AISelectedFile | null>(null);
  const [attachmentPickerVisible, setAttachmentPickerVisible] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const recorderRef = useRef<any>(null);
  const scrollRef = useRef<ScrollView>(null);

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
    const userMsg = { id: `ai-u-${Date.now()}`, role: 'user' as const, content };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setDraft('');
    setFile(null);
    setSending(true);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    try {
      const res = await chatWithAi(nextHistory.map((m) => ({ role: m.role, content: m.content })));
      setMessages((prev) => [...prev, { id: `ai-a-${Date.now()}`, role: 'assistant', content: res.reply }]);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    } catch (error) {
      Alert.alert('Gil could not reply', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSending(false);
    }
  };

  const canvasBackground = colors.canvas;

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
                <Text style={[styles.headerSubtitle, { color: colors.primary }]}>Staff AI Researcher</Text>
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
                      flexDirection: 'row',
                      justifyContent: isMe ? 'flex-end' : 'flex-start',
                      alignItems: 'stretch',
                      gap: 10,
                    }}
                  >
                    {!isMe && <View style={{ width: 2, borderRadius: 2, backgroundColor: colors.foreground }} />}
                    <View style={{ flex: 1, maxWidth: '88%' }}>
                      {isMe ? (
                        <Text
                          {...({ preserveFont: true } as any)}
                          style={{
                            fontSize: 15,
                            lineHeight: 21,
                            color: colors.foreground,
                            textAlign: 'right',
                            fontFamily: colors.chatFontFamily,
                          }}
                        >
                          {msg.content}
                        </Text>
                      ) : (
                        <MarkdownText content={msg.content} />
                      )}
                    </View>
                    {isMe && <View style={{ width: 2, borderRadius: 2, backgroundColor: colors.primary }} />}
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

        <View style={[styles.composerArea, { backgroundColor: canvasBackground, paddingBottom: Math.max(insets.bottom, 14) }]}>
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
                  setAttachmentPickerVisible(true);
                }}
                style={({ pressed }) => [styles.roundButton, { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}
              >
                <Ionicons name="attach-outline" size={21} color={colors.foreground} />
              </Pressable>

              <View style={[styles.inputPill, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder={isRecording ? 'Recording voice message…' : file ? 'Add a message…' : 'Write a message…'}
                  placeholderTextColor={colors.mutedForeground}
                  editable={!isRecording}
                  multiline
                  maxLength={2000}
                  style={[styles.input, { color: colors.foreground }]}
                  accessibilityLabel="Message AI"
                />
                <Ionicons name="happy-outline" size={20} color={colors.mutedForeground} />
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isRecording ? 'Stop voice recording' : draft.trim() || file ? 'Send message' : 'Record voice message'}
                onPress={draft.trim() || file ? handleSend : handleVoiceRecord}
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
                  name={isRecording ? 'stop' : draft.trim() || file ? 'send' : 'mic-outline'}
                  size={20}
                  color={isRecording ? '#FFFFFF' : colors.foreground}
                />
              </Pressable>
            </View>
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
  composerArea: { paddingHorizontal: 16, paddingTop: 14 },
  filePreview: { minHeight: 40, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingHorizontal: 10, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  fileName: { flex: 1, fontFamily: 'Inter_500Medium', fontSize: 12 },
  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  roundButton: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  inputPill: { flex: 1, minHeight: 44, maxHeight: 112, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, paddingLeft: 15, paddingRight: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, maxHeight: 88, minHeight: 24, fontFamily: 'Inter_400Regular', fontSize: 14, paddingVertical: 8, textAlignVertical: 'center' },
});
