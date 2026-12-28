import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { ReplyTarget } from '@/context/chat-context';
import type { PendingVoiceNote } from '@/components/chat/thread';

let ExpoAudio: any;
try {
  ExpoAudio = require('expo-audio');
} catch {
  ExpoAudio = null;
}

export interface UseVoiceRecorderOptions {
  conversationId?: string;
  canSendTeamMessages: boolean;
  canShareTeamMedia: boolean;
  replyingTo: ReplyTarget | null;
  onClearReply: () => void;
  onCloseEmojiDrawer: () => void;
  sendAudioMessage: (
    conversationId: string,
    uri: string,
    replyTo: ReplyTarget | undefined,
    waveform: number[],
    duration: number,
  ) => Promise<void>;
}

export function useVoiceRecorder({
  conversationId,
  canSendTeamMessages,
  canShareTeamMedia,
  replyingTo,
  onClearReply,
  onCloseEmojiDrawer,
  sendAudioMessage,
}: UseVoiceRecorderOptions) {
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [pendingVoiceNote, setPendingVoiceNote] = useState<PendingVoiceNote | null>(null);
  const voiceRecorderRef = useRef<any>(null);
  const voiceWaveformRef = useRef<number[]>([]);

  useEffect(() => () => {
    const recorder = voiceRecorderRef.current;
    if (recorder) void recorder.stop?.().catch(() => {});
  }, []);

  const handleVoiceRecord = useCallback(async () => {
    if (!conversationId || !canSendTeamMessages || !canShareTeamMedia) return;

    if (isRecordingVoice) {
      const recorder = voiceRecorderRef.current;
      try {
        const durationMillis =
          recorder?.getStatus?.()?.durationMillis ??
          (recorder?.currentTime ? recorder.currentTime * 1000 : 0);
        const audioDuration = Math.max(1, Math.round(durationMillis / 1000));
        await recorder?.stop();
        const uri = recorder?.uri;
        voiceRecorderRef.current = null;
        setIsRecordingVoice(false);
        await ExpoAudio?.setAudioModeAsync?.({ allowsRecording: false, playsInSilentMode: true });
        if (uri) {
          setPendingVoiceNote({
            uri,
            waveform: [...voiceWaveformRef.current],
            duration: audioDuration,
          });
        }
        voiceWaveformRef.current = [];
      } catch (error) {
        voiceRecorderRef.current = null;
        setIsRecordingVoice(false);
        Alert.alert('Recording failed', 'The voice message could not be saved. Please try again.');
        console.warn('Could not finish voice recording:', error);
      }
      return;
    }

    try {
      const permission = await ExpoAudio?.requestRecordingPermissionsAsync?.();
      if (!permission?.granted) {
        Alert.alert('Microphone access needed', 'Allow microphone access to record a voice message.');
        return;
      }
      await ExpoAudio.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      voiceWaveformRef.current = [];
      const recorder = new ExpoAudio.AudioModule.AudioRecorder({
        ...ExpoAudio.RecordingPresets.HIGH_QUALITY,
        isMeteringEnabled: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      voiceRecorderRef.current = recorder;
      setIsRecordingVoice(true);
      onCloseEmojiDrawer();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (error) {
      Alert.alert('Recording unavailable', 'Voice recording is not available on this device.');
      console.warn('Could not start voice recording:', error);
    }
  }, [
    canSendTeamMessages,
    canShareTeamMedia,
    conversationId,
    isRecordingVoice,
    onCloseEmojiDrawer,
  ]);

  const handleSendPendingVoice = useCallback(async () => {
    if (!conversationId || !pendingVoiceNote) return;
    const note = pendingVoiceNote;
    setPendingVoiceNote(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await sendAudioMessage(
        conversationId,
        note.uri,
        replyingTo || undefined,
        note.waveform,
        note.duration,
      );
      onClearReply();
    } catch (error) {
      console.warn('Could not send voice message:', error);
    }
  }, [conversationId, onClearReply, pendingVoiceNote, replyingTo, sendAudioMessage]);

  const discardPendingVoice = useCallback(() => {
    setPendingVoiceNote(null);
  }, []);

  return {
    isRecordingVoice,
    pendingVoiceNote,
    voiceRecorderRef,
    voiceWaveformRef,
    handleVoiceRecord,
    handleSendPendingVoice,
    discardPendingVoice,
  };
}
