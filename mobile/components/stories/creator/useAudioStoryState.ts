import { Audio } from '@/components/common/AppAudio';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';
import {
  formatSeconds,
  MusicCatalogTrack,
  SelectedMusicLink,
  StatusCreatorMode,
} from './storyCreatorConstants';

export function useAudioStoryState(visible: boolean, statusType: StatusCreatorMode) {
  const [selectedAudioUri, setSelectedAudioUri] = useState<string | null>(null);
  const [selectedAudioTitle, setSelectedAudioTitle] = useState<string>('');
  const [selectedAudioMimeType, setSelectedAudioMimeType] = useState<string | undefined>();
  const [selectedMusicLink, setSelectedMusicLink] = useState<SelectedMusicLink | null>(null);
  const [songSearchQuery, setSongSearchQuery] = useState('');
  const [songSearchResults, setSongSearchResults] = useState<MusicCatalogTrack[]>([]);
  const [latestSongs, setLatestSongs] = useState<MusicCatalogTrack[]>([]);
  const [isLoadingLatestSongs, setIsLoadingLatestSongs] = useState(false);
  const [latestSongsError, setLatestSongsError] = useState('');
  const [isSearchingSongs, setIsSearchingSongs] = useState(false);
  const [songSearchError, setSongSearchError] = useState('');
  const [selectedAudioDuration, setSelectedAudioDuration] = useState<string>('0:30');
  const [audioTotalDuration, setAudioTotalDuration] = useState<number>(30);
  const [audioClipDuration, setAudioClipDuration] = useState<30 | 60>(30);
  const [audioStartSeconds, setAudioStartSeconds] = useState<number>(0);
  const [audioCaption, setAudioCaption] = useState<string>('');
  const [isPreviewAudioPlaying, setIsPreviewAudioPlaying] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const previewSoundRef = useRef<Audio.Sound | null>(null);
  const previewHtmlAudioRef = useRef<any>(null);
  const recordingTimerRef = useRef<any>(null);
  const recordingSecondsRef = useRef(0);
  const expoRecordingRef = useRef<Audio.Recording | null>(null);
  const mediaRecorderRef = useRef<any>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const clipEndSeconds = Math.min(audioTotalDuration, audioStartSeconds + audioClipDuration);

  // Load latest top songs chart when switching to audio tab
  useEffect(() => {
    if (!visible || statusType !== 'audio') return;
    let cancelled = false;
    const loadLatestSongs = async () => {
      setIsLoadingLatestSongs(true);
      setLatestSongsError('');
      try {
        const response = await fetch('https://rss.applemarketingtools.com/api/v2/us/music/most-played/50/songs.json');
        if (!response.ok) throw new Error(`Chart request failed (${response.status}).`);
        const data = await response.json();
        const tracks: MusicCatalogTrack[] = Array.isArray(data.feed?.results)
          ? data.feed.results
              .slice(0, 40)
              .map((track: any) => ({
                trackId: Number(track.id),
                trackName: track.name,
                artistName: track.artistName,
                collectionName: track.albumName,
                artworkUrl100: track.artworkUrl100,
                trackViewUrl: track.url,
              }))
              .filter((track: MusicCatalogTrack) => track.trackName && track.artistName && track.trackViewUrl)
          : [];
        if (!tracks.length) throw new Error('The chart did not contain any songs.');
        if (!cancelled) setLatestSongs(tracks);
      } catch (error) {
        console.warn('Could not load latest songs:', error);
        if (!cancelled) setLatestSongsError('Top songs are unavailable right now. Use search to find a song.');
      } finally {
        if (!cancelled) setIsLoadingLatestSongs(false);
      }
    };
    void loadLatestSongs();
    return () => {
      cancelled = true;
    };
  }, [visible, statusType]);

  // Stop any audio when uri changes or modal unmounts/closes
  useEffect(() => {
    setIsPreviewAudioPlaying(false);
    if (previewHtmlAudioRef.current) {
      previewHtmlAudioRef.current.pause();
      previewHtmlAudioRef.current = null;
    }
    if (previewSoundRef.current) {
      previewSoundRef.current.unloadAsync().catch(() => {});
      previewSoundRef.current = null;
    }
    return () => {
      if (previewHtmlAudioRef.current) {
        previewHtmlAudioRef.current.pause();
        previewHtmlAudioRef.current = null;
      }
      if (previewSoundRef.current) {
        previewSoundRef.current.unloadAsync().catch(() => {});
        previewSoundRef.current = null;
      }
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
    };
  }, [selectedAudioUri, visible]);

  const seekPreviewTo = (seconds: number) => {
    if (previewHtmlAudioRef.current) previewHtmlAudioRef.current.currentTime = seconds;
    if (previewSoundRef.current) void previewSoundRef.current.setPositionAsync(seconds * 1000).catch(() => {});
  };

  const togglePlayAudioPreview = async () => {
    if (!selectedAudioUri) return;
    Haptics.selectionAsync();

    if (Platform.OS === 'web') {
      try {
        let audio = previewHtmlAudioRef.current;
        if (!audio || audio.src !== selectedAudioUri) {
          if (audio) audio.pause();
          audio = new window.Audio(selectedAudioUri);
          audio.onended = () => setIsPreviewAudioPlaying(false);
          audio.onpause = () => setIsPreviewAudioPlaying(false);
          audio.onplay = () => setIsPreviewAudioPlaying(true);
          audio.onerror = (e: any) => {
            console.warn('Audio load error:', e);
            setIsPreviewAudioPlaying(false);
          };
          previewHtmlAudioRef.current = audio;
        }

        if (isPreviewAudioPlaying) {
          audio.pause();
          setIsPreviewAudioPlaying(false);
        } else {
          audio.currentTime = audioStartSeconds;
          audio.ontimeupdate = () => {
            if (audio.currentTime >= audioStartSeconds + audioClipDuration) {
              audio.pause();
              audio.currentTime = audioStartSeconds;
              setIsPreviewAudioPlaying(false);
            }
          };
          const playPromise = audio.play();
          if (playPromise !== undefined) {
            playPromise
              .then(() => setIsPreviewAudioPlaying(true))
              .catch((err: any) => {
                console.warn('Audio play rejected:', err);
                setIsPreviewAudioPlaying(false);
              });
          }
        }
      } catch (e) {
        console.warn('Web audio preview error:', e);
        setIsPreviewAudioPlaying(false);
      }
    } else {
      try {
        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          allowsRecordingIOS: false,
          staysActiveInBackground: false,
        }).catch(() => {});

        if (!previewSoundRef.current) {
          const { sound } = await Audio.Sound.createAsync(
            { uri: selectedAudioUri },
            { shouldPlay: false, positionMillis: audioStartSeconds * 1000 },
            (status) => {
              if (status.isLoaded) {
                if (
                  status.didJustFinish ||
                  (status.positionMillis && status.positionMillis >= (audioStartSeconds + audioClipDuration) * 1000)
                ) {
                  void previewSoundRef.current?.pauseAsync().catch(() => {});
                  void previewSoundRef.current?.setPositionAsync(audioStartSeconds * 1000).catch(() => {});
                  setIsPreviewAudioPlaying(false);
                } else {
                  setIsPreviewAudioPlaying(status.isPlaying);
                }
              }
            }
          );
          previewSoundRef.current = sound;
          await sound.playAsync();
          setIsPreviewAudioPlaying(true);
        } else {
          const status = await previewSoundRef.current.getStatusAsync();
          if (status.isLoaded) {
            if (status.isPlaying) {
              await previewSoundRef.current.pauseAsync();
              setIsPreviewAudioPlaying(false);
            } else {
              await previewSoundRef.current.setPositionAsync(audioStartSeconds * 1000);
              await previewSoundRef.current.playAsync();
              setIsPreviewAudioPlaying(true);
            }
          }
        }
      } catch (e) {
        console.warn('Native audio preview error:', e);
      }
    }
  };

  const startAudioRecording = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      setSelectedMusicLink(null);
      setRecordingSeconds(0);
      recordingSecondsRef.current = 0;
      if (previewHtmlAudioRef.current) previewHtmlAudioRef.current.pause();
      if (previewSoundRef.current) await previewSoundRef.current.pauseAsync().catch(() => {});
      setIsPreviewAudioPlaying(false);
      if (Platform.OS === 'web') {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          Alert.alert('Microphone', 'Recording is not supported in this browser.');
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mediaRecorder = new (window as any).MediaRecorder(stream);
        mediaRecorderRef.current = mediaRecorder;
        audioChunksRef.current = [];

        mediaRecorder.ondataavailable = (event: any) => {
          if (event.data && event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };

        mediaRecorder.onstop = () => {
          const mimeType = mediaRecorder.mimeType || 'audio/webm';
          const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
          const audioUrl = URL.createObjectURL(audioBlob);
          setSelectedAudioUri(audioUrl);
          setSelectedAudioTitle('Voice Recording');
          setSelectedAudioMimeType(mimeType);
          setAudioTotalDuration(Math.max(1, recordingSecondsRef.current));
          setSelectedAudioDuration(formatSeconds(recordingSecondsRef.current));
          stream.getTracks().forEach((track) => track.stop());
        };

        mediaRecorder.start();
        setIsRecording(true);
        recordingTimerRef.current = setInterval(() => {
          setRecordingSeconds((prev) => {
            const nextSec = prev + 1;
            recordingSecondsRef.current = nextSec;
            const mins = Math.floor(nextSec / 60);
            const secs = nextSec % 60;
            setSelectedAudioDuration(`${mins}:${secs < 10 ? '0' : ''}${secs}`);
            return nextSec;
          });
        }, 1000);
      } else {
        const permission = await Audio.requestPermissionsAsync();
        if (permission.status !== 'granted') {
          Alert.alert('Permission Denied', 'Please grant microphone access to record audio.');
          return;
        }
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: true,
          playsInSilentModeIOS: true,
        });
        const { recording } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
        expoRecordingRef.current = recording;
        setIsRecording(true);
        recordingTimerRef.current = setInterval(() => {
          setRecordingSeconds((prev) => {
            const nextSec = prev + 1;
            recordingSecondsRef.current = nextSec;
            const mins = Math.floor(nextSec / 60);
            const secs = nextSec % 60;
            setSelectedAudioDuration(`${mins}:${secs < 10 ? '0' : ''}${secs}`);
            return nextSec;
          });
        }, 1000);
      }
    } catch (err) {
      console.warn('Failed to start recording', err);
      Alert.alert('Recording Error', 'Could not start audio recording.');
    }
  };

  const stopAudioRecording = async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    setIsRecording(false);

    try {
      if (Platform.OS === 'web') {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } else if (expoRecordingRef.current) {
        await expoRecordingRef.current.stopAndUnloadAsync();
        const uri = expoRecordingRef.current.getURI();
        if (uri) {
          setSelectedAudioUri(uri);
          setSelectedAudioTitle('Voice Recording');
          setSelectedAudioMimeType('audio/mp4');
          setAudioTotalDuration(Math.max(1, recordingSecondsRef.current));
          setSelectedAudioDuration(formatSeconds(recordingSecondsRef.current));
        }
        expoRecordingRef.current = null;
      }
    } catch (err) {
      console.warn('Failed to stop recording', err);
    }
  };

  const handleToggleRecord = () => {
    if (isRecording) {
      void stopAudioRecording();
    } else {
      void startAudioRecording();
    }
  };

  const handlePickAudio = async () => {
    Haptics.selectionAsync();
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['audio/*'],
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setSelectedMusicLink(null);
        setSelectedAudioUri(asset.uri);
        setSelectedAudioTitle(asset.name || 'Audio Track');
        setSelectedAudioMimeType(asset.mimeType || undefined);
        setAudioStartSeconds(0);
        setAudioClipDuration(30);

        if (Platform.OS === 'web') {
          try {
            const tempAudio = new window.Audio(asset.uri);
            tempAudio.onloadedmetadata = () => {
              const dur = Math.round(tempAudio.duration) || 30;
              setAudioTotalDuration(dur);
              setSelectedAudioDuration(dur <= 30 ? `0:${dur < 10 ? '0' : ''}${dur}` : '0:30');
            };
          } catch {
            setAudioTotalDuration(180);
          }
        } else {
          try {
            const { sound } = await Audio.Sound.createAsync({ uri: asset.uri });
            const status = await sound.getStatusAsync();
            if (status.isLoaded && status.durationMillis) {
              const dur = Math.round(status.durationMillis / 1000);
              setAudioTotalDuration(dur);
              setSelectedAudioDuration(dur <= 30 ? `0:${dur < 10 ? '0' : ''}${dur}` : '0:30');
            }
            await sound.unloadAsync();
          } catch {
            setAudioTotalDuration(180);
          }
        }
      }
    } catch {
      Alert.alert('Audio Picker', 'Could not access audio files.');
    }
  };

  const searchSongsOnline = async () => {
    const query = songSearchQuery.trim();
    if (!query) return;
    setIsSearchingSongs(true);
    setSongSearchError('');
    setSongSearchResults([]);
    try {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=12`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Search failed (${response.status}).`);
      const result = await response.json();
      const tracks: MusicCatalogTrack[] = Array.isArray(result.results)
        ? result.results.filter(
            (track: MusicCatalogTrack) => track.trackId && track.trackName && track.artistName && track.trackViewUrl
          )
        : [];
      setSongSearchResults(tracks);
      if (!tracks.length) setSongSearchError('No songs found. Try another title or artist.');
    } catch (error) {
      console.warn('Song catalog search failed:', error);
      setSongSearchError('Song search is unavailable right now. Please try again.');
    } finally {
      setIsSearchingSongs(false);
    }
  };

  const selectMusicLink = (track: MusicCatalogTrack, provider: SelectedMusicLink['provider']) => {
    const spotifyQuery = `${track.trackName} ${track.artistName}`;
    const link: SelectedMusicLink = {
      title: track.trackName,
      subtitle: track.artistName,
      provider,
      url:
        provider === 'Apple Music'
          ? track.trackViewUrl.replace(/^http:/i, 'https:')
          : `https://open.spotify.com/search/${encodeURIComponent(spotifyQuery)}`,
      artworkUrl: track.artworkUrl100,
    };
    setSelectedMusicLink(link);
    setSelectedAudioUri(null);
    setSelectedAudioMimeType(undefined);
    setSelectedAudioTitle(link.title);
    setSongSearchResults([]);
    setIsPreviewAudioPlaying(false);
  };

  const handleClearAudio = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (previewHtmlAudioRef.current) previewHtmlAudioRef.current.pause();
    if (previewSoundRef.current) previewSoundRef.current.pauseAsync().catch(() => {});
    setIsPreviewAudioPlaying(false);
    setSelectedAudioUri(null);
    setSelectedAudioTitle('');
    setSelectedAudioMimeType(undefined);
  };

  const handleChangeClipDuration = (duration: 30 | 60) => {
    Haptics.selectionAsync();
    setAudioClipDuration(duration);
    const nextStart = Math.min(audioStartSeconds, Math.max(0, audioTotalDuration - duration));
    setAudioStartSeconds(nextStart);
    seekPreviewTo(nextStart);
  };

  const handleStepAudioStart = (deltaSeconds: number) => {
    Haptics.selectionAsync();
    const maxStart = Math.max(0, audioTotalDuration - audioClipDuration);
    const nextStart = Math.max(0, Math.min(maxStart, audioStartSeconds + deltaSeconds));
    setAudioStartSeconds(nextStart);
    seekPreviewTo(nextStart);
  };

  const resetAudioState = () => {
    setSelectedAudioUri(null);
    setSelectedAudioTitle('');
    setAudioCaption('');
  };

  return {
    selectedAudioUri,
    selectedAudioTitle,
    selectedAudioMimeType,
    selectedMusicLink,
    setSelectedMusicLink,
    songSearchQuery,
    setSongSearchQuery,
    songSearchResults,
    latestSongs,
    isLoadingLatestSongs,
    latestSongsError,
    isSearchingSongs,
    songSearchError,
    selectedAudioDuration,
    audioTotalDuration,
    audioClipDuration,
    audioStartSeconds,
    clipEndSeconds,
    audioCaption,
    setAudioCaption,
    isPreviewAudioPlaying,
    isRecording,
    recordingSeconds,
    togglePlayAudioPreview,
    handleToggleRecord,
    handlePickAudio,
    searchSongsOnline,
    selectMusicLink,
    handleClearAudio,
    handleChangeClipDuration,
    handleStepAudioStart,
    resetAudioState,
  };
}

