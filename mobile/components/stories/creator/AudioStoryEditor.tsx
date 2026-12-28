import { Text, TextInput } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, View } from 'react-native';
import { createStoryStyles as styles } from './createStoryStyles';
import { formatSeconds, MusicCatalogTrack, SelectedMusicLink } from './storyCreatorConstants';

export interface AudioStoryEditorProps {
  selectedBgColor: string;
  selectedFont: string;
  selectedAudioUri: string | null;
  selectedAudioTitle: string;
  selectedMusicLink: SelectedMusicLink | null;
  songSearchQuery: string;
  songSearchResults: MusicCatalogTrack[];
  latestSongs: MusicCatalogTrack[];
  isLoadingLatestSongs: boolean;
  latestSongsError: string;
  isSearchingSongs: boolean;
  songSearchError: string;
  audioTotalDuration: number;
  audioClipDuration: 30 | 60;
  audioStartSeconds: number;
  clipEndSeconds: number;
  audioCaption: string;
  isPreviewAudioPlaying: boolean;
  isRecording: boolean;
  recordingSeconds: number;
  onChangeSongSearchQuery: (q: string) => void;
  onSearchSongsOnline: () => void;
  onPickAudio: () => void;
  onToggleRecord: () => void;
  onSelectMusicLink: (track: MusicCatalogTrack, provider: SelectedMusicLink['provider']) => void;
  onClearMusicLink: () => void;
  onClearAudio: () => void;
  onChangeAudioCaption: (caption: string) => void;
  onTogglePlayPreview: () => void;
  onChangeClipDuration: (duration: 30 | 60) => void;
  onStepAudioStart: (deltaSeconds: number) => void;
}

export function AudioStoryEditor({
  selectedBgColor,
  selectedFont,
  selectedAudioUri,
  selectedAudioTitle,
  selectedMusicLink,
  songSearchQuery,
  songSearchResults,
  latestSongs,
  isLoadingLatestSongs,
  latestSongsError,
  isSearchingSongs,
  songSearchError,
  audioTotalDuration,
  audioClipDuration,
  audioStartSeconds,
  clipEndSeconds,
  audioCaption,
  isPreviewAudioPlaying,
  isRecording,
  recordingSeconds,
  onChangeSongSearchQuery,
  onSearchSongsOnline,
  onPickAudio,
  onToggleRecord,
  onSelectMusicLink,
  onClearMusicLink,
  onClearAudio,
  onChangeAudioCaption,
  onTogglePlayPreview,
  onChangeClipDuration,
  onStepAudioStart,
}: AudioStoryEditorProps) {
  const colors = useColors();

  return (
    <>
      {/* Search device or connected files, or record a voice status. */}
      <View style={styles.audioActionsRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search files or choose an audio file"
          onPress={onPickAudio}
          style={[styles.audioActionIconBtn, { backgroundColor: colors.background, borderColor: colors.border }]}
        >
          <Ionicons name="search-outline" size={18} color={colors.primary} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isRecording ? 'Stop recording' : 'Record yourself'}
          onPress={onToggleRecord}
          style={[
            styles.audioActionIconBtn,
            {
              backgroundColor: isRecording ? '#EF4444' : colors.background,
              borderColor: isRecording ? '#DC2626' : colors.border,
            },
          ]}
        >
          <Ionicons
            name={isRecording ? 'stop-circle' : 'mic-outline'}
            size={18}
            color={isRecording ? '#FFF' : colors.primary}
          />
        </Pressable>
        <View style={[styles.songSearchInputWrap, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <TextInput
            value={songSearchQuery}
            onChangeText={onChangeSongSearchQuery}
            onSubmitEditing={onSearchSongsOnline}
            placeholder="Search songs online"
            placeholderTextColor={colors.mutedForeground}
            returnKeyType="search"
            accessibilityLabel="Search songs online"
            style={[styles.songSearchInput, { color: colors.foreground }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Search Apple Music catalog"
            onPress={onSearchSongsOnline}
            disabled={isSearchingSongs || !songSearchQuery.trim()}
            hitSlop={7}
          >
            {isSearchingSongs ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Ionicons name="search-outline" size={17} color={colors.primary} />
            )}
          </Pressable>
        </View>
      </View>

      {(songSearchResults.length > 0 || songSearchError) && (
        <View style={[styles.songSearchResults, { backgroundColor: colors.card }]}>
          {songSearchResults.map((track) => (
            <View key={track.trackId} style={styles.songSearchResultRow}>
              {track.artworkUrl100 ? (
                <Image source={{ uri: track.artworkUrl100 }} style={styles.songArtwork} contentFit="cover" />
              ) : (
                <View style={[styles.songArtwork, styles.songArtworkFallback, { backgroundColor: colors.background }]}>
                  <Ionicons name="musical-notes-outline" size={17} color={colors.primary} />
                </View>
              )}
              <View style={styles.songSearchTrackCopy}>
                <Text numberOfLines={1} style={[styles.songTrackTitle, { color: colors.foreground }]}>
                  {track.trackName}
                </Text>
                <Text numberOfLines={1} style={[styles.songTrackArtist, { color: colors.mutedForeground }]}>
                  {track.artistName}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Select ${track.trackName} for your status`}
                onPress={() => onSelectMusicLink(track, 'Apple Music')}
                style={[styles.songPlayButton, { borderColor: colors.border }]}
              >
                <Ionicons name="play" size={15} color={colors.primary} />
              </Pressable>
            </View>
          ))}
          {songSearchError ? (
            <Text style={[styles.songSearchMessage, { color: colors.mutedForeground }]}>{songSearchError}</Text>
          ) : null}
        </View>
      )}

      {isRecording && (
        <Text style={[styles.audioPickerHint, { color: colors.primary }]}>
          Recording · {formatSeconds(recordingSeconds)} — tap the red button to stop
        </Text>
      )}

      {/* Audio Preview Card with Play/Pause support, Duration Selector & Trimmer */}
      {selectedMusicLink ? (
        <View style={[styles.musicLinkPreviewCard, { backgroundColor: selectedBgColor }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Preview ${selectedMusicLink.title} on ${selectedMusicLink.provider}`}
            onPress={() =>
              void Linking.openURL(selectedMusicLink.url).catch(() =>
                Alert.alert('Could not open music app', 'Please try again.')
              )
            }
            style={styles.musicLinkOpenButton}
          >
            {selectedMusicLink.artworkUrl ? (
              <Image source={{ uri: selectedMusicLink.artworkUrl }} style={styles.musicLinkArtwork} contentFit="cover" />
            ) : (
              <View style={[styles.musicLinkArtwork, styles.songArtworkFallback]}>
                <Ionicons name="musical-notes" size={24} color="#FFFFFF" />
              </View>
            )}
            <Text style={styles.musicLinkTitle} numberOfLines={2}>
              {selectedMusicLink.title}
            </Text>
            <Text style={styles.musicLinkSubtitle} numberOfLines={1}>
              {selectedMusicLink.subtitle}
            </Text>
            <View style={styles.openProviderPill}>
              <Ionicons name="open-outline" size={14} color="#FFFFFF" />
              <Text style={styles.openProviderText}>
                {selectedMusicLink.provider === 'Spotify' ? 'Search in Spotify' : 'Open Apple Music'}
              </Text>
            </View>
          </Pressable>
          <Pressable
            accessibilityLabel="Remove selected song link"
            onPress={onClearMusicLink}
            style={styles.deleteMediaBtn}
          >
            <Ionicons name="close-circle" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={styles.captionInputPill}>
            <TextInput
              {...({ preserveFont: true } as any)}
              value={audioCaption}
              onChangeText={onChangeAudioCaption}
              placeholder="Add a caption..."
              placeholderTextColor="rgba(255,255,255,0.7)"
              maxLength={600}
              style={[styles.captionInput, { fontFamily: selectedFont }]}
            />
          </View>
        </View>
      ) : selectedAudioUri ? (
        <View style={[styles.previewCard, styles.audioPreviewCard, { backgroundColor: selectedBgColor }]}>
          <View style={styles.audioCardCenterWrap}>
            {/* Play / Pause Interactive Disc */}
            <Pressable
              onPress={onTogglePlayPreview}
              style={[styles.audioDiscLarge, isPreviewAudioPlaying && { transform: [{ scale: 1.06 }] }]}
              accessibilityLabel={isPreviewAudioPlaying ? 'Pause audio' : 'Play audio'}
            >
              <Ionicons
                name={isPreviewAudioPlaying ? 'pause' : 'play'}
                size={34}
                color="#FFF"
                style={{ marginLeft: isPreviewAudioPlaying ? 0 : 3 }}
              />
            </Pressable>
            <Text style={styles.audioTitleText} numberOfLines={2}>
              {selectedAudioTitle || 'Audio Status'}
            </Text>

            {/* Clip Length Selector: 30s vs 1 min */}
            <View style={styles.durationPillsRow}>
              <Pressable
                onPress={() => onChangeClipDuration(30)}
                style={[styles.durationPillBtn, audioClipDuration === 30 && styles.durationPillBtnActive]}
              >
                <Text style={[styles.durationPillText, audioClipDuration === 30 && styles.durationPillTextActive]}>
                  30 sec
                </Text>
              </Pressable>

              <Pressable
                onPress={() => onChangeClipDuration(60)}
                disabled={audioTotalDuration <= 30}
                style={[
                  styles.durationPillBtn,
                  audioClipDuration === 60 && styles.durationPillBtnActive,
                  audioTotalDuration <= 30 && { opacity: 0.4 },
                ]}
              >
                <Text style={[styles.durationPillText, audioClipDuration === 60 && styles.durationPillTextActive]}>
                  1 min (60s)
                </Text>
              </Pressable>
            </View>

            {/* Time Window (e.g. 0:00 - 0:30) */}
            <Text style={styles.audioDurationPill}>
              {formatSeconds(audioStartSeconds)} - {formatSeconds(clipEndSeconds)}
              {audioTotalDuration > 30 ? ` (Total: ${formatSeconds(audioTotalDuration)})` : ''}
            </Text>

            {/* Equalizer Waveform Bars (tap to play/pause) */}
            <Pressable onPress={onTogglePlayPreview} style={styles.audioWaveformRow}>
              {[16, 32, 46, 24, 40, 20, 48, 34, 22, 42, 28, 18].map((h, i) => (
                <View
                  key={i}
                  style={[
                    styles.waveformBar,
                    {
                      height: isPreviewAudioPlaying
                        ? Math.max(12, Math.floor(h * (0.6 + ((i + (recordingSeconds % 3)) % 3) * 0.28)))
                        : h,
                      backgroundColor: isPreviewAudioPlaying ? '#FFF' : 'rgba(255,255,255,0.85)',
                    },
                  ]}
                />
              ))}
            </Pressable>

            {/* Segment Trimmer Stepper & Timeline (if track duration is longer than selected clip) */}
            {audioTotalDuration > audioClipDuration && (
              <View style={styles.trimmerControlsWrap}>
                <Pressable
                  onPress={() => onStepAudioStart(-5)}
                  disabled={audioStartSeconds <= 0}
                  style={[styles.stepperBtn, audioStartSeconds <= 0 && { opacity: 0.35 }]}
                >
                  <Ionicons name="play-back" size={11} color="#FFF" />
                  <Text style={styles.stepperBtnText}>-5s</Text>
                </Pressable>

                <View style={styles.timelineBarWrap}>
                  <View style={styles.timelineTrack}>
                    <View
                      style={[
                        styles.timelineHighlight,
                        {
                          left: `${(audioStartSeconds / Math.max(1, audioTotalDuration)) * 100}%`,
                          width: `${(Math.min(audioClipDuration, audioTotalDuration - audioStartSeconds) / Math.max(1, audioTotalDuration)) * 100}%`,
                        },
                      ]}
                    />
                  </View>
                </View>

                <Pressable
                  onPress={() => onStepAudioStart(5)}
                  disabled={audioStartSeconds >= Math.max(0, audioTotalDuration - audioClipDuration)}
                  style={[
                    styles.stepperBtn,
                    audioStartSeconds >= Math.max(0, audioTotalDuration - audioClipDuration) && { opacity: 0.35 },
                  ]}
                >
                  <Text style={styles.stepperBtnText}>+5s</Text>
                  <Ionicons name="play-forward" size={11} color="#FFF" />
                </Pressable>
              </View>
            )}
          </View>

          {/* Top-Right Clear Audio Button */}
          <Pressable
            onPress={onClearAudio}
            hitSlop={12}
            style={styles.deleteMediaBtn}
            accessibilityLabel="Remove audio"
          >
            <Ionicons name="close-circle" size={22} color="#FFF" />
          </Pressable>

          {/* Caption Input Pill */}
          <View style={styles.captionInputPill}>
            <TextInput
              {...({ preserveFont: true } as any)}
              value={audioCaption}
              onChangeText={onChangeAudioCaption}
              placeholder="Add an audio caption..."
              placeholderTextColor="rgba(255,255,255,0.7)"
              multiline
              maxLength={600}
              style={[styles.captionInput, { fontFamily: selectedFont }]}
            />
          </View>
        </View>
      ) : (
        <View style={styles.latestSongsCard}>
          {isLoadingLatestSongs ? (
            <View style={styles.latestSongsLoading}>
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          ) : latestSongs.length > 0 ? (
            latestSongs.map((track, index) => (
              <View key={track.trackId} style={styles.latestSongRow}>
                <Text style={[styles.latestSongRank, { color: colors.mutedForeground }]}>{index + 1}</Text>
                {track.artworkUrl100 ? (
                  <Image source={{ uri: track.artworkUrl100 }} style={styles.songArtwork} contentFit="cover" />
                ) : (
                  <View style={[styles.songArtwork, styles.songArtworkFallback, { backgroundColor: colors.background }]}>
                    <Ionicons name="musical-notes-outline" size={17} color={colors.primary} />
                  </View>
                )}
                <View style={styles.songSearchTrackCopy}>
                  <Text numberOfLines={1} style={[styles.songTrackTitle, { color: colors.foreground }]}>
                    {track.trackName}
                  </Text>
                  <Text numberOfLines={1} style={[styles.songTrackArtist, { color: colors.mutedForeground }]}>
                    {track.artistName}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Select ${track.trackName} for your status`}
                  onPress={() => onSelectMusicLink(track, 'Apple Music')}
                  style={[styles.songPlayButton, { borderColor: colors.border }]}
                >
                  <Ionicons name="play" size={15} color={colors.primary} />
                </Pressable>
              </View>
            ))
          ) : (
            <Text style={[styles.songSearchMessage, { color: colors.mutedForeground }]}>
              {latestSongsError || 'Top songs are unavailable right now.'}
            </Text>
          )}
        </View>
      )}
    </>
  );
}

