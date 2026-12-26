import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { SegmentedFilter } from '@/components/SegmentedFilter';
import { Text, TextInput, useThemePreference } from '@/context/theme-context';
import { useChat } from '@/context/chat-context';
import { MiniChatAppIcon, resolveAppIconId } from '@/components/AppIcons';
import { useActiveOccasion } from '@/components/SeasonalDecor';
import { useColors } from '@/hooks/useColors';
import { useTranslation } from '@/i18n/translations';
import {
  createChannel,
  discoverCommunities,
  joinByInviteCode,
  subscribeCommunity,
  type DiscoverCommunity,
} from '@/services/socialService';
import { preloadImages } from '@/services/mediaPreload';
import { uploadMediaFile } from '@/services/uploadService';

const CHANNEL_TONES = [
  { id: 'blue', color: '#3B82F6' },
  { id: 'coral', color: '#F05A47' },
  { id: 'mint', color: '#10B981' },
  { id: 'gold', color: '#F59E0B' },
  { id: 'purple', color: '#8B5CF6' },
] as const;

const CHANNEL_CATEGORIES = [
  'Tech',
  'News',
  'Lifestyle',
  'Music',
  'Education',
  'Business',
  'Community',
] as const;

export default function ChannelsScreen() {
  const colors = useColors();
  const { t } = useTranslation();
  const { refreshChatsFromDatabase, registerStatusListener } = useChat();
  const { systemPrefs } = useThemePreference();
  const activeOccasion = useActiveOccasion();
  const resolvedAppIcon = resolveAppIconId(
    systemPrefs.appIcon ?? 'auto',
    activeOccasion?.id ?? null,
  );
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [channelFilter, setChannelFilter] = useState<'all' | 'subscribed' | 'discover'>('all');
  const [items, setItems] = useState<DiscoverCommunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    if (channelFilter === 'subscribed') {
      return items.filter((item) => item.is_member);
    }
    if (channelFilter === 'discover') {
      return items
        .filter((item) => item.is_public)
        .sort((a, b) => Number(a.is_member) - Number(b.is_member));
    }
    return items;
  }, [items, channelFilter]);

  const [createVisible, setCreateVisible] = useState(false);
  const [createStep, setCreateStep] = useState<1 | 2>(1);
  const [joinVisible, setJoinVisible] = useState(false);
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('Community');
  const [channelTone, setChannelTone] = useState<string>('blue');
  const [channelAvatarUri, setChannelAvatarUri] = useState<string | undefined>();
  const [channelAvatarPreview, setChannelAvatarPreview] = useState<string | undefined>();
  const [channelCoverUri, setChannelCoverUri] = useState<string | undefined>();
  const [channelCoverPreview, setChannelCoverPreview] = useState<string | undefined>();
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [isPublic, setIsPublic] = useState(true);
  const [allowComments, setAllowComments] = useState(true);
  const [allowMedia, setAllowMedia] = useState(true);
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const resetCreateForm = () => {
    setCreateVisible(false);
    setCreateStep(1);
    setName('');
    setHandle('');
    setDescription('');
    setCategory('Community');
    setChannelTone('blue');
    setChannelAvatarUri(undefined);
    setChannelAvatarPreview(undefined);
    setChannelCoverUri(undefined);
    setChannelCoverPreview(undefined);
    setIsPublic(true);
    setAllowComments(true);
    setAllowMedia(true);
  };

  const handlePickChannelAvatar = async () => {
    Haptics.selectionAsync();
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!res.canceled && res.assets.length > 0) {
        const localUri = res.assets[0].uri;
        setChannelAvatarPreview(localUri);
        setChannelAvatarUri(localUri);
        setUploadingAvatar(true);
        try {
          const uploaded = await uploadMediaFile(localUri, { folder: 'avatars' });
          setChannelAvatarUri(uploaded);
        } catch {
          Alert.alert('Upload failed', 'Could not upload channel photo. Please try again.');
        } finally {
          setUploadingAvatar(false);
        }
      }
    } catch {
      Alert.alert('Photo Library', 'Could not open photo library.');
    }
  };

  const handlePickChannelCover = async () => {
    Haptics.selectionAsync();
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.85,
      });
      if (!res.canceled && res.assets.length > 0) {
        const localUri = res.assets[0].uri;
        setChannelCoverPreview(localUri);
        setChannelCoverUri(localUri);
        setUploadingCover(true);
        try {
          const uploaded = await uploadMediaFile(localUri, { folder: 'avatars' });
          setChannelCoverUri(uploaded);
        } catch {
          Alert.alert('Upload failed', 'Could not upload cover image. Please try again.');
        } finally {
          setUploadingCover(false);
        }
      }
    } catch {
      Alert.alert('Cover Image', 'Could not open photo library.');
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await discoverCommunities(query, 'channel');
      const channelsOnly = data.filter((item) => item.conversation_type === 'channel');
      setItems(channelsOnly);
      preloadImages(
        channelsOnly.map((ch) => ch.avatar_url),
        32,
      );
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    void load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void discoverCommunities(query, 'channel')
        .then((data) => {
          const channelsOnly = data.filter((item) => item.conversation_type === 'channel');
          setItems(channelsOnly);
        })
        .catch(() => {});
    }, [query]),
  );

  useEffect(() => {
    return registerStatusListener((event) => {
      if (event?.type === 'channel_membership_updated' && event.conversation_id) {
        const targetId = String(event.conversation_id);
        const nextCount = Number(event.member_count);
        if (!Number.isNaN(nextCount)) {
          setItems((prev) =>
            prev.map((item) =>
              item.id === targetId ? { ...item, member_count: nextCount } : item,
            ),
          );
        }
      }
    });
  }, [registerStatusListener]);

  const handleJoin = async (item: DiscoverCommunity) => {
    if (item.is_member) {
      await refreshChatsFromDatabase();
      router.push(`/chat/${item.id}` as any);
      return;
    }
    setBusyId(item.id);
    try {
      const conv = await subscribeCommunity(item.id);
      await Promise.all([load(), refreshChatsFromDatabase()]);
      router.push(`/chat/${conv.id}` as any);
    } catch (err: any) {
      Alert.alert('Could not join', err?.message || 'Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreate = async () => {
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    try {
      const fullDesc = [category ? `[${category}]` : '', description.trim()].filter(Boolean).join(' ');
      const conv = await createChannel({
        name: name.trim(),
        handle: handle.trim().replace(/^@/, '') || undefined,
        description: fullDesc || undefined,
        avatar_url: channelAvatarUri,
        cover_url: channelCoverUri,
        avatar_tone: channelTone,
        is_public: isPublic,
        allow_comments: allowComments,
        media_sharing: allowMedia,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      resetCreateForm();
      await Promise.all([load(), refreshChatsFromDatabase()]);
      router.push(`/chat/${conv.id}` as any);
    } catch (err: any) {
      Alert.alert('Could not create', err?.message || 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinByCode = async () => {
    if (!inviteCode.trim()) return;
    setSubmitting(true);
    try {
      const conv = await joinByInviteCode(inviteCode.trim());
      setJoinVisible(false);
      setInviteCode('');
      await Promise.all([load(), refreshChatsFromDatabase()]);
      router.push(`/chat/${conv.id}` as any);
    } catch (err: any) {
      Alert.alert('Invite not found', err?.message || 'Check the invite code or @handle.');
    } finally {
      setSubmitting(false);
    }
  };

  const compact = colors.compactUi;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, compact && { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 4 }]}>
        <View>
          <Text style={[styles.eyebrow, { color: colors.primary }]}>BROADCAST &amp; UPDATES</Text>
          <Text style={[styles.title, compact && { fontSize: 24, marginTop: 0 }, { color: colors.foreground }]}>
            {t('channels.title')}
          </Text>
        </View>
        <View style={[styles.headerActions, compact && { gap: 6 }]}>
          <Pressable
            style={[styles.iconBtn, compact && { width: 34, height: 34, borderRadius: 17 }, { backgroundColor: colors.card }]}
            onPress={() => setJoinVisible(true)}
          >
            <Ionicons name="link-outline" size={compact ? 17 : 20} color={colors.primary} />
          </Pressable>
          <Pressable
            style={[styles.iconBtn, compact && { width: 34, height: 34, borderRadius: 17 }, { backgroundColor: colors.primary }]}
            onPress={() => setCreateVisible(true)}
          >
            <Ionicons name="megaphone-outline" size={compact ? 17 : 20} color="#fff" />
          </Pressable>
        </View>
      </View>

      <View style={[styles.searchFilterRow, compact && { paddingHorizontal: 12, marginTop: 4, marginBottom: 8, gap: 8 }]}>
        <View
          style={[
            styles.searchBox,
            compact && { height: 36, borderRadius: 10, paddingHorizontal: 10, gap: 6 },
            { backgroundColor: colors.card },
          ]}
        >
          <Ionicons name="search-outline" size={compact ? 16 : 18} color={colors.mutedForeground} />
          <TextInput
            style={[styles.searchInput, compact && { fontSize: 13 }, { color: colors.foreground }]}
            value={query}
            onChangeText={setQuery}
            placeholder={t('channels.searchPlaceholder')}
            placeholderTextColor={colors.mutedForeground}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={16} color={colors.mutedForeground} />
            </Pressable>
          )}
        </View>
        <SegmentedFilter<'all' | 'subscribed' | 'discover'>
          value={channelFilter}
          onChange={setChannelFilter}
          align="right"
          accessibilityLabel="Filter channels"
          options={[
            { key: 'all', label: t('common.all'), badge: items.length },
            { key: 'subscribed', label: 'Subscribed', badge: items.filter((i) => i.is_member).length },
            { key: 'discover', label: 'Discover', badge: items.filter((i) => i.is_public).length },
          ]}
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <View style={[styles.emptyIconCircle, { backgroundColor: colors.card }]}>
                <Ionicons name="megaphone" size={30} color={colors.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
                {query.trim() ? t('channels.notFoundTitle') : t('channels.emptyTitle')}
              </Text>
              <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
                {t('channels.emptySubtitle')}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              disabled={busyId === item.id}
              onPress={() => void handleJoin(item)}
              style={({ pressed }) => [
                styles.listRow,
                compact && { paddingHorizontal: 12, gap: 10 },
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
            >
              {item.conversation_type === 'channel' &&
              (item.handle?.toLowerCase() === 'minichat' ||
                item.name.trim().toLowerCase() === 'minichat updates') ? (
                <MiniChatAppIcon iconId={resolvedAppIcon} size={compact ? 36 : 42} />
              ) : (
                <View
                  style={[
                    styles.badgeIcon,
                    compact && { width: 36, height: 36, borderRadius: 18 },
                    { backgroundColor: colors.primary + '22' },
                  ]}
                >
                  <Ionicons
                    name={item.conversation_type === 'channel' ? 'megaphone' : 'people'}
                    size={compact ? 17 : 20}
                    color={colors.primary}
                  />
                </View>
              )}
              <View style={[styles.listRowBody, compact && { paddingVertical: 8 }, { borderBottomColor: colors.border }]}>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text style={[styles.cardTitle, compact && { fontSize: 14 }, { color: colors.foreground }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={[styles.cardMeta, compact && { fontSize: 11.5, marginTop: 1 }, { color: colors.mutedForeground }]} numberOfLines={1}>
                    {item.handle ? `@${item.handle} · ` : ''}
                    {item.member_count}{' '}
                    {item.conversation_type === 'channel'
                      ? item.member_count === 1
                        ? 'subscriber'
                        : t('channels.subscribers')
                      : item.member_count === 1
                        ? 'member'
                        : t('channels.members')}
                  </Text>
                </View>
                {!item.is_member && (
                  <Pressable
                    disabled={busyId === item.id}
                    onPress={() => void handleJoin(item)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Subscribe to ${item.name}`}
                    style={({ pressed }) => [
                      styles.subscribeIconBtn,
                      { opacity: pressed ? 0.6 : 1 },
                    ]}
                  >
                    {busyId === item.id ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <Ionicons
                        name="notifications-outline"
                        size={compact ? 20 : 22}
                        color={colors.primary}
                      />
                    )}
                  </Pressable>
                )}
              </View>
            </Pressable>
          )}
        />
      )}

      {/* System Bottom-Sheet Drawer: 2-Step Broadcast Channel Creator */}
      <Modal visible={createVisible} transparent animationType="slide" onRequestClose={resetCreateForm}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={resetCreateForm} />
          <View
            style={[
              styles.modalContent,
              {
                backgroundColor: colors.background,
                height: '71%',
                maxHeight: '81%',
                paddingTop: createStep === 1 ? 0 : 18,
                paddingBottom: 0,
                overflow: 'hidden',
              },
            ]}
          >
            {createStep === 2 && (
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: colors.foreground }]}>
                  Channel Settings
                </Text>
                <ModalCloseButton onPress={resetCreateForm} />
              </View>
            )}

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) + 76 }}
            >
              {createStep === 1 ? (
                <View>
                  {/* Full-Bleed Cover Banner + Overlapping Squircle Channel Avatar */}
                  <View style={{ marginBottom: 42 }}>
                    <Pressable
                      onPress={() => void handlePickChannelCover()}
                      disabled={uploadingCover}
                      style={{ height: 146, width: '100%', overflow: 'hidden', position: 'relative' }}
                    >
                      {channelCoverPreview ? (
                        <>
                          <Image source={{ uri: channelCoverPreview }} style={StyleSheet.absoluteFill} contentFit="cover" />
                          <LinearGradient
                            colors={['rgba(0,0,0,0.48)', 'rgba(0,0,0,0.12)', 'rgba(0,0,0,0.34)']}
                            style={StyleSheet.absoluteFill}
                          />
                        </>
                      ) : (
                        <LinearGradient
                          colors={[
                            (CHANNEL_TONES.find((t) => t.id === channelTone)?.color || colors.primary) + '40',
                            colors.scheme === 'dark' ? '#16202A' : '#EFEAE2',
                          ]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={StyleSheet.absoluteFill}
                        />
                      )}

                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingHorizontal: 18,
                          paddingTop: 14,
                        }}
                      >
                        <Text
                          style={[
                            styles.modalTitle,
                            { color: channelCoverPreview ? '#FFFFFF' : colors.foreground },
                          ]}
                        >
                          New Channel
                        </Text>
                        <ModalCloseButton onPress={resetCreateForm} />
                      </View>

                      <View
                        style={{
                          position: 'absolute',
                          right: 14,
                          bottom: 10,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 14,
                          backgroundColor: 'rgba(15,23,42,0.58)',
                        }}
                      >
                        {uploadingCover ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <>
                            <Ionicons name="image-outline" size={13} color="#FFFFFF" />
                            <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '600' }}>
                              {channelCoverPreview ? 'Edit cover' : 'Add cover'}
                            </Text>
                          </>
                        )}
                      </View>
                    </Pressable>

                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'flex-end',
                        justifyContent: 'space-between',
                        paddingHorizontal: 20,
                        marginTop: -38,
                      }}
                    >
                      <Pressable
                        onPress={() => void handlePickChannelAvatar()}
                        disabled={uploadingAvatar}
                        style={{
                          width: 74,
                          height: 74,
                          borderRadius: 20,
                          backgroundColor: colors.card,
                          borderWidth: 3,
                          borderColor: colors.background,
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'visible',
                        }}
                      >
                        {channelAvatarPreview ? (
                          <Image
                            source={{ uri: channelAvatarPreview }}
                            style={{ width: '100%', height: '100%', borderRadius: 17 }}
                            contentFit="cover"
                          />
                        ) : (
                          <Ionicons
                            name="megaphone-outline"
                            size={28}
                            color={CHANNEL_TONES.find((t) => t.id === channelTone)?.color || colors.primary}
                          />
                        )}
                        <View style={[styles.channelAvatarBadge, { backgroundColor: colors.primary, borderColor: colors.background }]}>
                          {uploadingAvatar ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Ionicons name={channelAvatarPreview ? 'pencil' : 'camera'} size={11} color="#FFFFFF" />
                          )}
                        </View>
                      </Pressable>

                      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 6 }}>
                        {CHANNEL_TONES.map((t) => {
                          const active = channelTone === t.id;
                          return (
                            <Pressable
                              key={t.id}
                              onPress={() => {
                                Haptics.selectionAsync();
                                setChannelTone(t.id);
                              }}
                              style={{
                                width: 22,
                                height: 22,
                                borderRadius: 11,
                                backgroundColor: t.color,
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderWidth: active ? 2 : 0,
                                borderColor: colors.foreground,
                              }}
                            >
                              {active && <Ionicons name="checkmark" size={11} color="#FFFFFF" />}
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  </View>

                  <View style={styles.modalBody}>

                  <View style={styles.inputGroup}>
                    <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>CHANNEL NAME *</Text>
                    <TextInput
                      style={[styles.underlineInput, { color: colors.foreground, borderBottomColor: colors.border }]}
                      placeholder="e.g. Design Updates"
                      placeholderTextColor={colors.mutedForeground}
                      value={name}
                      onChangeText={setName}
                      maxLength={50}
                      autoFocus
                    />
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>PUBLIC @HANDLE (OPTIONAL)</Text>
                    <View style={[styles.handleRow, { borderBottomColor: colors.border }]}>
                      <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 15 }}>@</Text>
                      <TextInput
                        style={[styles.handleInput, { color: colors.foreground }]}
                        placeholder="designupdates"
                        placeholderTextColor={colors.mutedForeground}
                        autoCapitalize="none"
                        value={handle}
                        onChangeText={(t) => setHandle(t.replace(/\s+/g, '').toLowerCase())}
                        maxLength={32}
                      />
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>CATEGORY</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, paddingVertical: 4 }}>
                      {CHANNEL_CATEGORIES.map((cat) => {
                        const active = category === cat;
                        return (
                          <Pressable
                            key={cat}
                            onPress={() => {
                              Haptics.selectionAsync();
                              setCategory(cat);
                            }}
                            style={[
                              styles.categoryChip,
                              {
                                backgroundColor: active ? colors.primary : colors.card,
                                borderColor: active ? colors.primary : colors.border,
                              },
                            ]}
                          >
                            <Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#FFFFFF' : colors.foreground }}>
                              {cat}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>DESCRIPTION (OPTIONAL)</Text>
                    <TextInput
                      style={[
                        styles.underlineInput,
                        {
                          color: colors.foreground,
                          borderBottomColor: colors.border,
                          height: 76,
                          textAlignVertical: 'top',
                          paddingTop: 8,
                        },
                      ]}
                      placeholder="What will you broadcast here? Add a short description..."
                      placeholderTextColor={colors.mutedForeground}
                      value={description}
                      onChangeText={setDescription}
                      multiline
                      maxLength={200}
                    />
                    <Text
                      style={{
                        fontSize: 11,
                        color: colors.mutedForeground,
                        textAlign: 'right',
                        marginTop: 4,
                      }}
                    >
                      {description.length}/200
                    </Text>
                  </View>
                  </View>
                </View>
              ) : (
                <View style={styles.modalBody}>
                  {/* Live Channel Summary Preview */}
                  <View style={[styles.previewRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <View
                      style={[
                        styles.previewAvatar,
                        {
                          backgroundColor:
                            (CHANNEL_TONES.find((t) => t.id === channelTone)?.color || colors.primary) + '22',
                        },
                      ]}
                    >
                      {channelAvatarUri ? (
                        <Image source={{ uri: channelAvatarUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                      ) : (
                        <Ionicons
                          name="megaphone"
                          size={18}
                          color={CHANNEL_TONES.find((t) => t.id === channelTone)?.color || colors.primary}
                        />
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14.5, fontWeight: '700', color: colors.foreground }} numberOfLines={1}>
                        {name.trim() || 'Untitled Channel'}
                      </Text>
                      <Text style={{ fontSize: 12, color: colors.mutedForeground }} numberOfLines={1}>
                        {handle.trim() ? `@${handle.trim()} · ` : ''}{category} · {isPublic ? 'Public' : 'Private'}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.switchRow, { borderTopColor: colors.border }]}>
                    <View style={{ flex: 1, marginRight: 12 }}>
                      <Text style={[styles.switchLabel, { color: colors.foreground }]}>Publicly discoverable</Text>
                      <Text style={[styles.switchSub, { color: colors.mutedForeground }]}>
                        Anyone can find and subscribe via search
                      </Text>
                    </View>
                    <Switch
                      value={isPublic}
                      onValueChange={setIsPublic}
                      trackColor={{ false: colors.border, true: colors.primary + '80' }}
                      thumbColor={isPublic ? colors.primary : '#f4f3f4'}
                    />
                  </View>

                  <View style={[styles.switchRow, { borderTopColor: colors.border }]}>
                    <View style={{ flex: 1, marginRight: 12 }}>
                      <Text style={[styles.switchLabel, { color: colors.foreground }]}>Allow subscriber comments</Text>
                      <Text style={[styles.switchSub, { color: colors.mutedForeground }]}>
                        Subscribers can reply and react to broadcasts
                      </Text>
                    </View>
                    <Switch
                      value={allowComments}
                      onValueChange={setAllowComments}
                      trackColor={{ false: colors.border, true: colors.primary + '80' }}
                      thumbColor={allowComments ? colors.primary : '#f4f3f4'}
                    />
                  </View>

                  <View style={[styles.switchRow, { borderTopColor: colors.border }]}>
                    <View style={{ flex: 1, marginRight: 12 }}>
                      <Text style={[styles.switchLabel, { color: colors.foreground }]}>Media &amp; file broadcasts</Text>
                      <Text style={[styles.switchSub, { color: colors.mutedForeground }]}>
                        Enable sharing photos, videos, audio &amp; documents
                      </Text>
                    </View>
                    <Switch
                      value={allowMedia}
                      onValueChange={setAllowMedia}
                      trackColor={{ false: colors.border, true: colors.primary + '80' }}
                      thumbColor={allowMedia ? colors.primary : '#f4f3f4'}
                    />
                  </View>
                </View>
              )}
            </ScrollView>

            {/* Hovering Circular Next / Done Controls */}
            <View
              pointerEvents="box-none"
              style={[
                styles.floatingSheetFooter,
                {
                  bottom: Math.max(insets.bottom, 16) + 18,
                  justifyContent: createStep === 2 ? 'space-between' : 'flex-end',
                },
              ]}
            >
              {createStep === 2 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                  onPress={() => {
                    Haptics.selectionAsync();
                    setCreateStep(1);
                  }}
                  style={({ pressed }) => [
                    styles.floatingCircleAction,
                    { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
                  ]}
                >
                  <Ionicons name="arrow-back" size={20} color={colors.foreground} />
                </Pressable>
              )}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={createStep === 1 ? 'Next step' : 'Create channel'}
                disabled={(createStep === 1 && !name.trim()) || submitting || uploadingAvatar}
                onPress={() => {
                  if (createStep === 1) {
                    Haptics.selectionAsync();
                    setCreateStep(2);
                  } else {
                    void handleCreate();
                  }
                }}
                style={({ pressed }) => [
                  styles.floatingCircleAction,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    opacity: (createStep === 1 && !name.trim()) || submitting || uploadingAvatar ? 0.4 : pressed ? 0.72 : 1,
                  },
                ]}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Ionicons
                    name={createStep === 1 ? 'arrow-forward' : 'checkmark'}
                    size={21}
                    color={colors.primary}
                  />
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* System Bottom-Sheet Drawer: Join via Invite Link */}
      <Modal visible={joinVisible} transparent animationType="slide" onRequestClose={() => setJoinVisible(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setJoinVisible(false)} />
          <View
            style={[
              styles.modalContent,
              { backgroundColor: colors.background, maxHeight: '88%', paddingBottom: 0 },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>Join via Invite Link</Text>
              <ModalCloseButton onPress={() => setJoinVisible(false)} />
            </View>

            <View style={[styles.modalBody, { paddingBottom: 64 }]}>
              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                  INVITE CODE OR @HANDLE
                </Text>
                <TextInput
                  style={[styles.underlineInput, { color: colors.foreground, borderBottomColor: colors.border }]}
                  placeholder="Enter invite code or @handle"
                  placeholderTextColor={colors.mutedForeground}
                  autoCapitalize="none"
                  value={inviteCode}
                  onChangeText={setInviteCode}
                  autoFocus
                />
              </View>
            </View>

            <View
              pointerEvents="box-none"
              style={[
                styles.floatingSheetFooter,
                { bottom: Math.max(insets.bottom, 16) + 14, justifyContent: 'flex-end' },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Join channel"
                disabled={submitting || !inviteCode.trim()}
                onPress={() => void handleJoinByCode()}
                style={({ pressed }) => [
                  styles.floatingCircleAction,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    opacity: submitting || !inviteCode.trim() ? 0.4 : pressed ? 0.72 : 1,
                  },
                ]}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Ionicons name="checkmark" size={21} color={colors.primary} />
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  eyebrow: { fontFamily: 'Inter_700Bold', fontSize: 10, letterSpacing: 1.6 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 30, letterSpacing: -1.0, marginTop: 2 },
  subtitle: { fontSize: 13, marginTop: 2 },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  searchFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    marginTop: 8,
    marginBottom: 12,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 42,
    borderRadius: 12,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingBottom: 48,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 18,
    textAlign: 'center',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 12,
  },
  listRowBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  badgeIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '600' },
  cardMeta: { fontSize: 12.5, marginTop: 2 },
  subscribeIconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrowLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.9,
    marginBottom: 2,
  },
  channelHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  channelAvatarBox: {
    width: 62,
    height: 62,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  channelAvatarBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  handleInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 9,
  },
  categoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  previewAvatar: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  floatingSheetFooter: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 20,
  },
  floatingCircleAction: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 5,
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
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  modalTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
  },
  modalBody: {
    paddingHorizontal: 20,
    gap: 16,
  },
  inputGroup: { gap: 4 },
  inputLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 1,
  },
  underlineInput: {
    borderBottomWidth: 1.5,
    height: 44,
    fontSize: 15,
    fontFamily: 'Inter_500Medium',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  switchLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14.5,
  },
  switchSub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginTop: 2,
  },
  sheetPrimaryBtn: {
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  sheetPrimaryBtnText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    color: '#FFFFFF',
  },
});
