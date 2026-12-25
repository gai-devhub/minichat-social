import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Text } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import { downloadMediaToCache, openMediaAttachment } from '@/services/downloadServices';
import { styles as threadStyles } from '@/components/chat/chat-thread-styles';

// Persist downloaded voice note URIs for the session so once downloaded,
// tapping Play works immediately without re-downloading.
const downloadedVoiceCache = new Map<string, string>();
const playedVoiceIds = new Set<string>();

function isLocalUri(uri: string): boolean {
  return /^(file|content|ph|blob):/i.test(uri) || uri.startsWith('/');
}

function normalizeAudioUri(uri: string | null): string | null {
  if (!uri) return null;
  if (uri.startsWith('/')) return `file://${uri}`;
  return uri;
}

function formatAudioTimePadded(seconds: number, round = false): string {
  const safeSeconds = Math.max(0, round ? Math.round(seconds) : Math.floor(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
}

function getWaveformBarLevels(samples: number[], barCount: number): number[] {
  if (!samples.length) {
    // Rhythmic natural-looking fallback pattern when samples weren't captured
    return Array.from({ length: barCount }, (_, i) => {
      const wave =
        0.22 +
        Math.abs(Math.sin(i * 0.62 + 0.4)) * 0.48 +
        Math.abs(Math.cos(i * 1.17)) * 0.24;
      return Math.min(1, Math.max(0.12, wave));
    });
  }
  const peak = Math.max(0, ...samples);
  if (peak === 0) {
    return Array.from({ length: barCount }, () => 0.14);
  }
  return Array.from({ length: barCount }, (_, index) => {
    const start = Math.floor((index / barCount) * samples.length);
    const end = Math.max(start + 1, Math.floor(((index + 1) / barCount) * samples.length));
    const localPeak = Math.max(...samples.slice(start, end));
    return Math.max(0.1, localPeak / peak);
  });
}

export function DocumentAttachment({
  uri,
  filename,
  autoDownload,
  accentColor,
  mine = false,
}: {
  uri: string;
  filename: string;
  autoDownload: boolean;
  accentColor: string;
  mine?: boolean;
}) {
  const colors = useColors();
  const [downloaded, setDownloaded] = useState(mine);
  useEffect(() => {
    if (mine) {
      setDownloaded(true);
      return;
    }
    let active = true;
    if (autoDownload) {
      void downloadMediaToCache(uri)
        .then(() => { if (active) setDownloaded(true); })
        .catch((error) => console.warn('Could not auto-download document:', error));
    }
    return () => { active = false; };
  }, [autoDownload, mine, uri]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${downloaded || mine ? 'Open' : 'Download'} ${filename}`}
      onPress={() => void openMediaAttachment(uri, filename).catch((error) => {
        console.warn('Could not open document attachment:', error);
        Alert.alert('Could not open file', 'Please check your connection and try again.');
      })}
      style={[threadStyles.docBubbleCard, { backgroundColor: colors.card, borderColor: colors.border }]}
    >
      <View style={[threadStyles.docIconWrap, { backgroundColor: accentColor + '20' }]}>
        <Ionicons name={downloaded || mine ? 'document-text' : 'cloud-download-outline'} size={22} color={accentColor} />
      </View>
      <View style={threadStyles.docMetaWrap}>
        <Text style={[threadStyles.docTitleText, { color: colors.foreground }]} numberOfLines={1}>{filename}</Text>
        <Text style={[threadStyles.docSubText, { color: colors.mutedForeground }]}>
          {mine ? 'Sent · Tap to open' : downloaded ? 'Downloaded · Tap to open' : 'Tap to download and open'}
        </Text>
      </View>
    </Pressable>
  );
}

export function VoiceMessageAttachment({
  uri,
  accentColor,
  audioWaveform,
  audioDuration,
  onColoredBubble = false,
  mine = false,
  timestampSlot,
}: {
  uri: string;
  autoDownload?: boolean;
  accentColor: string;
  audioWaveform?: number[];
  audioDuration?: number;
  onColoredBubble?: boolean;
  mine?: boolean;
  timestampSlot?: React.ReactNode;
}) {
  const colors = useColors();
  const [localUri, setLocalUri] = useState<string | null>(() => {
    if (isLocalUri(uri) || mine) return normalizeAudioUri(uri);
    return downloadedVoiceCache.get(uri) ?? null;
  });
  const [downloading, setDownloading] = useState(false);
  const [hasPlayed, setHasPlayed] = useState(() => mine || playedVoiceIds.has(uri));
  const [waveWidth, setWaveWidth] = useState(0);

  const player = useAudioPlayer(localUri ? { uri: localUri } : null, { updateInterval: 60 });
  const status = useAudioPlayerStatus(player);

  useEffect(() => {
    if (isLocalUri(uri) || mine) {
      setLocalUri(normalizeAudioUri(uri));
    } else {
      setLocalUri(downloadedVoiceCache.get(uri) ?? null);
    }
    setHasPlayed(mine || playedVoiceIds.has(uri));
  }, [mine, uri]);

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const cached = await downloadMediaToCache(uri);
      downloadedVoiceCache.set(uri, cached);
      setLocalUri(cached);
    } catch (error) {
      Alert.alert('Download failed', 'Could not download this voice message. Please try again.');
      console.warn('Could not download voice message:', error);
    } finally {
      setDownloading(false);
    }
  };

  const handlePrimaryPress = async () => {
    if (!localUri) {
      await handleDownload();
      return;
    }

    if (status.playing) {
      player.pause();
      return;
    }

    try {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const playbackFinished =
        status.didJustFinish ||
        (status.duration > 0 && status.currentTime >= status.duration - 0.12);
      if (playbackFinished) {
        await player.seekTo(0);
      }
      playedVoiceIds.add(uri);
      setHasPlayed(true);
      player.play();
    } catch (err) {
      console.warn('Could not play voice message:', err);
    }
  };

  const handleSeek = async (locationX: number) => {
    if (!localUri || !status.isLoaded || waveWidth <= 0 || !status.duration) return;
    const ratio = Math.max(0, Math.min(1, locationX / waveWidth));
    await player.seekTo(ratio * status.duration);
  };

  const totalDuration = Math.max(0, status.duration || audioDuration || 0);
  const currentTime = Math.max(0, status.currentTime || 0);
  const isAtEnd =
    status.didJustFinish ||
    (totalDuration > 0 && !status.playing && currentTime >= totalDuration - 0.12);
  const progress =
    totalDuration > 0 && localUri && !isAtEnd
      ? Math.min(1, currentTime / totalDuration)
      : 0;
  const bars = useMemo(
    () => getWaveformBarLevels(audioWaveform || [], 32).map((level) => Math.max(3, Math.round(3 + level * 12))),
    [audioWaveform],
  );

  const btnBg = onColoredBubble ? '#FFFFFF' : accentColor;
  const btnIconColor = onColoredBubble ? accentColor : '#FFFFFF';
  const playedBarColor = onColoredBubble ? '#FFFFFF' : accentColor;
  const unplayedBarColor = onColoredBubble
    ? 'rgba(255,255,255,0.48)'
    : colors.scheme === 'dark'
      ? 'rgba(255,255,255,0.28)'
      : 'rgba(15,23,42,0.22)';
  const metaTextColor = onColoredBubble ? 'rgba(255,255,255,0.92)' : colors.mutedForeground;
  const dotColor = onColoredBubble ? '#FFFFFF' : accentColor;

  const displayTime =
    downloading
      ? 'Downloading…'
      : status.playing || (currentTime > 0.15 && !isAtEnd)
        ? formatAudioTimePadded(currentTime)
        : formatAudioTimePadded(totalDuration, true);

  return (
    <View style={voiceStyles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          !localUri
            ? 'Download voice message'
            : status.playing
              ? 'Pause voice message'
              : 'Play voice message'
        }
        onPress={() => void handlePrimaryPress()}
        style={({ pressed }) => [
          voiceStyles.circleBtn,
          { backgroundColor: btnBg, opacity: pressed ? 0.8 : 1 },
        ]}
      >
        {downloading ? (
          <ActivityIndicator size="small" color={btnIconColor} />
        ) : !localUri ? (
          <Ionicons name="arrow-down" size={20} color={btnIconColor} />
        ) : (
          <Ionicons
            name={status.playing ? 'pause' : 'play'}
            size={19}
            color={btnIconColor}
            style={!status.playing ? { marginLeft: 2 } : undefined}
          />
        )}
      </Pressable>

      <View style={voiceStyles.contentCol}>
        <Pressable
          onLayout={(e) => setWaveWidth(e.nativeEvent.layout.width)}
          onPress={(e) => {
            if (!localUri) {
              void handleDownload();
            } else {
              void handleSeek(e.nativeEvent.locationX);
            }
          }}
          style={voiceStyles.waveformRow}
        >
          {bars.map((height, index) => {
            const isPlayed = localUri && progress > 0 && index / bars.length <= progress;
            return (
              <View
                key={index}
                style={[
                  voiceStyles.waveBar,
                  {
                    height,
                    backgroundColor: isPlayed ? playedBarColor : unplayedBarColor,
                  },
                ]}
              />
            );
          })}
        </Pressable>

        <View style={voiceStyles.metaRow}>
          <Text style={[voiceStyles.durationText, { color: metaTextColor }]}>
            {displayTime}
          </Text>
          {timestampSlot ? <View style={voiceStyles.timestampWrap}>{timestampSlot}</View> : null}
        </View>
      </View>
    </View>
  );
}

/**
 * Interactive composer preview bar shown after stopping a voice recording so the user
 * can listen to their voice note before choosing to send or discard it.
 */
export function VoicePreviewField({
  uri,
  waveform,
  duration,
  accentColor,
}: {
  uri: string;
  waveform: number[];
  duration: number;
  accentColor: string;
}) {
  const colors = useColors();
  const sourceUri = useMemo(() => normalizeAudioUri(uri), [uri]);
  const player = useAudioPlayer(sourceUri ? { uri: sourceUri } : null, { updateInterval: 60 });
  const status = useAudioPlayerStatus(player);
  const [waveWidth, setWaveWidth] = useState(0);

  useEffect(() => {
    if (sourceUri) {
      try {
        player.replace({ uri: sourceUri });
      } catch {
        // ignore if already loaded with same source
      }
    }
  }, [player, sourceUri]);

  const togglePlay = async () => {
    if (!sourceUri) return;
    if (status.playing) {
      player.pause();
      return;
    }
    try {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const done =
        status.didJustFinish ||
        (status.duration > 0 && status.currentTime >= status.duration - 0.12);
      if (done) {
        await player.seekTo(0);
      }
      if (!status.isLoaded) {
        player.replace({ uri: sourceUri });
      }
      player.play();
    } catch (err) {
      console.warn('Could not play voice preview:', err);
    }
  };

  const handleSeek = async (locationX: number) => {
    if (!status.isLoaded || waveWidth <= 0 || !status.duration) return;
    const ratio = Math.max(0, Math.min(1, locationX / waveWidth));
    await player.seekTo(ratio * status.duration);
  };

  const totalDuration = Math.max(0, status.duration || duration || 0);
  const currentTime = Math.max(0, status.currentTime || 0);
  const isAtEnd =
    status.didJustFinish ||
    (totalDuration > 0 && !status.playing && currentTime >= totalDuration - 0.12);
  const progress = totalDuration > 0 && !isAtEnd ? Math.min(1, currentTime / totalDuration) : 0;
  const bars = useMemo(
    () => getWaveformBarLevels(waveform, 28).map((level) => Math.max(3, Math.round(3 + level * 12))),
    [waveform],
  );

  return (
    <View style={voiceStyles.previewBar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={status.playing ? 'Pause voice preview' : 'Play voice preview'}
        onPress={() => void togglePlay()}
        style={({ pressed }) => [
          voiceStyles.previewPlayBtn,
          { backgroundColor: accentColor, opacity: pressed ? 0.8 : 1 },
        ]}
      >
        <Ionicons
          name={status.playing ? 'pause' : 'play'}
          size={15}
          color="#FFFFFF"
          style={!status.playing ? { marginLeft: 1.5 } : undefined}
        />
      </Pressable>

      <Pressable
        onLayout={(e) => setWaveWidth(e.nativeEvent.layout.width)}
        onPress={(e) => void handleSeek(e.nativeEvent.locationX)}
        style={voiceStyles.previewWaveRow}
      >
        {bars.map((height, idx) => (
          <View
            key={idx}
            style={[
              voiceStyles.waveBar,
              {
                height,
                backgroundColor:
                  progress > 0 && idx / bars.length <= progress
                    ? accentColor
                    : colors.scheme === 'dark'
                      ? 'rgba(255,255,255,0.28)'
                      : 'rgba(15,23,42,0.22)',
              },
            ]}
          />
        ))}
      </Pressable>

      <Text style={[voiceStyles.previewTime, { color: colors.mutedForeground }]}>
        {status.playing || currentTime > 0.1
          ? formatAudioTimePadded(currentTime)
          : formatAudioTimePadded(totalDuration, true)}
      </Text>
    </View>
  );
}

export function LiveRecordingField({
  recorder,
  samplesRef,
}: {
  recorder: any;
  samplesRef: React.MutableRefObject<number[]>;
}) {
  const colors = useColors();
  const [recordingStatus, setRecordingStatus] = useState(() => recorder?.getStatus?.() || {});
  const [liveWaveform, setLiveWaveform] = useState<number[]>([]);

  useEffect(() => {
    if (!recorder) return;
    const timer = setInterval(() => {
      try {
        const nextStatus = recorder.getStatus();
        setRecordingStatus(nextStatus);
        const db = typeof nextStatus.metering === 'number' ? nextStatus.metering : -160;
        const level = db <= -70 ? 0 : Math.pow(10, db / 20);
        const captured = [...samplesRef.current, level].slice(-1200);
        samplesRef.current = captured;
        setLiveWaveform(getWaveformBarLevels(captured, 28));
      } catch {
        // The recorder can be disposed while the composer is closing.
      }
    }, 120);
    return () => clearInterval(timer);
  }, [recorder, samplesRef]);

  const duration = Math.floor((recordingStatus.durationMillis || 0) / 1000);

  return (
    <View accessibilityLabel={`Recording audio, ${formatAudioTimePadded(duration)}`} style={threadStyles.liveRecordingField}>
      <View style={threadStyles.recordingDot} />
      <Text style={[threadStyles.recordingDuration, { color: colors.foreground }]}>
        {formatAudioTimePadded(duration)}
      </Text>
      <View style={threadStyles.liveRecordingWaveform}>
        {Array.from({ length: 28 }, (_, index) => {
          const level = liveWaveform[index] || 0;
          const height = 3 + level * 20;
          return <View key={index} style={[threadStyles.liveRecordingBar, { height, backgroundColor: colors.primary }]} />;
        })}
      </View>
      <Text style={[threadStyles.recordingLabel, { color: colors.mutedForeground }]}>REC</Text>
    </View>
  );
}

const voiceStyles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    minWidth: 210,
    maxWidth: 256,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  contentCol: {
    flex: 1,
    gap: 5,
    minWidth: 0,
  },
  waveformRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 16,
    gap: 2,
  },
  waveBar: {
    flex: 1,
    minWidth: 2,
    maxWidth: 3,
    borderRadius: 1.5,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  durationWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  durationText: {
    fontSize: 11.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  unplayedDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  timestampWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  previewBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginLeft: -8,
    paddingRight: 2,
  },
  previewPlayBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  previewWaveRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 16,
    gap: 2,
  },
  previewTime: {
    fontSize: 11.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
});
