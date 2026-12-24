import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  SafeAreaView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Text } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import { UserAvatar } from '@/components/UserAvatar';
import {
  addContact,
  createDirectChat,
  discoverPeople,
  fetchContacts,
  getOrCreateSavedMessages,
  removeContact,
  type ContactItem,
  type PublicProfile,
} from '@/services/socialService';

export default function ContactsScreen() {
  const colors = useColors();
  const [tab, setTab] = useState<'contacts' | 'discover'>('contacts');
  const [query, setQuery] = useState('');
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [people, setPeople] = useState<PublicProfile[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'contacts') {
        setContacts(await fetchContacts());
      } else {
        setPeople(await discoverPeople(query, 30));
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [tab, query]);

  useEffect(() => {
    void load();
  }, [load]);

  const openChat = async (person: PublicProfile) => {
    try {
      const conv = await createDirectChat(person);
      router.push(`/chat/${conv.id}` as any);
    } catch (err: any) {
      Alert.alert('Could not open chat', err?.message || 'Please try again.');
    }
  };

  const openSaved = async () => {
    try {
      const conv = await getOrCreateSavedMessages();
      router.push(`/chat/${conv.id}` as any);
    } catch (err: any) {
      Alert.alert('Could not open Saved Messages', err?.message || 'Please try again.');
    }
  };

  const handleAdd = async (person: PublicProfile) => {
    try {
      await addContact({ user_id: person.id });
      await load();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not add contact');
    }
  };

  const handleRemove = async (userId: string) => {
    try {
      await removeContact(userId);
      await load();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not remove contact');
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.foreground }]}>Contacts</Text>
        <View style={styles.headerActions}>
          <Pressable style={[styles.iconBtn, { backgroundColor: colors.card }]} onPress={() => router.push('/calls' as any)}>
            <Ionicons name="call-outline" size={20} color={colors.primary} />
          </Pressable>
          <Pressable style={[styles.iconBtn, { backgroundColor: colors.card }]} onPress={() => router.push('/account/profile' as any)}>
            <Ionicons name="person-outline" size={20} color={colors.primary} />
          </Pressable>
          <Pressable style={[styles.iconBtn, { backgroundColor: colors.card }]} onPress={() => router.push('/account/settings' as any)}>
            <Ionicons name="settings-outline" size={20} color={colors.primary} />
          </Pressable>
        </View>
      </View>

      <Pressable
        style={[styles.savedRow, { backgroundColor: colors.card, borderColor: colors.border }]}
        onPress={() => void openSaved()}
      >
        <View style={[styles.savedIcon, { backgroundColor: colors.primary + '22' }]}>
          <Ionicons name="bookmark" size={20} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.rowTitle, { color: colors.foreground }]}>Saved Messages</Text>
          <Text style={[styles.rowMeta, { color: colors.mutedForeground }]}>Private cloud notes &amp; forwarded messages</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
      </Pressable>

      <View style={styles.tabRow}>
        <Pressable
          style={[styles.chip, { backgroundColor: tab === 'contacts' ? colors.primary : colors.card }]}
          onPress={() => setTab('contacts')}
        >
          <Text style={{ color: tab === 'contacts' ? '#fff' : colors.foreground, fontWeight: '600', fontSize: 13 }}>
            My Contacts ({contacts.length})
          </Text>
        </Pressable>
        <Pressable
          style={[styles.chip, { backgroundColor: tab === 'discover' ? colors.primary : colors.card }]}
          onPress={() => setTab('discover')}
        >
          <Text style={{ color: tab === 'discover' ? '#fff' : colors.foreground, fontWeight: '600', fontSize: 13 }}>
            Find People
          </Text>
        </Pressable>
      </View>

      {tab === 'discover' && (
        <View style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Ionicons name="search-outline" size={18} color={colors.mutedForeground} />
          <TextInput
            style={[styles.searchInput, { color: colors.foreground }]}
            value={query}
            onChangeText={setQuery}
            placeholder="Search by @username, name, or phone"
            placeholderTextColor={colors.mutedForeground}
          />
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : tab === 'contacts' ? (
        <FlatList
          data={contacts}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 10 }}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>
                No contacts yet. Switch to Find People to add friends by @username.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => void openChat(item.user)}
            >
              <UserAvatar name={item.nickname || item.user.full_name} url={item.user.avatar_url} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.foreground }]}>{item.nickname || item.user.full_name}</Text>
                <Text style={[styles.rowMeta, { color: colors.mutedForeground }]}>@{item.user.username}</Text>
              </View>
              <Pressable onPress={() => void handleRemove(item.contact_user_id)} style={styles.smallBtn}>
                <Ionicons name="person-remove-outline" size={18} color={colors.mutedForeground} />
              </Pressable>
            </Pressable>
          )}
        />
      ) : (
        <FlatList
          data={people}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 10 }}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>
                No people found. Try another @username or name.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <UserAvatar name={item.full_name} url={item.avatar_url} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.foreground }]}>{item.full_name}</Text>
                <Text style={[styles.rowMeta, { color: colors.mutedForeground }]} numberOfLines={1}>
                  @{item.username}{item.bio ? ` · ${item.bio}` : ''}
                </Text>
              </View>
              {!item.is_contact && (
                <Pressable onPress={() => void handleAdd(item)} style={styles.smallBtn}>
                  <Ionicons name="person-add-outline" size={18} color={colors.primary} />
                </Pressable>
              )}
              <Pressable onPress={() => void openChat(item)} style={styles.smallBtn}>
                <Ionicons name="chatbubble-outline" size={18} color={colors.primary} />
              </Pressable>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  title: { fontSize: 22, fontWeight: '700' },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginVertical: 8, padding: 12, borderRadius: 14, borderWidth: 1 },
  savedIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  tabRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginVertical: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18 },
  searchBox: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginBottom: 10, paddingHorizontal: 12, height: 42, borderRadius: 12, borderWidth: 1, gap: 8 },
  searchInput: { flex: 1, fontSize: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1 },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowMeta: { fontSize: 12, marginTop: 2 },
  smallBtn: { padding: 6 },
});
