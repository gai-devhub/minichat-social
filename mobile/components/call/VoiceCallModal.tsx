import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { UserAvatar } from '@/components/UserAvatar';
import { VideoSwitchModal } from './VideoSwitchModal';
import {
  Animated, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';

import { Audio } from '@/components/common/AppAudio';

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
}

const BAR_COUNT = 15;
const BAR_WEIGHTS = [
  0.35, 0.5, 0.7, 0.85, 0.94, 0.98, 1.0, 1.0, 1.0, 0.98, 0.94, 0.85, 0.7, 0.5, 0.35,
];

function useVoiceMetering({
  isActive,
  isMuted,
}: {
  isActive: boolean;
  isMuted: boolean;
}) {
  const [audioLevels, setAudioLevels] = useState<number[]>(() => new Array(BAR_COUNT).fill(0));
  const recordingRef = useRef<Audio.Recording | null>(null);
  const webStreamRef = useRef<any>(null);
  const webAudioCtxRef = useRef<any>(null);
  const animFrameRef = useRef<number | null>(null);

  useEffect(() => {
    let isMounted = true;

    if (!isActive || isMuted) {
      cleanup();
      setAudioLevels(new Array(BAR_COUNT).fill(0));
      return;
    }

    async function startMetering() {
      try {
        if (Platform.OS === 'web') {
          if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            if (!isMounted) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }
            webStreamRef.current = stream;
            const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
            const audioCtx = new AudioCtx();
            webAudioCtxRef.current = audioCtx;
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 64;
            analyser.smoothingTimeConstant = 0.35;
            const source = audioCtx.createMediaStreamSource(stream);
            source.connect(analyser);

            const bufferLength = analyser.frequencyBinCount;
            const dataArray = new Uint8Array(bufferLength);

            const updateWebMeter = () => {
              if (!isMounted) return;
              analyser.getByteFrequencyData(dataArray);

              // Capture speech energy across vocal range (bins 1-12)
              let speechSum = 0;
              let speechCount = 0;
              for (let k = 1; k < Math.min(bufferLength, 14); k++) {
                speechSum += dataArray[k] || 0;
                speechCount++;
              }
              const avgSpeech = speechCount > 0 ? speechSum / speechCount : 0;
              const speechLevel = avgSpeech > 10 ? Math.min(1, (avgSpeech - 10) / 100) : 0;

              const now = Date.now();
              // Map symmetrically across full width from the center
              const levels = BAR_WEIGHTS.map((weight, idx) => {
                const distFromCenter = Math.abs(idx - 7);
                const subBandVal = (dataArray[Math.min(bufferLength - 1, 1 + distFromCenter)] || 0) / 255;
                const ripple = speechLevel > 0 ? Math.sin(now / 80 + idx * 0.7) * 0.14 : 0;
                const combined = speechLevel * 0.75 + subBandVal * 0.25 + ripple;
                return Math.max(0, Math.min(1, combined * weight));
              });

              setAudioLevels(levels);
              animFrameRef.current = requestAnimationFrame(updateWebMeter);
            };

            animFrameRef.current = requestAnimationFrame(updateWebMeter);
          }
        } else {
          // Native (iOS/Android) via expo-av
          const permission = await Audio.requestPermissionsAsync();
          if (!permission.granted || !isMounted) return;

          await Audio.setAudioModeAsync({
            allowsRecordingIOS: true,
            playsInSilentModeIOS: true,
          });

          const recording = new Audio.Recording();
          recordingRef.current = recording;

          await recording.prepareToRecordAsync({
            ...Audio.RecordingOptionsPresets.LOW_QUALITY,
            isMeteringEnabled: true,
          });

          recording.setProgressUpdateInterval(50);

          recording.setOnRecordingStatusUpdate((status) => {
            if (!isMounted) return;
            if (status.isRecording && typeof status.metering === 'number') {
              const db = status.metering;
              const minDb = -50;
              const maxDb = -6;
              const rawLevel = Math.max(0, Math.min(1, (db - minDb) / (maxDb - minDb)));
              const speechLevel = rawLevel > 0.06 ? rawLevel : 0;

              const now = Date.now();
              // Symmetrical wave centered in middle
              const bars = BAR_WEIGHTS.map((weight, idx) => {
                const ripple = speechLevel > 0 ? Math.sin(now / 75 + idx * 0.65) * 0.15 : 0;
                return Math.max(0, Math.min(1, (speechLevel + ripple) * weight));
              });
              setAudioLevels(bars);
            }
          });

          await recording.startAsync();
        }
      } catch (err) {
        console.warn('Microphone metering init note:', err);
      }
    }

    startMetering();

    return () => {
      isMounted = false;
      cleanup();
    };
  }, [isActive, isMuted]);

  const cleanup = () => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (webStreamRef.current) {
      try {
        webStreamRef.current.getTracks().forEach((track: any) => track.stop());
      } catch { }
      webStreamRef.current = null;
    }
    if (webAudioCtxRef.current) {
      try {
        webAudioCtxRef.current.close();
      } catch { }
      webAudioCtxRef.current = null;
    }
    if (recordingRef.current) {
      const rec = recordingRef.current;
      recordingRef.current = null;
      rec.stopAndUnloadAsync().catch(() => { });
    }
  };

  return audioLevels;
}

function LiveWaveformBar({
  level,
  isActive,
  isMuted,
  color,
  compact = false,
}: {
  level: number;
  isActive: boolean;
  isMuted: boolean;
  color: string;
  compact?: boolean;
}) {
  const scaleY = useRef(new Animated.Value(0.15)).current;

  useEffect(() => {
    if (!isActive || isMuted) {
      Animated.timing(scaleY, {
        toValue: 0.15,
        duration: 140,
        useNativeDriver: true,
      }).start();
      return;
    }

    const targetScale = Math.max(0.15, Math.min(1.0, 0.15 + level * 0.85));

    Animated.timing(scaleY, {
      toValue: targetScale,
      duration: 70,
      useNativeDriver: true,
    }).start();
  }, [level, isActive, isMuted]);

  const isSpeaking = isActive && !isMuted && level > 0.04;

  return (
    <Animated.View
      style={[
        styles.waveformBar,
        compact && styles.waveformBarCompact,
        {
          backgroundColor: isSpeaking ? color : 'rgba(255, 255, 255, 0.22)',
          transform: [{ scaleY }],
        },
      ]}
    />
  );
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
}: VoiceCallModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const insets = useSafeAreaInsets();

  const [internalStatus, setInternalStatus] = useState<'ringing' | 'connecting' | 'connected'>('ringing');
  const [internalSeconds, setInternalSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaker, setIsSpeaker] = useState(false);
  const [isBluetooth, setIsBluetooth] = useState(false);

  const callStatus = externalStatus ?? internalStatus;
  const callSeconds = externalDuration ?? internalSeconds;

  // Live microphone metering for waveform reactivity
  const voiceLevels = useVoiceMetering({
    isActive: visible && callStatus === 'connected',
    isMuted,
  });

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
  const ringPulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible || callStatus === 'connected') {
      ringPulse.setValue(0);
      return;
    }

    const dotInterval = setInterval(() => {
      setRingingDots((prev) => (prev === '.' ? '..' : prev === '..' ? '...' : '.'));
    }, 450);

    const pulseLoop = Animated.loop(
      Animated.timing(ringPulse, {
        toValue: 1,
        duration: 1600,
        useNativeDriver: true,
      })
    );
    pulseLoop.start();

    return () => {
      clearInterval(dotInterval);
      pulseLoop.stop();
      ringPulse.setValue(0);
    };
  }, [visible, callStatus, ringPulse]);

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

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={handleEndCall}
    >
      <View style={[styles.container, { backgroundColor: colors.canvasBackground || (colors.scheme === 'light' ? '#E6E1D7' : '#0D161C') }]}>
        <View style={[styles.curvedMainScreen, compact && styles.curvedMainScreenCompact]}>
          {/* Ambient Avatar Background (Water-like effect) */}
          <Image
            source={{ uri: callerAvatarUrl }}
            style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.2 }] }]}
            contentFit="cover"
            blurRadius={80}
          />
          {/* Dark overlay to keep text readable */}
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(11, 15, 20, 0.75)' }]}
          />

          {/* Top Video Switch Prompt Banner */}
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

          {/* Video Switch Declined Notice Banner for Requester */}
          {Boolean(videoSwitchDeclinedNotice) && (
            <View
              pointerEvents="box-none"
              style={[
                styles.declinedNoticeContainer,
                compact && styles.declinedNoticeContainerCompact,
                {
                  top: Math.max(insets.top, compact ? 36 : 44) + (compact ? 4 : 6),
                },
              ]}
            >
              <Pressable
                onPress={onDismissDeclinedNotice}
                style={({ pressed }) => [
                  styles.declinedNoticeBanner,
                  compact && styles.declinedNoticeBannerCompact,
                  pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] },
                ]}
              >
                <View style={[styles.declinedNoticeIconWrap, compact && styles.declinedNoticeIconWrapCompact]}>
                  <Ionicons name="videocam-off" size={compact ? 13 : 15} color="#EF4444" />
                </View>
                <Text
                  style={[
                    styles.declinedNoticeText,
                    compact && styles.declinedNoticeTextCompact,
                    { fontFamily: colors.systemFontFamilyBold },
                  ]}
                  numberOfLines={2}
                >
                  {videoSwitchDeclinedNotice}
                </Text>
                <Ionicons
                  name="close"
                  size={compact ? 14 : 16}
                  color="rgba(255, 255, 255, 0.6)"
                  style={{ marginLeft: 4 }}
                />
              </Pressable>
            </View>
          )}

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
                <Text style={[styles.encryptionText, compact && styles.encryptionTextCompact, { fontFamily: colors.systemFontFamily }]}>End-to-end encrypted</Text>
              </View>
              <Text style={[styles.callTypeHeading, compact && styles.callTypeHeadingCompact, { fontFamily: colors.systemFontFamily }]}>Voice Call</Text>
            </View>

            <View style={{ width: compact ? 34 : 40 }} />
          </View>

          {/* Main Caller Profile & Sound Pulse */}
          <View style={[styles.callerCenterWrap, compact && styles.callerCenterWrapCompact]}>
            <View style={[styles.avatarGlowWrap, compact && styles.avatarGlowWrapCompact]}>
              {callStatus !== 'connected' && (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.ringPulseHalo,
                    compact && styles.ringPulseHaloCompact,
                    {
                      borderColor: colors.primary,
                      opacity: ringPulse.interpolate({
                        inputRange: [0, 0.7, 1],
                        outputRange: [0.65, 0.2, 0],
                      }),
                      transform: [
                        {
                          scale: ringPulse.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1, 1.48],
                          }),
                        },
                      ],
                    },
                  ]}
                />
              )}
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
            <View style={[styles.waveformContainer, compact && styles.waveformContainerCompact]}>
              {voiceLevels.map((level, index) => (
                <LiveWaveformBar
                  key={index}
                  level={level}
                  isActive={callStatus === 'connected'}
                  isMuted={isMuted}
                  color={colors.primary}
                  compact={compact}
                />
              ))}
            </View>
          </View>
        </View>

        {/* Bottom Control Actions */}
        <View style={[styles.bottomControls, compact && styles.bottomControlsCompact, { paddingBottom: Math.max(insets.bottom, compact ? 8 : 12) + (compact ? 4 : 8), paddingTop: compact ? 10 : 16, backgroundColor: colors.canvasBackground || (colors.scheme === 'light' ? '#E6E1D7' : '#0D161C'), borderBottomLeftRadius: compact ? 28 : 36, borderBottomRightRadius: compact ? 28 : 36, overflow: 'hidden' }]}>
          {/* Action Row 1 */}
          <View style={[styles.controlsRow, compact && styles.controlsRowCompact]}>
            {/* Mute Button */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setIsMuted((m) => !m);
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
  ringPulseHalo: {
    position: 'absolute',
    width: 110,
    height: 110,
    borderRadius: 30,
    borderWidth: 2,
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
  waveformContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 40,
  },
  waveformBar: {
    width: 3.5,
    height: 38,
    borderRadius: 2,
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
  declinedNoticeContainer: {
    position: 'absolute',
    right: 12,
    left: 12,
    zIndex: 9999,
    alignItems: 'flex-end',
  },
  declinedNoticeBanner: {
    maxWidth: 320,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(24, 34, 44, 0.95)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.45)',
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 10,
    gap: 8,
  },
  declinedNoticeIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  declinedNoticeText: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 12.5,
    letterSpacing: -0.1,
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
  ringPulseHaloCompact: {
    width: 88,
    height: 88,
    borderRadius: 24,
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
  waveformContainerCompact: {
    gap: 3,
    height: 30,
  },
  waveformBarCompact: {
    width: 3,
    height: 28,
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
  declinedNoticeContainerCompact: {
    right: 10,
    left: 10,
  },
  declinedNoticeBannerCompact: {
    maxWidth: 290,
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 10,
    gap: 6,
  },
  declinedNoticeIconWrapCompact: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  declinedNoticeTextCompact: {
    fontSize: 11.5,
  },
});
