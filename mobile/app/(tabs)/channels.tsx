import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { SegmentedFilter } from '@/components/SegmentedFilter';
import { Text, useThemePreference } from '@/context/theme-context';
import { useChat } from '@/context/chat-context';
import { MiniChatAppIcon, resolveAppIconId } from '@/components/AppIcons';
import { useActiveOccasion } from '@/components/SeasonalDecor';
import { useColors } from '@/hooks/useColors';
import {
  createChannel,
  createGroup,
  discoverCommunities,
  joinByInviteCode,
  subscribeCommunity,
  type DiscoverCommunity,
} from '@/services/socialService';

export default function ChannelsAndGroupsScreen() {
  const colors = useColors();
  const { refreshChatsFromDatabase } = useChat();
  const { systemPrefs } = useThemePreference();
  const activeOccasion = useActiveOccasion();
  const resolvedAppIcon = resolveAppIconId(
    systemPrefs.appIcon ?? 'auto',
    activeOccasion?.id ?? null,
  );
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'channel' | 'group'>('all');
  const [items, setItems] = useState<DiscoverCommunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [createMode, setCreateMode] = useState<'group' | 'channel' | null>(null);
  const [joinVisible, setJoinVisible] = useState(false);
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await discoverCommunities(query, filter === 'all' ? undefined : filter);
      setItems(data);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [query, filter]);

  useEffect(() => {
    void load();
  }, [load]);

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
    if (!name.trim() || !createMode) return;
    setSubmitting(true);
    try {
      const conv =
        createMode === 'channel'
          ? await createChannel({
              name: name.trim(),
              handle: handle.trim() || undefined,
              description: description.trim() || undefined,
              is_public: isPublic,
            })
          : await createGroup({
              name: name.trim(),
              handle: handle.trim() || undefined,
              description: description.trim() || undefined,
              is_public: isPublic,
            });
      setCreateMode(null);
      setName('');
      setHandle('');
      setDescription('');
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
          <Text style={[styles.title, compact && { fontSize: 20 }, { color: colors.foreground }]}>Groups &amp; Channels</Text>
          <Text style={[styles.subtitle, compact && { fontSize: 11.5, marginTop: 1 }, { color: colors.mutedForeground }]}>
            Broadcast channels and group chats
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
            style={[styles.iconBtn, compact && { width: 34, height: 34, borderRadius: 17 }, { backgroundColor: colors.card }]}
            onPress={() => setCreateMode('group')}
          >
            <Ionicons name="people-outline" size={compact ? 17 : 20} color={colors.primary} />
          </Pressable>
          <Pressable
            style={[styles.iconBtn, compact && { width: 34, height: 34, borderRadius: 17 }, { backgroundColor: colors.primary }]}
            onPress={() => setCreateMode('channel')}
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
            placeholder="Search public channels or groups"
            placeholderTextColor={colors.mutedForeground}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={16} color={colors.mutedForeground} />
            </Pressable>
          )}
        </View>
        <SegmentedFilter
          value={filter}
          onChange={setFilter}
          options={[
            { key: 'all', label: 'All' },
            { key: 'channel', label: 'Channels' },
            { key: 'group', label: 'Groups' },
          ]}
          accessibilityLabel="Filter communities"
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <View style={[styles.emptyIconCircle, { backgroundColor: colors.card }]}>
                <Ionicons
                  name={filter === 'group' ? 'people' : 'megaphone'}
                  size={30}
                  color={colors.primary}
                />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
                {filter === 'group'
                  ? 'No Groups Found'
                  : filter === 'channel'
                    ? 'No Channels Found'
                    : 'No Channels or Groups Yet'}
              </Text>
              <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
                Tap the icons above to create or join one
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
                    {item.member_count} {item.conversation_type === 'channel' ? 'subscribers' : 'members'}
                  </Text>
                </View>
                {!item.is_member && (
                  <Pressable
                    disabled={busyId === item.id}
                    onPress={() => void handleJoin(item)}
                    style={[
                      styles.joinBtn,
                      compact && { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8 },
                      { backgroundColor: colors.primary },
                    ]}
                  >
                    <Text style={{ color: '#fff', fontSize: compact ? 12 : 13, fontWeight: '600' }}>
                      {item.conversation_type === 'channel' ? 'Subscribe' : 'Join'}
                    </Text>
                  </Pressable>
                )}
              </View>
            </Pressable>
          )}
        />
      )}

      {/* System Bottom-Sheet Drawer: Create Group / Channel */}
      <Modal visible={createMode !== null} transparent animationType="slide" onRequestClose={() => setCreateMode(null)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setCreateMode(null)} />
          <View
            style={[
              styles.modalContent,
              { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 16) + 12 },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>
                {createMode === 'channel' ? 'New Broadcast Channel' : 'New Group Chat'}
              </Text>
              <ModalCloseButton onPress={() => setCreateMode(null)} />
            </View>

            <View style={styles.modalBody}>
              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                  {createMode === 'channel' ? 'CHANNEL NAME' : 'GROUP NAME'}
                </Text>
                <TextInput
                  style={[styles.underlineInput, { color: colors.foreground, borderBottomColor: colors.border }]}
                  placeholder={createMode === 'channel' ? 'e.g. Design Updates' : 'e.g. Weekend Plans'}
                  placeholderTextColor={colors.mutedForeground}
                  value={name}
                  onChangeText={setName}
                  autoFocus
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                  PUBLIC @HANDLE (OPTIONAL)
                </Text>
                <TextInput
                  style={[styles.underlineInput, { color: colors.foreground, borderBottomColor: colors.border }]}
                  placeholder="e.g. designupdates"
                  placeholderTextColor={colors.mutedForeground}
                  autoCapitalize="none"
                  value={handle}
                  onChangeText={setHandle}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
                  DESCRIPTION
                </Text>
                <TextInput
                  style={[styles.underlineInput, { color: colors.foreground, borderBottomColor: colors.border }]}
                  placeholder="What is this community about?"
                  placeholderTextColor={colors.mutedForeground}
                  value={description}
                  onChangeText={setDescription}
                />
              </View>

              <View style={[styles.switchRow, { borderTopColor: colors.border }]}>
                <View>
                  <Text style={[styles.switchLabel, { color: colors.foreground }]}>Publicly discoverable</Text>
                  <Text style={[styles.switchSub, { color: colors.mutedForeground }]}>
                    Anyone can find and join via search
                  </Text>
                </View>
                <Switch
                  value={isPublic}
                  onValueChange={setIsPublic}
                  trackColor={{ false: colors.border, true: colors.primary + '80' }}
                  thumbColor={isPublic ? colors.primary : '#f4f3f4'}
                />
              </View>

              <Pressable
                style={[
                  styles.sheetPrimaryBtn,
                  { backgroundColor: colors.primary, opacity: submitting || !name.trim() ? 0.55 : 1 },
                ]}
                disabled={submitting || !name.trim()}
                onPress={() => void handleCreate()}
              >
                <Text style={styles.sheetPrimaryBtnText}>
                  {submitting ? 'Creating…' : createMode === 'channel' ? 'Create Channel' : 'Create Group'}
                </Text>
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
              { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 16) + 12 },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>Join via Invite Link</Text>
              <ModalCloseButton onPress={() => setJoinVisible(false)} />
            </View>

            <View style={styles.modalBody}>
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

              <Pressable
                style={[
                  styles.sheetPrimaryBtn,
                  { backgroundColor: colors.primary, opacity: submitting || !inviteCode.trim() ? 0.55 : 1 },
                ]}
                disabled={submitting || !inviteCode.trim()}
                onPress={() => void handleJoinByCode()}
              >
                <Text style={styles.sheetPrimaryBtnText}>{submitting ? 'Joining…' : 'Join'}</Text>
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
  title: { fontSize: 22, fontWeight: '700' },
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
  joinBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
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
