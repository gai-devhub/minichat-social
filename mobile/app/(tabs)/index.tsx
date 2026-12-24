import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Text } from '@/context/theme-context';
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
      router.push(`/chat/${item.id}` as any);
      return;
    }
    setBusyId(item.id);
    try {
      const conv = await subscribeCommunity(item.id);
      await load();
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
      await load();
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
      await load();
      router.push(`/chat/${conv.id}` as any);
    } catch (err: any) {
      Alert.alert('Invite not found', err?.message || 'Check the invite code or @handle.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <View>
          <Text style={[styles.title, { color: colors.foreground }]}>Groups &amp; Channels</Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            Broadcast channels and group chats
          </Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable style={[styles.iconBtn, { backgroundColor: colors.card }]} onPress={() => setJoinVisible(true)}>
            <Ionicons name="link-outline" size={20} color={colors.primary} />
          </Pressable>
          <Pressable style={[styles.iconBtn, { backgroundColor: colors.card }]} onPress={() => setCreateMode('group')}>
            <Ionicons name="people-outline" size={20} color={colors.primary} />
          </Pressable>
          <Pressable style={[styles.iconBtn, { backgroundColor: colors.primary }]} onPress={() => setCreateMode('channel')}>
            <Ionicons name="megaphone-outline" size={20} color="#fff" />
          </Pressable>
        </View>
      </View>

      <View style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Ionicons name="search-outline" size={18} color={colors.mutedForeground} />
        <TextInput
          style={[styles.searchInput, { color: colors.foreground }]}
          value={query}
          onChangeText={setQuery}
          placeholder="Search public channels or groups"
          placeholderTextColor={colors.mutedForeground}
        />
      </View>

      <View style={styles.filterRow}>
        {(['all', 'channel', 'group'] as const).map((t) => {
          const active = filter === t;
          return (
            <Pressable
              key={t}
              onPress={() => setFilter(t)}
              style={[
                styles.chip,
                { backgroundColor: active ? colors.primary : colors.card },
              ]}
            >
              <Text style={{ color: active ? '#fff' : colors.foreground, fontSize: 13, fontWeight: '600' }}>
                {t === 'all' ? 'All' : t === 'channel' ? 'Channels' : 'Groups'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 10 }}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>
                No public channels or groups yet. Tap the top icons to create one.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.cardLeft}>
                <View style={[styles.badgeIcon, { backgroundColor: colors.primary + '22' }]}>
                  <Ionicons
                    name={item.conversation_type === 'channel' ? 'megaphone' : 'people'}
                    size={20}
                    color={colors.primary}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: colors.foreground }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={[styles.cardMeta, { color: colors.mutedForeground }]} numberOfLines={1}>
                    {item.handle ? `@${item.handle} · ` : ''}
                    {item.member_count} {item.conversation_type === 'channel' ? 'subscribers' : 'members'}
                  </Text>
                </View>
              </View>
              <Pressable
                disabled={busyId === item.id}
                onPress={() => void handleJoin(item)}
                style={[
                  styles.joinBtn,
                  { backgroundColor: item.is_member ? colors.background : colors.primary },
                ]}
              >
                <Text style={{ color: item.is_member ? colors.foreground : '#fff', fontSize: 13, fontWeight: '600' }}>
                  {item.is_member ? 'Open' : item.conversation_type === 'channel' ? 'Subscribe' : 'Join'}
                </Text>
              </Pressable>
            </View>
          )}
        />
      )}

      <Modal visible={createMode !== null} transparent animationType="slide" onRequestClose={() => setCreateMode(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>
              {createMode === 'channel' ? 'New Broadcast Channel' : 'New Group Chat'}
            </Text>
            <TextInput
              style={[styles.input, { color: colors.foreground, borderColor: colors.border }]}
              placeholder={createMode === 'channel' ? 'Channel name' : 'Group name'}
              placeholderTextColor={colors.mutedForeground}
              value={name}
              onChangeText={setName}
            />
            <TextInput
              style={[styles.input, { color: colors.foreground, borderColor: colors.border }]}
              placeholder="Public @handle (optional)"
              placeholderTextColor={colors.mutedForeground}
              value={handle}
              onChangeText={setHandle}
            />
            <TextInput
              style={[styles.input, { color: colors.foreground, borderColor: colors.border }]}
              placeholder="Description"
              placeholderTextColor={colors.mutedForeground}
              value={description}
              onChangeText={setDescription}
            />
            <View style={styles.switchRow}>
              <Text style={{ color: colors.foreground }}>Publicly discoverable</Text>
              <Switch value={isPublic} onValueChange={setIsPublic} />
            </View>
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setCreateMode(null)}>
                <Text style={{ color: colors.mutedForeground }}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                disabled={submitting || !name.trim()}
                onPress={() => void handleCreate()}
              >
                <Text style={{ color: '#fff', fontWeight: '600' }}>{submitting ? 'Creating…' : 'Create'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={joinVisible} transparent animationType="fade" onRequestClose={() => setJoinVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Join via Invite Link</Text>
            <TextInput
              style={[styles.input, { color: colors.foreground, borderColor: colors.border }]}
              placeholder="Invite code or @handle"
              placeholderTextColor={colors.mutedForeground}
              value={inviteCode}
              onChangeText={setInviteCode}
            />
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setJoinVisible(false)}>
                <Text style={{ color: colors.mutedForeground }}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                disabled={submitting || !inviteCode.trim()}
                onPress={() => void handleJoinByCode()}
              >
                <Text style={{ color: '#fff', fontWeight: '600' }}>{submitting ? 'Joining…' : 'Join'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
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
  searchBox: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginVertical: 10, paddingHorizontal: 12, height: 42, borderRadius: 12, borderWidth: 1, gap: 8 },
  searchInput: { flex: 1, fontSize: 14 },
  filterRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 12 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 18 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  card: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderRadius: 14, borderWidth: 1 },
  cardLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, marginRight: 8 },
  badgeIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '600' },
  cardMeta: { fontSize: 12, marginTop: 2 },
  joinBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 20 },
  modalCard: { borderRadius: 18, padding: 18, gap: 12 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 6 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 10 },
  primaryBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
});
