import { AppSwitch } from '@/components/common/AppSwitch';
import React, { useEffect, useState, useCallback } from 'react';
import { Text, TextInput } from '@/context/theme-context';
import { ActivityIndicator, Alert, Clipboard, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, View, Share } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as FileSystem from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stack, useRouter } from 'expo-router';

import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { ModalSheetHeader } from '@/components/common/ModalSheetHeader';
import { cacheMediaBehaviorSettings } from '@/services/dataSettingsService';
import { clearAppMediaCache, getManagedMediaCacheBytes } from '@/services/appMediaCache';
import { applyMediaRetentionPeriod } from '@/services/downloadServices';
import { getDataSettingsApiBaseUrl } from '@/services/dataSettingsService';

export type DownloadRuleOption = 'Wi-Fi & Cellular' | 'Wi-Fi Only' | 'Never';
export type AutoplayVideoOption = 'Always' | 'Wi-Fi Only' | 'Never';
export type UploadQualityOption = 'Standard' | 'High' | 'Best Quality';
export type MediaRetentionOption = '3 days' | '1 week' | '1 month' | 'Keep Forever';
export type AwayDeleteOption = '1 month' | '6 months' | '1 year';

function formatByteSize(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** unitIndex).toFixed(unitIndex > 0 ? 1 : 0)} ${units[unitIndex]}`;
}

interface StorageBreakdownItem {
  category: string;
  count: number;
  size_bytes: number;
  formatted_size: string;
  color: string;
}

interface DataSettingsState {
  auto_download_photos: DownloadRuleOption;
  auto_download_videos: DownloadRuleOption;
  auto_download_documents: DownloadRuleOption;
  auto_download_voice: DownloadRuleOption;
  auto_play_videos: AutoplayVideoOption;
  auto_play_gifs: boolean;
  low_data_mode: boolean;
  media_upload_quality: UploadQualityOption;
  save_to_photos: boolean;
  max_cache_size_mb: number;
  keep_media_period: MediaRetentionOption;
  total_used_bytes: number;
  formatted_total_used: string;
  cache_bytes: number;
  formatted_cache_size: string;
  breakdown: StorageBreakdownItem[];
}

export default function DataSettingsScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, deleteAccount, updatePrivacySettings } = useAuth();

  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [clearingCache, setClearingCache] = useState<boolean>(false);
  const [dataSettings, setDataSettings] = useState<DataSettingsState>({
    auto_download_photos: 'Wi-Fi & Cellular',
    auto_download_videos: 'Wi-Fi Only',
    auto_download_documents: 'Wi-Fi Only',
    auto_download_voice: 'Wi-Fi & Cellular',
    auto_play_videos: 'Always',
    auto_play_gifs: true,
    low_data_mode: false,
    media_upload_quality: 'High',
    save_to_photos: false,
    max_cache_size_mb: 2048,
    keep_media_period: 'Keep Forever',
    total_used_bytes: 0,
    formatted_total_used: '0 B',
    cache_bytes: 0,
    formatted_cache_size: '0 B',
    breakdown: [],
  });

  // Modal selection state
  const [activeModal, setActiveModal] = useState<
    | 'photos'
    | 'videos'
    | 'documents'
    | 'voice'
    | 'autoplayVideos'
    | 'uploadQuality'
    | 'retention'
    | 'awayDelete'
    | null
  >(null);

  // Export Data Modal
  const [exportModalVisible, setExportModalVisible] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [exportedData, setExportedData] = useState<string | null>(null);
  const [exportSummary, setExportSummary] = useState<{
    conversations: number;
    messages: number;
    stories: number;
    agenda: number;
    devices: number;
    formattedSize: string;
  } | null>(null);

  // Delete Account Modal
  const [deleteModalVisible, setDeleteModalVisible] = useState<boolean>(false);
  const [deleteStep, setDeleteStep] = useState<'confirm' | 'pin'>('confirm');
  const [deletePin, setDeletePin] = useState<string>('');
  const [deleteReason, setDeleteReason] = useState<string>('');
  const [deleteError, setDeleteError] = useState<string>('');
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const fetchSettings = useCallback(async () => {
    try {
      setLoading(true);
      const token = await AsyncStorage.getItem('@minichat_access_token');
      if (token) {
        const res = await fetch(`${getDataSettingsApiBaseUrl()}/auth/data-settings`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        if (res.ok) {
          const data = await res.json();
          await cacheMediaBehaviorSettings(data);
          await applyMediaRetentionPeriod(data.keep_media_period || 'Keep Forever');
          const localCacheBytes = await getManagedMediaCacheBytes();
          const breakdown = (data.breakdown || []).map((item: StorageBreakdownItem) =>
            item.category === 'Local App File Cache'
              ? {
                  ...item,
                  count: localCacheBytes > 0 ? 1 : 0,
                  size_bytes: localCacheBytes,
                  formatted_size: formatByteSize(localCacheBytes),
                }
              : item,
          );
          const totalBytes = breakdown.reduce((sum: number, item: StorageBreakdownItem) => sum + item.size_bytes, 0);
          setDataSettings({
            ...data,
            breakdown,
            cache_bytes: localCacheBytes,
            formatted_cache_size: formatByteSize(localCacheBytes),
            total_used_bytes: totalBytes,
            formatted_total_used: formatByteSize(totalBytes),
          });
        }
      }
    } catch (e) {
      console.warn('Error fetching data settings:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const updateSetting = async (partial: Partial<DataSettingsState>) => {
    setDataSettings((prev) => ({ ...prev, ...partial }));
    await cacheMediaBehaviorSettings(partial);
    if (partial.keep_media_period) {
      await applyMediaRetentionPeriod(partial.keep_media_period);
    }
    try {
      setSaving(true);
      const token = await AsyncStorage.getItem('@minichat_access_token');
      if (token) {
        const res = await fetch(`${getDataSettingsApiBaseUrl()}/auth/data-settings`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(partial),
        });
        if (res.ok) {
          const data = await res.json();
          setDataSettings((prev) => ({
            ...prev,
            ...data,
            cache_bytes: prev.cache_bytes,
          }));
        }
      }
    } catch (e) {
      console.warn('Error updating data settings:', e);
    } finally {
      setSaving(false);
    }
  };

  const handleClearCache = async () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    Alert.alert(
      'Clear App Cache',
      'This will clear temporary files, cached media previews, and stickers. Your messages and contacts will not be deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear Cache',
          style: 'destructive',
          onPress: async () => {
            try {
              setClearingCache(true);
              const cacheBefore = await getManagedMediaCacheBytes();
              await clearAppMediaCache();
              await fetchSettings();
              Alert.alert(
                'Cache Cleared',
                `${formatByteSize(cacheBefore)} of app file cache cleared. Image and audio playback caches were cleared too.`,
              );
            } catch (e) {
              Alert.alert('Error', 'Failed to clear cache');
            } finally {
              setClearingCache(false);
            }
          },
        },
      ]
    );
  };

  const handleExportData = async () => {
    try {
      setExporting(true);
      const token = await AsyncStorage.getItem('@minichat_access_token');
      if (!token) return;

      const res = await fetch(`${getDataSettingsApiBaseUrl()}/auth/data/export`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        const json = await res.json();
        const archive = (json && typeof json === 'object' && 'data' in json ? json.data : json) ?? {};
        const formatted = JSON.stringify(archive, null, 2);
        const bytes = typeof Blob !== 'undefined' ? new Blob([formatted]).size : formatted.length;
        setExportedData(formatted);
        setExportSummary({
          conversations: Array.isArray(archive.conversations) ? archive.conversations.length : 0,
          messages: Array.isArray(archive.sent_messages_sample) ? archive.sent_messages_sample.length : 0,
          stories: Array.isArray(archive.status_stories) ? archive.status_stories.length : 0,
          agenda: Array.isArray(archive.agenda_items) ? archive.agenda_items.length : 0,
          devices: Array.isArray(archive.active_devices) ? archive.active_devices.length : 0,
          formattedSize: formatByteSize(bytes),
        });
        setExportModalVisible(true);
      } else {
        Alert.alert('Export Failed', 'Could not generate personal data archive.');
      }
    } catch (e) {
      Alert.alert('Export Error', 'An error occurred while generating data export.');
    } finally {
      setExporting(false);
    }
  };

  const handleShareExport = async () => {
    if (!exportedData) return;
    const filename = `minichat-data-export-${new Date().toISOString().slice(0, 10)}.json`;
    try {
      if (Platform.OS !== 'web' && FileSystem.cacheDirectory && (await Sharing.isAvailableAsync())) {
        const fileUri = `${FileSystem.cacheDirectory}${filename}`;
        await FileSystem.writeAsStringAsync(fileUri, exportedData, {
          encoding: FileSystem.EncodingType.UTF8,
        });
        await Sharing.shareAsync(fileUri, {
          mimeType: 'application/json',
          dialogTitle: 'Export Personal Data Archive',
          UTI: 'public.json',
        });
        return;
      }
      await Share.share({
        message: exportedData,
        title: filename,
      });
    } catch (e) {
      Alert.alert('Share Failed', 'Could not share the exported archive file.');
    }
  };

  const handleCopyExport = async () => {
    if (!exportedData) return;
    Clipboard.setString(exportedData);
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    Alert.alert('Copied', 'Data archive JSON copied to clipboard.');
  };

  const handleSelectModalOption = async (option: string) => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync();
    }
    if (activeModal === 'photos') {
      await updateSetting({ auto_download_photos: option as DownloadRuleOption });
    } else if (activeModal === 'videos') {
      await updateSetting({ auto_download_videos: option as DownloadRuleOption });
    } else if (activeModal === 'documents') {
      await updateSetting({ auto_download_documents: option as DownloadRuleOption });
    } else if (activeModal === 'voice') {
      await updateSetting({ auto_download_voice: option as DownloadRuleOption });
    } else if (activeModal === 'autoplayVideos') {
      await updateSetting({ auto_play_videos: option as AutoplayVideoOption });
    } else if (activeModal === 'uploadQuality') {
      await updateSetting({ media_upload_quality: option as UploadQualityOption });
    } else if (activeModal === 'retention') {
      await updateSetting({ keep_media_period: option as MediaRetentionOption });
    } else if (activeModal === 'awayDelete') {
      await updatePrivacySettings({ deleteAccountAwayFor: option as any });
      await fetchSettings();
    }
    setActiveModal(null);
  };

  const getModalOptions = (): { value: string; label: string; desc?: string }[] => {
    if (['photos', 'videos', 'documents', 'voice'].includes(activeModal || '')) {
      return [
        { value: 'Wi-Fi & Cellular', label: 'Wi-Fi & Cellular', desc: 'Download immediately on any network' },
        { value: 'Wi-Fi Only', label: 'Wi-Fi Only', desc: 'Only download when connected to Wi-Fi' },
        { value: 'Never', label: 'Never (Manual)', desc: 'Tap to manually download media' },
      ];
    }
    if (activeModal === 'autoplayVideos') {
      return [
        { value: 'Always', label: 'Always', desc: 'Autoplay videos on both Wi-Fi and Cellular' },
        { value: 'Wi-Fi Only', label: 'Wi-Fi Only', desc: 'Autoplay videos only when connected to Wi-Fi' },
        { value: 'Never', label: 'Never', desc: 'Never autoplay videos automatically' },
      ];
    }
    if (activeModal === 'uploadQuality') {
      return [
        { value: 'High', label: 'High (Recommended)', desc: 'Balanced photo compression and detail' },
        { value: 'Best Quality', label: 'Best Quality', desc: 'Less photo compression, larger uploads' },
        { value: 'Standard', label: 'Standard', desc: 'More compression for faster photo uploads' },
      ];
    }
    if (activeModal === 'retention') {
      return [
        { value: 'Keep Forever', label: 'Keep Forever', desc: 'Media is never removed automatically' },
        { value: '1 month', label: '1 Month', desc: 'Auto-delete cached media older than 30 days' },
        { value: '1 week', label: '1 Week', desc: 'Auto-delete cached media older than 7 days' },
        { value: '3 days', label: '3 Days', desc: 'Shortest cache lifetime for maximum space savings' },
      ];
    }
    if (activeModal === 'awayDelete') {
      return [
        { value: '1 month', label: '1 Month', desc: 'Account deleted if inactive for 30 days' },
        { value: '6 months', label: '6 Months (Default)', desc: 'Account deleted if inactive for 180 days' },
        { value: '1 year', label: '1 Year', desc: 'Account deleted if inactive for 365 days' },
      ];
    }
    return [];
  };

  const getModalActiveValue = () => {
    if (activeModal === 'photos') return dataSettings.auto_download_photos;
    if (activeModal === 'videos') return dataSettings.auto_download_videos;
    if (activeModal === 'documents') return dataSettings.auto_download_documents;
    if (activeModal === 'voice') return dataSettings.auto_download_voice;
    if (activeModal === 'autoplayVideos') return dataSettings.auto_play_videos;
    if (activeModal === 'uploadQuality') return dataSettings.media_upload_quality;
    if (activeModal === 'retention') return dataSettings.keep_media_period;
    if (activeModal === 'awayDelete') return user?.deleteAccountAwayFor || '6 months';
    return '';
  };

  const getModalTitle = () => {
    if (activeModal === 'photos') return 'Auto-Download Photos';
    if (activeModal === 'videos') return 'Auto-Download Videos';
    if (activeModal === 'documents') return 'Auto-Download Files & Docs';
    if (activeModal === 'voice') return 'Auto-Download Voice Notes';
    if (activeModal === 'autoplayVideos') return 'Autoplay Videos';
    if (activeModal === 'uploadQuality') return 'Photo Upload Quality';
    if (activeModal === 'retention') return 'Keep Media Retention';
    if (activeModal === 'awayDelete') return 'Delete Account If Away For';
    return '';
  };

  const executeDeleteAccount = async () => {
    if (user?.twoStepVerification && !deletePin.trim()) {
      setDeleteError('Please enter your Two-Step Verification PIN');
      return;
    }

    try {
      setIsDeleting(true);
      setDeleteError('');
      const res = await deleteAccount(deletePin, deleteReason);
      if (res.success) {
        setDeleteModalVisible(false);
        router.replace('/auth/welcome' as any);
      } else {
        setDeleteError(res.error || 'Failed to delete account.');
      }
    } catch (e: any) {
      setDeleteError(e?.message || 'Error occurred during deletion.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: 'Data and Storage' }} />

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 48 }]}>
        {/* Storage Hero Card */}
        <View style={[styles.heroCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <LinearGradient
            colors={[colors.primary + '22', 'transparent']}
            style={StyleSheet.absoluteFill}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          />

          <View style={styles.heroHeader}>
            <View>
              <Text style={[styles.heroSub, { color: colors.mutedForeground }]}>ESTIMATED STORAGE USED</Text>
              <Text style={[styles.heroStorageVal, { color: colors.foreground }]}>
                {loading ? '...' : dataSettings.formatted_total_used}
              </Text>
            </View>

            <Pressable
              style={[styles.clearCacheBtn, { backgroundColor: colors.primary }]}
              onPress={handleClearCache}
              disabled={clearingCache}
            >
              {clearingCache ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Text style={styles.clearCacheText}>Clear Cache</Text>
              )}
            </Pressable>
          </View>

          {/* Storage Bar Meter */}
          <View style={styles.meterTrack}>
            {dataSettings.breakdown && dataSettings.breakdown.length > 0 ? (
              dataSettings.breakdown.map((item, idx) => {
                const total = Math.max(dataSettings.total_used_bytes, 1);
                const pct = Math.max(Math.min((item.size_bytes / total) * 100, 100), item.size_bytes > 0 ? 4 : 0);
                return (
                  <View
                    key={item.category}
                    style={{
                      backgroundColor: item.color,
                      width: `${pct}%`,
                      height: '100%',
                      borderTopLeftRadius: idx === 0 ? 8 : 0,
                      borderBottomLeftRadius: idx === 0 ? 8 : 0,
                      borderTopRightRadius: idx === dataSettings.breakdown.length - 1 ? 8 : 0,
                      borderBottomRightRadius: idx === dataSettings.breakdown.length - 1 ? 8 : 0,
                    }}
                  />
                );
              })
            ) : (
              <View style={{ backgroundColor: colors.primary, width: '100%', height: '100%', borderRadius: 8 }} />
            )}
          </View>

          {/* Breakdown Legend */}
          <View style={styles.breakdownGrid}>
            {dataSettings.breakdown.map((item) => (
              <View key={item.category} style={styles.breakdownItem}>
                <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.legendLabel, { color: colors.mutedForeground }]} numberOfLines={1}>
                    {item.category}
                  </Text>
                  <Text style={[styles.legendValue, { color: colors.foreground }]}>
                    {item.category === 'Local App File Cache'
                      ? item.formatted_size
                      : `${item.formatted_size} (${item.count})`}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Network & Low Data Mode Section */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <View style={styles.listContainer}>
            <View style={styles.listRowToggle}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconWrap, { backgroundColor: 'rgba(59, 130, 246, 0.15)' }]}>
                  <Ionicons name="leaf-outline" size={20} color="#3B82F6" />
                </View>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={[styles.rowLabel, { color: colors.foreground }]}>Low Data Mode</Text>
                  <Text style={[styles.rowDesc, { color: colors.mutedForeground }]}>
                    Stop automatic media downloads and video or GIF autoplay; compress photo uploads more
                  </Text>
                </View>
              </View>
              <AppSwitch
                value={dataSettings.low_data_mode}
                onValueChange={(val) => updateSetting({ low_data_mode: val })}
              />
            </View>

            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <Pressable style={styles.listRowPressable} onPress={() => setActiveModal('uploadQuality')}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconWrap, { backgroundColor: 'rgba(245, 158, 11, 0.15)' }]}>
                  <Ionicons name="speedometer-outline" size={20} color="#F59E0B" />
                </View>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Photo Upload Quality</Text>
              </View>
              <View style={styles.rowRight}>
                <Text style={[styles.rowValueText, { color: colors.mutedForeground }]}>
                  {dataSettings.media_upload_quality}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
              </View>
            </Pressable>

            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <View style={styles.listRowToggle}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconWrap, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
                  <Ionicons name="images-outline" size={20} color="#10B981" />
                </View>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={[styles.rowLabel, { color: colors.foreground }]}>Save to Camera Roll</Text>
                  <Text style={[styles.rowDesc, { color: colors.mutedForeground }]}>
                    Automatically save downloaded photos and videos to device gallery
                  </Text>
                </View>
              </View>
              <AppSwitch
                value={dataSettings.save_to_photos}
                onValueChange={(val) => updateSetting({ save_to_photos: val })}
              />
            </View>
          </View>
        </View>

        {/* Media Auto-Download Section */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>AUTOMATIC MEDIA DOWNLOAD</Text>
          <View style={styles.listContainer}>
            <Pressable style={styles.listRowPressable} onPress={() => setActiveModal('photos')}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconWrap, { backgroundColor: 'rgba(255, 107, 85, 0.15)' }]}>
                  <Ionicons name="image-outline" size={20} color="#FF6B55" />
                </View>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Photos</Text>
              </View>
              <View style={styles.rowRight}>
                <Text style={[styles.rowValueText, { color: colors.mutedForeground }]}>
                  {dataSettings.auto_download_photos}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
              </View>
            </Pressable>

            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <Pressable style={styles.listRowPressable} onPress={() => setActiveModal('videos')}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconWrap, { backgroundColor: 'rgba(59, 130, 246, 0.15)' }]}>
                  <Ionicons name="videocam-outline" size={20} color="#3B82F6" />
                </View>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Videos</Text>
              </View>
              <View style={styles.rowRight}>
                <Text style={[styles.rowValueText, { color: colors.mutedForeground }]}>
                  {dataSettings.auto_download_videos}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
              </View>
            </Pressable>

            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <Pressable style={styles.listRowPressable} onPress={() => setActiveModal('documents')}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconWrap, { backgroundColor: 'rgba(245, 158, 11, 0.15)' }]}>
                  <Ionicons name="document-text-outline" size={20} color="#F59E0B" />
                </View>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Files & Documents</Text>
              </View>
              <View style={styles.rowRight}>
                <Text style={[styles.rowValueText, { color: colors.mutedForeground }]}>
                  {dataSettings.auto_download_documents}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
              </View>
            </Pressable>

            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <Pressable style={styles.listRowPressable} onPress={() => setActiveModal('voice')}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconWrap, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
                  <Ionicons name="mic-outline" size={20} color="#10B981" />
                </View>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Voice Messages</Text>
              </View>
              <View style={styles.rowRight}>
                <Text style={[styles.rowValueText, { color: colors.mutedForeground }]}>
                  {dataSettings.auto_download_voice}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
              </View>
            </Pressable>
          </View>
          <Text style={[styles.helperText, { color: colors.mutedForeground }]}>
            Choose whether media files are automatically fetched over cellular data or only on Wi-Fi.
          </Text>
        </View>

        {/* Autoplay & Streaming Section */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>STREAMING & AUTOPLAY</Text>
          <View style={styles.listContainer}>
            <Pressable style={styles.listRowPressable} onPress={() => setActiveModal('autoplayVideos')}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconWrap, { backgroundColor: 'rgba(139, 92, 246, 0.15)' }]}>
                  <Ionicons name="play-circle-outline" size={20} color="#8B5CF6" />
                </View>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Autoplay Videos</Text>
              </View>
              <View style={styles.rowRight}>
                <Text style={[styles.rowValueText, { color: colors.mutedForeground }]}>
                  {dataSettings.auto_play_videos}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
              </View>
            </Pressable>

            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <View style={styles.listRowToggle}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconWrap, { backgroundColor: 'rgba(236, 72, 153, 0.15)' }]}>
                  <Ionicons name="film-outline" size={20} color="#EC4899" />
                </View>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Autoplay GIFs & Animations</Text>
              </View>
              <AppSwitch
                value={dataSettings.auto_play_gifs}
                onValueChange={(val) => updateSetting({ auto_play_gifs: val })}
              />
            </View>
          </View>
        </View>

        {/* Data Export & Backup Section */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>DATA EXPORT & BACKUP</Text>
          <View style={styles.listContainer}>
            <Pressable style={styles.listRowPressable} onPress={handleExportData} disabled={exporting}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconWrap, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
                  <Ionicons name="cloud-download-outline" size={20} color="#10B981" />
                </View>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={[styles.rowLabel, { color: colors.foreground }]}>Export Personal Data Archive</Text>
                  <Text style={[styles.rowDesc, { color: colors.mutedForeground }]}>
                    Download a comprehensive JSON package of your profile, chats, and logs
                  </Text>
                </View>
              </View>
              {exporting ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Ionicons name="arrow-forward-circle-outline" size={22} color={colors.primary} />
              )}
            </Pressable>

            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <Pressable style={styles.listRowPressable} onPress={() => setActiveModal('retention')}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconWrap, { backgroundColor: 'rgba(59, 130, 246, 0.15)' }]}>
                  <Ionicons name="time-outline" size={20} color="#3B82F6" />
                </View>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Media Retention Period</Text>
              </View>
              <View style={styles.rowRight}>
                <Text style={[styles.rowValueText, { color: colors.mutedForeground }]}>
                  {dataSettings.keep_media_period}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
              </View>
            </Pressable>
          </View>
        </View>

        {/* Self-Destruct & Permanent Account Deletion */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: '#EF4444' }]}>ACCOUNT DELETION & RETENTION</Text>
          <View style={styles.listContainer}>
            <Pressable style={styles.listRowPressable} onPress={() => setActiveModal('awayDelete')}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconWrap, { backgroundColor: 'rgba(239, 68, 68, 0.12)' }]}>
                  <Ionicons name="timer-outline" size={20} color="#EF4444" />
                </View>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={[styles.rowLabel, { color: colors.foreground }]}>Delete If Away For</Text>
                  <Text style={[styles.rowDesc, { color: colors.mutedForeground }]}>
                    Automated background purge if inactive
                  </Text>
                </View>
              </View>
              <View style={styles.rowRight}>
                <Text style={[styles.rowValueText, { color: colors.mutedForeground }]}>
                  {user?.deleteAccountAwayFor || '6 months'}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
              </View>
            </Pressable>

            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <Pressable
              style={styles.listRowPressable}
              onPress={() => {
                setDeleteStep(user?.twoStepVerification ? 'pin' : 'confirm');
                setDeletePin('');
                setDeleteReason('');
                setDeleteError('');
                setDeleteModalVisible(true);
              }}
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconWrap, { backgroundColor: 'rgba(239, 68, 68, 0.18)' }]}>
                  <Ionicons name="trash" size={20} color="#EF4444" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowLabel, { color: '#EF4444', fontFamily: 'Inter_700Bold' }]}>
                    Delete Account Immediately
                  </Text>
                  <Text style={[styles.rowDesc, { color: colors.mutedForeground }]}>
                    Permanently delete profile, messages, active sessions, and data
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#EF4444" />
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {/* Generic Modal Selector */}
      <Modal visible={activeModal !== null} animationType="slide" transparent onRequestClose={() => setActiveModal(null)}>
        <Pressable style={styles.modalOverlay} onPress={() => setActiveModal(null)}>
          <Pressable style={[styles.modalContent, { backgroundColor: colors.background, paddingHorizontal: 0, paddingTop: 0 }]} onPress={(e) => e.stopPropagation()}>
            <ModalSheetHeader
              eyebrow="DATA & STORAGE"
              title={getModalTitle()}
              onClose={() => setActiveModal(null)}
            />

            <View style={[styles.modalBody, { paddingHorizontal: 20 }]}>
              <View style={styles.optionsContainer}>
                {getModalOptions().map((opt, idx) => (
                  <React.Fragment key={opt.value}>
                    <Pressable style={styles.optionRow} onPress={() => handleSelectModalOption(opt.value)}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.optionText, { color: colors.foreground }]}>{opt.label}</Text>
                        {opt.desc && (
                          <Text style={[styles.optionSub, { color: colors.mutedForeground }]}>{opt.desc}</Text>
                        )}
                      </View>
                      {getModalActiveValue() === opt.value && (
                        <Ionicons name="checkmark" size={20} color={colors.primary} />
                      )}
                    </Pressable>
                    {idx < getModalOptions().length - 1 && (
                      <View style={[styles.divider, { backgroundColor: colors.border, marginLeft: 16 }]} />
                    )}
                  </React.Fragment>
                ))}
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Export Data Archive Modal */}
      <Modal visible={exportModalVisible} animationType="slide" transparent onRequestClose={() => setExportModalVisible(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setExportModalVisible(false)}>
          <Pressable
            style={[styles.modalContent, { backgroundColor: colors.background, maxHeight: '85%' }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.foreground }]}>Personal Data Archive</Text>
                <Text style={[styles.modalSubtitle, { color: colors.mutedForeground }]}>
                  {exportSummary ? `Ready to save or share · ${exportSummary.formattedSize}` : 'Your exported MiniChat account data'}
                </Text>
              </View>
              <ModalCloseButton onPress={() => setExportModalVisible(false)} />
            </View>

            {exportSummary && (
              <View style={styles.exportSummaryGrid}>
                {[
                  { label: 'Chats', value: exportSummary.conversations },
                  { label: 'Messages', value: exportSummary.messages },
                  { label: 'Stories', value: exportSummary.stories },
                  { label: 'Agenda', value: exportSummary.agenda },
                  { label: 'Devices', value: exportSummary.devices },
                ].map((stat) => (
                  <View
                    key={stat.label}
                    style={[styles.exportSummaryPill, { backgroundColor: colors.card, borderColor: colors.border }]}
                  >
                    <Text style={[styles.exportSummaryVal, { color: colors.foreground }]}>{stat.value}</Text>
                    <Text style={[styles.exportSummaryLabel, { color: colors.mutedForeground }]}>{stat.label}</Text>
                  </View>
                ))}
              </View>
            )}

            <ScrollView style={styles.exportScrollBox} contentContainerStyle={{ padding: 12 }}>
              <Text style={[styles.exportCodeText, { color: colors.foreground }]}>
                {exportedData}
              </Text>
            </ScrollView>

            <View style={styles.exportActionRow}>
              <Pressable
                style={[styles.exportBtn, { backgroundColor: colors.card, borderColor: colors.border, }]}
                onPress={handleCopyExport}
              >
                <Ionicons name="copy-outline" size={18} color={colors.foreground} />
                <Text style={[styles.exportBtnText, { color: colors.foreground }]}>Copy JSON</Text>
              </Pressable>

              <Pressable
                style={[styles.exportBtn, { backgroundColor: colors.primary }]}
                onPress={handleShareExport}
              >
                <Ionicons name="share-outline" size={18} color="#FFF" />
                <Text style={[styles.exportBtnText, { color: '#FFF' }]}>Share / Download</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Delete Account Confirmation Modal */}
      <Modal visible={deleteModalVisible} animationType="slide" transparent onRequestClose={() => setDeleteModalVisible(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setDeleteModalVisible(false)}>
          <Pressable
            style={[styles.modalContent, { backgroundColor: colors.background, paddingBottom: insets.bottom + 24 }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={[styles.iconWrap, { backgroundColor: 'rgba(239, 68, 68, 0.18)' }]}>
                  <Ionicons name="warning" size={22} color="#EF4444" />
                </View>
                <Text style={[styles.modalTitle, { color: '#EF4444' }]}>Delete Account</Text>
              </View>
              <ModalCloseButton onPress={() => setDeleteModalVisible(false)} />
            </View>

            <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
              <Text style={[styles.deleteWarningText, { color: colors.foreground }]}>
                Are you absolutely sure? This action cannot be undone.
              </Text>
              <Text style={[styles.deleteSubWarning, { color: colors.mutedForeground }]}>
                • All message history and attachments will be deleted.{'\n'}
                • Your profile and status stories will be removed.{'\n'}
                • Active sessions on all devices will be terminated immediately.
              </Text>

              {user?.twoStepVerification && (
                <View style={{ marginTop: 16 }}>
                  <Text style={[styles.inputLabel, { color: colors.foreground }]}>
                    Enter Two-Step Verification PIN:
                  </Text>
                  <TextInput
                    style={[
                      styles.inputBox,
                      {
                        backgroundColor: colors.card,
                        borderColor: deleteError ? '#EF4444' : colors.border,
                        color: colors.foreground,
                      },
                    ]}
                    placeholder="Enter 6-digit PIN"
                    placeholderTextColor={colors.mutedForeground}
                    secureTextEntry
                    keyboardType="number-pad"
                    value={deletePin}
                    onChangeText={setDeletePin}
                  />
                </View>
              )}

              <View style={{ marginTop: 14 }}>
                <Text style={[styles.inputLabel, { color: colors.foreground }]}>Reason for leaving (optional):</Text>
                <TextInput
                  style={[
                    styles.inputBox,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      color: colors.foreground,
                    },
                  ]}
                  placeholder="e.g. Switching accounts, privacy concerns"
                  placeholderTextColor={colors.mutedForeground}
                  value={deleteReason}
                  onChangeText={setDeleteReason}
                />
              </View>

              {!!deleteError && (
                <Text style={{ color: '#EF4444', fontSize: 13, marginTop: 8, fontFamily: 'Inter_500Medium' }}>
                  {deleteError}
                </Text>
              )}

              <View style={{ flexDirection: 'row', gap: 12, marginTop: 24 }}>
                <Pressable
                  style={[styles.actionBtn, { backgroundColor: colors.card, borderColor: colors.border, }]}
                  onPress={() => setDeleteModalVisible(false)}
                >
                  <Text style={[styles.actionBtnText, { color: colors.foreground }]}>Cancel</Text>
                </Pressable>

                <Pressable
                  style={[styles.actionBtn, { backgroundColor: '#EF4444' }]}
                  onPress={executeDeleteAccount}
                  disabled={isDeleting}
                >
                  {isDeleting ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Text style={[styles.actionBtnText, { color: '#FFF' }]}>Permanently Delete</Text>
                  )}
                </Pressable>
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },
  heroCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    marginBottom: 24,
    overflow: 'hidden',
  },
  heroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  heroSub: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: 0.6,
  },
  heroStorageVal: {
    fontSize: 28,
    fontFamily: 'Inter_700Bold',
    marginTop: 2,
  },
  clearCacheBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
  },
  clearCacheText: {
    color: '#FFF',
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
  meterTrack: {
    height: 12,
    backgroundColor: 'rgba(150, 150, 150, 0.15)',
    borderRadius: 8,
    flexDirection: 'row',
    overflow: 'hidden',
    marginBottom: 16,
  },
  breakdownGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  breakdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '47%',
    gap: 8,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendLabel: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
  },
  legendValue: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    marginTop: 1,
  },
  sectionWrap: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    letterSpacing: 0.8,
    marginBottom: 8,
    marginLeft: 4,
  },
  cardList: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  listContainer: {},
  listDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 52,
  },
  listRowPressable: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    paddingVertical: 14,
  },
  listRowToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    paddingVertical: 14,
  },
  divider: {
    height: 1,
  },
  rowPressable: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
  },
  rowDesc: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    marginTop: 2,
  },
  rowValueText: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
  },
  helperText: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    marginTop: 6,
    marginLeft: 4,
    lineHeight: 16,
  },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  chatInfo: {
    flex: 1,
  },
  chatName: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
  },
  chatMeta: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    marginTop: 2,
  },
  chatStorageBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chatStorageText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 18,
    paddingBottom: 36,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
  },
  modalSubtitle: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    marginTop: 2,
  },
  modalBody: {
    paddingHorizontal: 16,
  },
  optionsContainer: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  optionText: {
    fontSize: 15.5,
    fontFamily: 'Inter_400Regular',
  },
  optionSub: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    marginTop: 2,
  },
  exportSummaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  exportSummaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  exportSummaryVal: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
  },
  exportSummaryLabel: {
    fontSize: 11.5,
    fontFamily: 'Inter_500Medium',
  },
  exportScrollBox: {
    maxHeight: 280,
    marginHorizontal: 16,
    backgroundColor: 'rgba(128, 128, 128, 0.08)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(128, 128, 128, 0.15)',
  },
  exportCodeText: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 11,
    lineHeight: 16,
  },
  exportActionRow: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    marginTop: 16,
  },
  exportBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
  },
  exportBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
  },
  deleteWarningText: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
    marginBottom: 6,
  },
  deleteSubWarning: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    lineHeight: 18,
    marginBottom: 8,
  },
  inputLabel: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    marginBottom: 6,
  },
  inputBox: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
  },
});
