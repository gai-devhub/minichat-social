import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dimensions, FlatList, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useChat, Conversation } from '@/context/chat-context';
import { UserProfileModal, UserProfileData } from '@/components/chat/UserProfileModal';
import { GroupProfileModal } from '@/components/chat/GroupProfileModal';
import { CreateGroupModal } from '@/components/chat/CreateGroupModal';
import { MinimizedCallPill } from '@/components/call';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { ModalSheetHandle } from '@/components/common/ModalSheetHeader';
import { useColors } from '@/hooks/useColors';
import { SegmentedFilter } from '@/components/common/SegmentedFilter';
import { OfflineModeFloatingBadge, TypingIndicator } from '@/components/chat/chat-helpers';
import {
  getOfflineSendMode,
  OFFLINE_MONTHLY_LIMIT,
  setOfflineSendMode,
  syncOfflineQuota,
  type OfflineQuotaState,
} from '@/services/offlineMessagingService';
import { useActiveOccasion } from '@/components/common/SeasonalDecor';
import {
  getChatDraftSync,
  hydrateChatDrafts,
  parseEphemeralText,
  subscribeChatDrafts,
} from '@/utils/chatEnhancements';
import { useThemePreference } from '@/context/theme-context';
import { useTranslation } from '@/i18n/translations';

import { UserAvatar, Avatar } from '@/components/common/UserAvatar';
export { Avatar, UserAvatar };

function formatLastMessagePreview(msg?: any, isBlocked?: boolean): string {
  if (isBlocked) return 'Blocked contact';
  if (!msg) return 'No messages yet';
  if ((msg.mediaType || msg.media_type) === 'coffee_match') return '☕ Coffee break pairing';

  const url = msg.mediaUrl || msg.media_url || '';
  const type = msg.mediaType || msg.media_type || '';
  const parsedEph = parseEphemeralText(msg.text);

  if (parsedEph.maxViews) {
    const modeLabel = parsedEph.maxViews === 1 ? 'View once' : 'View twice';
    if (type === 'video' || /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(url)) {
      return `🎬 ${modeLabel} video`;
    }
    if (type === 'document') {
      return `📄 ${modeLabel} file`;
    }
    if (type === 'image' || url) {
      return `📷 ${modeLabel} photo`;
    }
    return `🔒 ${modeLabel} message`;
  }

  if (parsedEph.cleanText && parsedEph.cleanText.trim()) return parsedEph.cleanText;

  if (type === 'audio' || /\.(mp3|m4a|wav|aac|ogg)(\?.*)?$/i.test(url)) {
    const duration = Number(msg.audioDuration ?? msg.audio_duration);
    if (Number.isFinite(duration) && duration > 0) {
      const totalSeconds = Math.floor(duration);
      const minutes = Math.floor(totalSeconds / 60);
      const seconds = String(totalSeconds % 60).padStart(2, '0');
      return `🎙 Audio · ${minutes}:${seconds}`;
    }
    return '🎙 Audio';
  }
  if (url.endsWith('.gif') || url.includes('giphy') || url.includes('tenor')) {
    return '👾 GIF';
  }
  if (type === 'document') {
    return '📄 Document';
  }
  if (type === 'video') {
    return '🎬 Video';
  }
  if (type === 'image' || url) {
    return '📷 Photo';
  }
  if (type === 'voice_call') {
    return '📞 Voice call';
  }
  if (type === 'video_call') {
    return 'Video call';
  }
  return 'Message';
}

function formatTime(date: string) {
  try {
    return new Date(date).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export default function MessagesScreen() {
  const colors = useColors();
  const { t } = useTranslation();
  const { systemPrefs } = useThemePreference();
  const activeOccasion = useActiveOccasion();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 48);
  const {
    conversations,
    createTeam,
    createConversation,
    deleteConversation,
    clearConversationMessages,
    toggleBlockUser,
    typingConversationIds,
  } = useChat();

  const [search, setSearch] = useState('');
  const [, setDraftVersion] = useState(0);

  useEffect(() => {
    void hydrateChatDrafts();
    return subscribeChatDrafts(() => setDraftVersion((v) => v + 1));
  }, []);
  const [filter, setFilter] = useState<'all' | 'unread' | 'groups'>('all');
  const [selectedUser, setSelectedUser] = useState<Conversation | null>(null);
  const [selectedCustomProfile, setSelectedCustomProfile] = useState<Partial<UserProfileData> | null>(null);

  // Long-press Action Sheet Modal State
  const [actionModalConversation, setActionModalConversation] = useState<Conversation | null>(null);

  // Create Group Modal State
  const [createGroupModalVisible, setCreateGroupModalVisible] = useState(false);

  // Offline / Emergency Text Mode state
  const [offlineSendMode, setOfflineSendModeState] = useState(false);
  const [offlineQuota, setOfflineQuota] = useState<OfflineQuotaState>({
    month: '',
    used: 0,
    limit: OFFLINE_MONTHLY_LIMIT,
    remaining: OFFLINE_MONTHLY_LIMIT,
  });

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void getOfflineSendMode().then((enabled) => {
        if (active) setOfflineSendModeState(enabled);
      });
      void syncOfflineQuota().then((q) => {
        if (active) setOfflineQuota(q);
      });
      return () => {
        active = false;
      };
    }, []),
  );

  const filteredConversations = useMemo(() => {
    let list = conversations.filter(
      (c) =>
        c.conversationType !== 'channel' &&
        (c.conversationType !== 'saved' || c.messages.length > 0),
    );

    if (filter === 'unread') {
      list = list.filter((c) =>
        !c.isBlocked && c.messages.some((m) => m.sender === 'them' && m.status !== 'read')
      );
    } else if (filter === 'groups') {
      list = list.filter((c) => !c.isBlocked && (Boolean(c.isTeam) || c.conversationType === 'group'));
    }

    if (!search.trim()) return list;
    const query = search.toLowerCase();
    return list.filter((c) => {
      const lastMsg = c.messages[c.messages.length - 1];
      const previewText = formatLastMessagePreview(lastMsg, c.isBlocked);
      return (
        c.name.toLowerCase().includes(query) ||
        (c.username && c.username.toLowerCase().includes(query)) ||
        (c.conversationType === 'saved' && 'me saved messages'.includes(query)) ||
        previewText.toLowerCase().includes(query)
      );
    });
  }, [conversations, filter, search]);

  const handleRowLongPress = (item: Conversation) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setActionModalConversation(item);
  };

  const handleDeleteHistory = () => {
    if (!actionModalConversation) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    clearConversationMessages(actionModalConversation.id);
    setActionModalConversation(null);
  };

  const handleRemoveConversation = () => {
    if (!actionModalConversation) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    deleteConversation(actionModalConversation.id);
    setActionModalConversation(null);
  };

  const handleToggleBlock = () => {
    if (!actionModalConversation) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    void toggleBlockUser(actionModalConversation.id);
    setActionModalConversation(null);
  };

  const renderItem = ({ item }: { item: Conversation }) => {
    const lastMsg = item.messages[item.messages.length - 1];
    const lastMessageText = formatLastMessagePreview(lastMsg, item.isBlocked);
    const lastMessageTime = lastMsg?.createdAt || '';
    const unreadCount = item.messages.filter((m) => m.sender === 'them' && m.status !== 'read').length;

    return (
      <Pressable
        onPress={() => {
          Haptics.selectionAsync();
          router.push(`/chat/${item.id}` as any);
        }}
        onLongPress={() => handleRowLongPress(item)}
        delayLongPress={300}
        style={({ pressed }) => [
          styles.chatRow,
          colors.compactUi && { paddingVertical: 0, paddingHorizontal: 12, gap: 10 },
          {
            backgroundColor: pressed ? colors.card : 'transparent',
            opacity: item.isBlocked ? 0.7 : 1,
          },
        ]}
      >
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            setSelectedUser(item);
          }}
          onLongPress={() => handleRowLongPress(item)}
          hitSlop={8}
        >
          <Avatar
            conversation={item}
            size={colors.compactUi ? 40 : 48}
            showStatusDot={item.conversationType !== 'saved'}
          />
        </Pressable>

        <View
          style={[
            styles.chatInfo,
            colors.compactUi && { paddingVertical: 8, gap: 2 },
            { borderBottomColor: colors.border },
          ]}
        >
          <View style={styles.chatTopRow}>
            <View style={styles.nameBadgeRow}>
              <Text style={[styles.chatName, { color: colors.foreground }]} numberOfLines={1}>
                {item.name}
              </Text>
            </View>
            {Boolean(lastMessageTime) && (
              <Text
                style={[
                  styles.chatTime,
                  {
                    color: unreadCount > 0 ? colors.primary : colors.mutedForeground,
                    fontFamily: unreadCount > 0 ? 'Inter_600SemiBold' : 'Inter_400Regular',
                  },
                ]}
              >
                {formatTime(lastMessageTime)}
              </Text>
            )}
          </View>

          <View style={styles.chatBottomRow}>
            {typingConversationIds.has(item.id) ? (
              <View style={{ flex: 1 }}>
                <TypingIndicator color={colors.primary} label="Typing" fontSize={13} />
              </View>
            ) : (() => {
              const savedDraft = !item.isBlocked ? getChatDraftSync(item.id).replace(/\s+/g, ' ').trim() : '';
              if (savedDraft) {
                return (
                  <Text style={[styles.chatPreview, { color: colors.mutedForeground }]} numberOfLines={1}>
                    <Text style={{ color: '#EF4444', fontFamily: 'Inter_600SemiBold' }}>Draft: </Text>
                    {savedDraft}
                  </Text>
                );
              }
              return (
                <Text
                  style={[
                    styles.chatPreview,
                    {
                      color: item.isBlocked
                        ? '#EF4444'
                        : unreadCount > 0
                          ? colors.foreground
                          : colors.mutedForeground,
                      fontFamily: unreadCount > 0 ? 'Inter_600SemiBold' : 'Inter_400Regular',
                    },
                  ]}
                  numberOfLines={1}
                >
                  {lastMsg?.mediaType === 'video_call' ? (
                    <>
                      <Ionicons
                        name="videocam"
                        size={16}
                        color={item.isBlocked ? '#EF4444' : colors.mutedForeground}
                      />
                      {' '}
                    </>
                  ) : null}
                  {lastMessageText}
                </Text>
              );
            })()}

            {unreadCount > 0 && !item.isBlocked && (
              <View
                style={[
                  styles.unreadBadge,
                  colors.compactUi && { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5 },
                  { backgroundColor: colors.primary },
                ]}
              >
                <Text style={[styles.unreadCountText, colors.compactUi && { fontSize: 10, lineHeight: 12 }]}>
                  {unreadCount}
                </Text>
              </View>
            )}
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: topInset }]}>
      {/* Top Header */}
      <View style={[styles.header, colors.compactUi && { paddingHorizontal: 12, paddingVertical: 6 }]}>
        <View>
          <Text style={[styles.eyebrow, { color: colors.primary }]}>
            {activeOccasion ? activeOccasion.greeting.toUpperCase() : t('messages.eyebrow')}
          </Text>
          <Text style={[styles.headerTitle, colors.compactUi && { fontSize: 26, marginTop: 0 }, { color: colors.foreground }]}>
            {t('messages.title')}
          </Text>
        </View>

        <View style={styles.headerRight}>
          <MinimizedCallPill>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                router.push('/calls' as any);
              }}
              accessibilityRole="button"
              accessibilityLabel="Call history"
              style={({ pressed }) => [
                styles.callBtn,
                colors.compactUi && { width: 36, height: 36, borderRadius: 18 },
                {
                  backgroundColor: colors.card,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Ionicons name="call-outline" size={colors.compactUi ? 17 : 20} color={colors.primary} />
            </Pressable>
          </MinimizedCallPill>
        </View>
      </View>

      {/* Search Bar + Filter (Flex Row) */}
      <View
        style={[
          styles.searchWrap,
          { flexDirection: 'row', alignItems: 'center', gap: 10 },
          colors.compactUi && { paddingHorizontal: 12, paddingTop: 2, paddingBottom: 4 },
        ]}
      >
        <View
          style={[
            styles.searchBar,
            colors.compactUi && { height: 36, borderRadius: 11, paddingHorizontal: 10 },
            { flex: 1, backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Ionicons name="search-outline" size={colors.compactUi ? 16 : 18} color={colors.mutedForeground} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t('messages.searchPlaceholder')}
            placeholderTextColor={colors.mutedForeground}
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.searchInput, { color: colors.foreground }]}
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <Ionicons name="close-circle" size={16} color={colors.mutedForeground} />
            </Pressable>
          )}
        </View>
        <SegmentedFilter
          options={[
            { key: 'all', label: t('common.all') },
            { key: 'unread', label: t('common.unread') },
            { key: 'groups', label: t('common.groups') },
          ]}
          value={filter}
          onChange={setFilter}
          accessibilityLabel="Filter conversations"
        />
      </View>

      {/* Recent Conversations Header */}
      <View style={[styles.filterSection, colors.compactUi && { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 2 }]}>
        <Text style={[styles.filterSectionLabel, { color: colors.mutedForeground }]}>
          {t('messages.recentConversations')}
        </Text>
      </View>

      {/* Conversation List */}
      <FlatList
        data={filteredConversations}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={[
          styles.listContent,
          colors.compactUi && { paddingHorizontal: 0, paddingTop: 0 },
          filteredConversations.length === 0 && styles.listContentEmpty,
          { paddingBottom: insets.bottom + 140 },
        ]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <View style={[styles.emptyIconCircle, { backgroundColor: colors.card }]}>
              <Ionicons name="chatbubbles-outline" size={44} color={colors.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              {filter === 'unread'
                ? 'No Unread Messages'
                : filter === 'groups'
                  ? 'No Group Conversations'
                  : 'No Messages Found'}
            </Text>
            <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
              {search
                ? 'Try a different search term'
                : filter === 'unread'
                  ? "You're all caught up with your conversations"
                  : filter === 'groups'
                    ? 'Tap + to create a new group chat'
                    : 'Tap + to start a new chat or group'}
            </Text>
          </View>
        }
      />

      <View style={styles.floatingActions}>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            setCreateGroupModalVisible(true);
          }}
          style={({ pressed }) => [
            styles.aiBtn,
            colors.compactUi && { width: 38, height: 38, borderRadius: 19 },
            {
              backgroundColor: colors.card,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.border,
              opacity: pressed ? 0.72 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Create new group"
        >
          <Ionicons name="people-outline" size={colors.compactUi ? 19 : 21} color={colors.primary} />
        </Pressable>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            router.push('/ai-chat');
          }}
          style={({ pressed }) => [
            styles.aiBtn,
            colors.compactUi && { width: 38, height: 38, borderRadius: 16 },
            { backgroundColor: colors.background, opacity: pressed ? 0.7 : 1 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Open chat with Gil"
        >
          <Image
            source={colors.scheme === 'dark' ? require('@/assets/ai/icon-white.png') : require('@/assets/ai/icon-black.png')}
            style={[styles.aiIcon, colors.compactUi && { width: 28, height: 28 }]}
            contentFit="contain"
          />
        </Pressable>
      </View>

      {/* Long-press Action Sheet Modal (Delete, Remove, Block) */}
      <Modal
        visible={Boolean(actionModalConversation)}
        transparent
        animationType="slide"
        onRequestClose={() => setActionModalConversation(null)}
      >
        <Pressable
          style={styles.actionModalOverlay}
          onPress={() => setActionModalConversation(null)}
        >
          <Pressable
            style={[styles.actionModalSheet, { backgroundColor: colors.background, borderColor: colors.border, paddingTop: 0 }]}
            onPress={(e) => e.stopPropagation()}
          >
            <ModalSheetHandle />
            {/* Modal Header */}
            <View style={styles.actionModalHeader}>
              <Text style={[styles.actionModalEyebrow, { color: colors.primary }]}>
                CONVERSATION OPTIONS
              </Text>
              <ModalCloseButton onPress={() => { Haptics.selectionAsync(); setActionModalConversation(null); }} />
            </View>

            {/* Contact Info Row */}
            {actionModalConversation && (
              <View style={styles.actionContactCard}>
                <Avatar conversation={actionModalConversation} size={42} />
                <View style={{ flex: 1, gap: 1 }}>
                  <Text style={[styles.actionContactName, { color: colors.foreground }]} numberOfLines={1}>
                    {actionModalConversation.name}
                  </Text>
                  <Text style={styles.actionContactMeta} numberOfLines={1}>
                    <Text style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}>
                      {actionModalConversation.username || `@${actionModalConversation.name.toLowerCase().replace(/\s+/g, '.')}`}
                    </Text>
                    <Text style={{ color: colors.mutedForeground, fontFamily: 'Inter_400Regular' }}>
                      {' · ' + (actionModalConversation.isTeam || actionModalConversation.conversationType === 'group' ? 'Group' : actionModalConversation.isBlocked ? 'Blocked' : 'Active')}
                    </Text>
                  </Text>
                </View>
              </View>
            )}

            {/* Section Subtitle */}
            <Text style={[styles.actionSectionSubtitle, { color: colors.mutedForeground }]}>
              ACTIONS
            </Text>

            {/* Actions List */}
            <View style={styles.actionListWrap}>
              {/* Action 1: Delete chat history */}
              <Pressable
                onPress={handleDeleteHistory}
                style={({ pressed }) => [
                  styles.actionItemRow,
                  { backgroundColor: pressed ? colors.card : 'transparent' },
                ]}
              >
                <View style={[styles.actionItemIconWrap, { backgroundColor: '#EF444418' }]}>
                  <Ionicons name="trash-outline" size={18} color="#EF4444" />
                </View>
                <View style={styles.actionItemTextWrap}>
                  <Text style={[styles.actionItemTitle, { color: '#EF4444' }]}>
                    Delete Chat History
                  </Text>
                  <Text style={[styles.actionItemDesc, { color: colors.mutedForeground }]}>
                    Clear messages and call logs from your chat only
                  </Text>
                </View>
              </Pressable>

              {!actionModalConversation?.isTeam && <View style={[styles.actionItemDivider, { backgroundColor: colors.border }]} />}

              {/* Action 2: Remove from recent list */}
              <Pressable
                onPress={handleRemoveConversation}
                style={({ pressed }) => [
                  styles.actionItemRow,
                  { backgroundColor: pressed ? colors.card : 'transparent' },
                ]}
              >
                <View style={[styles.actionItemIconWrap, { backgroundColor: colors.primary + '18' }]}>
                  <Ionicons name="close-circle-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.actionItemTextWrap}>
                  <Text style={[styles.actionItemTitle, { color: colors.foreground }]}>
                    Remove Conversation
                  </Text>
                  <Text style={[styles.actionItemDesc, { color: colors.mutedForeground }]}>
                    Remove this chat from your recent list
                  </Text>
                </View>
              </Pressable>

              <View style={[styles.actionItemDivider, { backgroundColor: colors.border }]} />

              {/* Blocking applies to direct contacts, not an entire team. */}
              {!actionModalConversation?.isTeam && <Pressable
                onPress={handleToggleBlock}
                style={({ pressed }) => [
                  styles.actionItemRow,
                  { backgroundColor: pressed ? colors.card : 'transparent' },
                ]}
              >
                <View
                  style={[
                    styles.actionItemIconWrap,
                    {
                      backgroundColor: actionModalConversation?.isBlocked
                        ? '#10B98118'
                        : '#EF444418',
                    },
                  ]}
                >
                  <Ionicons
                    name={
                      actionModalConversation?.isBlocked
                        ? 'shield-checkmark-outline'
                        : 'ban-outline'
                    }
                    size={18}
                    color={actionModalConversation?.isBlocked ? '#10B981' : '#EF4444'}
                  />
                </View>
                <View style={styles.actionItemTextWrap}>
                  <Text
                    style={[
                      styles.actionItemTitle,
                      {
                        color: actionModalConversation?.isBlocked ? '#10B981' : '#EF4444',
                      },
                    ]}
                  >
                    {actionModalConversation?.isBlocked ? 'Unblock User' : 'Block User'}
                  </Text>
                  <Text style={[styles.actionItemDesc, { color: colors.mutedForeground }]}>
                    {actionModalConversation?.isBlocked
                      ? 'Allow messages and calls from this user again'
                      : 'Stop receiving messages and calls from this contact'}
                  </Text>
                </View>
              </Pressable>}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Open the matching profile for the selected conversation type. */}
      {selectedUser && (
        selectedUser.isTeam ? (
          <GroupProfileModal
            visible
            conversation={selectedUser}
            onClose={() => {
              setSelectedUser(null);
              setSelectedCustomProfile(null);
            }}
          />
        ) : (
          <UserProfileModal
            visible
            conversation={selectedUser}
            customProfile={selectedCustomProfile || undefined}
            onClose={() => {
              setSelectedUser(null);
              setSelectedCustomProfile(null);
            }}
          />
        )
      )}

      {/* Create Group Modal */}
      <CreateGroupModal
        visible={createGroupModalVisible}
        onClose={() => setCreateGroupModalVisible(false)}
        conversations={conversations}
        createTeam={createTeam}
      />

      {/* Draggable Side Offline Mode Icon + Quota Popover */}
      <OfflineModeFloatingBadge
        visible={offlineSendMode}
        quota={offlineQuota}
        accentColor={colors.primary}
        onGoOnline={() => {
          setOfflineSendModeState(false);
          void setOfflineSendMode(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  eyebrow: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1.6,
  },
  headerTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 30,
    letterSpacing: -1.0,
    marginTop: 2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  callBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  floatingActions: {
    position: 'absolute',
    right: 12,
    bottom: 16,
    alignItems: 'center',
    gap: 4,
  },
  addBtn: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  aiBtn: {
    width: 44,
    height: 44,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  aiIcon: { width: 34, height: 34 },
  searchWrap: {
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 14,

    paddingHorizontal: 12,
    gap: 8,
  },
  filterSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 6,
  },
  filterSectionLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1.3,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 0,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  listContentEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: 110,
  },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 12,
  },
  avatar: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarImage: {
    resizeMode: 'cover',
  },
  avatarText: {
    fontFamily: 'Inter_700Bold',
  },
  onlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 2,
  },
  blockedDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 15,
    height: 15,
    borderRadius: 7.5,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chatInfo: {
    flex: 1,
    gap: 4,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  chatTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  nameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    marginRight: 8,
  },
  chatName: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
  },
  chatTime: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
  },
  chatBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chatPreview: {
    fontSize: 13.5,
    flex: 1,
    marginRight: 8,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  unreadCountText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    color: '#FFFFFF',
    lineHeight: 13,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 8,
    width: '100%',
  },
  emptyIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emptyTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 290,
  },
  // Floating popover above + button
  popover: {
    position: 'absolute',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    minWidth: 156,
    overflow: 'visible',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 10,
    paddingVertical: 4,
  },
  popoverArrow: {
    position: 'absolute',
    bottom: -8,
    right: 14,
    width: 0,
    height: 0,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  popoverArrowInner: {
    position: 'absolute',
    bottom: -6,
    right: 15,
    width: 0,
    height: 0,
    borderLeftWidth: 7,
    borderRightWidth: 7,
    borderTopWidth: 7,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  popoverItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  popoverItemIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  popoverItemText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13.5,
  },
  popoverDivider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 12,
  },
  // Long-press Action Sheet Bottom Sheet (Matches NewThreadModal design)
  actionModalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(17, 32, 42, 0.65)',
  },
  actionModalSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 20,
    paddingBottom: Platform.OS === 'ios' ? 38 : 24,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  actionModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  actionModalEyebrow: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10.5,
    letterSpacing: 1.2,
  },
  actionCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionContactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
    marginBottom: 12,
  },
  actionContactName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14.5,
  },
  actionContactMeta: {
    fontSize: 12,
  },
  actionSectionSubtitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10.5,
    letterSpacing: 1.2,
    marginBottom: 2,
  },
  actionListWrap: {
    paddingBottom: 4,
  },
  actionItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 10,
  },
  actionItemIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  actionItemTextWrap: {
    flex: 1,
    gap: 1,
  },
  actionItemTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13.5,
  },
  actionItemDesc: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11.5,
    lineHeight: 15,
  },
  actionItemDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 50,
  },
  streakBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: 'rgba(249, 115, 22, 0.15)',
    marginLeft: 6,
  },
  streakBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#EA580C',
  },
});
