import { Text } from '@/context/theme-context';
import { Feather, Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import {
  Dimensions, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { normalizeServerMediaUrl } from '@/context/chat-context';
import { playCallSound, stopCallSound } from '@/services/callSoundService';
import { CallParticipantsSheet, GroupVideoCallStage } from './GroupCallViews';
import type { CallParticipant } from '@/context/call-context';

interface VideoCallModalProps {
  visible: boolean;
  onClose: () => void;
  onMinimize?: () => void;
  callerName?: string;
  callerHandle?: string;
  callerAvatarUrl?: string;
  onSwitchToVoice?: () => void;
  durationSeconds?: number;
  callStatus?: 'ringing' | 'connecting' | 'connected';
  isGroup?: boolean;
  participants?: CallParticipant[];
  pinnedParticipantId?: string | null;
  viewMode?: 'grid' | 'speaker';
  handRaised?: boolean;
  maxParticipants?: number;
  isMuted?: boolean;
  isVideoOff?: boolean;
  onToggleMute?: () => void;
  onToggleVideo?: () => void;
  onToggleHandRaise?: () => void;
  onPinParticipant?: (id: string | null) => void;
  onSetViewMode?: (mode: 'grid' | 'speaker') => void;
  onMuteAll?: () => void;
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

export function VideoCallModal({
  visible,
  onClose,
  onMinimize,
  callerName = 'Gilbert',
  callerHandle = '@gilbert',
  callerAvatarUrl,
  onSwitchToVoice,
  durationSeconds: externalDuration,
  callStatus: externalStatus,
  isGroup = false,
  participants = [],
  pinnedParticipantId = null,
  viewMode = 'grid',
  handRaised = false,
  maxParticipants = 300,
  isMuted: externalMuted,
  isVideoOff: externalVideoOff,
  onToggleMute,
  onToggleVideo,
  onToggleHandRaise,
  onPinParticipant,
  onSetViewMode,
  onMuteAll,
}: VideoCallModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const insets = useSafeAreaInsets();
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  const [internalStatus, setInternalStatus] = useState<'connecting' | 'connected'>('connecting');
  const [internalSeconds, setInternalSeconds] = useState(0);
  const [internalMuted, setInternalMuted] = useState(false);
  const [internalVideoOff, setInternalVideoOff] = useState(false);
  const [isFrontCamera, setIsFrontCamera] = useState(true);
  const [isSpeaker, setIsSpeaker] = useState(true);
  const [isBluetooth, setIsBluetooth] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [participantsSheetVisible, setParticipantsSheetVisible] = useState(false);

  const isMuted = externalMuted ?? internalMuted;
  const isVideoOff = externalVideoOff ?? internalVideoOff;
  const isGroupUi = isGroup && participants.length > 0;

  const callStatus = externalStatus ?? internalStatus;
  const callSeconds = externalDuration ?? internalSeconds;

  useEffect(() => {
    if (!visible) {
      setInternalStatus('connecting');
      setInternalSeconds(0);
      return;
    }

    if (externalStatus) return;

    const timer = setTimeout(() => {
      setInternalStatus('connected');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }, 2000);

    return () => clearTimeout(timer);
  }, [visible, externalStatus]);

  useEffect(() => {
    if (visible && cameraPermission && !cameraPermission.granted) {
      void requestCameraPermission();
    }
  }, [visible, cameraPermission?.granted]);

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

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={handleEndCall}
    >
      <View style={[styles.container, { backgroundColor: colors.canvasBackground || (colors.scheme === 'light' ? '#E6E1D7' : '#0D161C') }]}>
        <View style={[styles.curvedMainScreen, compact && styles.curvedMainScreenCompact]}>
          {/* Ambient Blurred Backdrop + Cinematic Vignette (consistent across 1-on-1 & group video) */}
          {isGroupUi ? (
            <>
              {(normalizeServerMediaUrl(callerAvatarUrl) || callerAvatarUrl) ? (
                <Image
                  source={{ uri: normalizeServerMediaUrl(callerAvatarUrl) || callerAvatarUrl }}
                  style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.18 }] }]}
                  contentFit="cover"
                  blurRadius={28}
                  cachePolicy="memory-disk"
                />
              ) : null}
              <LinearGradient
                colors={[
                  'rgba(11, 15, 20, 0.52)',
                  'rgba(11, 15, 20, 0.62)',
                  'rgba(11, 15, 20, 0.86)',
                ]}
                style={StyleSheet.absoluteFill}
              />
            </>
          ) : (
            <>
              <View style={styles.remotePlaceholder}>
                <Ionicons name="person-circle-outline" size={compact ? 82 : 104} color="rgba(255,255,255,0.72)" />
                <Text style={[styles.remotePlaceholderName, compact && styles.remotePlaceholderNameCompact]}>{callerName}</Text>
                <Text style={[styles.remotePlaceholderStatus, compact && styles.remotePlaceholderStatusCompact]}>
                  {callStatus === 'connected' ? 'Remote video unavailable' : 'Waiting for video'}
                </Text>
              </View>

              <LinearGradient
                colors={[
                  'rgba(11, 19, 27, 0.75)',
                  'rgba(11, 19, 27, 0.15)',
                  'rgba(11, 19, 27, 0.3)',
                  'rgba(11, 19, 27, 0.9)',
                ]}
                style={StyleSheet.absoluteFill}
              />
            </>
          )}

          {/* Top Floating Header */}
          <View style={[styles.topHeader, compact && styles.topHeaderCompact, { paddingTop: Math.max(insets.top, compact ? 36 : 44) + (compact ? 6 : 12) }]}>
            <Pressable
              testID="video-call-minimize-button"
              accessibilityLabel="Minimize video call"
              onPress={() => {
                Haptics.selectionAsync();
                if (onMinimize) {
                  onMinimize();
                } else {
                  onClose();
                }
              }}
              style={[styles.headerGlassBtn, compact && styles.headerGlassBtnCompact]}
              hitSlop={10}
            >
              <Ionicons name="chevron-down" size={compact ? 20 : 24} color="#FFFFFF" />
            </Pressable>

            <View style={styles.topInfoWrap}>
              <Text style={[styles.callerName, compact && styles.callerNameCompact, { fontFamily: colors.systemFontFamilyBold }]} numberOfLines={1}>
                {callerName}
              </Text>
              <View style={[styles.statusRow, compact && styles.statusRowCompact]}>
                {callStatus === 'connected' ? (
                  <View style={[styles.liveTimerRow, compact && styles.liveTimerRowCompact]}>
                    <View style={[styles.liveDot, compact && styles.liveDotCompact, { backgroundColor: colors.primary }]} />
                    <Text style={[styles.liveTimerText, compact && styles.liveTimerTextCompact, { fontFamily: colors.systemFontFamilyBold }]}>{formatTimer(callSeconds)}</Text>
                  </View>
                ) : (
                  <Text style={[styles.statusConnectingText, compact && styles.statusConnectingTextCompact, { color: colors.primary, fontFamily: colors.systemFontFamily }]}>
                    {callStatus === 'ringing' ? `Ringing${ringingDots}` : `Connecting${ringingDots}`}
                  </Text>
                )}
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {isGroupUi && onSetViewMode && (
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    onSetViewMode(viewMode === 'grid' ? 'speaker' : 'grid');
                  }}
                  style={[styles.headerGlassBtn, compact && styles.headerGlassBtnCompact]}
                  hitSlop={8}
                >
                  <Ionicons
                    name={viewMode === 'grid' ? 'person-outline' : 'grid-outline'}
                    size={compact ? 17 : 19}
                    color="#FFFFFF"
                  />
                </Pressable>
              )}
              {isGroupUi && onToggleHandRaise && (
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    onToggleHandRaise();
                  }}
                  style={[
                    styles.headerGlassBtn,
                    compact && styles.headerGlassBtnCompact,
                    handRaised && { backgroundColor: 'rgba(251, 191, 36, 0.28)' },
                  ]}
                  hitSlop={8}
                >
                  <Ionicons name="hand-left" size={compact ? 16 : 18} color={handRaised ? '#FBBF24' : '#FFFFFF'} />
                </Pressable>
              )}
              {isGroupUi && (
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setParticipantsSheetVisible(true);
                  }}
                  style={[
                    styles.headerGlassBtn,
                    compact && styles.headerGlassBtnCompact,
                    { width: 'auto', paddingHorizontal: 10, flexDirection: 'row', gap: 4 },
                  ]}
                  hitSlop={8}
                >
                  <Ionicons name="people" size={14} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>{participants.length}</Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setIsFrontCamera((f) => !f);
                }}
                style={[styles.headerGlassBtn, compact && styles.headerGlassBtnCompact]}
                hitSlop={10}
              >
                <Ionicons name="camera-reverse" size={compact ? 18 : 22} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>

          {/* Adaptive Group Video Stage (3, 4, 5-6, 7-300 Paginated Grid / Spotlight) */}
          {isGroupUi ? (
            <GroupVideoCallStage
              participants={participants}
              pinnedParticipantId={pinnedParticipantId}
              viewMode={viewMode}
              onPinParticipant={(id) => onPinParticipant?.(id)}
              isFrontCamera={isFrontCamera}
              cameraGranted={Boolean(cameraPermission?.granted)}
              visible={visible}
              compact={compact}
            />
          ) : (
            /* Picture-in-Picture Local Self Preview Window (1-on-1) */
            <View style={[styles.pipContainer, compact && styles.pipContainerCompact, { bottom: compact ? 14 : 20 }]}>
              {isVideoOff ? (
                <View style={styles.pipCameraOffWrap}>
                  <Text style={[styles.pipCameraOffText, compact && styles.pipCameraOffTextCompact, { fontFamily: colors.systemFontFamily }]}>Camera off</Text>
                </View>
              ) : cameraPermission?.granted ? (
                <CameraView
                  style={styles.pipImage}
                  facing={isFrontCamera ? 'front' : 'back'}
                  mirror={isFrontCamera}
                  active={visible && !isVideoOff}
                  onMountError={(event) => setCameraError(event.message)}
                />
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Enable camera"
                  onPress={() => void requestCameraPermission()}
                  style={styles.pipCameraOffWrap}
                >
                  <Ionicons name="camera-outline" size={compact ? 22 : 28} color="#FFFFFF" />
                  <Text style={[styles.pipCameraOffText, compact && styles.pipCameraOffTextCompact, { fontFamily: colors.systemFontFamily }]}>
                    {cameraPermission?.canAskAgain ? 'Enable camera' : 'Camera permission required'}
                  </Text>
                </Pressable>
              )}

              {cameraError && !isVideoOff && (
                <View style={styles.cameraErrorOverlay}>
                  <Text style={styles.cameraErrorText}>Camera unavailable</Text>
                </View>
              )}

              <View style={[styles.pipBadge, compact && styles.pipBadgeCompact]}>
                <Text style={[styles.pipBadgeText, compact && styles.pipBadgeTextCompact, { fontFamily: colors.systemFontFamilyBold }]}>You</Text>
              </View>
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

        {/* Bottom Floating Control Bar */}
        <View style={[styles.bottomControlsWrap, compact && styles.bottomControlsWrapCompact, { paddingBottom: Math.max(insets.bottom, compact ? 8 : 12) + (compact ? 4 : 8), paddingTop: compact ? 10 : 16, backgroundColor: colors.canvasBackground || (colors.scheme === 'light' ? '#E6E1D7' : '#0D161C'), borderBottomLeftRadius: compact ? 28 : 36, borderBottomRightRadius: compact ? 28 : 36, overflow: 'hidden' }]}>
          <View style={[styles.controlBar, compact && styles.controlBarCompact]}>
            {/* Toggle Mic */}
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
                styles.actionBtn,
                compact && styles.actionBtnCompact,
                isMuted && styles.actionBtnActive,
              ]}
            >
              <Ionicons
                name={isMuted ? 'mic-off' : 'mic'}
                size={compact ? 19 : 22}
                color={isMuted ? colors.primary : colors.foreground}
              />
              <Text style={[styles.actionBtnLabel, compact && styles.actionBtnLabelCompact, { color: isMuted ? colors.primary : colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                {isMuted ? 'Muted' : 'Mute'}
              </Text>
            </Pressable>

            {/* Speakerphone */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setIsSpeaker((s) => !s);
              }}
              style={[
                styles.actionBtn,
                compact && styles.actionBtnCompact,
                !isSpeaker && styles.actionBtnActive,
              ]}
            >
              <Ionicons
                name={isSpeaker ? 'volume-high' : 'volume-mute'}
                size={compact ? 19 : 22}
                color={!isSpeaker ? colors.primary : colors.foreground}
              />
              <Text style={[styles.actionBtnLabel, compact && styles.actionBtnLabelCompact, { color: !isSpeaker ? colors.primary : colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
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

            {/* Toggle Camera */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                if (onToggleVideo) {
                  onToggleVideo();
                } else {
                  setInternalVideoOff((v) => !v);
                }
              }}
              style={[
                styles.actionBtn,
                compact && styles.actionBtnCompact,
                isVideoOff && styles.actionBtnActive,
              ]}
            >
              <Feather
                name={isVideoOff ? 'camera-off' : 'camera'}
                size={compact ? 19 : 22}
                color={isVideoOff ? colors.primary : colors.foreground}
              />
              <Text style={[styles.actionBtnLabel, compact && styles.actionBtnLabelCompact, { color: isVideoOff ? colors.primary : colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
                Camera
              </Text>
            </Pressable>

            {/* Audio Route / Bluetooth */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setIsBluetooth((b) => !b);
              }}
              style={[
                styles.actionBtn,
                compact && styles.actionBtnCompact,
                isBluetooth && styles.actionBtnActive,
              ]}
            >
              <Ionicons
                name={isBluetooth ? 'bluetooth' : 'headset-outline'}
                size={compact ? 18 : 21}
                color={isBluetooth ? colors.primary : colors.foreground}
              />
              <Text style={[styles.actionBtnLabel, compact && styles.actionBtnLabelCompact, { color: isBluetooth ? colors.primary : colors.mutedForeground, fontFamily: colors.systemFontFamily }]}>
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
    justifyContent: 'space-between',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    zIndex: 20,
  },
  headerGlassBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topInfoWrap: {
    alignItems: 'center',
  },
  callerName: {
    color: '#FFFFFF',
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    letterSpacing: -0.3,
  },
  statusRow: {
    marginTop: 3,
  },
  statusConnectingText: {
    color: '#FF6B55',
    fontSize: 12.5,
    fontFamily: 'Inter_600SemiBold',
  },
  liveTimerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    gap: 6,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#2DD4BF',
  },
  liveTimerText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontFamily: 'Inter_700Bold',
  },
  pipContainer: {
    position: 'absolute',
    right: 20,
    width: 110,
    height: 155,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    backgroundColor: '#0F172A',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 8,
    zIndex: 15,
  },
  pipImage: {
    width: '100%',
    height: '100%',
  },
  remotePlaceholder: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#17232C',
  },
  remotePlaceholderName: {
    color: '#FFFFFF',
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    marginTop: 8,
  },
  remotePlaceholderStatus: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    marginTop: 6,
  },
  cameraErrorOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,23,42,0.78)',
  },
  cameraErrorText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
  },
  pipCameraOffWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#1E293B',
  },
  pipCameraOffText: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 10,
    fontFamily: 'Inter_500Medium',
  },
  pipBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  pipBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontFamily: 'Inter_600SemiBold',
  },
  curvedMainScreen: {
    flex: 1,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: 'hidden',
  },
  bottomControlsWrap: {
    paddingHorizontal: 20,
    backgroundColor: '#0B0F15',
  },
  controlBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  actionBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    gap: 4,
  },
  actionBtnActive: {
    opacity: 1, // Active states managed by color
  },
  actionBtnLabel: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 10.5,
    fontFamily: 'Inter_600SemiBold',
  },
  actionBtnLabelActive: {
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
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  endCallIcon: {
    transform: [{ rotate: '135deg' }],
  },
  curvedMainScreenCompact: {
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  remotePlaceholderNameCompact: {
    fontSize: 18,
    marginTop: 6,
  },
  remotePlaceholderStatusCompact: {
    fontSize: 12,
    marginTop: 4,
  },
  topHeaderCompact: {
    paddingHorizontal: 14,
  },
  headerGlassBtnCompact: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  callerNameCompact: {
    fontSize: 17,
  },
  statusRowCompact: {
    marginTop: 2,
  },
  statusConnectingTextCompact: {
    fontSize: 11.5,
  },
  liveTimerRowCompact: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    gap: 5,
  },
  liveDotCompact: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  liveTimerTextCompact: {
    fontSize: 11.5,
  },
  pipContainerCompact: {
    right: 14,
    width: 92,
    height: 130,
    borderRadius: 16,
  },
  pipCameraOffTextCompact: {
    fontSize: 9,
  },
  pipBadgeCompact: {
    bottom: 6,
    left: 6,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 5,
  },
  pipBadgeTextCompact: {
    fontSize: 8.5,
  },
  bottomControlsWrapCompact: {
    paddingHorizontal: 12,
  },
  controlBarCompact: {
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  actionBtnCompact: {
    padding: 5,
    gap: 2,
  },
  actionBtnLabelCompact: {
    fontSize: 9.5,
  },
  endCallBtnCompact: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
});
