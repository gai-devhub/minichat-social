import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  LayoutAnimation,
  Linking,
  Platform,
  Pressable,
  SafeAreaView,
  Share,
  StyleSheet,
  UIManager,
  View,
} from 'react-native';
import * as Contacts from 'expo-contacts/legacy';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Text, TextInput } from '@/context/theme-context';
import { useAuth } from '@/context/auth-context';
import { useCall } from '@/context/call-context';
import { useChat } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { useTranslation } from '@/i18n/translations';
import { SegmentedFilter } from '@/components/common/SegmentedFilter';
import { MinimizedCallPill } from '@/components/call';
import { UserAvatar } from '@/components/common/UserAvatar';
import { buildPublicProfileUrl } from '@/utils/shareProfile';
import {
  addContact,
  createDirectChat,
  discoverPeople,
  fetchContacts,
  getOrCreateSavedMessages,
  matchPhoneContacts,
  removeContact,
  type ContactItem,
  type PublicProfile,
} from '@/services/socialService';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

function normalizePhoneDigits(phone?: string): string {
  return (phone || '').replace(/\D+/g, '');
}

function getLetterKey(name: string): string {
  const ch = (name || '').trim().charAt(0).toUpperCase();
  return /^[A-Z]$/.test(ch) ? ch : '#';
}

function compareLetters(a: string, b: string): number {
  if (a === b) return 0;
  if (a === '#') return 1;
  if (b === '#') return -1;
  return a.localeCompare(b);
}

type PhoneContactItem = {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  imageUri?: string;
  matchedUser?: PublicProfile;
  isSelf?: boolean;
};

type ContactListRow =
  | { kind: 'self'; id: string }
  | { kind: 'letter'; id: string; groupKey: string; letter: string; count: number; collapsed: boolean }
  | { kind: 'contact'; id: string; item: ContactItem }
  | { kind: 'section'; id: string; title: string }
  | { kind: 'global'; id: string; item: PublicProfile }
  | { kind: 'phone'; id: string; item: PhoneContactItem };

export default function ContactsScreen() {
  const colors = useColors();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { startCall } = useCall();
  const { refreshChatsFromDatabase } = useChat();
  const [tab, setTab] = useState<'contacts' | 'discover'>('contacts');
  const [query, setQuery] = useState('');
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [phoneContacts, setPhoneContacts] = useState<PhoneContactItem[]>([]);
  const [phonePermissionDenied, setPhonePermissionDenied] = useState(false);
  const [people, setPeople] = useState<PublicProfile[]>([]);
  const [globalMatches, setGlobalMatches] = useState<PublicProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyPhoneId, setBusyPhoneId] = useState<string | null>(null);
  const [collapsedLetters, setCollapsedLetters] = useState<Record<string, boolean>>({});

  const toggleLetterGroup = useCallback((groupKey: string) => {
    Haptics.selectionAsync();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setCollapsedLetters((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  }, []);

  const loadPhoneContacts = useCallback(async () => {
    if (Platform.OS === 'web') return;
    try {
      const { status } = await Contacts.requestPermissionsAsync();
      if (status !== 'granted') {
        setPhonePermissionDenied(true);
        return;
      }
      setPhonePermissionDenied(false);
      const { data } = await Contacts.getContactsAsync({
        fields: [
          Contacts.Fields.Name,
          Contacts.Fields.PhoneNumbers,
          Contacts.Fields.Emails,
          Contacts.Fields.Image,
        ],
        sort: Contacts.SortTypes.FirstName,
      });
      const seen = new Set<string>();
      const byPhoneKey = new Map<string, PhoneContactItem>();
      const normalized: PhoneContactItem[] = [];
      for (const c of data || []) {
        const displayName = (c.name || [c.firstName, c.lastName].filter(Boolean).join(' ')).trim();
        const primaryPhone = c.phoneNumbers?.find((p) => p.number?.trim())?.number?.trim();
        const primaryEmail = c.emails?.find((e) => e.email?.trim())?.email?.trim();
        if (!displayName && !primaryPhone && !primaryEmail) continue;

        const digits = normalizePhoneDigits(primaryPhone);
        const phoneKey = digits.length >= 9 ? digits.slice(-9) : digits.length >= 7 ? digits : '';
        const item: PhoneContactItem = {
          id: String(c.id || `${displayName}|${phoneKey || primaryEmail}`),
          name: displayName || primaryPhone || primaryEmail || 'Contact',
          phone: primaryPhone,
          email: primaryEmail,
          imageUri: c.imageAvailable && c.image?.uri ? c.image.uri : undefined,
        };

        if (phoneKey) {
          const existing = byPhoneKey.get(phoneKey);
          if (existing) {
            // Prefer the longer/cleaner name (e.g. "Gilbert Asare" over "Gil🫂") and preserve any image/email
            const existingAlpha = existing.name.replace(/[^a-zA-Z0-9 ]/g, '').trim().length;
            const nextAlpha = item.name.replace(/[^a-zA-Z0-9 ]/g, '').trim().length;
            if (nextAlpha > existingAlpha) {
              existing.name = item.name;
              existing.phone = item.phone || existing.phone;
            }
            if (!existing.imageUri && item.imageUri) existing.imageUri = item.imageUri;
            if (!existing.email && item.email) existing.email = item.email;
            continue;
          }
          byPhoneKey.set(phoneKey, item);
          normalized.push(item);
          continue;
        }

        const dedupeKey = `${displayName.toLowerCase()}|${(primaryEmail || '').toLowerCase()}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        normalized.push(item);
      }

      const phoneNumbers = normalized
        .map((item) => item.phone)
        .filter((p): p is string => Boolean(p));
      let matchedByDigits: Record<string, PublicProfile> = {};
      if (phoneNumbers.length > 0) {
        try {
          matchedByDigits = await matchPhoneContacts(phoneNumbers);
        } catch {
          // ignore matching failure; still show device contacts
        }
      }

      const myDigits = normalizePhoneDigits(user?.phone);
      const myLast9 = myDigits.length >= 9 ? myDigits.slice(-9) : myDigits;

      const enriched = normalized.map((item) => {
        const digits = normalizePhoneDigits(item.phone);
        const isOwnNumber = Boolean(
          digits &&
            myDigits &&
            (digits === myDigits || (myLast9.length >= 9 && digits.length >= 9 && digits.slice(-9) === myLast9)),
        );
        if (isOwnNumber) {
          return {
            ...item,
            isSelf: true,
            imageUri: user?.avatarUrl || item.imageUri,
          };
        }
        const matchedUser = digits ? matchedByDigits[digits] : undefined;
        return matchedUser ? { ...item, matchedUser } : item;
      });

      setPhoneContacts(enriched);
    } catch {
      // ignore device contacts errors
    }
  }, [user?.phone, user?.avatarUrl]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'contacts') {
        const [appContacts] = await Promise.all([
          fetchContacts().catch(() => [] as ContactItem[]),
          loadPhoneContacts(),
        ]);
        setContacts(appContacts);
      } else {
        setPeople(await discoverPeople(query, 30));
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [tab, tab === 'discover' ? query : '', loadPhoneContacts]);

  useEffect(() => {
    void load();
  }, [load]);

  // Also search MiniChat users globally when typing in the Contacts tab
  useEffect(() => {
    if (tab !== 'contacts') {
      setGlobalMatches([]);
      return;
    }
    const trimmed = query.trim();
    if (!trimmed) {
      setGlobalMatches([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void discoverPeople(trimmed, 20)
        .then((res) => {
          if (!cancelled) setGlobalMatches(res);
        })
        .catch(() => {
          if (!cancelled) setGlobalMatches([]);
        });
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [tab, query]);

  const openChat = async (person: PublicProfile) => {
    try {
      const conv = await createDirectChat(person);
      await refreshChatsFromDatabase();
      router.push(`/chat/${conv.id}` as any);
    } catch (err: any) {
      Alert.alert('Could not open chat', err?.message || 'Please try again.');
    }
  };

  const handleCallPerson = async (person: PublicProfile) => {
    Haptics.selectionAsync();
    try {
      const conv = await createDirectChat(person);
      await refreshChatsFromDatabase();
      startCall({
        type: 'voice',
        callerName: person.full_name,
        callerHandle: person.username ? `@${person.username.replace(/^@/, '')}` : '',
        callerAvatarUrl: person.avatar_url || undefined,
        conversationId: conv.id,
      });
    } catch {
      startCall({
        type: 'voice',
        callerName: person.full_name,
        callerHandle: person.username ? `@${person.username.replace(/^@/, '')}` : '',
        callerAvatarUrl: person.avatar_url || undefined,
      });
    }
  };

  const openSaved = async () => {
    try {
      const conv = await getOrCreateSavedMessages();
      await refreshChatsFromDatabase();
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

  const handleOpenPhoneContact = async (item: PhoneContactItem) => {
    setBusyPhoneId(item.id);
    try {
      if (item.matchedUser) {
        try {
          if (!item.matchedUser.is_contact) {
            await addContact({ user_id: item.matchedUser.id });
          }
        } catch {
          // ignore if already added
        }
        await openChat(item.matchedUser);
        return;
      }

      if (item.phone) {
        try {
          const added = await addContact({ phone: item.phone });
          await load();
          await openChat(added.user);
          return;
        } catch {
          // Not registered on MiniChat with this phone number yet -> invite
        }
      }

      const cleanHandle = (user?.username || '').trim().replace(/^@/, '');
      const handleText = cleanHandle ? ` (@${cleanHandle})` : '';
      const inviteUrl = cleanHandle
        ? buildPublicProfileUrl(cleanHandle)
        : (process.env.EXPO_PUBLIC_WEB_URL || 'minichat://');
      const inviteMessage = `Hey ${item.name}! Join me on MiniChat${handleText} so we can message and call: ${inviteUrl}`;

      if (item.phone) {
        const cleanRecipient = item.phone.replace(/[^\d+]/g, '');
        const separator = Platform.OS === 'ios' ? '&' : '?';
        const smsUrl = `sms:${cleanRecipient}${separator}body=${encodeURIComponent(inviteMessage)}`;
        try {
          const canOpenSms = await Linking.canOpenURL(smsUrl);
          if (canOpenSms) {
            await Linking.openURL(smsUrl);
            return;
          }
        } catch {
          // fall through to Share sheet
        }
      } else if (item.email) {
        const mailtoUrl = `mailto:${encodeURIComponent(item.email)}?subject=${encodeURIComponent('Join me on MiniChat')}&body=${encodeURIComponent(inviteMessage)}`;
        try {
          const canOpenMail = await Linking.canOpenURL(mailtoUrl);
          if (canOpenMail) {
            await Linking.openURL(mailtoUrl);
            return;
          }
        } catch {
          // fall through to Share sheet
        }
      }

      await Share.share({
        title: 'Invite to MiniChat',
        message: inviteMessage,
        url: inviteUrl,
      });
    } catch {
      // ignore cancelled share/sms
    } finally {
      setBusyPhoneId(null);
    }
  };

  const matchesSelfQuery = useCallback(
    (rawQuery: string) => {
      const q = rawQuery.trim().toLowerCase().replace(/^@/, '');
      if (!q) return true;
      const keywords = [
        'me',
        'you',
        'self',
        'saved',
        'saved messages',
        'notes',
        user?.fullName || '',
        (user?.username || '').replace(/^@/, ''),
      ];
      return keywords.some((word) => word && word.toLowerCase().includes(q));
    },
    [user?.fullName, user?.username],
  );

  const contactRows = useMemo<ContactListRow[]>(() => {
    const q = query.trim().toLowerCase().replace(/^@/, '');
    const qDigitsRaw = normalizePhoneDigits(query);
    const qDigitsCore = qDigitsRaw.replace(/^0+/, '');
    const qDigits = qDigitsCore.length >= 4 ? qDigitsCore : qDigitsRaw;
    const rows: ContactListRow[] = [];

    if (matchesSelfQuery(query)) {
      rows.push({ kind: 'self', id: '__saved_messages__' });
    }

    // Build ONE unified deduplicated list (device phone contacts + any saved MiniChat contacts not in phonebook)
    const phoneMatchedUserIds = new Set<string>();
    const seenMatchedIds = new Set<string>();
    const unifiedPhone: PhoneContactItem[] = [];

    for (const p of phoneContacts) {
      if (p.matchedUser?.id) {
        if (seenMatchedIds.has(p.matchedUser.id)) continue;
        seenMatchedIds.add(p.matchedUser.id);
        phoneMatchedUserIds.add(p.matchedUser.id);
      }
      unifiedPhone.push(p);
    }

    for (const c of contacts) {
      if (phoneMatchedUserIds.has(c.user.id)) continue;
      phoneMatchedUserIds.add(c.user.id);
      unifiedPhone.push({
        id: `contact_${c.id}`,
        name: c.nickname || c.user.full_name,
        phone: (c.user as any).phone || undefined,
        imageUri: c.user.avatar_url || undefined,
        matchedUser: c.user,
      });
    }

    const filteredPhone = (q
      ? unifiedPhone.filter((p) => {
          const pDigits = normalizePhoneDigits(p.phone);
          const matchedUname = (p.matchedUser?.username || (p.isSelf ? user?.username : '') || '').toLowerCase().replace(/^@/, '');
          const matchedName = (p.matchedUser?.full_name || (p.isSelf ? user?.fullName : '') || '').toLowerCase();
          return (
            p.name.toLowerCase().includes(q) ||
            (p.phone || '').toLowerCase().includes(q) ||
            (qDigits.length >= 4 && pDigits.includes(qDigits)) ||
            (p.email || '').toLowerCase().includes(q) ||
            (matchedUname && matchedUname.includes(q)) ||
            (matchedName && matchedName.includes(q))
          );
        })
      : unifiedPhone
    ).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

    if (q && globalMatches.length > 0) {
      const extraUsers = globalMatches.filter((p) => !phoneMatchedUserIds.has(p.id));
      if (extraUsers.length > 0) {
        rows.push({
          kind: 'section',
          id: '__global_search_header__',
          title: `MINICHAT USERS (${extraUsers.length})`,
        });
        for (const person of extraUsers) {
          rows.push({ kind: 'global', id: `global_${person.id}`, item: person });
        }
      }
    }

    if (filteredPhone.length > 0) {
      rows.push({ kind: 'section', id: '__phone_contacts_header__', title: `${t('contacts.phoneContacts')} (${filteredPhone.length})` });
      const groupedPhone = new Map<string, PhoneContactItem[]>();
      for (const item of filteredPhone) {
        const letter = getLetterKey(item.name);
        const list = groupedPhone.get(letter);
        if (list) list.push(item);
        else groupedPhone.set(letter, [item]);
      }
      const sortedLetters = Array.from(groupedPhone.keys()).sort(compareLetters);
      for (const letter of sortedLetters) {
        const items = groupedPhone.get(letter)!;
        const groupKey = `phone_${letter}`;
        const collapsed = !q && Boolean(collapsedLetters[groupKey]);
        rows.push({
          kind: 'letter',
          id: `__letter_${groupKey}__`,
          groupKey,
          letter,
          count: items.length,
          collapsed,
        });
        if (!collapsed) {
          for (const item of items) {
            rows.push({ kind: 'phone', id: `phone_${item.id}`, item });
          }
        }
      }
    }

    return rows;
  }, [contacts, phoneContacts, globalMatches, matchesSelfQuery, query, collapsedLetters, user?.username, user?.fullName]);

  const showSelfInDiscover = useMemo(
    () => Boolean(query.trim()) && matchesSelfQuery(query),
    [matchesSelfQuery, query],
  );

  const compact = colors.compactUi;
  const renderSavedMessagesRow = () => (
    <Pressable
      style={({ pressed }) => [
        styles.listRow,
        compact && { paddingHorizontal: 12, gap: 10 },
        { backgroundColor: pressed ? colors.card : 'transparent' },
      ]}
      onPress={() => void openSaved()}
    >
      <UserAvatar
        url={user?.avatarUrl}
        name={user?.fullName || 'Me'}
        size={compact ? 36 : 42}
        shape="squircle"
        showStatusDot={false}
      />
      <View style={[styles.listRowBody, compact && { paddingVertical: 8 }, { borderBottomWidth: 0 }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.rowTitle, compact && { fontSize: 14 }, { color: colors.foreground }]}>
            {t('contacts.savedTitle')}
          </Text>
          <Text style={[styles.rowMeta, compact && { fontSize: 11.5, marginTop: 1 }, { color: colors.mutedForeground }]} numberOfLines={1}>
            {t('contacts.savedSubtitle')}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={compact ? 16 : 18} color={colors.mutedForeground} />
      </View>
    </Pressable>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, compact && { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 4 }]}>
        <View>
          <Text style={[styles.eyebrow, { color: colors.primary }]}>YOUR NETWORK</Text>
          <Text style={[styles.title, compact && { fontSize: 24, marginTop: 0 }, { color: colors.foreground }]}>
            {t('contacts.title')}
          </Text>
        </View>
        <MinimizedCallPill />
        <View style={[styles.headerActions, compact && { gap: 6 }]}>
          <Pressable
            style={[
              styles.iconBtn,
              compact && { width: 34, height: 34, borderRadius: 17 },
              { backgroundColor: colors.card },
            ]}
            onPress={() => router.push('/calls' as any)}
          >
            <Ionicons name="call-outline" size={compact ? 17 : 20} color={colors.primary} />
          </Pressable>
          <Pressable
            style={[
              styles.iconBtn,
              compact && { width: 34, height: 34, borderRadius: 17 },
              { backgroundColor: colors.card },
            ]}
            onPress={() => router.push('/account/settings' as any)}
          >
            <Ionicons name="settings-outline" size={compact ? 17 : 20} color={colors.primary} />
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
            placeholder={
              tab === 'contacts'
                ? t('contacts.searchPlaceholder')
                : 'Search by @username, name, or phone'
            }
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
        <SegmentedFilter<'contacts' | 'discover' | 'refresh'>
          value={tab}
          onChange={(next) => {
            if (next === 'refresh') {
              void load();
            } else {
              setTab(next);
            }
          }}
          options={[
            { key: 'contacts', label: 'My Contacts', badge: contacts.length + phoneContacts.length + 1 },
            { key: 'discover', label: 'Find People' },
            { key: 'refresh', label: 'Refresh List', icon: 'refresh-outline', isAction: true },
          ]}
          accessibilityLabel="Filter contacts view"
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : tab === 'contacts' ? (
        <FlatList
          data={contactRows}
          keyExtractor={(row) => row.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <View style={[styles.emptyIconCircle, { backgroundColor: colors.card }]}>
                <Ionicons name="search" size={28} color={colors.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
                No Matching Contacts
              </Text>
              <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
                Try another name or @username
              </Text>
            </View>
          }
          ListFooterComponent={
            contacts.length === 0 && phoneContacts.length === 0 && !query.trim() ? (
              <View style={styles.emptyStateFooter}>
                <View style={[styles.emptyIconCircle, { backgroundColor: colors.card }]}>
                  <Ionicons name="people" size={30} color={colors.primary} />
                </View>
                <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
                  No Contacts Yet
                </Text>
                <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
                  {phonePermissionDenied
                    ? 'Allow Contacts access in Settings to see your phone contacts, or switch to Find People.'
                    : 'Switch to Find People to add friends by @username'}
                </Text>
              </View>
            ) : undefined
          }
          renderItem={({ item: row, index }) => {
            const nextRow = contactRows[index + 1];
            const showBottomDivider = Boolean(nextRow && nextRow.kind === row.kind);
            if (row.kind === 'self') {
              return renderSavedMessagesRow();
            }
            if (row.kind === 'section') {
              return (
                <Text
                  style={[
                    styles.sectionLabel,
                    compact && { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 4, fontSize: 10.5 },
                    { color: colors.mutedForeground },
                  ]}
                >
                  {row.title}
                </Text>
              );
            }
            if (row.kind === 'letter') {
              return (
                <Pressable
                  onPress={() => toggleLetterGroup(row.groupKey)}
                  accessibilityRole="button"
                  accessibilityLabel={`${row.letter} contacts, ${row.count} items, ${row.collapsed ? 'collapsed' : 'expanded'}`}
                  style={({ pressed }) => [
                    styles.letterHeader,
                    compact && { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4 },
                    { opacity: pressed ? 0.65 : 1 },
                  ]}
                >
                  <Text style={[styles.letterText, compact && { fontSize: 12 }, { color: colors.primary }]}>
                    {row.letter}
                  </Text>
                  <View style={[styles.letterRule, { backgroundColor: colors.border }]} />
                  <View style={styles.letterRight}>
                    <Text style={[styles.letterCount, compact && { fontSize: 10.5 }, { color: colors.mutedForeground }]}>
                      {row.count}
                    </Text>
                    <Ionicons
                      name={row.collapsed ? 'chevron-forward' : 'chevron-down'}
                      size={compact ? 12 : 14}
                      color={colors.mutedForeground}
                    />
                  </View>
                </Pressable>
              );
            }
            if (row.kind === 'global') {
              const p = row.item;
              return (
                <Pressable
                  style={({ pressed }) => [
                    styles.listRow,
                    compact && { paddingHorizontal: 12, gap: 10 },
                    { backgroundColor: pressed ? colors.card : 'transparent' },
                  ]}
                  onPress={() => void openChat(p)}
                >
                  <UserAvatar
                    name={p.full_name}
                    url={p.avatar_url}
                    size={compact ? 36 : 44}
                    showStatusDot={false}
                  />
                  <View
                    style={[
                      styles.listRowBody,
                      compact && { paddingVertical: 8 },
                      showBottomDivider
                        ? { borderBottomColor: colors.border }
                        : { borderBottomWidth: 0 },
                    ]}
                  >
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={[styles.rowTitle, compact && { fontSize: 14 }, { color: colors.foreground }]} numberOfLines={1}>
                        {p.full_name}
                      </Text>
                      <Text style={[styles.rowMeta, compact && { fontSize: 11.5, marginTop: 1 }, { color: colors.mutedForeground }]} numberOfLines={1}>
                        @{p.username}{p.location ? ` · ${p.location}` : ''}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          void handleCallPerson(p);
                        }}
                        hitSlop={8}
                        accessibilityLabel={`Call ${p.full_name}`}
                        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                      >
                        <Ionicons name="call-outline" size={18} color={colors.primary} />
                      </Pressable>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          void openChat(p);
                        }}
                        hitSlop={8}
                        accessibilityLabel={`Message ${p.full_name}`}
                        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                      >
                        <Ionicons name="chatbubble-outline" size={18} color={colors.mutedForeground} />
                      </Pressable>
                    </View>
                  </View>
                </Pressable>
              );
            }
            if (row.kind === 'phone') {
              const p = row.item;
              const matched = p.matchedUser;
              const isSelfRow = Boolean(p.isSelf);
              return (
                <Pressable
                  disabled={busyPhoneId === p.id}
                  style={({ pressed }) => [
                    styles.listRow,
                    compact && { paddingHorizontal: 12, gap: 10 },
                    { backgroundColor: pressed ? colors.card : 'transparent' },
                  ]}
                  onPress={() => (isSelfRow ? void openSaved() : void handleOpenPhoneContact(p))}
                >
                  <UserAvatar
                    name={p.name}
                    url={isSelfRow ? (user?.avatarUrl || p.imageUri) : (matched?.avatar_url || p.imageUri)}
                    size={compact ? 36 : 44}
                    showStatusDot={false}
                  />
                  <View
                    style={[
                      styles.listRowBody,
                      compact && { paddingVertical: 8 },
                      showBottomDivider
                        ? { borderBottomColor: colors.border }
                        : { borderBottomWidth: 0 },
                    ]}
                  >
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={[styles.rowTitle, compact && { fontSize: 14 }, { color: colors.foreground }]} numberOfLines={1}>
                        {p.name}
                      </Text>
                      <Text style={[styles.rowMeta, compact && { fontSize: 11.5, marginTop: 1 }, { color: colors.mutedForeground }]} numberOfLines={1}>
                        {isSelfRow
                          ? `${user?.username ? `@${user.username.replace(/^@/, '')}` : 'Me'}${p.phone ? ` · ${p.phone}` : ''}`
                          : matched
                            ? `@${matched.username}${p.phone ? ` · ${p.phone}` : ''}`
                            : (p.phone || p.email || 'Phone contact')}
                      </Text>
                    </View>
                    {isSelfRow ? (
                      <Text style={[styles.inviteLabel, compact && { fontSize: 12 }, { color: colors.mutedForeground }]}>
                        You
                      </Text>
                    ) : matched ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            void handleCallPerson(matched);
                          }}
                          hitSlop={8}
                          accessibilityLabel={`Call ${p.name}`}
                          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                        >
                          <Ionicons name="call-outline" size={18} color={colors.primary} />
                        </Pressable>
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            void handleOpenPhoneContact(p);
                          }}
                          hitSlop={8}
                          accessibilityLabel={`Message ${p.name}`}
                          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                        >
                          <Ionicons name="chatbubble-outline" size={18} color={colors.mutedForeground} />
                        </Pressable>
                      </View>
                    ) : (
                      <Text style={[styles.inviteLabel, compact && { fontSize: 12 }, { color: colors.primary }]}>
                        {busyPhoneId === p.id ? 'Opening…' : 'Invite'}
                      </Text>
                    )}
                  </View>
                </Pressable>
              );
            }
            const item = row.item;
            return (
              <Pressable
                style={({ pressed }) => [
                  styles.listRow,
                  compact && { paddingHorizontal: 12, gap: 10 },
                  { backgroundColor: pressed ? colors.card : 'transparent' },
                ]}
                onPress={() => void openChat(item.user)}
              >
                <UserAvatar name={item.nickname || item.user.full_name} url={item.user.avatar_url} size={compact ? 36 : 44} showStatusDot={false} />
                <View
                  style={[
                    styles.listRowBody,
                    compact && { paddingVertical: 8 },
                    showBottomDivider
                      ? { borderBottomColor: colors.border }
                      : { borderBottomWidth: 0 },
                  ]}
                >
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={[styles.rowTitle, compact && { fontSize: 14 }, { color: colors.foreground }]} numberOfLines={1}>
                      {item.nickname || item.user.full_name}
                    </Text>
                    <Text style={[styles.rowMeta, compact && { fontSize: 11.5, marginTop: 1 }, { color: colors.mutedForeground }]} numberOfLines={1}>
                      @{item.user.username}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        void handleCallPerson(item.user);
                      }}
                      hitSlop={8}
                      accessibilityLabel={`Call ${item.nickname || item.user.full_name}`}
                      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                    >
                      <Ionicons name="call-outline" size={18} color={colors.primary} />
                    </Pressable>
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        void openChat(item.user);
                      }}
                      hitSlop={8}
                      accessibilityLabel={`Message ${item.nickname || item.user.full_name}`}
                      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                    >
                      <Ionicons name="chatbubble-outline" size={18} color={colors.mutedForeground} />
                    </Pressable>
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      ) : (
        <FlatList
          data={people}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}
          ListHeaderComponent={
            showSelfInDiscover ? renderSavedMessagesRow() : undefined
          }
          ListEmptyComponent={
            showSelfInDiscover ? undefined : (
              <View style={styles.emptyState}>
                <View style={[styles.emptyIconCircle, { backgroundColor: colors.card }]}>
                  <Ionicons name="search" size={28} color={colors.primary} />
                </View>
                <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
                  No People Found
                </Text>
                <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
                  Try searching with another @username or name
                </Text>
              </View>
            )
          }
          renderItem={({ item }) => (
            <Pressable
              style={({ pressed }) => [
                styles.listRow,
                compact && { paddingHorizontal: 12, gap: 10 },
                { backgroundColor: pressed ? colors.card : 'transparent' },
              ]}
              onPress={() => void openChat(item)}
            >
              <UserAvatar name={item.full_name} url={item.avatar_url} size={compact ? 36 : 44} showStatusDot={false} />
              <View style={[styles.listRowBody, compact && { paddingVertical: 8 }, { borderBottomColor: colors.border }]}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={[styles.rowTitle, compact && { fontSize: 14 }, { color: colors.foreground }]} numberOfLines={1}>
                    {item.full_name}
                  </Text>
                  <Text style={[styles.rowMeta, compact && { fontSize: 11.5, marginTop: 1 }, { color: colors.mutedForeground }]} numberOfLines={1}>
                    @{item.username}{item.bio ? ` · ${item.bio}` : ''}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  {!item.is_contact && (
                    <Pressable onPress={() => void handleAdd(item)} style={styles.smallBtn} hitSlop={6}>
                      <Ionicons name="person-add-outline" size={compact ? 16 : 18} color={colors.primary} />
                    </Pressable>
                  )}
                  <Pressable onPress={() => void openChat(item)} style={styles.smallBtn} hitSlop={6}>
                    <Ionicons name="chatbubble-outline" size={compact ? 16 : 18} color={colors.primary} />
                  </Pressable>
                </View>
              </View>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  eyebrow: { fontFamily: 'Inter_700Bold', fontSize: 10, letterSpacing: 1.6 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 30, letterSpacing: -1.0, marginTop: 2 },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  savedIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  searchFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    marginTop: 6,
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
  emptyStateFooter: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingTop: 56,
    paddingBottom: 24,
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
  sectionLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    letterSpacing: 1,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 6,
  },
  letterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
    gap: 10,
  },
  letterText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 13,
    minWidth: 16,
  },
  letterRule: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  letterRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  letterCount: {
    fontFamily: 'Inter_500Medium',
    fontSize: 11.5,
  },
  inviteLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    paddingHorizontal: 6,
  },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowMeta: { fontSize: 12.5, marginTop: 2 },
  smallBtn: { padding: 6 },
});
