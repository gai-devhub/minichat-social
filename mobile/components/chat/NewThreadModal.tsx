import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useChat } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { UserAvatar } from '@/components/UserAvatar';

export interface ContactItem {
  name: string;
  username: string;
  role: string;
  avatarUrl?: string;
  avatarTone: 'coral' | 'mint' | 'gold';
  isTeam?: boolean;
  department?: string;
  team?: string;
  organization?: string;
  bio?: string;
  email?: string;
  phone?: string;
  location?: string;
  skills?: string[];
  joined?: string;
  reportsTo?: string;
}

export const SUGGESTED_CONTACTS: ContactItem[] = [
  {
    name: 'Sarah Jenkins',
    username: '@sarah.j',
    role: 'Lead Product Engineer',
    department: 'Software Engineering',
    team: 'Mobile Core',
    location: 'Accra, Ghana',
    skills: ['React Native', 'TypeScript', 'FastAPI', 'PostgreSQL'],
    bio: 'Building intuitive real-time messaging interfaces across platforms.',
    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
    avatarTone: 'coral',
  },
  {
    name: 'Kwame Mensah',
    username: '@kwame.m',
    role: 'Senior Infrastructure Engineer',
    department: 'Cloud & Infrastructure',
    team: 'Cloud Platform',
    location: 'London, UK',
    skills: ['Kubernetes', 'PostgreSQL', 'Docker', 'WebRTC'],
    bio: 'Specialized in real-time streaming architectures and low-latency infrastructure.',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80',
    avatarTone: 'mint',
  },
  {
    name: 'Maya Chen',
    username: '@maya.chen',
    role: 'Principal UI/UX Designer',
    department: 'Product & Design',
    team: 'Design Systems',
    location: 'San Francisco, USA',
    skills: ['Figma', 'Design Systems', 'Animation', 'Prototyping'],
    bio: 'Crafting polished squircle design patterns and micro-interactions.',
    avatarUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=200&auto=format&fit=crop&q=80',
    avatarTone: 'gold',
  },
  {
    name: 'Dr. Amara Okafor',
    username: '@amara.okafor',
    role: 'Director of Emergency Relief',
    department: 'Emergency Response',
    team: 'Rapid Response',
    location: 'Nairobi, Kenya',
    skills: ['Crisis Management', 'Public Health', 'Field Logistics'],
    bio: 'Coordinating international emergency response and relief logistics.',
    avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80',
    avatarTone: 'mint',
  },
  {
    name: 'Jordan Bell',
    username: '@jordan.bell',
    role: 'Head of Hospitality',
    department: 'Customer Service',
    team: 'VIP Concierge',
    location: 'Dubai, UAE',
    skills: ['Luxury Hospitality', 'Concierge', 'Event Planning'],
    bio: 'Ensuring premier guest journeys and world-class accommodation standards.',
    avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&auto=format&fit=crop&q=80',
    avatarTone: 'gold',
  },
];

export interface NewThreadModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenUserProfile?: (person: ContactItem) => void;
  onOpenConversation?: (person: { name: string; username?: string }) => void;
}

export function NewThreadModal({
  visible,
  onClose,
  onOpenUserProfile,
  onOpenConversation,
}: NewThreadModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const { conversations, createConversation } = useChat();

  const [dbContacts, setDbContacts] = useState<ContactItem[]>([]);
  const [contactName, setContactName] = useState('');
  const [isSearchingLoading, setIsSearchingLoading] = useState(false);
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Fetch directory from database
  useEffect(() => {
    if (visible) {
      (async () => {
        try {
          const baseUrl = Platform.OS === 'android' ? 'http://10.0.2.2:8000/api' : 'http://127.0.0.1:8000/api';
          const token = await AsyncStorage.getItem('@minichat_access_token');
          const headers: Record<string, string> = {};
          if (token) headers['Authorization'] = `Bearer ${token}`;

          const res = await fetch(`${baseUrl}/org/directory`, { headers });
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data)) {
              const formatted: ContactItem[] = data.map((u: any) => ({
                name: u.full_name,
                username: u.username.startsWith('@') ? u.username : `@${u.username}`,
                role: u.role || 'Member',
                department: u.department || 'General',
                team: u.team || 'Core Team',
                organization: u.organization || 'JI Tech',
                bio: u.bio || '',
                email: u.email || '',
                phone: u.phone || '',
                location: u.location || 'Accra, Ghana',
                skills: Array.isArray(u.skills) ? u.skills : [],
                joined: u.joined || '',
                reportsTo: u.reports_to || '',
                avatarUrl: u.avatar_url,
                avatarTone: 'coral',
              }));
              setDbContacts(formatted);
            }
          }
        } catch (err) {
          console.warn('Could not fetch directory from db:', err);
        }
      })();
    } else {
      setContactName('');
      setDebouncedSearch('');
      setIsSearchingLoading(false);
    }
  }, [visible]);

  // Debounced search logic
  useEffect(() => {
    const trimmed = contactName.trim();
    if (!trimmed) {
      setIsSearchingLoading(false);
      setDebouncedSearch('');
      return;
    }

    setIsSearchingLoading(true);
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
      setIsSearchingLoading(false);
    }, 380);

    return () => clearTimeout(timer);
  }, [contactName]);

  const modalContacts = useMemo(() => {
    const q = debouncedSearch.toLowerCase().replace(/^@/, '');

    const contactMap = new Map<string, ContactItem>();

    // 1. Add database directory contacts or suggestions
    const sourceList = dbContacts.length > 0 ? dbContacts : SUGGESTED_CONTACTS;
    sourceList.forEach((c) => {
      const key = (c.username || c.name).toLowerCase().replace(/^@/, '');
      if (key) contactMap.set(key, c);
    });

    // 2. Add conversation items if not already added
    conversations.forEach((conv) => {
      const key = (conv.username || conv.name).toLowerCase().replace(/^@/, '');
      if (key && !contactMap.has(key)) {
        contactMap.set(key, {
          name: conv.name,
          username: conv.username || `@${conv.name.toLowerCase().replace(/\s+/g, '.')}`,
          role: conv.isTeam ? 'Team Channel' : 'Team Member',
          avatarUrl: conv.avatarUrl,
          avatarTone: conv.avatarTone,
          isTeam: conv.isTeam,
        });
      }
    });

    const combined = Array.from(contactMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
    );

    if (!q) return combined;

    return combined.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.username.toLowerCase().replace(/^@/, '').includes(q) ||
        c.role.toLowerCase().includes(q)
    );
  }, [debouncedSearch, dbContacts, conversations]);

  const handleSelectUser = (person: ContactItem) => {
    Haptics.selectionAsync();
    if (onOpenUserProfile) {
      onOpenUserProfile(person);
    } else {
      onClose();
    }
  };

  const handleStartChat = (person: { name: string; username?: string }) => {
    Haptics.selectionAsync();
    onClose();

    if (onOpenConversation) {
      onOpenConversation(person);
      return;
    }

    const existing = conversations.find(
      (c) =>
        c.name.toLowerCase() === person.name.toLowerCase() ||
        (person.username && c.username?.toLowerCase() === person.username.toLowerCase())
    );

    if (existing) {
      router.push(`/chat/${existing.id}` as any);
    } else {
      const newConv = createConversation(person.name, undefined, person.username);
      router.push(`/chat/${newConv.id}` as any);
    }
  };

  const handleStartCustomChat = () => {
    const trimmed = contactName.trim();
    if (!trimmed) return;
    handleStartChat({ name: trimmed });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalOverlay}
      >
        <View
          style={[
            styles.modalSheet,
            compact && styles.modalSheetCompact,
            { backgroundColor: colors.background, borderColor: colors.border },
          ]}
        >
          {/* Modal Header */}
          <View style={styles.modalHeader}>
            <View style={{ flex: 1, paddingRight: compact ? 8 : 10 }}>
              <Text style={[styles.modalEyebrow, compact && styles.modalEyebrowCompact, { color: colors.primary }]}>
                NEW THREAD
              </Text>
              <Text style={[styles.modalTitle, compact && styles.modalTitleCompact, { color: colors.foreground }]}>
                Who would you like to chat with?
              </Text>
            </View>
            <ModalCloseButton onPress={onClose} />
          </View>

          {/* Input to search username */}
          <View
            style={[
              styles.modalSearchWrap,
              compact && styles.modalSearchWrapCompact,
              { backgroundColor: 'rgba(255, 255, 255, 0.04)', borderColor: colors.border },
            ]}
          >
            <View style={[styles.atBadge, compact && styles.atBadgeCompact, { backgroundColor: colors.muted }]}>
              <Text style={[styles.atBadgeText, compact && styles.atBadgeTextCompact, { color: colors.primary }]}>
                @
              </Text>
            </View>
            <TextInput
              autoFocus
              value={contactName}
              onChangeText={setContactName}
              placeholder="Search username (e.g. @maya.chen)..."
              placeholderTextColor={colors.mutedForeground}
              returnKeyType="search"
              style={[styles.modalSearchInput, compact && styles.modalSearchInputCompact, { color: colors.foreground }]}
            />
            {isSearchingLoading ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : contactName.length > 0 ? (
              <Pressable onPress={() => setContactName('')} hitSlop={8}>
                <Ionicons name="close-circle" size={compact ? 14 : 16} color={colors.mutedForeground} />
              </Pressable>
            ) : null}
          </View>

          {/* Contacts Section Header */}
          <Text
            style={[
              styles.sectionSubtitle,
              compact && styles.sectionSubtitleCompact,
              { color: colors.mutedForeground },
            ]}
          >
            {contactName.trim().length > 0
              ? isSearchingLoading
                ? 'SEARCHING...'
                : modalContacts.length > 0
                  ? `SEARCH RESULTS (${modalContacts.length})`
                  : 'USER NOT FOUND'
              : 'SUGGESTED CONTACTS'}
          </Text>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.suggestedList, compact && styles.suggestedListCompact]}
            keyboardShouldPersistTaps="handled"
          >
            {isSearchingLoading ? (
              <View style={[styles.searchingWrap, compact && styles.searchingWrapCompact]}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text
                  style={[styles.searchingText, compact && styles.searchingTextCompact, { color: colors.foreground }]}
                >
                  Searching for &ldquo;{contactName.trim()}&rdquo;...
                </Text>
                <Text
                  style={[
                    styles.searchingSubtext,
                    compact && styles.searchingSubtextCompact,
                    { color: colors.mutedForeground },
                  ]}
                >
                  Checking username in company directory
                </Text>
              </View>
            ) : modalContacts.length > 0 ? (
              modalContacts.map((person, idx) => (
                <Pressable
                  key={`${person.username || person.name}-${idx}`}
                  onPress={() => handleSelectUser(person)}
                  style={({ pressed }) => [
                    styles.suggestedRow,
                    compact && styles.suggestedRowCompact,
                    { opacity: pressed ? 0.8 : 1 },
                  ]}
                >
                  <UserAvatar
                    url={person.avatarUrl}
                    name={person.name}
                    tone={person.avatarTone}
                    size={compact ? 34 : 42}
                    shape="squircle"
                    isOnline={true}
                  />

                  <View style={[styles.suggestedInfo, compact && styles.suggestedInfoCompact]}>
                    <Text
                      style={[
                        styles.suggestedName,
                        compact && styles.suggestedNameCompact,
                        { color: colors.foreground },
                      ]}
                    >
                      {person.name}
                    </Text>
                    <Text style={[styles.suggestedMeta, compact && styles.suggestedMetaCompact]} numberOfLines={1}>
                      <Text style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}>
                        {person.username}
                      </Text>
                      <Text style={{ color: colors.mutedForeground, fontFamily: 'Inter_400Regular' }}>
                        {' · ' + person.role}
                      </Text>
                    </Text>
                  </View>

                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation?.();
                      handleStartChat(person);
                    }}
                    style={({ pressed }) => [
                      styles.openBtn,
                      compact && styles.openBtnCompact,
                      { backgroundColor: colors.muted, opacity: pressed ? 0.7 : 1 },
                    ]}
                    hitSlop={6}
                  >
                    <Text
                      style={[styles.openBtnText, compact && styles.openBtnTextCompact, { color: colors.foreground }]}
                    >
                      Open
                    </Text>
                  </Pressable>
                </Pressable>
              ))
            ) : (
              <View style={[styles.noUserWrap, compact && styles.noUserWrapCompact]}>
                <View
                  style={[
                    styles.noUserIconWrap,
                    compact && styles.noUserIconWrapCompact,
                    { backgroundColor: 'rgba(239, 68, 68, 0.12)' },
                  ]}
                >
                  <Ionicons name="person-remove-outline" size={compact ? 22 : 26} color="#EF4444" />
                </View>
                <Text style={[styles.noUserTitle, compact && styles.noUserTitleCompact, { color: colors.foreground }]}>
                  User does not exist
                </Text>
                <Text
                  style={[
                    styles.noUserSubtitle,
                    compact && styles.noUserSubtitleCompact,
                    { color: colors.mutedForeground },
                  ]}
                >
                  No user exists matching &ldquo;{contactName.trim()}&rdquo;.
                </Text>
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// Alias export for flexibility
export const NewChatModal = NewThreadModal;

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  modalSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '74%',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
    gap: 14,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 4,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalEyebrow: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1.2,
    marginBottom: 2,
  },
  modalTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 20,
    letterSpacing: -0.3,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    gap: 10,
  },
  atBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  atBadgeText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
  },
  modalSearchInput: {
    flex: 1,
    height: '100%',
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
  },
  sectionSubtitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 1.3,
    marginBottom: 12,
  },
  suggestedList: {
    paddingBottom: 20,
    gap: 12,
  },
  suggestedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  suggestedAvatarWrap: {
    position: 'relative',
    width: 46,
    height: 46,
  },
  suggestedAvatarImg: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: '#1E293B',
  },
  suggestedOnlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#10B981',
    borderWidth: 2,
  },
  suggestedInfo: {
    flex: 1,
    gap: 2,
  },
  suggestedName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15.5,
  },
  suggestedMeta: {
    fontSize: 12.5,
  },
  openBtn: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  openBtnText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 13,
  },
  noUserWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
    gap: 6,
  },
  noUserIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  noUserTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    textAlign: 'center',
  },
  noUserSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  searchingWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 16,
    gap: 8,
  },
  searchingText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    textAlign: 'center',
  },
  searchingSubtext: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    textAlign: 'center',
  },
  // Compact UI overrides
  modalSheetCompact: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 24 : 14,
    gap: 10,
  },
  modalEyebrowCompact: {
    fontSize: 9,
    marginBottom: 1,
  },
  modalTitleCompact: {
    fontSize: 17,
  },
  modalSearchWrapCompact: {
    height: 38,
    borderRadius: 11,
    paddingHorizontal: 10,
    gap: 8,
  },
  atBadgeCompact: {
    width: 24,
    height: 24,
    borderRadius: 7,
  },
  atBadgeTextCompact: {
    fontSize: 12.5,
  },
  modalSearchInputCompact: {
    fontSize: 13,
    paddingVertical: 0,
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  sectionSubtitleCompact: {
    fontSize: 10,
    marginBottom: 6,
  },
  suggestedListCompact: {
    paddingBottom: 14,
    gap: 8,
  },
  suggestedRowCompact: {
    gap: 9,
  },
  suggestedInfoCompact: {
    gap: 1,
  },
  suggestedNameCompact: {
    fontSize: 14,
  },
  suggestedMetaCompact: {
    fontSize: 11.5,
  },
  openBtnCompact: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
  },
  openBtnTextCompact: {
    fontSize: 12,
  },
  noUserWrapCompact: {
    paddingVertical: 22,
    paddingHorizontal: 12,
    gap: 4,
  },
  noUserIconWrapCompact: {
    width: 42,
    height: 42,
    borderRadius: 21,
    marginBottom: 4,
  },
  noUserTitleCompact: {
    fontSize: 14.5,
  },
  noUserSubtitleCompact: {
    fontSize: 12,
    lineHeight: 16,
  },
  searchingWrapCompact: {
    paddingVertical: 24,
    paddingHorizontal: 12,
    gap: 6,
  },
  searchingTextCompact: {
    fontSize: 13,
  },
  searchingSubtextCompact: {
    fontSize: 11,
  },
});
