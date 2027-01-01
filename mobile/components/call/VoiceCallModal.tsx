import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { UserAvatar } from '@/components/common/UserAvatar';
import { VideoSwitchDeclinedBar, VideoSwitchModal } from './VideoSwitchModal';
import { CallAudioWaveform } from './CallAudioWaveform';
import { CallParticipantsSheet, GroupVoiceCallStage } from './GroupCallViews';
import type { CallParticipant } from '@/context/call-context';
import {
  Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { normalizeServerMediaUrl } from '@/context/chat-context';
import { playCallSound, stopCallSound } from '@/services/callSoundService';

export interface VideoSwitchRequestInfo {
  requesterName: string;
  requesterHandle?: string;
  requesterAvatarUrl?: string;
  conversationId?: string;
}

interface VoiceCallModalProps {
  visible: boolean;
  onClose: () => void;
  onMinimize?: () => void;
  callerName?: string;
  callerHandle?: string;
  callerAvatarUrl?: string;
  onSwitchToVideo?: () => void;
  durationSeconds?: number;
  callStatus?: 'ringing' | 'connecting' | 'connected';
  videoSwitchRequest?: VideoSwitchRequestInfo | null;
  isVideoSwitchPending?: boolean;
  videoSwitchDeclinedNotice?: string | null;
  onDismissDeclinedNotice?: () => void;
  onAcceptVideoSwitch?: () => void;
  onDeclineVideoSwitch?: () => void;
  isGroup?: boolean;
  participants?: CallParticipant[];
  pinnedParticipantId?: string | null;
  handRaised?: boolean;
  maxParticipants?: number;
  isMuted?: boolean;
  onToggleMute?: () => void;
  onToggleHandRaise?: () => void;
  onPinParticipant?: (id: string | null) => void;
  onMuteAll?: () => void;
}

export function VoiceCallModal({
  visible,
  onClose,
  onMinimize,
  callerName = 'Gilbert',
  callerHandle = '@gilbert',
  callerAvatarUrl = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=400&auto=format&fit=crop&q=80',
  onSwitchToVideo,
  durationSeconds: externalDuration,
  callStatus: externalStatus,
  videoSwitchRequest,
  isVideoSwitchPending,
  videoSwitchDeclinedNotice,
  onDismissDeclinedNotice,
  onAcceptVideoSwitch,
  onDeclineVideoSwitch,
  isGroup = false,
  participants = [],
  pinnedParticipantId = null,
  handRaised = false,
  maxParticipants = 300,
  isMuted: externalMuted,
  onToggleMute,
  onToggleHandRaise,
  onPinParticipant,
  onMuteAll,
}: VoiceCallModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const insets = useSafeAreaInsets();

  const [internalStatus, setInternalStatus] = useState<'ringing' | 'connecting' | 'connected'>('ringing');
  const [internalSeconds, setInternalSeconds] = useState(0);
  const [internalMuted, setInternalMuted] = useState(false);
  const [isSpeaker, setIsSpeaker] = useState(false);
  const [isBluetooth, setIsBluetooth] = useState(false);
  const [participantsSheetVisible, setParticipantsSheetVisible] = useState(false);

  const isMuted = externalMuted ?? internalMuted;
  const isGroupUi = isGroup && participants.length > 0;

  const callStatus = externalStatus ?? internalStatus;
  const callSeconds = externalDuration ?? internalSeconds;

  // Auto connect call after 2.5s if not externally provided
  useEffect(() => {
    if (!visible) {
      setInternalStatus('ringing');
      setInternalSeconds(0);
      return;
    }

    if (externalStatus) return;

    const connectTimer = setTimeout(() => {
      setInternalStatus('connected');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }, 2500);

    return () => clearTimeout(connectTimer);
  }, [visible, externalStatus]);

  // Live timer when connected and internal
  useEffect(() => {
    if (!visible || callStatus !== 'connected' || externalDuration !== undefined) return;

    const interval = setInterval(() => {
      setInternalSeconds((s) => s + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [visible, callStatus, externalDuration]);

  const [ringingDots, setRingingDots] = useState('.');

  useEffect(() => {
    if (!visible || callStatus === 'connected') {
      if (!externalStatus) stopCallSound('ringing');
      return;
    }

    if (!externalStatus) {
      void playCallSound('ringing');
    }

    const dotInterval = setInterval(() => {
      setRingingDots((prev) => (prev === '.' ? '..' : prev === '..' ? '...' : '.'));
    }, 450);

    return () => {
      clearInterval(dotInterval);
      if (!externalStatus) stopCallSound('ringing');
    };
  }, [visible, callStatus, externalStatus]);

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleEndCall = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    onClose();
  };

  if (!visible) return null;

  const resolvedBackdropUrl = normalizeServerMediaUrl(callerAvatarUrl) || callerAvatarUrl;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={handleEndCall}
    >
      <View style={[styles.container, { backgroundColor: colors.canvasBackground || (colors.scheme === 'light' ? '#E6E1D7' : '#0D161C') }]}>
        <View style={[styles.curvedMainScreen, compact && styles.curvedMainScreenCompact]}>
          {/* Ambient Avatar Background (Blurred profile photo) */}
          {resolvedBackdropUrl ? (
            <Image
              source={{ uri: resolvedBackdropUrl }}
              style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.18 }] }]}
              contentFit="cover"
              blurRadius={28}
              cachePolicy="memory-disk"
            />
          ) : null}
          {/* Soft dark scrim so blurred photo shows through while keeping text readable */}
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(11, 15, 20, 0.48)' }]}
          />

          {/* Top Header */}
          <View style={[styles.topHeader, compact && styles.topHeaderCompact, { paddingTop: Math.max(insets.top, compact ? 36 : 44) + (compact ? 6 : 12) }]}>
            <Pressable
              testID="voice-call-minimize-button"
              accessibilityLabel="Minimize voice call"
              onPress={() => {
                Haptics.selectionAsync();
                if (onMinimize) {
                  onMinimize();
                } else {
                  onClose();
                }
              }}
              style={[styles.minimizeBtn, compact && styles.minimizeBtnCompact]}
              hitSlop={10}
            >
              <Ionicons name="chevron-down" size={compact ? 20 : 24} color="#FFFFFF" />
            </Pressable>

            <View style={styles.topHeaderCenter}>
              <View style={[styles.encryptionRow, compact && styles.encryptionRowCompact]}>
                <Ionicons name="lock-closed" size={compact ? 10 : 11} color="#2DD4BF" />
                <Text style={[styles.encryptionText, compact && styles.encryptionTextCompact, { fontFamily: colors.systemFontFamily }]}>
                  {isGroupUi
                    ? (callStatus === 'connected' ? formatTimer(callSeconds) : callStatus === 'connecting' ? `Connecting${ringingDots}` : `Ringing${ringingDots}`)
                    : 'End-to-end encrypted'}
                </Text>
              </View>
              <Text style={[styles.callTypeHeading, compact && styles.callTypeHeadingCompact, { fontFamily: colors.systemFontFamily }]} numberOfLines={1}>
                {isGroupUi ? callerName : 'Voice Call'}
              </Text>
            </View>

            {isGroupUi ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {onToggleHandRaise && (
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      onToggleHandRaise();
                    }}
                    style={[
                      styles.minimizeBtn,
                      compact && styles.minimizeBtnCompact,
                      handRaised && { backgroundColor: 'rgba(251, 191, 36, 0.28)' },
                    ]}
                    hitSlop={8}
                  >
                    <Ionicons name="hand-left" size={compact ? 16 : 18} color={handRaised ? '#FBBF24' : '#FFFFFF'} />
                  </Pressable>
                )}
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setParticipantsSheetVisible(true);
                  }}
                  style={[
                    styles.minimizeBtn,
                    compact && styles.minimizeBtnCompact,
                    { width: 'auto', paddingHorizontal: 10, flexDirection: 'row', gap: 4 },
                  ]}
                  hitSlop={8}
                >
                  <Ionicons name="people" size={14} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>{participants.length}</Text>
                </Pressable>
              </View>
            ) : (
              <View style={{ width: compact ? 34 : 40 }} />
            )}
          </View>

          {/* Video Switch Prompt / Declined Notice (centered feathered overlay right under call header) */}
          {videoSwitchRequest && onAcceptVideoSwitch && onDeclineVideoSwitch ? (
            <VideoSwitchModal
              visible={Boolean(videoSwitchRequest)}
              requesterName={videoSwitchRequest.requesterName}
              requesterHandle={videoSwitchRequest.requesterHandle}
              requesterAvatarUrl={videoSwitchRequest.requesterAvatarUrl}
              onAccept={onAcceptVideoSwitch}
              onDecline={onDeclineVideoSwitch}
            />
          ) : null}

          {Boolean(videoSwitchDeclinedNotice) && (
            <VideoSwitchDeclinedBar
              visible={Boolean(videoSwitchDeclinedNotice)}
              message={videoSwitchDeclinedNotice ?? ''}
              onDismiss={onDismissDeclinedNotice}
            />
          )}

          {/* Main Caller Profile (1-on-1) OR Adaptive Group Voice Stage (3 -> 300) */}
          {isGroupUi ? (
            <GroupVoiceCallStage
              participants={participants}
              pinnedParticipantId={pinnedParticipantId}
              onPinParticipant={(id) => onPinParticipant?.(id)}
              onOpenParticipants={() => setParticipantsSheetVisible(true)}
              isConnected={visible && callStatus === 'connected'}
              isMuted={isMuted}
              compact={compact}
            />
          ) : (
            <View style={[styles.callerCenterWrap, compact && styles.callerCenterWrapCompact]}>
              <View style={[styles.avatarGlowWrap, compact && styles.avatarGlowWrapCompact]}>
                <UserAvatar
                  url={callerAvatarUrl}
                  name={callerName}
                  showStatusDot={false}
                  size={compact ? 88 : 110}
                  shape="squircle"
                />
              </View>

              <Text style={[styles.callerName, compact && styles.callerNameCompact, { fontFamily: colors.systemFontFamilyBold }]} numberOfLines={1}>
                {callerName}
              </Text>
              <Text style={[styles.callerHandle, compact && styles.callerHandleCompact, { color: colors.primary, fontFamily: colors.systemFontFamilyBold }]}>
                {callerHandle?.startsWith('@') ? callerHandle : `@${callerHandle}`}
              </Text>

              {/* Status / Live Timer */}
              <View style={[styles.statusPill, compact && styles.statusPillCompact]}>
                {callStatus === 'connected' ? (
                  <View style={[styles.liveTimerRow, compact && styles.liveTimerRowCompact]}>
                    <View style={[styles.liveDot, compact && styles.liveDotCompact]} />
                    <Text style={[styles.statusPillTimer, compact && styles.statusPillTimerCompact, { fontFamily: colors.systemFontFamilyBold }]}>{formatTimer(callSeconds)}</Text>
                  </View>
                ) : (
                  <Text style={[styles.statusPillText, compact && styles.statusPillTextCompact, { fontFamily: colors.systemFontFamily }]}>
                    {callStatus === 'connecting' ? `Connecting${ringingDots}` : `Ringing${ringingDots}`}
                  </Text>
                )}
              </View>

              {/* Live Microphone Voice Waveform Visualization */}
              <CallAudioWaveform
                isActive={visible && callStatus === 'connected'}
                isMuted={isMuted}
                color={colors.primary}
                compact={compact}
              />
            </View>
          )}
        </View>

        {isGroupUi && (
          <CallParticipantsSheet
            visible={participantsSheetVisible}
            onClose={() => setParticipantsSheetVisible(false)}
            participants={participants}
            pinnedParticipantId={pinnedParticipantId}
            onPinParticipant={(id) => onPinParticipant?.(id)}
            onMuteAll={onMuteAll}
            maxParticipants={maxParticipants}
          />
        )}

        {/* Bottom Control Actions */}
        <View style={[styles.bottomControls, compact && styles.bottomControlsCompact, { paddingBottom: Math.max(insets.bottom, compact ? 8 : 12) + (compact ? 4 : 8), paddingTop: compact ? 10 : 16, backgroundColor: colors.canvasBackground || (colors.scheme === 'light' ? '#E6E1D7' : '#0D161C'), borderBottomLeftRadius: compact ? 28 : 36, borderBottomRightRadius: compact ? 28 : 36, overflow: 'hidden' }]}>
          {/* Action Row 1 */}
          <View style={[styles.controlsRow, compact && styles.controlsRowCompact]}>
            {/* Mute Button */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                if (onToggleMute) {
                  onToggleMute();
                } else {
                  setInternalMuted((m) => !m);
                }
              }}
              style={[
                styles.controlBtn,
                compact && styles.controlBtnCompact,
                isMuted && styles.controlBtnActive,
              ]}
            >
              <Ionicons
                name={isMuted ? 'mic-off' : 'mic'}
                size={compact ? 19 : 22}
                color={isMuted ? colors.primary : colors.foreground}
              />
              <Text style={[styles.controlBtnLabel, compact && styles.controlBtnLabelCompact, { color: isMuted ? colors.primary : colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                {isMuted ? 'Muted' : 'Mute'}
              </Text>
            </Pressable>

            {/* Speaker Button */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setIsSpeaker((s) => !s);
              }}
              style={[
                styles.controlBtn,
                compact && styles.controlBtnCompact,
                isSpeaker && styles.controlBtnActive,
              ]}
            >
              <Ionicons
                name={isSpeaker ? 'volume-high' : 'volume-medium-outline'}
                size={compact ? 19 : 22}
                color={isSpeaker ? colors.primary : colors.foreground}
              />
              <Text style={[styles.controlBtnLabel, compact && styles.controlBtnLabelCompact, { color: isSpeaker ? colors.primary : colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                Speaker
              </Text>
            </Pressable>

            {/* End Call Button (Middle) */}
            <Pressable
              onPress={handleEndCall}
              style={({ pressed }) => [
                styles.endCallBtn,
                compact && styles.endCallBtnCompact,
                { backgroundColor: colors.destructive, opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] },
              ]}
            >
              <Ionicons name="call" size={compact ? 22 : 26} color="#FFFFFF" style={styles.endCallIcon} />
            </Pressable>

            {/* Switch to Video */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                if (onSwitchToVideo) {
                  onSwitchToVideo();
                } else {
                  onClose();
                }
              }}
              style={[
                styles.controlBtn,
                compact && styles.controlBtnCompact,
                isVideoSwitchPending && styles.controlBtnActive,
              ]}
            >
              <Ionicons
                name={isVideoSwitchPending ? 'videocam' : 'videocam-outline'}
                size={compact ? 19 : 22}
                color={isVideoSwitchPending ? colors.primary : colors.foreground}
              />
              <Text
                style={[
                  styles.controlBtnLabel,
                  compact && styles.controlBtnLabelCompact,
                  {
                    color: isVideoSwitchPending ? colors.primary : colors.mutedForeground,
                    fontFamily: colors.systemFontFamily,
                  },
                ]}
              >
                {isVideoSwitchPending ? 'Requested' : 'Video'}
              </Text>
            </Pressable>

            {/* Audio Route / Bluetooth */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setIsBluetooth((b) => !b);
              }}
              style={[
                styles.controlBtn,
                compact && styles.controlBtnCompact,
                isBluetooth && styles.controlBtnActive,
              ]}
            >
              <Ionicons
                name={isBluetooth ? 'bluetooth' : 'headset-outline'}
                size={compact ? 18 : 21}
                color={isBluetooth ? colors.primary : colors.foreground}
              />
              <Text style={[styles.controlBtnLabel, compact && styles.controlBtnLabelCompact, { color: isBluetooth ? colors.primary : colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                Audio
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0F15',
  },
  curvedMainScreen: {
    flex: 1,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: 'hidden',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    zIndex: 10,
  },
  minimizeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerVideoBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topHeaderCenter: {
    alignItems: 'center',
  },
  encryptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 3,
  },
  encryptionText: {
    color: '#2DD4BF',
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: 0.2,
  },
  callTypeHeading: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
  },
  callerCenterWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
  },
  avatarGlowWrap: {
    width: 110,
    height: 110,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  callerAvatar: {
    width: '100%',
    height: '100%',
  },
  callerName: {
    color: '#FFFFFF',
    fontSize: 26,
    fontFamily: 'Inter_700Bold',
    letterSpacing: -0.5,
    marginBottom: 4,
  },
  callerHandle: {
    color: '#FF6B55',
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    marginBottom: 16,
  },
  statusPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 24,
  },
  statusPillText: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 13.5,
    fontFamily: 'Inter_500Medium',
  },
  liveTimerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#2DD4BF',
  },
  statusPillTimer: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
    letterSpacing: 0.5,
  },
  bottomControls: {
    paddingHorizontal: 24,
    gap: 24,
    backgroundColor: '#0B0F15',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  controlBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    gap: 4,
  },
  controlBtnActive: {
    opacity: 1, // Just a placeholder, we change colors inline now
  },
  controlBtnLabel: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 10.5,
    fontFamily: 'Inter_600SemiBold',
  },
  controlBtnLabelActive: {
    color: '#2DD4BF', // Using a distinct color for active state
  },
  endCallBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 14,
    elevation: 8,
  },
  endCallIcon: {
    transform: [{ rotate: '135deg' }],
  },
  curvedMainScreenCompact: {
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  topHeaderCompact: {
    paddingHorizontal: 14,
  },
  minimizeBtnCompact: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  encryptionRowCompact: {
    gap: 3,
    marginBottom: 2,
  },
  encryptionTextCompact: {
    fontSize: 10,
  },
  callTypeHeadingCompact: {
    fontSize: 11.5,
  },
  callerCenterWrapCompact: {
    paddingHorizontal: 20,
  },
  avatarGlowWrapCompact: {
    width: 88,
    height: 88,
    marginBottom: 16,
  },
  callerNameCompact: {
    fontSize: 22,
    marginBottom: 2,
  },
  callerHandleCompact: {
    fontSize: 13.5,
    marginBottom: 12,
  },
  statusPillCompact: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 16,
    marginBottom: 16,
  },
  statusPillTextCompact: {
    fontSize: 12,
  },
  liveTimerRowCompact: {
    gap: 5,
  },
  liveDotCompact: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusPillTimerCompact: {
    fontSize: 12.5,
  },
  bottomControlsCompact: {
    paddingHorizontal: 14,
    gap: 16,
  },
  controlsRowCompact: {
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  controlBtnCompact: {
    padding: 5,
    gap: 2,
  },
  controlBtnLabelCompact: {
    fontSize: 9.5,
  },
  endCallBtnCompact: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
});
