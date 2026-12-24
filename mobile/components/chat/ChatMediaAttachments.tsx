import React, { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Text } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import { downloadMediaToCache, openMediaAttachment } from '@/services/downloadServices';
import { styles } from '@/components/chat/chat-thread-styles';

export function DocumentAttachment({
  uri,
  filename,
  autoDownload,
  accentColor,
}: {
  uri: string;
  filename: string;
  autoDownload: boolean;
  accentColor: string;
}) {
  const colors = useColors();
  const [downloaded, setDownloaded] = useState(false);
  useEffect(() => {
    let active = true;
    if (autoDownload) {
      void downloadMediaToCache(uri)
        .then(() => { if (active) setDownloaded(true); })
        .catch((error) => console.warn('Could not auto-download document:', error));
    }
    return () => { active = false; };
  }, [autoDownload, uri]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${downloaded ? 'Open' : 'Download'} ${filename}`}
      onPress={() => void openMediaAttachment(uri, filename).catch((error) => {
        console.warn('Could not open document attachment:', error);
        Alert.alert('Could not open file', 'Please check your connection and try again.');
      })}
      style={[styles.docBubbleCard, { backgroundColor: colors.card, borderColor: colors.border }]}
    >
      <View style={[styles.docIconWrap, { backgroundColor: accentColor + '20' }]}>
        <Ionicons name={downloaded ? 'document-text' : 'cloud-download-outline'} size={22} color={accentColor} />
      </View>
      <View style={styles.docMetaWrap}>
        <Text style={[styles.docTitleText, { color: colors.foreground }]} numberOfLines={1}>{filename}</Text>
        <Text style={[styles.docSubText, { color: colors.mutedForeground }]}>
          {downloaded ? 'Downloaded · Tap to open' : 'Tap to download and open'}
        </Text>
      </View>
    </Pressable>
  );
}

export function VoiceMessageAttachment({
  uri,
  autoDownload,
  accentColor,
  audioWaveform,
}: {
  uri: string;
  autoDownload: boolean;
  accentColor: string;
  audioWaveform?: number[];
}) {
  const colors = useColors();
  const [sourceUri, setSourceUri] = useState<string | null>(null);
  const [playRequested, setPlayRequested] = useState(false);
  const player = useAudioPlayer(sourceUri, { updateInterval: 50 });
  const status = useAudioPlayerStatus(player);

  useEffect(() => {
    let active = true;
    if (/^(file|content|ph|blob):/i.test(uri)) {
      setSourceUri(uri);
    } else if (autoDownload) {
      void downloadMediaToCache(uri)
        .then((localUri) => { if (active) setSourceUri(localUri); })
        .catch((error) => console.warn('Could not auto-download voice message:', error));
    }
    return () => { active = false; };
  }, [autoDownload, uri]);

  useEffect(() => {
    if (playRequested && status.isLoaded) {
      player.play();
      setPlayRequested(false);
    }
  }, [playRequested, status.isLoaded, player]);

  const togglePlayback = async () => {
    if (status.playing) {
      player.pause();
    } else if (status.isLoaded) {
      const playbackFinished = status.didJustFinish ||
        (status.duration > 0 && status.currentTime >= status.duration - 0.12);
      if (playbackFinished) {
        await player.seekTo(0);
      }
      player.play();
    } else {
      setPlayRequested(true);
      const loadAudio = /^(file|content|ph|blob):/i.test(uri)
        ? Promise.resolve(uri)
        : downloadMediaToCache(uri);
      void loadAudio
        .then(setSourceUri)
        .catch((error) => {
          setPlayRequested(false);
          Alert.alert('Could not load voice message', 'Please check your connection and try again.');
          console.warn('Could not download voice message:', error);
        });
    }
  };

  const duration = Math.max(0, status.duration || 0);
  const currentTime = Math.max(0, status.currentTime || 0);
  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const bars = getWaveformBarLevels(audioWaveform || [], 34).map((level) => 3 + level * 23);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={status.playing ? 'Pause voice message' : 'Play voice message'}
      onPress={togglePlayback}
      style={styles.voiceMessageCard}
    >
      <View style={[styles.voicePlayButton, { backgroundColor: accentColor + '20' }]}>
        <Ionicons name={status.playing ? 'pause' : 'play'} size={20} color={accentColor} />
      </View>
      <View style={styles.voiceMessageContent}>
        <View style={styles.voiceWaveform}>
          {bars.map((height, index) => (
            <View
              key={index}
              style={{
                flex: 1,
                minWidth: 2,
                maxWidth: 4,
                height,
                borderRadius: 2,
                backgroundColor: index / bars.length <= progress
                  ? accentColor
                  : colors.mutedForeground + '80',
              }}
            />
          ))}
        </View>
        <View style={styles.voiceDurationRow}>
          <Text style={[styles.docSubText, { color: colors.mutedForeground }]}>
            {status.isBuffering ? 'Loading audio…' : status.error ? 'Playback failed' : formatAudioTime(currentTime)}
          </Text>
          <Text style={[styles.docSubText, { color: colors.mutedForeground }]}>
            {duration > 0 ? formatAudioTime(duration) : '—:—'}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function formatAudioTime(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;
  return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`;
}

function getWaveformBarLevels(samples: number[], barCount: number): number[] {
  if (!samples.length) return Array.from({ length: barCount }, () => 0);
  const peak = Math.max(0, ...samples);
  if (peak === 0) return Array.from({ length: barCount }, () => 0);
  return Array.from({ length: barCount }, (_, index) => {
    const start = Math.floor((index / barCount) * samples.length);
    const end = Math.max(start + 1, Math.floor(((index + 1) / barCount) * samples.length));
    const localPeak = Math.max(...samples.slice(start, end));
    return Math.max(0, localPeak / peak);
  });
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
    <View accessibilityLabel={`Recording audio, ${formatAudioTime(duration)}`} style={styles.liveRecordingField}>
      <View style={styles.recordingDot} />
      <Text style={[styles.recordingDuration, { color: colors.foreground }]}>{formatAudioTime(duration)}</Text>
      <View style={styles.liveRecordingWaveform}>
        {Array.from({ length: 28 }, (_, index) => {
          const level = liveWaveform[index] || 0;
          const height = 3 + level * 25;
          return <View key={index} style={[styles.liveRecordingBar, { height, backgroundColor: colors.primary }]} />;
        })}
      </View>
      <Text style={[styles.recordingLabel, { color: colors.mutedForeground }]}>REC</Text>
    </View>
  );
}

