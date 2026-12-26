import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { Audio } from '@/components/common/AppAudio';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library/legacy';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import ColorPicker, {
  HueSlider,
  Panel1,
} from 'reanimated-color-picker';
import { useAuth } from '@/context/auth-context';
import { SegmentedFilter } from '@/components/common/SegmentedFilter';
import { StatusStory } from './StoryViewerModal';
import { useColors } from '@/hooks/useColors';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { ModalSheetHeader } from '@/components/common/ModalSheetHeader';
import { uploadMediaFile } from '@/services/uploadService';
import { StatusMediaPreviewModal } from './StoryMediaPreviewModal';
import { STORY_TOPICS, type StorySticker } from '@/services/storyService';

// 5 primary background colors
const PRIMARY_STATUS_COLORS = [
  { name: 'Sea Blue', hex: '#0E7490' },
  { name: 'Sky Blue', hex: '#38BDF8' },
  { name: 'Gray', hex: '#4B5563' },
  { name: 'Black', hex: '#111827' },
  { name: 'Light Green', hex: '#22C55E' },
];

// Extended color picker palette
const EXTENDED_COLOR_PALETTE = [
  '#0E7490', '#38BDF8', '#4B5563', '#111827', '#22C55E', '#E11D48', '#FF6B55', '#F59E0B',
  '#10B981', '#06B6D4', '#6366F1', '#8B5CF6', '#D946EF', '#EC4899', '#334155', '#1E3A8A',
];

interface MusicCatalogTrack {
  trackId: number;
  trackName: string;
  artistName: string;
  collectionName?: string;
  artworkUrl100?: string;
  trackViewUrl: string;
}

interface SelectedMusicLink {
  title: string;
  subtitle: string;
  provider: 'Apple Music' | 'Spotify';
  url: string;
  artworkUrl?: string;
}


async function persistStatusStory(payload: Record<string, unknown>): Promise<{ id: string }> {
  const token = await AsyncStorage.getItem('@minichat_access_token');
  if (!token) throw new Error('Please sign in before posting a status.');
  const response = await fetch(`${getApiBaseUrl()}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const body = await response.text();
  if (!response.ok) {
    let detail = body;
    try { detail = JSON.parse(body).detail || body; } catch {}
    throw new Error(`Status could not be saved (${response.status}): ${detail || 'Please try again.'}`);
  }
  const saved = body ? JSON.parse(body) : null;
  if (!saved?.id) throw new Error('The server did not return the saved status ID.');
  return saved as { id: string };
}

import { FONTS_LIST } from '@/hooks/useFonts';

const DEFAULT_STATUS_FONT = FONTS_LIST.find((f) => f.id === 'inter')?.fontFamilyBold || 'Inter_600SemiBold';

export interface MediaItem {
  uri: string;
  type: 'image' | 'video';
  fileName?: string;
  mimeType?: string;
}

interface DeviceStatusMedia extends MediaItem {
  id: string;
}

export interface CreateStatusModalProps {
  visible: boolean;
  onClose: () => void;
  onCreateStatus: (newStories: StatusStory[]) => void;
  initialMode?: 'text' | 'media' | 'audio';
}

export function CreateStatusModal({
  visible,
  onClose,
  onCreateStatus,
  initialMode,
}: CreateStatusModalProps) {
  const colors = useColors();
  const { user } = useAuth();

  // Status settings from user preferences
  const [savedSettings, setSavedSettings] = useState<{
    duration?: number;
    mediaQuality?: 'HD Quality' | 'Standard' | 'Data Saver';
    autoSaveToGallery?: boolean;
    audience?: string;
    allowComments?: boolean;
  }>({});

  useEffect(() => {
    if (visible) {
      AsyncStorage.getItem('mini_chat_status_settings_v1')
        .then((raw) => {
          if (raw) {
            setSavedSettings(JSON.parse(raw));
          }
        })
        .catch(() => {});
    }
  }, [visible]);

  // Status Type Segment: 'text' | 'media' | 'audio'
  const [statusType, setStatusType] = useState<'text' | 'media' | 'audio'>(initialMode || 'text');

  useEffect(() => {
    if (visible && initialMode) {
      setStatusType(initialMode);
    }
  }, [visible, initialMode]);

  // Topic Tags & Interactive Stickers (Poll, Location, Mention)
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [showPollEditor, setShowPollEditor] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptA, setPollOptA] = useState('');
  const [pollOptB, setPollOptB] = useState('');
  const [showLocationSticker, setShowLocationSticker] = useState(false);
  const [locationStickerText, setLocationStickerText] = useState('');
  const [showMentionSticker, setShowMentionSticker] = useState(false);
  const [mentionStickerHandle, setMentionStickerHandle] = useState('');

  const buildActiveStickers = (): StorySticker[] => {
    const out: StorySticker[] = [];
    if (showPollEditor && pollQuestion.trim() && (pollOptA.trim() || pollOptB.trim())) {
      out.push({
        id: `poll-${Date.now()}`,
        type: 'poll',
        question: pollQuestion.trim(),
        options: [
          { text: pollOptA.trim() || 'Yes', votes: [] },
          { text: pollOptB.trim() || 'No', votes: [] },
        ],
      });
    }
    if (showLocationSticker && locationStickerText.trim()) {
      out.push({
        id: `loc-${Date.now()}`,
        type: 'location',
        location: locationStickerText.trim(),
      });
    }
    if (showMentionSticker && mentionStickerHandle.trim()) {
      const cleanHandle = mentionStickerHandle.trim().replace(/^@/, '');
      out.push({
        id: `mention-${Date.now()}`,
        type: 'mention',
        handle: `@${cleanHandle}`,
      });
    }
    return out;
  };

  // Text Status State
  const [newStatusText, setNewStatusText] = useState('');
  const textStatusInputRef = useRef<TextInput>(null);
  const [selectedBgColor, setSelectedBgColor] = useState(PRIMARY_STATUS_COLORS[0].hex);
  const [selectedFont, setSelectedFont] = useState(DEFAULT_STATUS_FONT);
  const [fontSearchQuery, setFontSearchQuery] = useState('');
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showFontDropdown, setShowFontDropdown] = useState(false);

  // Media (Photo / Video) Status State
  const [selectedMediaItems, setSelectedMediaItems] = useState<MediaItem[]>([]);
  const [recentDeviceMedia, setRecentDeviceMedia] = useState<DeviceStatusMedia[]>([]);
  const [isLoadingDeviceMedia, setIsLoadingDeviceMedia] = useState(false);
  const [mediaCaptions, setMediaCaptions] = useState<{ [index: number]: string }>({});
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [isMediaPreviewVisible, setIsMediaPreviewVisible] = useState(false);
  const [isSharingStatus, setIsSharingStatus] = useState(false);
  const isSharingStatusRef = useRef(false);

  // Audio Status State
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

  const formatSeconds = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = Math.floor(sec % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const clipEndSeconds = Math.min(audioTotalDuration, audioStartSeconds + audioClipDuration);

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
          ? data.feed.results.slice(0, 40).map((track: any) => ({
              trackId: Number(track.id),
              trackName: track.name,
              artistName: track.artistName,
              collectionName: track.albumName,
              artworkUrl100: track.artworkUrl100,
              trackViewUrl: track.url,
            })).filter((track: MusicCatalogTrack) => track.trackName && track.artistName && track.trackViewUrl)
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
    return () => { cancelled = true; };
  }, [visible, statusType]);

  // Stop any audio when uri changes or modal unmounts/closes
  useEffect(() => {
    setIsPreviewAudioPlaying(false);
    if (previewHtmlAudioRef.current) {
      previewHtmlAudioRef.current.pause();
      previewHtmlAudioRef.current = null;
    }
    if (previewSoundRef.current) {
      previewSoundRef.current.unloadAsync().catch(() => { });
      previewSoundRef.current = null;
    }
    return () => {
      if (previewHtmlAudioRef.current) {
        previewHtmlAudioRef.current.pause();
        previewHtmlAudioRef.current = null;
      }
      if (previewSoundRef.current) {
        previewSoundRef.current.unloadAsync().catch(() => { });
        previewSoundRef.current = null;
      }
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
    };
  }, [selectedAudioUri, visible]);

  const togglePlayAudioPreview = async () => {
    if (!selectedAudioUri) return;
    Haptics.selectionAsync();

    if (Platform.OS === 'web') {
      try {
        let audio = previewHtmlAudioRef.current;
        if (!audio || audio.src !== selectedAudioUri) {
          if (audio) {
            audio.pause();
          }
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
        }).catch(() => { });

        if (!previewSoundRef.current) {
          const { sound } = await Audio.Sound.createAsync(
            { uri: selectedAudioUri },
            { shouldPlay: false, positionMillis: audioStartSeconds * 1000 },
            (status) => {
              if (status.isLoaded) {
                if (status.didJustFinish || (status.positionMillis && status.positionMillis >= (audioStartSeconds + audioClipDuration) * 1000)) {
                  void previewSoundRef.current?.pauseAsync().catch(() => { });
                  void previewSoundRef.current?.setPositionAsync(audioStartSeconds * 1000).catch(() => { });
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
      if (previewSoundRef.current) await previewSoundRef.current.pauseAsync().catch(() => { });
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
          // Stop all stream tracks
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
        const { recording } = await Audio.Recording.createAsync(
          Audio.RecordingOptionsPresets.HIGH_QUALITY
        );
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
      } else {
        if (expoRecordingRef.current) {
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
      }
    } catch (err) {
      console.warn('Failed to stop recording', err);
    }
  };

  const handleToggleRecord = () => {
    if (isRecording) {
      stopAudioRecording();
    } else {
      startAudioRecording();
    }
  };

  const filteredFonts = useMemo(() => {
    if (!fontSearchQuery.trim()) return FONTS_LIST;
    const q = fontSearchQuery.toLowerCase();
    return FONTS_LIST.filter((f) =>
      f.name.toLowerCase().includes(q) ||
      f.id.toLowerCase().includes(q) ||
      f.tag.toLowerCase().includes(q) ||
      f.category.toLowerCase().includes(q)
    );
  }, [fontSearchQuery]);

  const getCompressionQuality = () => {
    if (savedSettings.mediaQuality === 'HD Quality') return 0.95;
    if (savedSettings.mediaQuality === 'Data Saver') return 0.50;
    return 0.75; // Standard
  };

  useEffect(() => {
    if (!visible || statusType !== 'media') return;
    if (Platform.OS === 'web') {
      setRecentDeviceMedia([]);
      return;
    }

    let isActive = true;
    const loadRecentDeviceMedia = async () => {
      setIsLoadingDeviceMedia(true);
      try {
        const permission = await MediaLibrary.requestPermissionsAsync(false, ['photo', 'video']);
        if (!permission.granted && permission.accessPrivileges !== 'limited') {
          if (isActive) setRecentDeviceMedia([]);
          return;
        }

        const result = await MediaLibrary.getAssetsAsync({
          first: 100,
          mediaType: [MediaLibrary.MediaType.photo, MediaLibrary.MediaType.video],
          sortBy: [MediaLibrary.SortBy.creationTime],
        });
        if (!isActive) return;
        setRecentDeviceMedia(result.assets.map((asset) => ({
          id: asset.id,
          uri: asset.uri,
          type: asset.mediaType === 'video' ? 'video' : 'image',
          fileName: (asset as any).filename,
          mimeType: asset.mediaType === 'video' ? 'video/quicktime' : 'image/jpeg',
        })));
      } catch (error) {
        console.warn('Could not load recent device media for status:', error);
        if (isActive) {
          setRecentDeviceMedia([]);
          Alert.alert('Photo Library', 'Could not load recent photos and videos from this device.');
        }
      } finally {
        if (isActive) setIsLoadingDeviceMedia(false);
      }
    };

    void loadRecentDeviceMedia();
    return () => {
      isActive = false;
    };
  }, [visible, statusType]);

  const toggleRecentDeviceMedia = (media: DeviceStatusMedia) => {
    Haptics.selectionAsync();
    const selectedIndex = selectedMediaItems.findIndex((item) => item.uri === media.uri);
    if (selectedIndex >= 0) {
      const updated = selectedMediaItems.filter((item) => item.uri !== media.uri);
      setSelectedMediaItems(updated);
      setActiveMediaIndex(Math.min(selectedIndex, Math.max(updated.length - 1, 0)));
      return;
    }
    if (selectedMediaItems.length >= 10) {
      Alert.alert('Selection limit', 'You can select up to 10 photos or videos for a status.');
      return;
    }
    const updated = [...selectedMediaItems, { uri: media.uri, type: media.type, fileName: media.fileName, mimeType: media.mimeType }];
    setSelectedMediaItems(updated);
    setActiveMediaIndex(updated.length - 1);
  };

  const handlePickFromGallery = async () => {
    Haptics.selectionAsync();
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: false,
        allowsMultipleSelection: true,
        selectionLimit: 0,
        quality: getCompressionQuality(),
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const items: MediaItem[] = result.assets.map((a) => ({
          uri: a.uri,
          type: a.type === 'video' || /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(a.uri) ? 'video' : 'image',
          fileName: a.fileName || undefined,
          mimeType: a.mimeType || undefined,
        }));
        const updated = [...selectedMediaItems, ...items].slice(0, 10);
        setSelectedMediaItems(updated);
        setActiveMediaIndex(Math.max(updated.length - 1, 0));
        if (selectedMediaItems.length + items.length > 10) {
          Alert.alert('Selection limit', 'Only 10 photos or videos can be added to a status.');
        }
      }
    } catch (error) {
      console.warn('Could not launch status media picker:', error);
      Alert.alert(
        'Media Picker',
        error instanceof Error ? error.message : 'Could not access the photo/video gallery.',
      );
    }
  };

  const handleAddMoreFromPreview = () => {
    setIsMediaPreviewVisible(false);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        void handlePickFromGallery();
      });
    });
  };

  const handleTakePhoto = async () => {
    Haptics.selectionAsync();
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Camera Permission', 'Camera permission is required to capture photos.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: getCompressionQuality(),
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const item: MediaItem = {
          uri: result.assets[0].uri,
          type: result.assets[0].type === 'video' ? 'video' : 'image',
          fileName: result.assets[0].fileName || undefined,
          mimeType: result.assets[0].mimeType || undefined,
        };
        if (selectedMediaItems.length >= 10) {
          Alert.alert('Selection limit', 'You can select up to 10 photos or videos for a status.');
          return;
        }
        const updated = [...selectedMediaItems, item];
        setSelectedMediaItems(updated);
        setActiveMediaIndex(updated.length - 1);
      }
    } catch {
      Alert.alert('Camera', 'Could not open camera.');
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
        ? result.results.filter((track: MusicCatalogTrack) => track.trackId && track.trackName && track.artistName && track.trackViewUrl)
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
      url: provider === 'Apple Music'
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


  const handleRemoveMedia = (indexToRemove: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedMediaItems((prev) => {
      const updated = prev.filter((_, i) => i !== indexToRemove);
      setMediaCaptions((old) => {
        const nextCaptions: { [index: number]: string } = {};
        let targetIdx = 0;
        for (let i = 0; i < prev.length; i++) {
          if (i !== indexToRemove) {
            if (old[i]) {
              nextCaptions[targetIdx] = old[i];
            }
            targetIdx++;
          }
        }
        return nextCaptions;
      });
      setActiveMediaIndex((currentIndex) => {
        if (updated.length === 0) return 0;
        if (currentIndex > indexToRemove) return currentIndex - 1;
        if (currentIndex >= updated.length) return updated.length - 1;
        return currentIndex;
      });
      return updated;
    });
  };

  const handleRemovePreviewMedia = (indexToRemove: number) => {
    if (selectedMediaItems.length <= 1) {
      setIsMediaPreviewVisible(false);
    }
    handleRemoveMedia(indexToRemove);
  };

  const handleShare = async () => {
    const userAvatar = user?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80';

    if (statusType === 'text') {
      if (!newStatusText.trim()) return;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      const newStory: StatusStory = {
        id: `my-status-${Date.now()}`,
        userId: 'you',
        userName: 'You',
        userAvatar,
        timeAgo: 'Just now',
        timestamp: 'Today, Just now',
        bgColor: selectedBgColor,
        fontFamily: selectedFont,
        text: newStatusText.trim(),
        viewed: false,
        likesCount: 0,
        isLiked: false,
        comments: [],
        viewsCount: 0,
        viewers: [],
        allowComments: savedSettings.allowComments !== false,
      };

      try {
        const activeStickers = buildActiveStickers();
        newStory.tags = selectedTopics;
        newStory.stickers = activeStickers;
        const savedStory = await persistStatusStory({
          text: newStatusText.trim(),
          bg_color: selectedBgColor,
          font_family: selectedFont,
          media_type: 'text',
          duration_hours: savedSettings.duration || 24,
          tags: selectedTopics,
          stickers: activeStickers,
        });
        newStory.id = savedStory.id;
      } catch (err) {
        Alert.alert('Status not posted', err instanceof Error ? err.message : 'Please try again.');
        return;
      }

      onCreateStatus([newStory]);
    } else if (statusType === 'audio') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      if (selectedMusicLink) {
        const newStory: StatusStory = {
          id: `my-status-${Date.now()}`,
          userId: 'you',
          userName: 'You',
          userAvatar,
          timeAgo: 'Just now',
          timestamp: 'Today, Just now',
          mediaType: 'music_link',
          audioUrl: selectedMusicLink.url,
          audioTitle: selectedMusicLink.title,
          audioDuration: selectedMusicLink.provider,
          bgColor: selectedBgColor,
          fontFamily: selectedFont,
          text: audioCaption.trim() || undefined,
          viewed: false,
          likesCount: 0,
          isLiked: false,
          comments: [],
          viewsCount: 0,
          viewers: [],
          allowComments: savedSettings.allowComments !== false,
        };

        try {
          const activeStickers = buildActiveStickers();
          newStory.tags = selectedTopics;
          newStory.stickers = activeStickers;
          const savedStory = await persistStatusStory({
            text: audioCaption.trim() || undefined,
            audio_url: selectedMusicLink.url,
            audio_title: selectedMusicLink.title,
            audio_duration: selectedMusicLink.provider,
            bg_color: selectedBgColor,
            font_family: selectedFont,
            media_type: 'music_link',
            duration_hours: savedSettings.duration || 24,
            tags: selectedTopics,
            stickers: activeStickers,
          });
          newStory.id = savedStory.id;
        } catch (err) {
          Alert.alert('Song link not posted', err instanceof Error ? err.message : 'Please try again.');
          return;
        }

        onCreateStatus([newStory]);
        return;
      }

      if (!selectedAudioUri) return;

      // Upload audio asset to S3 / permanent backend storage
      let uploadedAudioUrl: string;
      try {
        const recordedExtension = selectedAudioMimeType?.includes('webm')
          ? 'webm'
          : selectedAudioMimeType?.includes('mp4')
            ? 'm4a'
            : 'mp3';
        uploadedAudioUrl = await uploadMediaFile(selectedAudioUri, {
          folder: 'stories',
          filename: Platform.OS === 'web' && selectedAudioTitle === 'Voice Recording'
            ? `voice-recording.${recordedExtension}`
            : undefined,
          mimeType: selectedAudioMimeType || (/\.m4a(?:\?|$)/i.test(selectedAudioUri)
            ? 'audio/mp4'
            : /\.wav(?:\?|$)/i.test(selectedAudioUri)
              ? 'audio/wav'
              : /\.ogg(?:\?|$)/i.test(selectedAudioUri)
                ? 'audio/ogg'
                : /\.aac(?:\?|$)/i.test(selectedAudioUri)
                  ? 'audio/aac'
                  : /\.webm(?:\?|$)/i.test(selectedAudioUri)
                    ? 'audio/webm'
                    : 'audio/mpeg'),
        });
      } catch (e) {
        Alert.alert('Could not upload audio', 'Please try again when the server is available.');
        return;
      }

      const newStory: StatusStory = {
        id: `my-status-${Date.now()}`,
        userId: 'you',
        userName: 'You',
        userAvatar,
        timeAgo: 'Just now',
        timestamp: 'Today, Just now',
        mediaType: 'audio',
        audioUrl: uploadedAudioUrl,
        audioTitle: selectedAudioTitle || 'Voice Status',
        audioDuration: audioClipDuration === 60 ? '1:00' : '0:30',
        audioStartTime: audioStartSeconds,
        audioClipDuration: audioClipDuration,
        bgColor: selectedBgColor,
        fontFamily: selectedFont,
        text: audioCaption.trim() || undefined,
        viewed: false,
        likesCount: 0,
        isLiked: false,
        comments: [],
        viewsCount: 0,
        viewers: [],
        allowComments: savedSettings.allowComments !== false,
      };

      try {
        const activeStickers = buildActiveStickers();
        newStory.tags = selectedTopics;
        newStory.stickers = activeStickers;
        const savedStory = await persistStatusStory({
          text: audioCaption.trim() || undefined,
          audio_url: uploadedAudioUrl,
          audio_title: selectedAudioTitle || 'Voice Status',
          audio_duration: audioClipDuration === 60 ? '1:00' : '0:30',
          bg_color: selectedBgColor,
          font_family: selectedFont,
          media_type: 'audio',
          duration_hours: savedSettings.duration || 24,
          tags: selectedTopics,
          stickers: activeStickers,
        });
        newStory.id = savedStory.id;
      } catch (err) {
        Alert.alert('Status not posted', err instanceof Error ? err.message : 'Please try again.');
        return;
      }

      onCreateStatus([newStory]);
    } else {
      if (selectedMediaItems.length === 0) return;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      const createdStories: StatusStory[] = [];
      for (let idx = 0; idx < selectedMediaItems.length; idx++) {
        const item = selectedMediaItems[idx];

        // Auto-save to device camera roll if enabled in settings
        if (savedSettings.autoSaveToGallery && Platform.OS !== 'web') {
          try {
            const MediaLib = require('expo-media-library');
            if (MediaLib?.requestPermissionsAsync && MediaLib?.saveToLibraryAsync) {
              const { status } = await MediaLib.requestPermissionsAsync();
              if (status === 'granted') {
                await MediaLib.saveToLibraryAsync(item.uri);
              }
            }
          } catch (camErr) {
            // Native media library module unavailable in current environment
          }
        }

        // Upload media (image/video) to S3 / permanent backend storage
        let uploadedUrl: string;
        try {
          uploadedUrl = await uploadMediaFile(item.uri, {
            folder: 'stories',
            filename: item.fileName,
            mimeType: item.mimeType || (item.type === 'video' ? 'video/mp4' : undefined),
          });
        } catch (e) {
          Alert.alert('Could not upload status media', 'Please try again when the server is available.');
          return;
        }

        const newStory: StatusStory = {
          id: `my-status-${Date.now()}-${idx}`,
          userId: 'you',
          userName: 'You',
          userAvatar,
          timeAgo: 'Just now',
          timestamp: 'Today, Just now',
          mediaType: item.type,
          imageUrl: item.type === 'image' ? uploadedUrl : undefined,
          videoUrl: item.type === 'video' ? uploadedUrl : undefined,
          bgColor: selectedBgColor,
          fontFamily: selectedFont,
          text: mediaCaptions[idx]?.trim() || undefined,
          viewed: false,
          likesCount: 0,
          isLiked: false,
          comments: [],
          viewsCount: 0,
          viewers: [],
          allowComments: savedSettings.allowComments !== false,
        };

        try {
          const activeStickers = buildActiveStickers();
          newStory.tags = selectedTopics;
          newStory.stickers = activeStickers;
          const savedStory = await persistStatusStory({
            text: mediaCaptions[idx]?.trim() || undefined,
            image_url: item.type === 'image' ? uploadedUrl : undefined,
            video_url: item.type === 'video' ? uploadedUrl : undefined,
            bg_color: selectedBgColor,
            font_family: selectedFont,
            media_type: item.type,
            duration_hours: savedSettings.duration || 24,
            tags: selectedTopics,
            stickers: activeStickers,
          });
          newStory.id = savedStory.id;
        } catch (err) {
          Alert.alert('Status not posted', err instanceof Error ? err.message : 'Please try again.');
          return;
        }

        createdStories.push(newStory);
      }

      onCreateStatus(createdStories);
    }

    // Reset fields and close
    setNewStatusText('');
    setSelectedMediaItems([]);
    setSelectedAudioUri(null);
    setSelectedAudioTitle('');
    setAudioCaption('');
    setMediaCaptions({});
    setActiveMediaIndex(0);
    setIsMediaPreviewVisible(false);
    setShowColorPicker(false);
    setShowFontDropdown(false);
    setFontSearchQuery('');
    setSelectedTopics([]);
    setShowPollEditor(false);
    setPollQuestion('');
    setPollOptA('');
    setPollOptB('');
    setShowLocationSticker(false);
    setLocationStickerText('');
    setShowMentionSticker(false);
    setMentionStickerHandle('');
    onClose();
  };

  const confirmShare = async () => {
    if (isSharingStatusRef.current) return;
    isSharingStatusRef.current = true;
    setIsSharingStatus(true);
    try {
      await handleShare();
    } finally {
      isSharingStatusRef.current = false;
      setIsSharingStatus(false);
    }
  };

  const isShareEnabled =
    statusType === 'text'
      ? Boolean(newStatusText.trim())
      : statusType === 'audio'
        ? (Boolean(selectedMusicLink) || Boolean(selectedAudioUri)) && !isRecording
        : selectedMediaItems.length > 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.newStatusBackdrop}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            onClose();
            setShowColorPicker(false);
          }}
        />
        <View style={[styles.newStatusSheet, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <View style={{ marginHorizontal: -20, marginTop: -20 }}>
            <ModalSheetHeader
              eyebrow="STORIES"
              title="Create Status"
              onClose={() => {
                onClose();
                setShowColorPicker(false);
                setShowFontDropdown(false);
                setFontSearchQuery('');
              }}
            />
          </View>

          {/* Unified Toolbar: [Font Picker + Color/Media Picker] ... [Text|Media|Audio Filter] */}
          <View style={styles.toolbarRow}>
            {/* LEFT: Font Picker + Color Picker (or Media actions) grouped together */}
            <View style={styles.toolbarLeftGroup}>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setShowFontDropdown((v) => !v);
                  setShowColorPicker(false);
                }}
                style={[
                  styles.fontDropdownTrigger,
                  colors.compactUi && { width: 32, height: 32, borderRadius: 10 },
                  {
                    backgroundColor: showFontDropdown ? colors.primary : colors.background,
                    borderColor: showFontDropdown ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  {...({ preserveFont: true } as any)}
                  style={[
                    styles.fontDropdownLabel,
                    colors.compactUi && { fontSize: 13 },
                    {
                      fontFamily: selectedFont,
                      color: showFontDropdown ? colors.primaryForeground : colors.primary,
                    },
                  ]}
                >
                  Aa
                </Text>
              </Pressable>

              {statusType === 'media' ? (
                <View style={styles.mediaToolbarActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Open gallery and videos"
                    onPress={handlePickFromGallery}
                    style={[
                      styles.mediaToolbarButton,
                      colors.compactUi && { width: 32, height: 32, borderRadius: 10 },
                      { backgroundColor: colors.background, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="images-outline" size={colors.compactUi ? 15 : 17} color={colors.primary} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Open camera"
                    onPress={handleTakePhoto}
                    style={[
                      styles.mediaToolbarButton,
                      colors.compactUi && { width: 32, height: 32, borderRadius: 10 },
                      { backgroundColor: colors.background, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="camera-outline" size={colors.compactUi ? 15 : 17} color={colors.primary} />
                  </Pressable>
                </View>
              ) : (
                <View style={styles.colorPickerWrapper}>
                  {/* Floating color picker popover anchored below this button */}
                  {showColorPicker && (
                    <View style={[styles.miniPopoverCard, { backgroundColor: colors.background, borderColor: colors.border }]}>
                      {/* Header */}
                      <View style={styles.miniPopoverHeader}>
                        <View style={styles.miniPopoverTitleRow}>
                          <View style={[styles.miniColorPreviewCircle, { backgroundColor: selectedBgColor }]} />
                          <Text style={[styles.miniPopoverTitle, { color: colors.foreground }]}>
                            {selectedBgColor.toUpperCase()}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => setShowColorPicker(false)}
                          hitSlop={8}
                          style={styles.miniPopoverCloseBtn}
                        >
                          <Ionicons name="close" size={15} color={colors.mutedForeground} />
                        </Pressable>
                      </View>

                      {/* Interactive Reanimated Color Picker (Compact) */}
                      <ColorPicker
                        value={selectedBgColor}
                        onChangeJS={({ hex }: { hex: string }) => {
                          // Keep the preview and displayed hex value in sync while the user drags.
                          setSelectedBgColor(hex);
                        }}
                        onCompleteJS={({ hex }: { hex: string }) => {
                          setSelectedBgColor(hex);
                        }}
                        style={styles.reanimatedPickerCompact}
                      >
                        <Panel1 style={styles.colorPickerPanelCompact} />
                        <HueSlider style={styles.colorPickerHueCompact} />
                      </ColorPicker>
                    </View>
                  )}

                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setShowColorPicker((v) => !v);
                      setShowFontDropdown(false);
                    }}
                    style={[
                      styles.colorPickerTrigger,
                      colors.compactUi && { width: 32, height: 32, borderRadius: 10 },
                      {
                        backgroundColor: showColorPicker ? colors.primary : colors.background,
                        borderColor: showColorPicker ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name="color-palette-outline"
                      size={colors.compactUi ? 16 : 20}
                      color={showColorPicker ? colors.primaryForeground : colors.primary}
                    />
                  </Pressable>
                </View>
              )}
            </View>

            {/* FAR RIGHT: Segmented Filter */}
            <SegmentedFilter
              options={[
                { key: 'text', label: 'Text' },
                { key: 'media', label: 'Media' },
                { key: 'audio', label: 'Audio' },
              ] as const}
              value={statusType}
              align="right"
              accessibilityLabel="Select status type"
              onChange={(val) => {
                setStatusType(val);
                setShowColorPicker(false);
                setShowFontDropdown(false);
              }}
            />
          </View>

          {/* Font Dropdown Overlay */}
          {showFontDropdown && (
            <View style={[styles.fontDropdownOverlay, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={[styles.fontDropdownSearchRow, { backgroundColor: colors.background, borderColor: colors.border }]}>
                <Ionicons name="search-outline" size={13} color={colors.mutedForeground} />
                <TextInput
                  value={fontSearchQuery}
                  onChangeText={setFontSearchQuery}
                  placeholder="Search fonts..."
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.fontSearchInput, { color: colors.foreground }]}
                  autoFocus
                />
                {fontSearchQuery.length > 0 && (
                  <Pressable onPress={() => setFontSearchQuery('')} hitSlop={6}>
                    <Ionicons name="close-circle" size={13} color={colors.mutedForeground} />
                  </Pressable>
                )}
              </View>
              <ScrollView
                style={styles.fontDropdownScroll}
                contentContainerStyle={styles.fontDropdownScrollContent}
                showsVerticalScrollIndicator={true}
                nestedScrollEnabled={true}
                keyboardShouldPersistTaps="handled"
              >
                {filteredFonts.length > 0 ? (
                  filteredFonts.map((f) => {
                    const targetFont = f.fontFamilyBold || f.fontFamily;
                    const isSelected = selectedFont === targetFont || selectedFont === f.fontFamily;
                    return (
                      <Pressable
                        key={f.id}
                        onPress={() => {
                          Haptics.selectionAsync();
                          setSelectedFont(targetFont);
                          setShowFontDropdown(false);
                          setFontSearchQuery('');
                        }}
                        style={[
                          styles.fontDropdownItem,
                          isSelected && { backgroundColor: colors.primary + '22' },
                        ]}
                      >
                        <Text
                          {...({ preserveFont: true } as any)}
                          style={[
                            styles.fontDropdownItemText,
                            { fontFamily: f.fontFamily, color: isSelected ? colors.primary : colors.foreground },
                          ]}
                          numberOfLines={1}
                        >
                          {f.name}
                        </Text>
                        {isSelected && (
                          <Ionicons name="checkmark" size={15} color={colors.primary} />
                        )}
                      </Pressable>
                    );
                  })
                ) : (
                  <Text style={[styles.noFontText, { color: colors.mutedForeground }]}>
                    No fonts matching "{fontSearchQuery}"
                  </Text>
                )}
              </ScrollView>
            </View>
          )}

          <View style={styles.createStatusContentWrap}>
          <ScrollView
            style={styles.createStatusContent}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.createStatusScroll}
            keyboardShouldPersistTaps="handled"
          >
            {statusType === 'text' ? (
              /* ================= TEXT STATUS CREATOR ================= */
              <>
                {/* Text Status Interactive Preview Card */}
                <View
                  style={[
                    styles.previewCard,
                    styles.textPreviewCard,
                    { backgroundColor: selectedBgColor },
                  ]}
                >
                  <Pressable
                    style={styles.textInputWrapper}
                    onPress={() => textStatusInputRef.current?.focus()}
                    accessibilityRole="button"
                    accessibilityLabel="Enter status text"
                  >
                    {(() => {
                      const len = newStatusText.length;
                      const rawLines = (newStatusText.match(/\n/g) || []).length + 1;

                      // Calculate dynamic font size based on length and line count
                      let fontSize = 28;
                      if (len === 0) {
                        fontSize = 22; // Sleek, clean placeholder size
                      } else if (rawLines >= 8 || len > 280) {
                        fontSize = 15;
                      } else if (rawLines >= 6 || len > 180) {
                        fontSize = 17;
                      } else if (rawLines >= 5 || len > 120) {
                        fontSize = 19;
                      } else if (rawLines >= 4 || len > 80) {
                        fontSize = 22;
                      } else if (rawLines >= 3 || len > 45) {
                        fontSize = 25;
                      } else if (rawLines >= 2 || len > 20) {
                        fontSize = 27;
                      } else {
                        fontSize = 29;
                      }
                      const lineHeight = Math.round(fontSize * 1.38);

                      // Calculate visual rows so flexbox centers the input block in the exact middle of the card
                      const paragraphs = (newStatusText || '').split('\n');
                      const charsPerLine = fontSize >= 26 ? 18 : fontSize >= 22 ? 22 : fontSize >= 18 ? 28 : 34;
                      let totalVisualLines = 0;
                      for (const p of paragraphs) {
                        totalVisualLines += Math.max(1, Math.ceil((p.length || 1) / charsPerLine));
                      }
                      const rows = Math.max(1, totalVisualLines);

                      return (
                        <TextInput
                          {...({ preserveFont: true } as any)}
                          ref={textStatusInputRef}
                          value={newStatusText}
                          onChangeText={setNewStatusText}
                          placeholder="Type a status..."
                          placeholderTextColor="rgba(255,255,255,0.65)"
                          multiline
                          scrollEnabled={false}
                          textAlignVertical="center"
                          numberOfLines={rows}
                          maxLength={600}
                          style={[
                            styles.textStatusInput,
                            {
                              fontFamily: selectedFont,
                              fontSize,
                              lineHeight,
                              height: lineHeight * rows,
                              maxHeight: '90%',
                            },
                          ]}
                        />
                      );
                    })()}
                  </Pressable>
                </View>

              </>
            ) : statusType === 'audio' ? (
              /* ================= AUDIO STATUS CREATOR ================= */
              <>
                {/* Search device or connected files, or record a voice status. */}
                <View style={styles.audioActionsRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Search files or choose an audio file"
                    onPress={handlePickAudio}
                    style={[styles.audioActionIconBtn, { backgroundColor: colors.background, borderColor: colors.border }]}
                  >
                    <Ionicons name="search-outline" size={18} color={colors.primary} />
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={isRecording ? 'Stop recording' : 'Record yourself'}
                    onPress={handleToggleRecord}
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
                      onChangeText={setSongSearchQuery}
                      onSubmitEditing={() => void searchSongsOnline()}
                      placeholder="Search songs online"
                      placeholderTextColor={colors.mutedForeground}
                      returnKeyType="search"
                      accessibilityLabel="Search songs online"
                      style={[styles.songSearchInput, { color: colors.foreground }]}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Search Apple Music catalog"
                      onPress={() => void searchSongsOnline()}
                      disabled={isSearchingSongs || !songSearchQuery.trim()}
                      hitSlop={7}
                    >
                      {isSearchingSongs
                        ? <ActivityIndicator size="small" color={colors.primary} />
                        : <Ionicons name="search-outline" size={17} color={colors.primary} />}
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
                          <Text numberOfLines={1} style={[styles.songTrackTitle, { color: colors.foreground }]}>{track.trackName}</Text>
                          <Text numberOfLines={1} style={[styles.songTrackArtist, { color: colors.mutedForeground }]}>{track.artistName}</Text>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Select ${track.trackName} for your status`}
                          onPress={() => selectMusicLink(track, 'Apple Music')}
                          style={[styles.songPlayButton, { borderColor: colors.border }]}
                        >
                          <Ionicons name="play" size={15} color={colors.primary} />
                        </Pressable>
                      </View>
                    ))}
                    {songSearchError ? <Text style={[styles.songSearchMessage, { color: colors.mutedForeground }]}>{songSearchError}</Text> : null}
                  </View>
                )}
                {isRecording && (
                  <Text style={[styles.audioPickerHint, { color: colors.primary }]}>Recording · {formatSeconds(recordingSeconds)} — tap the red button to stop</Text>
                )}

                {/* Audio Preview Card with Play/Pause support, Duration Selector & Trimmer */}
                {selectedMusicLink ? (
                  <View style={[styles.musicLinkPreviewCard, { backgroundColor: selectedBgColor }]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Preview ${selectedMusicLink.title} on ${selectedMusicLink.provider}`}
                      onPress={() => void Linking.openURL(selectedMusicLink.url).catch(() => Alert.alert('Could not open music app', 'Please try again.'))}
                      style={styles.musicLinkOpenButton}
                    >
                      {selectedMusicLink.artworkUrl ? (
                        <Image source={{ uri: selectedMusicLink.artworkUrl }} style={styles.musicLinkArtwork} contentFit="cover" />
                      ) : (
                        <View style={[styles.musicLinkArtwork, styles.songArtworkFallback]}>
                          <Ionicons name="musical-notes" size={24} color="#FFFFFF" />
                        </View>
                      )}
                      <Text style={styles.musicLinkTitle} numberOfLines={2}>{selectedMusicLink.title}</Text>
                      <Text style={styles.musicLinkSubtitle} numberOfLines={1}>{selectedMusicLink.subtitle}</Text>
                      <View style={styles.openProviderPill}>
                        <Ionicons name="open-outline" size={14} color="#FFFFFF" />
                        <Text style={styles.openProviderText}>{selectedMusicLink.provider === 'Spotify' ? 'Search in Spotify' : 'Open Apple Music'}</Text>
                      </View>
                    </Pressable>
                    <Pressable
                      accessibilityLabel="Remove selected song link"
                      onPress={() => setSelectedMusicLink(null)}
                      style={styles.deleteMediaBtn}
                    >
                      <Ionicons name="close-circle" size={22} color="#FFFFFF" />
                    </Pressable>
                    <View style={styles.captionInputPill}>
                      <TextInput
                        {...({ preserveFont: true } as any)}
                        value={audioCaption}
                        onChangeText={setAudioCaption}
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
                        onPress={togglePlayAudioPreview}
                        style={[
                          styles.audioDiscLarge,
                          isPreviewAudioPlaying && { transform: [{ scale: 1.06 }] },
                        ]}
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
                          onPress={() => {
                            Haptics.selectionAsync();
                            setAudioClipDuration(30);
                            const nextStart = Math.min(audioStartSeconds, Math.max(0, audioTotalDuration - 30));
                            setAudioStartSeconds(nextStart);
                            if (previewHtmlAudioRef.current) previewHtmlAudioRef.current.currentTime = nextStart;
                            if (previewSoundRef.current) void previewSoundRef.current.setPositionAsync(nextStart * 1000).catch(() => { });
                          }}
                          style={[
                            styles.durationPillBtn,
                            audioClipDuration === 30 && styles.durationPillBtnActive,
                          ]}
                        >
                          <Text style={[styles.durationPillText, audioClipDuration === 30 && styles.durationPillTextActive]}>
                            30 sec
                          </Text>
                        </Pressable>

                        <Pressable
                          onPress={() => {
                            Haptics.selectionAsync();
                            setAudioClipDuration(60);
                            const nextStart = Math.min(audioStartSeconds, Math.max(0, audioTotalDuration - 60));
                            setAudioStartSeconds(nextStart);
                            if (previewHtmlAudioRef.current) previewHtmlAudioRef.current.currentTime = nextStart;
                            if (previewSoundRef.current) void previewSoundRef.current.setPositionAsync(nextStart * 1000).catch(() => { });
                          }}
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
                      <Pressable onPress={togglePlayAudioPreview} style={styles.audioWaveformRow}>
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
                            onPress={() => {
                              Haptics.selectionAsync();
                              const nextStart = Math.max(0, audioStartSeconds - 5);
                              setAudioStartSeconds(nextStart);
                              if (previewHtmlAudioRef.current) previewHtmlAudioRef.current.currentTime = nextStart;
                              if (previewSoundRef.current) void previewSoundRef.current.setPositionAsync(nextStart * 1000).catch(() => { });
                            }}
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
                            onPress={() => {
                              Haptics.selectionAsync();
                              const maxStart = Math.max(0, audioTotalDuration - audioClipDuration);
                              const nextStart = Math.min(maxStart, audioStartSeconds + 5);
                              setAudioStartSeconds(nextStart);
                              if (previewHtmlAudioRef.current) previewHtmlAudioRef.current.currentTime = nextStart;
                              if (previewSoundRef.current) void previewSoundRef.current.setPositionAsync(nextStart * 1000).catch(() => { });
                            }}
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
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        if (previewHtmlAudioRef.current) previewHtmlAudioRef.current.pause();
                        if (previewSoundRef.current) previewSoundRef.current.pauseAsync().catch(() => { });
                        setIsPreviewAudioPlaying(false);
                        setSelectedAudioUri(null);
                        setSelectedAudioTitle('');
                        setSelectedAudioMimeType(undefined);
                      }}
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
                        onChangeText={setAudioCaption}
                        placeholder="Add an audio caption..."
                        placeholderTextColor="rgba(255,255,255,0.7)"
                        multiline
                        maxLength={600}
                        style={[
                          styles.captionInput,
                          { fontFamily: selectedFont },
                        ]}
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
                            <Text numberOfLines={1} style={[styles.songTrackTitle, { color: colors.foreground }]}>{track.trackName}</Text>
                            <Text numberOfLines={1} style={[styles.songTrackArtist, { color: colors.mutedForeground }]}>{track.artistName}</Text>
                          </View>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Select ${track.trackName} for your status`}
                            onPress={() => selectMusicLink(track, 'Apple Music')}
                            style={[styles.songPlayButton, { borderColor: colors.border }]}
                          >
                            <Ionicons name="play" size={15} color={colors.primary} />
                          </Pressable>
                        </View>
                      ))
                    ) : (
                      <Text style={[styles.songSearchMessage, { color: colors.mutedForeground }]}>{latestSongsError || 'Top songs are unavailable right now.'}</Text>
                    )}
                  </View>
                )}
              </>
            ) : (
              /* ================= MEDIA (PHOTO / VIDEO) STATUS CREATOR ================= */
              <>
                {selectedMediaItems.length > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Preview ${selectedMediaItems.length} selected media items`}
                    onPress={() => setIsMediaPreviewVisible(true)}
                    style={[styles.selectedMediaSummary, { backgroundColor: colors.card, borderColor: colors.border }]}
                  >
                    <Image
                      source={{ uri: selectedMediaItems[activeMediaIndex]?.uri }}
                      style={styles.selectedMediaSummaryImage}
                      contentFit="cover"
                    />
                    <View style={styles.selectedMediaSummaryTextWrap}>
                      <Text style={[styles.emptyMediaTitle, { color: colors.foreground }]}>
                        {selectedMediaItems.length} {selectedMediaItems.length === 1 ? 'item' : 'items'} selected
                      </Text>
                      <Text style={[styles.emptyMediaSubtitle, { color: colors.mutedForeground, textAlign: 'left' }]}>
                        Preview and edit captions
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={colors.mutedForeground} />
                  </Pressable>
                )}

                <View style={styles.deviceQuickPicksWrap}>
                  <View style={styles.deviceQuickPicksHeader}>
                    <Text style={[styles.smallSectionLabel, { color: colors.mutedForeground, fontSize: 12, letterSpacing: 0.4 }]}>
                      Recent photos & videos
                    </Text>
                    <Pressable onPress={handlePickFromGallery} hitSlop={8}>
                      <Text style={[styles.deviceGalleryBrowseText, { color: colors.primary }]}>Browse All</Text>
                    </Pressable>
                  </View>
                  {isLoadingDeviceMedia ? (
                    <View style={styles.deviceMediaMessage}>
                      <Text style={[styles.emptyMediaSubtitle, { color: colors.mutedForeground }]}>
                        Loading photos and videos...
                      </Text>
                    </View>
                  ) : recentDeviceMedia.length > 0 ? (
                    <View style={styles.deviceQuickPicksGrid}>
                      {recentDeviceMedia.map((media) => {
                        const selectedIndex = selectedMediaItems.findIndex((item) => item.uri === media.uri);
                        return (
                          <Pressable
                            key={media.id}
                            accessibilityRole="button"
                            accessibilityLabel={`${selectedIndex >= 0 ? 'Remove' : 'Add'} device ${media.type}`}
                            onPress={() => toggleRecentDeviceMedia(media)}
                            style={[
                              styles.deviceMediaTile,
                              {
                                borderColor: selectedIndex >= 0 ? colors.primary : colors.border,
                                borderWidth: selectedIndex >= 0 ? 2 : StyleSheet.hairlineWidth,
                              },
                            ]}
                          >
                            <Image source={{ uri: media.uri }} style={styles.deviceMediaImage} contentFit="cover" />
                            {media.type === 'video' && (
                              <View style={styles.deviceVideoBadge}>
                                <Ionicons name="play" size={12} color="#FFFFFF" />
                              </View>
                            )}
                            {selectedIndex >= 0 && (
                              <View style={[styles.deviceMediaSelectionBadge, { backgroundColor: colors.primary }]}>
                                <Text style={styles.deviceMediaSelectionText}>{selectedIndex + 1}</Text>
                              </View>
                            )}
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : (
                    <View style={styles.deviceMediaMessage}>
                      <Text style={[styles.emptyMediaSubtitle, { color: colors.mutedForeground }]}>
                        No recent device media. Browse All to choose photos or videos.
                      </Text>
                    </View>
                  )}
                </View>

              </>
            )}

            {/* Topics & Interactive Stickers (Powers "For You" Algorithm + Polls/Location/Mentions) */}
            <View style={{ marginTop: 14, gap: 10, paddingBottom: 72 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: 11.5, fontWeight: '700', letterSpacing: 0.9, color: colors.mutedForeground }}>
                  TOPICS &amp; STICKERS
                </Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setShowPollEditor((p) => !p);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: showPollEditor ? `${colors.primary}22` : colors.card,
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: showPollEditor ? colors.primary : colors.border,
                    }}
                  >
                    <Ionicons name="stats-chart-outline" size={12} color={showPollEditor ? colors.primary : colors.foreground} />
                    <Text style={{ fontSize: 11.5, fontWeight: '600', color: showPollEditor ? colors.primary : colors.foreground }}>Poll</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      if (!showLocationSticker && !locationStickerText && user?.location) {
                        setLocationStickerText(user.location);
                      }
                      setShowLocationSticker((p) => !p);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: showLocationSticker ? `${colors.primary}22` : colors.card,
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: showLocationSticker ? colors.primary : colors.border,
                    }}
                  >
                    <Ionicons name="location-outline" size={12} color={showLocationSticker ? colors.primary : colors.foreground} />
                    <Text style={{ fontSize: 11.5, fontWeight: '600', color: showLocationSticker ? colors.primary : colors.foreground }}>Place</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setShowMentionSticker((p) => !p);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: showMentionSticker ? `${colors.primary}22` : colors.card,
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: showMentionSticker ? colors.primary : colors.border,
                    }}
                  >
                    <Ionicons name="at-outline" size={12} color={showMentionSticker ? colors.primary : colors.foreground} />
                    <Text style={{ fontSize: 11.5, fontWeight: '600', color: showMentionSticker ? colors.primary : colors.foreground }}>Tag</Text>
                  </Pressable>
                </View>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
                {STORY_TOPICS.map((t) => {
                  const active = selectedTopics.includes(t.id);
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setSelectedTopics((prev) =>
                          prev.includes(t.id) ? prev.filter((id) => id !== t.id) : [...prev, t.id],
                        );
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 999,
                        backgroundColor: active ? colors.primary : colors.card,
                        borderWidth: StyleSheet.hairlineWidth,
                        borderColor: active ? colors.primary : colors.border,
                      }}
                    >
                      <Text style={{ fontSize: 12 }}>{t.emoji}</Text>
                      <Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#FFFFFF' : colors.foreground }}>
                        {t.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {showPollEditor && (
                <View style={{ backgroundColor: colors.card, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, padding: 10, gap: 8 }}>
                  <TextInput
                    style={{ fontSize: 13.5, fontWeight: '600', color: colors.foreground, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, paddingBottom: 6 }}
                    value={pollQuestion}
                    onChangeText={setPollQuestion}
                    placeholder="Ask a poll question (e.g. Jollof or Waakye?)"
                    placeholderTextColor={colors.mutedForeground}
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      style={{ flex: 1, fontSize: 13, color: colors.foreground, backgroundColor: colors.background, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 }}
                      value={pollOptA}
                      onChangeText={setPollOptA}
                      placeholder="Option 1"
                      placeholderTextColor={colors.mutedForeground}
                    />
                    <TextInput
                      style={{ flex: 1, fontSize: 13, color: colors.foreground, backgroundColor: colors.background, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 }}
                      value={pollOptB}
                      onChangeText={setPollOptB}
                      placeholder="Option 2"
                      placeholderTextColor={colors.mutedForeground}
                    />
                  </View>
                </View>
              )}

              {showLocationSticker && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 7 }}>
                  <Ionicons name="location" size={15} color={colors.primary} />
                  <TextInput
                    style={{ flex: 1, fontSize: 13.5, color: colors.foreground }}
                    value={locationStickerText}
                    onChangeText={setLocationStickerText}
                    placeholder="Add location sticker (e.g. Accra, Ghana)"
                    placeholderTextColor={colors.mutedForeground}
                  />
                </View>
              )}

              {showMentionSticker && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 7 }}>
                  <Ionicons name="at" size={15} color={colors.primary} />
                  <TextInput
                    style={{ flex: 1, fontSize: 13.5, color: colors.foreground }}
                    value={mentionStickerHandle}
                    onChangeText={setMentionStickerHandle}
                    placeholder="Mention someone (@username)"
                    placeholderTextColor={colors.mutedForeground}
                    autoCapitalize="none"
                  />
                </View>
              )}
            </View>


          </ScrollView>
          {!isMediaPreviewVisible && <View pointerEvents="box-none" style={styles.statusActions}>
            <Pressable
              onPress={() => {
                if (statusType === 'media') {
                  setIsMediaPreviewVisible(true);
                  return;
                }
                void confirmShare();
              }}
              disabled={!isShareEnabled || isSharingStatus}
              style={({ pressed }) => [
                styles.postStatusBtn,
                {
                  opacity: isSharingStatus ? 0.75 : pressed ? 0.7 : 1,
                  backgroundColor: colors.background,
                  borderColor: `${colors.foreground}99`,
                },
              ]}
              accessibilityLabel={statusType === 'media' ? 'Preview status before sending' : 'Send status'}
            >
              {isSharingStatus ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Ionicons
                  name={isShareEnabled ? 'send' : 'paper-plane-outline'}
                  size={21}
                  color={isShareEnabled ? colors.primary : colors.mutedForeground}
                />
              )}
            </Pressable>
          </View>}
          </View>
        </View>
        <StatusMediaPreviewModal
          visible={isMediaPreviewVisible}
          items={selectedMediaItems}
          activeIndex={activeMediaIndex}
          captions={mediaCaptions}
          onClose={() => {
            setIsMediaPreviewVisible(false);
          }}
          onSelectIndex={setActiveMediaIndex}
          onChangeCaption={(index, caption) => {
            setMediaCaptions((current) => ({ ...current, [index]: caption }));
          }}
          onRemove={handleRemovePreviewMedia}
          onAddMore={handleAddMoreFromPreview}
          onConfirm={() => void confirmShare()}
          isSending={isSharingStatus}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  newStatusBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(11, 19, 27, 0.7)',
  },
  newStatusSheet: {
    position: 'relative',
    width: '100%',
    height: '92%',
    maxHeight: '92%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 0,
    borderWidth: 1,
    borderBottomWidth: 0,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    alignSelf: 'center',
    marginBottom: 12,
  },
  newStatusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  newStatusTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    letterSpacing: -0.3,
  },
  headerRightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  fontSearchBox: {
    width: 130,
    flexDirection: 'row',
    alignItems: 'center',
    height: 30,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    gap: 5,
  },
  fontSearchInput: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 11.5,
    padding: 0,
    borderWidth: 0,
    borderColor: 'transparent',
    ...(Platform.OS === 'web'
      ? ({
        outlineStyle: 'none',
        outlineWidth: 0,
        outlineColor: 'transparent',
      } as any)
      : {}),
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    gap: 8,
  },
  toolbarLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fontDropdownTrigger: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fontDropdownLabel: {
    fontSize: 19,
  },
  fontDropdownOverlay: {
    position: 'absolute',
    top: 105,
    left: 20,
    width: 210,
    maxHeight: 280,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    paddingBottom: 6,
    paddingHorizontal: 4,
    zIndex: 200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 12,
  },
  fontDropdownSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 32,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    gap: 5,
    marginHorizontal: 4,
    marginBottom: 6,
  },
  fontDropdownScroll: {
    maxHeight: 210,
  },
  fontDropdownScrollContent: {
    paddingBottom: 2,
  },
  fontDropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    marginHorizontal: 4,
  },
  fontDropdownItemText: {
    fontSize: 13.5,
    flex: 1,
  },
  colorPickerWrapper: {
    position: 'relative',
    alignItems: 'flex-end',
  },
  createStatusScroll: {
    gap: 16,
    flexGrow: 1,
    paddingBottom: 104,
  },
  createStatusContent: {
    flex: 1,
  },
  createStatusContentWrap: {
    flex: 1,
    position: 'relative',
  },
  mediaToolbarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mediaOptionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  mediaToolbarButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaOptionText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  deviceQuickPicksWrap: {
    gap: 8,
  },
  deviceQuickPicksHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  deviceGalleryBrowseText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  smallSectionLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1.1,
  },
  deviceQuickPicksGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },
  deviceMediaTile: {
    width: '23%',
    aspectRatio: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  deviceMediaImage: {
    width: '100%',
    height: '100%',
  },
  deviceVideoBadge: {
    position: 'absolute',
    right: 6,
    top: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  deviceMediaSelectionBadge: {
    position: 'absolute',
    right: 6,
    top: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deviceMediaSelectionText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
  },
  deviceMediaMessage: {
    minHeight: 40,
    justifyContent: 'center',
  },
  selectedMediaSummary: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  selectedMediaSummaryImage: {
    width: 56,
    height: 56,
    borderRadius: 9,
  },
  selectedMediaSummaryTextWrap: {
    flex: 1,
    gap: 4,
  },
  presetAudioPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  presetAudioLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  audioCardCenterWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 5,
    width: '100%',
    paddingBottom: 34,
  },
  audioDiscLarge: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(255,255,255,0.18)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.35)',
    marginBottom: 2,
  },
  audioTitleText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    lineHeight: 22,
    color: '#FFF',
    textAlign: 'center',
    maxWidth: '92%',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  durationPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  durationPillBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  durationPillBtnActive: {
    backgroundColor: '#FFF',
    borderColor: '#FFF',
  },
  durationPillText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    color: 'rgba(255,255,255,0.85)',
  },
  durationPillTextActive: {
    color: '#0F172A',
    fontFamily: 'Inter_700Bold',
  },
  audioDurationPill: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 1,
  },
  audioWaveformRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 38,
    marginTop: 3,
  },
  waveformBar: {
    width: 3.5,
    borderRadius: 2,
  },
  trimmerControlsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '90%',
    gap: 8,
    marginTop: 4,
  },
  stepperBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  stepperBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
    color: '#FFF',
  },
  timelineBarWrap: {
    flex: 1,
    height: 18,
    justifyContent: 'center',
  },
  timelineTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.2)',
    position: 'relative',
    overflow: 'hidden',
  },
  timelineHighlight: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: '#38BDF8',
    borderRadius: 3,
  },
  previewCard: {
    minHeight: 410,

    borderRadius: 24,
    padding: 0,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  textPreviewCard: {
    flexGrow: 1,
  },
  audioPreviewCard: {
    minHeight: 280,
  },
  audioActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  songSearchInputWrap: {
    flex: 1,
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
  },
  songSearchInput: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    textShadowColor: 'transparent',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 0,
    shadowColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
    fontFamily: 'Inter_400Regular',
    fontSize: 11.5,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    padding: 0,
  },
  songSearchResults: {
    borderRadius: 12,
    paddingHorizontal: 9,
    overflow: 'hidden',
  },
  songSearchResultRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  songArtwork: {
    width: 38,
    height: 38,
    borderRadius: 7,
  },
  songArtworkFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  songSearchTrackCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  songTrackTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11.5,
  },
  songTrackArtist: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10.5,
  },
  songProviderActions: {
    flexDirection: 'row',
    gap: 4,
  },
  songProviderButton: {
    minHeight: 28,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  songProviderButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 9,
  },
  songPlayButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  songSearchMessage: {
    paddingVertical: 12,
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },
  latestSongsCard: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  latestSongsHeader: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 3,
    paddingBottom: 5,
  },
  latestSongsTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 13,
  },
  latestSongsSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
    marginTop: 1,
  },
  latestSongsLoading: {
    flex: 1,
    minHeight: 240,
    alignItems: 'center',
    justifyContent: 'center',
  },
  latestSongRow: {
    minHeight: 51,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 5,
  },
  latestSongRank: {
    width: 15,
    textAlign: 'center',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
  },
  musicLinkPreviewCard: {
    minHeight: 190,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
    padding: 18,
  },
  musicLinkOpenButton: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingBottom: 24,
  },
  musicLinkArtwork: {
    width: 58,
    height: 58,
    borderRadius: 11,
    marginBottom: 3,
  },
  musicLinkTitle: {
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    textAlign: 'center',
  },
  musicLinkSubtitle: {
    color: 'rgba(255,255,255,0.8)',
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
  },
  openProviderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  openProviderText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
  },
  audioActionIconBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  audioPickerHint: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10.5,
    marginTop: -9,
    marginLeft: 2,
  },
  emptyMediaTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
  },
  emptyMediaSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 17,
  },
  previewTopRightActions: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    zIndex: 20,
  },
  mediaActionTopBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoPlayOverlayCenter: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  videoPlayOverlayBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  deleteMediaBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    padding: 6,
    backgroundColor: 'transparent',
    borderWidth: 0,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 20,
  },
  mediaCountPill: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    zIndex: 20,
  },
  mediaCountText: {
    color: '#FFF',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },
  multiThumbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  multiThumbWrap: {
    width: 46,
    height: 46,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  multiThumbImg: {
    width: '100%',
    height: '100%',
  },
  addMoreMediaThumb: {
    width: 46,
    height: 46,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textInputWrapper: {
    width: '100%',
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  textStatusInput: {
    width: '100%',
    color: '#FFF',
    textAlign: 'center',
    textAlignVertical: 'center',
    padding: 0,
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderColor: 'transparent',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
    ...(Platform.OS === 'web'
      ? ({
        outlineStyle: 'none',
        outlineWidth: 0,
        outlineColor: 'transparent',
        resize: 'none',
        overflow: 'visible',
        wordBreak: 'break-word',
        overflowWrap: 'anywhere',
      } as any)
      : {}),
  },
  captionInputPill: {
    position: 'absolute',
    bottom: 12,
    left: 16,
    right: 16,
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderWidth: 0,
  },
  captionInput: {
    width: '100%',
    fontSize: 15,
    lineHeight: 21,
    color: '#FFF',
    padding: 0,
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderColor: 'transparent',
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
    ...(Platform.OS === 'web'
      ? ({
        outlineStyle: 'none',
        outlineWidth: 0,
        outlineColor: 'transparent',
        wordBreak: 'break-word',
        overflowWrap: 'anywhere',
      } as any)
      : {}),
  },
  fontSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fontResultsCount: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },
  noFontText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  sectionWrap: {
    gap: 10,
  },
  fontBadgesRow: {
    flexDirection: 'row',
    gap: 8,
  },
  fontBadge: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  fontBadgeText: {
    fontSize: 13,
  },
  colorPaletteContainer: {
    position: 'relative',
    zIndex: 50,
  },
  colorPaletteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  colorDot: {
    width: 38,
    height: 38,
    borderRadius: 12,
  },
  colorDotSelected: {
    borderWidth: 3,
    borderColor: '#FFF',
    transform: [{ scale: 1.1 }],
  },
  colorPickerTrigger: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniPopoverCard: {
    position: 'absolute',
    top: 46,
    left: 0,
    width: 230,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    gap: 8,
    zIndex: 100,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 12,
  },
  miniPopoverHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  miniPopoverTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniColorPreviewCircle: {
    width: 14,
    height: 14,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  miniPopoverTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
    letterSpacing: 0.5,
  },
  miniPopoverCloseBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reanimatedPickerCompact: {
    width: '100%',
    gap: 8,
  },
  colorPickerPanelCompact: {
    height: 58,
    borderRadius: 9,
  },
  colorPickerHueCompact: {
    height: 8,
    borderRadius: 4,
  },
  // compactDotsGrid: {
  //   flexDirection: 'row',
  //   flexWrap: 'wrap',
  //   justifyContent: 'space-between',
  //   rowGap: 7,
  // },
  compactColorDot: {
    width: 21,
    height: 21,
    borderRadius: 6,
  },
  compactColorDotSelected: {
    borderWidth: 2,
    borderColor: '#FFF',
    transform: [{ scale: 1.15 }],
  },
  storyLifetimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
  },
  storyLifetimeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  storyLifetimeLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12.5,
  },
  storyLifetimePillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  storyLifetimePill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyLifetimePillText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11.5,
  },
  statusActions: {
    position: 'absolute',
    right: 12,
    bottom: 24,
    zIndex: 300,
  },
  postStatusBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 1,
  },
});
