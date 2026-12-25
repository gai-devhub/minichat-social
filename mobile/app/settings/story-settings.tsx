import React, { useEffect, useState } from 'react';
import { Text, TextInput } from '@/context/theme-context';
import { ActivityIndicator, Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UserAvatar } from '@/components/UserAvatar';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { ModalSheetHeader } from '@/components/ModalSheetHeader';
import { useAuth } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import { clearAppMediaCache, getManagedMediaCacheBytes } from '@/services/appMediaCache';

export type StatusDurationOption = 24 | 12 | 6 | 3 | 1;
export type StatusPrivacyAudience = 'My Contacts' | 'My Contacts Except...' | 'Only Share With...' | 'Nobody';
export type StatusReplyOption = 'Everyone' | 'My Contacts' | 'Nobody';
export type MediaQualityOption = 'HD Quality' | 'Standard' | 'Data Saver';
export type AutoDownloadOption = 'Wi-Fi & Cellular' | 'Wi-Fi Only' | 'Never';

interface ContactItem {
  id: string;
  name: string;
  avatar: string;
  handle: string;
}

const DURATION_OPTIONS: { value: StatusDurationOption; label: string; badge: string; desc: string }[] = [
  { value: 24, label: '24 Hours', badge: 'Standard', desc: 'Default story lifetime on modern messengers' },
  { value: 12, label: '12 Hours', badge: 'Half Day', desc: 'Ideal for daytime-only updates' },
  { value: 6, label: '6 Hours', badge: 'Quarter Day', desc: 'Great for temporary event updates' },
  { value: 3, label: '3 Hours', badge: 'Short-lived', desc: 'Quick check-ins and live alerts' },
  { value: 1, label: '1 Hour', badge: 'Flash', desc: 'Disappears 60 minutes after posting' },
];

const AUDIENCE_OPTIONS: { key: StatusPrivacyAudience; label: string; desc: string }[] = [
  { key: 'My Contacts', label: 'My Contacts', desc: 'All people in your network can view' },
  { key: 'My Contacts Except...', label: 'My Contacts Except...', desc: 'Hide status from selected contacts' },
  { key: 'Only Share With...', label: 'Only Share With...', desc: 'Share only with selected close friends' },
  { key: 'Nobody', label: 'Nobody', desc: 'Only visible to you (private drafts)' },
];

const STORAGE_KEY = 'mini_chat_status_settings_v1';

export default function StatusSettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 52);
  const { user } = useAuth();

  // Status settings state
  const [duration, setDuration] = useState<StatusDurationOption>(24);
  const [audience, setAudience] = useState<StatusPrivacyAudience>('My Contacts');
  const [excludedContactIds, setExcludedContactIds] = useState<string[]>([]);
  const [includedContactIds, setIncludedContactIds] = useState<string[]>([]);
  const [readReceipts, setReadReceipts] = useState<boolean>(true);
  const [allowComments, setAllowComments] = useState<boolean>(true);
  const [allowQuickReactions, setAllowQuickReactions] = useState<boolean>(true);
  const [allowForwarding, setAllowForwarding] = useState<boolean>(true);
  const [mediaQuality, setMediaQuality] = useState<MediaQualityOption>('HD Quality');
  const [autoDownload, setAutoDownload] = useState<AutoDownloadOption>('Wi-Fi & Cellular');
  const [autoSaveToGallery, setAutoSaveToGallery] = useState<boolean>(false);
  const [autoCleanExpiredCache, setAutoCleanExpiredCache] = useState<boolean>(true);
  const [shareToFacebook, setShareToFacebook] = useState<boolean>(false);
  const [shareToInstagram, setShareToInstagram] = useState<boolean>(false);
  const [mutedContactIds, setMutedContactIds] = useState<string[]>([]);

  // Contacts fetched from PostgreSQL database
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [isLoadingContacts, setIsLoadingContacts] = useState<boolean>(false);

  // Real measured cache display state
  const [cacheSizeMB, setCacheSizeMB] = useState<number>(0);
  const [isClearingCache, setIsClearingCache] = useState(false);

  // Active selector modal state: 'duration' | 'audience' | 'mediaQuality' | 'autoDownload' | 'muted' | null
  const [activeModal, setActiveModal] = useState<'duration' | 'audience' | 'mediaQuality' | 'autoDownload' | 'muted' | null>(null);

  // Contact picker modal for exclude/include
  const [contactPickerMode, setContactPickerMode] = useState<'exclude' | 'include' | null>(null);
  const [contactSearchQuery, setContactSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Load saved local and database settings on mount
  useEffect(() => {
    (async () => {
      // 1. Quick load from AsyncStorage cache
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.duration) setDuration(parsed.duration);
          if (parsed.audience) setAudience(parsed.audience);
          if (parsed.excludedContactIds) setExcludedContactIds(parsed.excludedContactIds);
          if (parsed.includedContactIds) setIncludedContactIds(parsed.includedContactIds);
          if (parsed.readReceipts !== undefined) setReadReceipts(parsed.readReceipts);
          setAllowComments(parsed.allowComments !== undefined ? parsed.allowComments : true);
          if (parsed.allowQuickReactions !== undefined) setAllowQuickReactions(parsed.allowQuickReactions);
          if (parsed.allowForwarding !== undefined) setAllowForwarding(parsed.allowForwarding);
          if (parsed.mediaQuality) setMediaQuality(parsed.mediaQuality);
          if (parsed.autoDownload) setAutoDownload(parsed.autoDownload);
          if (parsed.autoSaveToGallery !== undefined) setAutoSaveToGallery(parsed.autoSaveToGallery);
          if (parsed.autoCleanExpiredCache !== undefined) setAutoCleanExpiredCache(parsed.autoCleanExpiredCache);
          if (parsed.shareToFacebook !== undefined) setShareToFacebook(parsed.shareToFacebook);
          if (parsed.shareToInstagram !== undefined) setShareToInstagram(parsed.shareToInstagram);
          if (parsed.mutedContactIds) setMutedContactIds(parsed.mutedContactIds);
        }
      } catch (err) {
        console.warn('Error loading cached status settings:', err);
      }

      // 2. Measure real local cache size and fetch fresh settings + contacts from database
      getManagedMediaCacheBytes()
        .then((bytes) => setCacheSizeMB(Number((bytes / (1024 * 1024)).toFixed(1))))
        .catch(() => {});

      try {
        setIsLoadingContacts(true);
        const token = await AsyncStorage.getItem('@minichat_access_token');
        const headers: Record<string, string> = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;

        // Fetch settings from PostgreSQL database
        const settingsRes = await fetch(`${getApiBaseUrl()}/status/settings`, { headers });
        if (settingsRes.ok) {
          const data = await settingsRes.json();
          if (data.default_duration_hours) setDuration(data.default_duration_hours as StatusDurationOption);
          if (data.privacy_audience) setAudience(data.privacy_audience as StatusPrivacyAudience);
          if (data.read_receipts_enabled !== undefined) setReadReceipts(data.read_receipts_enabled);
          setAllowComments(data.allow_comments !== undefined ? data.allow_comments : true);
          if (data.allow_quick_reactions !== undefined) setAllowQuickReactions(data.allow_quick_reactions);
          if (data.allow_forwarding !== undefined) setAllowForwarding(data.allow_forwarding);
          if (data.media_quality) setMediaQuality(data.media_quality as MediaQualityOption);
          if (data.auto_download_media) setAutoDownload(data.auto_download_media as AutoDownloadOption);
          if (data.auto_save_to_gallery !== undefined) setAutoSaveToGallery(data.auto_save_to_gallery);
          if (data.auto_clean_expired_cache !== undefined) setAutoCleanExpiredCache(data.auto_clean_expired_cache);
          if (data.share_to_facebook !== undefined) setShareToFacebook(data.share_to_facebook);
          if (data.share_to_instagram !== undefined) setShareToInstagram(data.share_to_instagram);
          if (Array.isArray(data.muted_user_ids)) setMutedContactIds(data.muted_user_ids);
          if (Array.isArray(data.excluded_contact_ids)) setExcludedContactIds(data.excluded_contact_ids);
          if (Array.isArray(data.included_contact_ids)) setIncludedContactIds(data.included_contact_ids);

          // Update local cache
          const cached = await AsyncStorage.getItem(STORAGE_KEY);
          const parsed = cached ? JSON.parse(cached) : {};
          await AsyncStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({
              ...parsed,
              duration: data.default_duration_hours ?? parsed.duration ?? 24,
              audience: data.privacy_audience ?? parsed.audience ?? 'My Contacts',
              readReceipts: data.read_receipts_enabled ?? parsed.readReceipts ?? true,
              allowComments: data.allow_comments ?? parsed.allowComments ?? true,
              allowQuickReactions: data.allow_quick_reactions ?? parsed.allowQuickReactions ?? true,
              allowForwarding: data.allow_forwarding ?? parsed.allowForwarding ?? true,
              mediaQuality: data.media_quality ?? parsed.mediaQuality ?? 'HD Quality',
              autoDownload: data.auto_download_media ?? parsed.autoDownload ?? 'Wi-Fi & Cellular',
              autoSaveToGallery: data.auto_save_to_gallery ?? parsed.autoSaveToGallery ?? false,
              autoCleanExpiredCache: data.auto_clean_expired_cache ?? parsed.autoCleanExpiredCache ?? true,
              shareToFacebook: data.share_to_facebook ?? parsed.shareToFacebook ?? false,
              shareToInstagram: data.share_to_instagram ?? parsed.shareToInstagram ?? false,
              mutedContactIds: data.muted_user_ids ?? parsed.mutedContactIds ?? [],
              excludedContactIds: data.excluded_contact_ids ?? parsed.excludedContactIds ?? [],
              includedContactIds: data.included_contact_ids ?? parsed.includedContactIds ?? [],
            })
          );
        }

        // Fetch real user contacts from PostgreSQL database
        const contactsRes = await fetch(`${getApiBaseUrl()}/contacts`, { headers });
        if (contactsRes.ok) {
          const contactsData = await contactsRes.json();
          if (Array.isArray(contactsData)) {
            const mappedContacts: ContactItem[] = contactsData
              .map((row: any) => {
                const u = row.user || row;
                return {
                  id: String(row.contact_user_id || u.id),
                  name: row.nickname || u.full_name || u.username || 'User',
                  handle: u.username ? `@${String(u.username).replace(/^@/, '')}` : '',
                  avatar: u.avatar_url || '',
                };
              })
              .filter((c: ContactItem) => c.id && c.handle !== `@${user?.username}`);
            setContacts(mappedContacts);
          }
        }
      } catch (err) {
        console.warn('Error syncing status settings with database:', err);
      } finally {
        setIsLoadingContacts(false);
      }
    })();
  }, [user?.username, user?.email]);

  const saveSettings = async (overrides: Partial<{
    duration: StatusDurationOption;
    audience: StatusPrivacyAudience;
    excludedContactIds: string[];
    includedContactIds: string[];
    readReceipts: boolean;
    allowComments: boolean;
    allowQuickReactions: boolean;
    allowForwarding: boolean;
    mediaQuality: MediaQualityOption;
    autoDownload: AutoDownloadOption;
    autoSaveToGallery: boolean;
    autoCleanExpiredCache: boolean;
    shareToFacebook: boolean;
    shareToInstagram: boolean;
    mutedContactIds: string[];
  }>) => {
    try {
      const stateToSave = {
        duration,
        audience,
        excludedContactIds,
        includedContactIds,
        readReceipts,
        allowComments,
        allowQuickReactions,
        allowForwarding,
        mediaQuality,
        autoDownload,
        autoSaveToGallery,
        autoCleanExpiredCache,
        shareToFacebook,
        shareToInstagram,
        mutedContactIds,
        ...overrides,
      };
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));

      // Sync settings to PostgreSQL backend
      const token = await AsyncStorage.getItem('@minichat_access_token');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      fetch(`${getApiBaseUrl()}/status/settings`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          default_duration_hours: stateToSave.duration,
          privacy_audience: stateToSave.audience,
          read_receipts_enabled: stateToSave.readReceipts,
          allow_comments: stateToSave.allowComments,
          allow_quick_reactions: stateToSave.allowQuickReactions,
          allow_forwarding: stateToSave.allowForwarding,
          media_quality: stateToSave.mediaQuality,
          auto_download_media: stateToSave.autoDownload,
          auto_save_to_gallery: stateToSave.autoSaveToGallery,
          auto_clean_expired_cache: stateToSave.autoCleanExpiredCache,
          share_to_facebook: stateToSave.shareToFacebook,
          share_to_instagram: stateToSave.shareToInstagram,
          muted_user_ids: stateToSave.mutedContactIds,
          excluded_contact_ids: stateToSave.excludedContactIds,
          included_contact_ids: stateToSave.includedContactIds,
        }),
      }).catch((e) => console.warn('Failed to persist settings to API:', e));
    } catch (err) {
      console.warn('Error saving status settings:', err);
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  };

  const handleSelectDuration = (val: StatusDurationOption) => {
    Haptics.selectionAsync();
    setDuration(val);
    saveSettings({ duration: val });
    setActiveModal(null);
    showToast(`Status lifetime set to ${val} hours`);
  };

  const handleSelectAudience = (aud: StatusPrivacyAudience) => {
    Haptics.selectionAsync();
    setAudience(aud);
    saveSettings({ audience: aud });
    setActiveModal(null);
    if (aud === 'My Contacts Except...') {
      setContactPickerMode('exclude');
    } else if (aud === 'Only Share With...') {
      setContactPickerMode('include');
    }
  };

  const handleClearCache = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert(
      'Clear Status Cache',
      'This will delete cached status media files to free up space. Your active stories will not be deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear Cache',
          style: 'destructive',
          onPress: async () => {
            setIsClearingCache(true);
            try {
              await clearAppMediaCache();
              const remainingBytes = await getManagedMediaCacheBytes();
              const nextMB = Number((remainingBytes / (1024 * 1024)).toFixed(1));
              setCacheSizeMB(nextMB);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              showToast(`Status media cache cleared (${nextMB.toFixed(1)} MB)`);
            } catch (err) {
              console.warn('Error clearing status cache:', err);
              showToast('Could not clear all cached files');
            } finally {
              setIsClearingCache(false);
            }
          },
        },
      ]
    );
  };

  const filteredContacts = contacts.filter(
    (c) =>
      c.name.toLowerCase().includes(contactSearchQuery.toLowerCase()) ||
      c.handle.toLowerCase().includes(contactSearchQuery.toLowerCase())
  );

  const getAudienceDisplayValue = () => {
    if (audience === 'My Contacts Except...') {
      return excludedContactIds.length > 0 ? `Except ${excludedContactIds.length}` : 'Except...';
    }
    if (audience === 'Only Share With...') {
      return includedContactIds.length > 0 ? `${includedContactIds.length} Contacts` : 'Share With...';
    }
    return audience;
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContainer,
          { paddingBottom: insets.bottom + 48 },
        ]}
      >
        {/* Section 1: Privacy & Lifetime */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>STATUS PRIVACY</Text>
          <View style={styles.listContainer}>
            {/* Status Duration / Lifetime Flex Row */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setActiveModal('duration');
              }}
              style={({ pressed }) => [
                styles.flexRow,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <Text style={[styles.rowLabel, { color: colors.foreground }]}>Status Lifetime</Text>
              <View style={styles.rowRight}>
                <Text style={[styles.rowValue, { color: colors.mutedForeground }]}>{duration} Hours</Text>
                <Ionicons name="chevron-forward" size={17} color={colors.mutedForeground} />
              </View>
            </Pressable>

            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            {/* Who Can See My Status Flex Row */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setActiveModal('audience');
              }}
              style={({ pressed }) => [
                styles.flexRow,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <Text style={[styles.rowLabel, { color: colors.foreground }]}>Who Can See My Status</Text>
              <View style={styles.rowRight}>
                <Text style={[styles.rowValue, { color: colors.mutedForeground }]}>{getAudienceDisplayValue()}</Text>
                <Ionicons name="chevron-forward" size={17} color={colors.mutedForeground} />
              </View>
            </Pressable>
          </View>
          <Text style={[styles.helperText, { color: colors.mutedForeground }]}>
            Statuses disappear after the selected hourly duration instead of days.
          </Text>
        </View>

        {/* Section 2: Interactions & Receipts */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>INTERACTIONS & RECEIPTS</Text>
          <View style={styles.listContainer}>
            {/* Read / View Receipts */}
            <View style={styles.flexRow}>
              <View style={styles.rowInfoLeft}>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Status View Receipts</Text>
              </View>
              <Switch
                value={readReceipts}
                onValueChange={(val) => {
                  Haptics.selectionAsync();
                  setReadReceipts(val);
                  saveSettings({ readReceipts: val });
                }}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            {/* Quick Reactions */}
            <View style={styles.flexRow}>
              <View style={styles.rowInfoLeft}>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Quick Emoji Reactions</Text>
              </View>
              <Switch
                value={allowQuickReactions}
                onValueChange={(val) => {
                  Haptics.selectionAsync();
                  setAllowQuickReactions(val);
                  saveSettings({ allowQuickReactions: val });
                }}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            {/* Allow Comments Switch */}
            <View style={styles.flexRow}>
              <View style={styles.rowInfoLeft}>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Allow Comments</Text>
              </View>
              <Switch
                value={allowComments}
                onValueChange={(val) => {
                  Haptics.selectionAsync();
                  setAllowComments(val);
                  saveSettings({ allowComments: val });
                }}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            {/* Allow Forwarding */}
            <View style={styles.flexRow}>
              <View style={styles.rowInfoLeft}>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Allow Story Forwarding</Text>
              </View>
              <Switch
                value={allowForwarding}
                onValueChange={(val) => {
                  Haptics.selectionAsync();
                  setAllowForwarding(val);
                  saveSettings({ allowForwarding: val });
                }}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>
          <Text style={[styles.helperText, { color: colors.mutedForeground }]}>
            If view receipts are disabled, you won't see who viewed your status either.
          </Text>
        </View>

        {/* Section 3: Media Quality & Data */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>MEDIA & STORAGE</Text>
          <View style={styles.listContainer}>
            {/* Upload Quality */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setActiveModal('mediaQuality');
              }}
              style={({ pressed }) => [
                styles.flexRow,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <Text style={[styles.rowLabel, { color: colors.foreground }]}>Media Upload Quality</Text>
              <View style={styles.rowRight}>
                <Text style={[styles.rowValue, { color: colors.mutedForeground }]}>{mediaQuality}</Text>
                <Ionicons name="chevron-forward" size={17} color={colors.mutedForeground} />
              </View>
            </Pressable>

            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            {/* Auto-Download */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setActiveModal('autoDownload');
              }}
              style={({ pressed }) => [
                styles.flexRow,
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              <Text style={[styles.rowLabel, { color: colors.foreground }]}>Auto-Download Media</Text>
              <View style={styles.rowRight}>
                <Text style={[styles.rowValue, { color: colors.mutedForeground }]}>{autoDownload}</Text>
                <Ionicons name="chevron-forward" size={17} color={colors.mutedForeground} />
              </View>
            </Pressable>

            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            {/* Save to Gallery */}
            <View style={styles.flexRow}>
              <View style={styles.rowInfoLeft}>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Save to Camera Roll</Text>
              </View>
              <Switch
                value={autoSaveToGallery}
                onValueChange={(val) => {
                  Haptics.selectionAsync();
                  setAutoSaveToGallery(val);
                  saveSettings({ autoSaveToGallery: val });
                }}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            {/* Auto Clean Expired Cache */}
            <View style={styles.flexRow}>
              <View style={styles.rowInfoLeft}>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Auto-Clean Expired Cache</Text>
              </View>
              <Switch
                value={autoCleanExpiredCache}
                onValueChange={(val) => {
                  Haptics.selectionAsync();
                  setAutoCleanExpiredCache(val);
                  saveSettings({ autoCleanExpiredCache: val });
                }}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            {/* Clear Status Cache Button */}
            <View style={styles.flexRow}>
              <View style={styles.rowInfoLeft}>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Cached Media</Text>
                <Text style={[styles.subValue, { color: colors.mutedForeground }]}>
                  {cacheSizeMB > 0 ? `${cacheSizeMB.toFixed(1)} MB` : 'Empty'}
                </Text>
              </View>
              <Pressable
                onPress={handleClearCache}
                disabled={cacheSizeMB === 0 || isClearingCache}
                style={({ pressed }) => [
                  styles.clearBtn,
                  {
                    backgroundColor: cacheSizeMB > 0 ? colors.primary : colors.card,
                    opacity: pressed ? 0.8 : cacheSizeMB === 0 ? 0.5 : 1,
                  },
                ]}
              >
                {isClearingCache ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text
                    style={[
                      styles.clearBtnText,
                      { color: cacheSizeMB > 0 ? '#FFFFFF' : colors.mutedForeground },
                    ]}
                  >
                    Clear
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>

        {/* Section 4: Cross-Platform Story Sharing */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>CROSS-PLATFORM SHARING</Text>
          <View style={styles.listContainer}>
            <View style={styles.flexRow}>
              <Text style={[styles.rowLabel, { color: colors.foreground }]}>Facebook Story</Text>
              <Switch
                value={shareToFacebook}
                onValueChange={(val) => {
                  Haptics.selectionAsync();
                  setShareToFacebook(val);
                  saveSettings({ shareToFacebook: val });
                }}
                trackColor={{ false: colors.border, true: '#1877F2' }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <View style={styles.flexRow}>
              <Text style={[styles.rowLabel, { color: colors.foreground }]}>Instagram Story</Text>
              <Switch
                value={shareToInstagram}
                onValueChange={(val) => {
                  Haptics.selectionAsync();
                  setShareToInstagram(val);
                  saveSettings({ shareToInstagram: val });
                }}
                trackColor={{ false: colors.border, true: '#E1306C' }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>
        </View>

        {/* Section 5: Muted Statuses */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>MUTED STATUSES</Text>
          <View style={styles.listContainer}>
            <Pressable
              style={({ pressed }) => [styles.flexRow, pressed && { opacity: 0.7 }]}
              onPress={() => {
                Haptics.selectionAsync();
                setActiveModal('muted');
              }}
            >
              <Text style={[styles.rowLabel, { color: colors.foreground }]}>Muted Contacts</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={[styles.rowValue, { color: colors.mutedForeground }]}>
                  {mutedContactIds.length === 0 ? 'None' : `${mutedContactIds.length} muted`}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
              </View>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {/* Floating Toast Notification */}
      {toastMessage && (
        <View style={[styles.toastContainer, { backgroundColor: colors.foreground }]}>
          <Ionicons name="checkmark-circle" size={18} color={colors.background} />
          <Text style={[styles.toastText, { color: colors.background }]}>{toastMessage}</Text>
        </View>
      )}

      {/* Modern Selection Modal (Matching Privacy Settings Modal Pattern) */}
      <Modal
        visible={activeModal !== null}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setActiveModal(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setActiveModal(null)}>
          <Pressable style={[styles.modalCard, { backgroundColor: colors.background }]} onPress={(e) => e.stopPropagation()}>
            <ModalSheetHeader
              eyebrow="STORY SETTINGS"
              title={
                activeModal === 'duration'
                  ? 'Status Lifetime'
                  : activeModal === 'audience'
                    ? 'Who Can See My Status'
                    : activeModal === 'mediaQuality'
                      ? 'Media Upload Quality'
                      : activeModal === 'autoDownload'
                        ? 'Auto-Download Media'
                        : 'Muted Contacts'
              }
              onClose={() => setActiveModal(null)}
            />

            <View style={[styles.modalBody, { paddingHorizontal: 20 }]}>
              {activeModal === 'muted' && (
                <View style={styles.optionsList}>
                  {contacts.length === 0 ? (
                    <Text style={[styles.modalOptionSubtitle, { color: colors.mutedForeground, textAlign: 'center', paddingVertical: 20 }]}>
                      No contacts found yet.
                    </Text>
                  ) : (
                    contacts.map((c, idx) => {
                      const isMuted = mutedContactIds.includes(c.id);
                      return (
                        <React.Fragment key={c.id}>
                          <Pressable
                            style={styles.modalOptionRow}
                            onPress={() => {
                              Haptics.selectionAsync();
                              const next = isMuted
                                ? mutedContactIds.filter((id) => id !== c.id)
                                : [...mutedContactIds, c.id];
                              setMutedContactIds(next);
                              saveSettings({ mutedContactIds: next });
                            }}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                              <UserAvatar name={c.name} url={c.avatar || undefined} size={34} />
                              <View style={{ flex: 1 }}>
                                <Text style={[styles.modalOptionTitle, { color: colors.foreground }]}>{c.name}</Text>
                                {c.handle ? (
                                  <Text style={[styles.modalOptionSubtitle, { color: colors.mutedForeground }]}>{c.handle}</Text>
                                ) : null}
                              </View>
                            </View>
                            <Text style={{ fontFamily: 'Inter_600SemiBold', fontSize: 13, color: isMuted ? '#EF4444' : colors.primary }}>
                              {isMuted ? 'Unmute' : 'Mute'}
                            </Text>
                          </Pressable>
                          {idx < contacts.length - 1 && (
                            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </View>
              )}
              {/* 1. Duration Options */}
              {activeModal === 'duration' && (
                <View style={styles.optionsList}>
                  {DURATION_OPTIONS.map((item, idx) => (
                    <React.Fragment key={item.value}>
                      <Pressable
                        style={styles.modalOptionRow}
                        onPress={() => handleSelectDuration(item.value)}
                      >
                        <View style={styles.modalOptionTextWrap}>
                          <Text style={[styles.modalOptionTitle, { color: colors.foreground }]}>{item.label}</Text>
                          <Text style={[styles.modalOptionSubtitle, { color: colors.mutedForeground }]}>{item.desc}</Text>
                        </View>
                        {duration === item.value && (
                          <Ionicons name="checkmark" size={20} color={colors.primary} />
                        )}
                      </Pressable>
                      {idx < DURATION_OPTIONS.length - 1 && (
                        <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
                      )}
                    </React.Fragment>
                  ))}
                </View>
              )}

              {/* 2. Audience Options */}
              {activeModal === 'audience' && (
                <View style={styles.optionsList}>
                  {AUDIENCE_OPTIONS.map((opt, idx) => (
                    <React.Fragment key={opt.key}>
                      <Pressable
                        style={styles.modalOptionRow}
                        onPress={() => handleSelectAudience(opt.key)}
                      >
                        <View style={styles.modalOptionTextWrap}>
                          <Text style={[styles.modalOptionTitle, { color: colors.foreground }]}>{opt.label}</Text>
                          <Text style={[styles.modalOptionSubtitle, { color: colors.mutedForeground }]}>{opt.desc}</Text>
                        </View>
                        <View style={styles.modalOptionRight}>
                          {(opt.key === 'My Contacts Except...' || opt.key === 'Only Share With...') && (
                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                Haptics.selectionAsync();
                                setActiveModal(null);
                                setContactPickerMode(opt.key === 'My Contacts Except...' ? 'exclude' : 'include');
                              }}
                              style={[styles.editPill, { backgroundColor: colors.card }]}
                            >
                              <Text style={[styles.editPillText, { color: colors.primary }]}>Edit</Text>
                            </Pressable>
                          )}
                          {audience === opt.key && (
                            <Ionicons name="checkmark" size={20} color={colors.primary} />
                          )}
                        </View>
                      </Pressable>
                      {idx < AUDIENCE_OPTIONS.length - 1 && (
                        <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
                      )}
                    </React.Fragment>
                  ))}
                </View>
              )}

              {/* 3. Media Quality Options */}
              {activeModal === 'mediaQuality' && (
                <View style={styles.optionsList}>
                  {(['HD Quality', 'Standard', 'Data Saver'] as MediaQualityOption[]).map((opt, idx, arr) => (
                    <React.Fragment key={opt}>
                      <Pressable
                        style={styles.modalOptionRow}
                        onPress={() => {
                          Haptics.selectionAsync();
                          setMediaQuality(opt);
                          saveSettings({ mediaQuality: opt });
                          setActiveModal(null);
                        }}
                      >
                        <Text style={[styles.modalOptionTitle, { color: colors.foreground }]}>{opt}</Text>
                        {mediaQuality === opt && (
                          <Ionicons name="checkmark" size={20} color={colors.primary} />
                        )}
                      </Pressable>
                      {idx < arr.length - 1 && (
                        <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
                      )}
                    </React.Fragment>
                  ))}
                </View>
              )}

              {/* 5. Auto Download Options */}
              {activeModal === 'autoDownload' && (
                <View style={styles.optionsList}>
                  {(['Wi-Fi & Cellular', 'Wi-Fi Only', 'Never'] as AutoDownloadOption[]).map((opt, idx, arr) => (
                    <React.Fragment key={opt}>
                      <Pressable
                        style={styles.modalOptionRow}
                        onPress={() => {
                          Haptics.selectionAsync();
                          setAutoDownload(opt);
                          saveSettings({ autoDownload: opt });
                          setActiveModal(null);
                        }}
                      >
                        <Text style={[styles.modalOptionTitle, { color: colors.foreground }]}>{opt}</Text>
                        {autoDownload === opt && (
                          <Ionicons name="checkmark" size={20} color={colors.primary} />
                        )}
                      </Pressable>
                      {idx < arr.length - 1 && (
                        <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
                      )}
                    </React.Fragment>
                  ))}
                </View>
              )}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Bottom Sheet Contact Picker Modal */}
      <Modal
        visible={contactPickerMode !== null}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setContactPickerMode(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setContactPickerMode(null)}>
          <Pressable
            style={[
              styles.contactPickerCard,
              {
                backgroundColor: colors.background,
                maxHeight: '85%',
                paddingBottom: Math.max(insets.bottom, 20),
              },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <View style={styles.modalHeaderBorder}>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setContactPickerMode(null);
                }}
                style={styles.modalHeaderBtn}
                hitSlop={8}
              >
                <Text style={[styles.modalHeaderCancel, { color: colors.mutedForeground, fontFamily: colors.systemFontFamilyBold }]}>
                  Cancel
                </Text>
              </Pressable>
              <Text style={[styles.modalHeaderTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
                {contactPickerMode === 'exclude' ? 'Hide Status From' : 'Share Status With'}
              </Text>
              <Pressable
                onPress={() => {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  saveSettings({
                    excludedContactIds,
                    includedContactIds,
                  });
                  setContactPickerMode(null);
                  showToast(
                    contactPickerMode === 'exclude'
                      ? `${excludedContactIds.length} contact(s) hidden`
                      : `${includedContactIds.length} contact(s) selected`
                  );
                }}
                style={[styles.modalHeaderBtn, styles.modalHeaderDoneBtn, { backgroundColor: colors.primary }]}
                hitSlop={8}
              >
                <Text style={[styles.modalHeaderDoneText, { color: colors.primaryForeground, fontFamily: colors.systemFontFamilyBold }]}>
                  Done
                </Text>
              </Pressable>
            </View>

            {/* Search Input */}
            <View style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name="search" size={18} color={colors.mutedForeground} />
              <TextInput
                placeholder="Search contacts..."
                placeholderTextColor={colors.mutedForeground}
                value={contactSearchQuery}
                onChangeText={setContactSearchQuery}
                style={[styles.searchInput, { color: colors.foreground }]}
                clearButtonMode="while-editing"
              />
            </View>

            {/* Contacts List from Database */}
            {isLoadingContacts ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator size="small" color={colors.primary} />
              </View>
            ) : (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.modalScroll}
              >
                {filteredContacts.map((contact) => {
                  const isChecked =
                    contactPickerMode === 'exclude'
                      ? excludedContactIds.includes(contact.id)
                      : includedContactIds.includes(contact.id);

                  return (
                    <Pressable
                      key={contact.id}
                      onPress={() => {
                        Haptics.selectionAsync();
                        if (contactPickerMode === 'exclude') {
                          setExcludedContactIds((prev) =>
                            prev.includes(contact.id)
                              ? prev.filter((id) => id !== contact.id)
                              : [...prev, contact.id]
                          );
                        } else {
                          setIncludedContactIds((prev) =>
                            prev.includes(contact.id)
                              ? prev.filter((id) => id !== contact.id)
                              : [...prev, contact.id]
                          );
                        }
                      }}
                      style={({ pressed }) => [
                        styles.contactPickerRow,
                        {
                          backgroundColor: pressed ? colors.card : 'transparent',
                          borderBottomColor: colors.border,
                        },
                      ]}
                    >
                      <UserAvatar
                        url={contact.avatar}
                        name={contact.name}
                        size={44}
                        shape="squircle"
                        style={{ marginRight: 12 }}
                      />
                      <View style={styles.contactPickerInfo}>
                        <Text style={[styles.contactPickerName, { color: colors.foreground }]}>
                          {contact.name}
                        </Text>
                        <Text style={[styles.contactPickerHandle, { color: colors.mutedForeground }]}>
                          {contact.handle}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.checkboxCircle,
                          {
                            borderColor: isChecked ? colors.primary : colors.border,
                            backgroundColor: isChecked ? colors.primary : 'transparent',
                          },
                        ]}
                      >
                        {isChecked && <Ionicons name="checkmark" size={14} color={colors.primaryForeground} />}
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContainer: {
    paddingVertical: 12,
  },
  sectionWrap: {
    marginTop: 20,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 1.2,
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  listContainer: {
    // Clean list container
  },
  flexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 4,
  },
  rowInfoLeft: {
    flex: 1,
    paddingRight: 10,
  },
  rowLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15.5,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowValue: {
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
  },
  subValue: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    marginTop: 2,
  },
  listDivider: {
    height: StyleSheet.hairlineWidth,
  },
  helperText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    paddingHorizontal: 4,
    marginTop: 8,
    lineHeight: 17,
  },
  clearBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
    minWidth: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearBtnText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12.5,
  },
  toastContainer: {
    position: 'absolute',
    bottom: 34,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
    zIndex: 9999,
  },
  toastText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 0,
    paddingBottom: 32,
    paddingHorizontal: 0,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    letterSpacing: -0.2,
  },
  modalBody: {
    gap: 8,
  },
  optionsList: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  modalOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 4,
  },
  modalOptionTextWrap: {
    flex: 1,
    paddingRight: 10,
  },
  modalOptionTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15.5,
  },
  modalOptionSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
    marginTop: 2,
  },
  modalOptionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  editPillText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  modalScreen: {
    flex: 1,
  },
  contactPickerCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  modalHandleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  modalHandle: {
    width: 38,
    height: 5,
    borderRadius: 2.5,
  },
  modalHeaderBorder: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  modalHeaderBtn: {
    minWidth: 64,
  },
  modalHeaderCancel: {
    fontSize: 15,
  },
  modalHeaderTitle: {
    fontSize: 17,
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  modalHeaderDoneBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalHeaderDoneText: {
    fontSize: 13,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    padding: 0,
  },
  loadingWrap: {
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: {
    paddingHorizontal: 16,
  },
  contactPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  contactPickerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
  },
  contactPickerInfo: {
    flex: 1,
  },
  contactPickerName: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
    marginBottom: 2,
  },
  contactPickerHandle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12.5,
  },
  checkboxCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
