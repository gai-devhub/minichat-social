import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackButton } from '@/components/common/BackButton';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { ModalSheetHandle } from '@/components/common/ModalSheetHeader';
import { SegmentedFilter } from '@/components/common/SegmentedFilter';
import { UserAvatar } from '@/components/common/UserAvatar';
import { useChat } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';

const getApiBaseUrl = () => {
  if (Platform.OS === 'android') return 'http://10.0.2.2:8000/api';
  return 'http://127.0.0.1:8000/api';
};

function formatRelativeTime(dateStr?: string): string {
  if (!dateStr) return 'Just now';
  try {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    if (isNaN(diffMs) || diffMs < 0) return 'Just now';

    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHr = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHr / 24);

    if (diffSec < 60) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHr < 24) return `${diffHr}h ago`;
    if (diffDay === 1) return 'Yesterday';
    if (diffDay < 7) return `${diffDay}d ago`;
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  } catch {
    return 'Just now';
  }
}

export type NotificationType = 'message' | 'agenda' | 'announcement' | 'break' | 'system';

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  time: string;
  read: boolean;
  senderName?: string;
  senderInitials?: string;
  senderAvatarUrl?: string;
  senderId?: string;
  isTeam?: boolean;
  actionRoute?: string;
  iconName: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  iconColor: string;
}

type FilterType = 'all' | 'unread' | 'messages' | 'updates';

export default function NotificationsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 48);
  const bottomInset = Math.max(insets.bottom, 20);

  const { conversations, blockUser } = useChat();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [actionModalNotif, setActionModalNotif] = useState<NotificationItem | null>(null);

  const fetchNotificationsFromDb = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`${getApiBaseUrl()}/notifications`, { headers });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          const dbNotifs: NotificationItem[] = data.map((d: any) => {
            const actionRoute = d.action_route || undefined;
            const routedConversation = actionRoute
              ? conversations.find((conv) => actionRoute === `/chat/${conv.id}`)
              : undefined;
            return {
              id: String(d.id),
              type: d.type || 'message',
              title: String(d.title || '').replace(/\bagendas\b/gi, 'events').replace(/\bagenda\b/gi, 'event'),
              message: String(d.body || '').replace(/\bagendas\b/gi, 'events').replace(/\bagenda\b/gi, 'event'),
              time: formatRelativeTime(d.created_at),
              read: Boolean(d.is_read),
              senderName: d.sender_name || undefined,
              senderInitials: d.sender_initials || undefined,
              senderAvatarUrl: d.sender_avatar_url || undefined,
              senderId: d.sender_id ? String(d.sender_id) : undefined,
              isTeam: Boolean(routedConversation?.isTeam),
              actionRoute,
              iconName: (d.icon_name as any) || (d.type === 'message' ? 'chatbubble-ellipses' : 'notifications'),
              iconBg: d.icon_bg || 'rgba(255, 107, 85, 0.18)',
              iconColor: d.icon_color || '#FF6B55',
            };
          });

          // Merge incoming unread messages from active conversations (only the latest message per person)
          const convNotifs: NotificationItem[] = [];
          for (const conv of conversations) {
            const unreadMsgs = conv.messages.filter(
              (m) =>
                m.sender === 'them' &&
                m.status !== 'read' &&
                m.mediaType !== 'coffee_match' &&
                !m.text?.trim().startsWith('{"type":"coffee_match"'),
            );
            if (unreadMsgs.length > 0) {
              const latestMsg = unreadMsgs[unreadMsgs.length - 1];
              convNotifs.push({
                id: `conv-msg-${latestMsg.id}`,
                type: 'message',
                title: conv.name,
                message: latestMsg.text || (latestMsg.mediaType ? `Sent an attachment (${latestMsg.mediaType})` : 'Sent a message'),
                time: formatRelativeTime(latestMsg.createdAt),
                read: false,
                senderName: conv.name,
                senderInitials: conv.initials,
                senderAvatarUrl: conv.avatarUrl,
                senderId: conv.id,
                isTeam: Boolean(conv.isTeam),
                actionRoute: `/chat/${conv.id}`,
                iconName: 'chatbubble-ellipses',
                iconBg: 'rgba(255, 107, 85, 0.18)',
                iconColor: '#FF6B55',
              });
            }
          }

          // Deduplicate and collapse notifications:
          // 1. Messages from the same sender/chat: keep ONLY the latest message
          // 2. Automated notifications (Welcome to..., Sarah Chen, Encryption Ready): keep each at most once
          const allCandidates = [...convNotifs, ...dbNotifs];
          const finalNotifs: NotificationItem[] = [];
          const seenMessages = new Set<string>();
          const seenAutomated = new Set<string>();

          for (const item of allCandidates) {
            if (item.type === 'message' && item.actionRoute && item.actionRoute.startsWith('/chat/')) {
              if (!seenMessages.has(item.actionRoute)) {
                seenMessages.add(item.actionRoute);
                finalNotifs.push(item);
              }
            } else if (
              item.title === 'Sarah Chen' ||
              item.title.startsWith('Welcome to ') ||
              item.title === 'End-to-End Encryption Ready'
            ) {
              const autoKey =
                item.title === 'Sarah Chen'
                  ? 'sarah_chen'
                  : item.title.startsWith('Welcome to ')
                  ? 'welcome_announcement'
                  : 'e2ee_system';
              if (!seenAutomated.has(autoKey)) {
                seenAutomated.add(autoKey);
                finalNotifs.push(item);
              }
            } else if (item.type === 'message') {
              const msgKey = item.actionRoute || (item.senderId ? `sender-${item.senderId}` : item.title);
              if (!seenMessages.has(msgKey)) {
                seenMessages.add(msgKey);
                finalNotifs.push(item);
              }
            } else {
              const otherKey = `${item.type}-${item.title}`;
              if (!seenAutomated.has(otherKey)) {
                seenAutomated.add(otherKey);
                finalNotifs.push(item);
              }
            }
          }

          setNotifications(finalNotifs);
        }
      }
    } catch (e) {
      console.warn('Could not fetch notifications from database:', e);
    }
  }, [conversations]);

  useFocusEffect(
    useCallback(() => {
      fetchNotificationsFromDb();
    }, [fetchNotificationsFromDb])
  );

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  const filteredNotifications = useMemo(() => {
    switch (activeFilter) {
      case 'unread':
        return notifications.filter((n) => !n.read);
      case 'messages':
        return notifications.filter((n) => n.type === 'message');
      case 'updates':
        return notifications.filter((n) => n.type !== 'message');
      default:
        return notifications;
    }
  }, [notifications, activeFilter]);

  const handleMarkAllAsRead = async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));

    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      await fetch(`${getApiBaseUrl()}/notifications/mark-all-read`, {
        method: 'POST',
        headers,
      });
    } catch (e) {
      console.warn('Error marking all notifications read in db:', e);
    }
  };

  const handleNotificationPress = async (notif: NotificationItem) => {
    Haptics.selectionAsync();
    setNotifications((prev) =>
      prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
    );

    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      await fetch(`${getApiBaseUrl()}/notifications/${notif.id}/read`, {
        method: 'PATCH',
        headers,
      });
    } catch (e) {
      console.warn('Error updating notification read in db:', e);
    }

    if (notif.actionRoute) {
      router.push(notif.actionRoute as any);
    }
  };

  const handleRowLongPress = (notif: NotificationItem) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setActionModalNotif(notif);
  };

  const handleDeleteNotification = async () => {
    if (!actionModalNotif) return;
    const targetId = actionModalNotif.id;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setNotifications((prev) => prev.filter((n) => n.id !== targetId));
    setActionModalNotif(null);

    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      await fetch(`${getApiBaseUrl()}/notifications/${targetId}`, {
        method: 'DELETE',
        headers,
      });
    } catch (e) {
      console.warn('Error deleting notification from db:', e);
    }
  };

  const handleRemoveAllRead = async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setNotifications((prev) => prev.filter((n) => !n.read));
    setActionModalNotif(null);

    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      await fetch(`${getApiBaseUrl()}/notifications/clear-read`, {
        method: 'DELETE',
        headers,
      });
    } catch (e) {
      console.warn('Error clearing read notifications in db:', e);
    }
  };

  const handleBlockSender = () => {
    if (!actionModalNotif) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);

    // If matching sender exists in conversations, block them
    if (actionModalNotif.senderName || actionModalNotif.senderId) {
      const match = conversations.find(
        (c) =>
          (actionModalNotif.senderId && c.id === actionModalNotif.senderId) ||
          (actionModalNotif.senderName &&
            c.name.toLowerCase() === actionModalNotif.senderName.toLowerCase())
      );
      if (match) {
        blockUser(match.id);
      }
    }

    // Also remove notifications from this sender
    const targetId = actionModalNotif.id;
    setNotifications((prev) =>
      prev.filter(
        (n) =>
          n.id !== targetId &&
          n.senderName !== actionModalNotif.senderName
      )
    );
    setActionModalNotif(null);
  };

  const renderItem = ({ item }: { item: NotificationItem }) => {
    return (
      <Pressable
        onPress={() => handleNotificationPress(item)}
        onLongPress={() => handleRowLongPress(item)}
        delayLongPress={300}
        style={({ pressed }) => [
          styles.notifRow,
          {
            backgroundColor: pressed ? colors.card : 'transparent',
          },
        ]}
      >
        {item.isTeam ? (
          <View style={[styles.iconWrap, { backgroundColor: colors.accent || colors.muted }]}>
            <Ionicons name="people" size={21} color={colors.primary} />
          </View>
        ) : item.senderName ? (
          <UserAvatar
            name={item.senderName}
            initials={item.senderInitials}
            url={item.senderAvatarUrl}
            size={42}
            shape="squircle"
            showStatusDot={false}
          />
        ) : (
          <View style={[styles.iconWrap, { backgroundColor: item.iconBg }]}>
            <Ionicons name={item.iconName} size={20} color={item.iconColor} />
          </View>
        )}

        <View style={[styles.notifCopy, { borderBottomColor: colors.border }]}>
          <View style={styles.topTitleRow}>
            <View style={styles.titleWithDot}>
              {!item.read && <View style={[styles.unreadDot, { backgroundColor: colors.primary }]} />}
              <Text
                style={[
                  styles.notifTitle,
                  {
                    color: colors.foreground,
                    fontFamily: !item.read ? 'Inter_700Bold' : 'Inter_600SemiBold',
                  },
                ]}
                numberOfLines={1}
              >
                {item.title}
              </Text>
            </View>
            <Text
              style={[
                styles.timeText,
                { color: !item.read ? colors.primary : colors.mutedForeground },
              ]}
            >
              {item.time}
            </Text>
          </View>
          <Text
            style={[
              styles.notifMessage,
              {
                color: !item.read ? colors.foreground : colors.mutedForeground,
                fontFamily: !item.read ? 'Inter_500Medium' : 'Inter_400Regular',
              },
            ]}
            numberOfLines={1}
          >
            {item.message}
          </Text>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: topInset }]}>
      {/* Header */}
      <View style={styles.header}>
        <BackButton />
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Notifications</Text>
        <Pressable
          onPress={handleMarkAllAsRead}
          disabled={unreadCount === 0}
          style={({ pressed }) => [
            styles.markReadBtn,
            { backgroundColor: colors.card, opacity: unreadCount === 0 ? 0.35 : pressed ? 0.7 : 1 },
          ]}
          hitSlop={8}
        >
          <Ionicons name="checkmark-done" size={20} color={colors.primary} />
        </Pressable>
      </View>

      <FlatList
        data={filteredNotifications}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={[
          styles.listContent,
          filteredNotifications.length === 0 && styles.listContentEmpty,
          { paddingBottom: bottomInset + 30 },
        ]}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.headerSectionWrap}>
            {/* Hero Summary Card with Curved Line Design */}
            <View style={[styles.heroCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <LinearGradient
                colors={[colors.card, colors.secondary]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.heroRow}>
                <View style={[styles.heroIconWrap, { backgroundColor: colors.muted }]}>
                  <Ionicons name="notifications" size={24} color={colors.primary} />
                </View>
                <View style={styles.heroCopy}>
                  <Text style={[styles.heroLabel, { color: colors.primary }]}>ACTIVITY FEED</Text>
                  <Text style={[styles.heroTitle, { color: colors.foreground }]}>
                    {unreadCount > 0 ? `${unreadCount} unread updates` : 'All caught up!'}
                  </Text>
                  <Text style={[styles.heroSub, { color: colors.mutedForeground }]}>
                    Stay updated with messages, meetings and team announcements.
                  </Text>
                </View>
              </View>
            </View>

            {/* Filter Pills in Flex Row */}
            <View style={styles.filterSection}>
              <Text style={[styles.filterSectionLabel, { color: colors.mutedForeground }]}>
                {filteredNotifications.length}{' '}
                {filteredNotifications.length === 1 ? 'NOTIFICATION' : 'NOTIFICATIONS'}
              </Text>
              <SegmentedFilter
                options={['all', 'unread', 'messages', 'updates'] as const}
                value={activeFilter}
                onChange={setActiveFilter}
                accessibilityLabel="Filter notifications"
              />
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <View style={[styles.emptyIconCircle, { backgroundColor: colors.card }]}>
              <Ionicons name="notifications-off-outline" size={44} color={colors.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No notifications</Text>
            <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
              {activeFilter === 'unread'
                ? "You've read all your notifications."
                : activeFilter === 'messages'
                  ? 'No message notifications right now.'
                  : activeFilter === 'updates'
                    ? 'No update notifications right now.'
                    : 'No activity found in this category.'}
            </Text>
          </View>
        }
      />

      {/* Long-press Action Sheet Modal for Notifications */}
      <Modal
        visible={Boolean(actionModalNotif)}
        transparent
        animationType="slide"
        onRequestClose={() => setActionModalNotif(null)}
      >
        <Pressable
          style={styles.actionModalOverlay}
          onPress={() => setActionModalNotif(null)}
        >
          <Pressable
            style={[styles.actionModalSheet, { backgroundColor: colors.background, borderColor: colors.border, paddingTop: 0 }]}
            onPress={(e) => e.stopPropagation()}
          >
            <ModalSheetHandle />
            {/* Header */}
            <View style={styles.actionModalHeader}>
              <Text style={[styles.actionModalEyebrow, { color: colors.primary }]}>
                NOTIFICATION OPTIONS
              </Text>
              <ModalCloseButton onPress={() => { Haptics.selectionAsync(); setActionModalNotif(null); }} />
            </View>

            {/* Notification Info Row */}
            {actionModalNotif && (
              <View style={styles.actionContactCard}>
                {actionModalNotif.isTeam ? (
                  <View style={[styles.actionItemIconWrap, { backgroundColor: colors.accent || colors.muted }]}>
                    <Ionicons name="people" size={19} color={colors.primary} />
                  </View>
                ) : actionModalNotif.senderName ? (
                  <UserAvatar
                    name={actionModalNotif.senderName}
                    initials={actionModalNotif.senderInitials}
                    url={actionModalNotif.senderAvatarUrl}
                    size={38}
                    shape="squircle"
                    showStatusDot={false}
                  />
                ) : (
                  <View style={[styles.actionItemIconWrap, { backgroundColor: actionModalNotif.iconBg }]}>
                    <Ionicons name={actionModalNotif.iconName} size={18} color={actionModalNotif.iconColor} />
                  </View>
                )}
                <View style={{ flex: 1, gap: 1 }}>
                  <Text style={[styles.actionContactName, { color: colors.foreground }]} numberOfLines={1}>
                    {actionModalNotif.title}
                  </Text>
                  <Text style={styles.actionContactMeta} numberOfLines={1}>
                    <Text style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}>
                      {actionModalNotif.time}
                    </Text>
                    <Text style={{ color: colors.mutedForeground, fontFamily: 'Inter_400Regular' }}>
                      {' · ' + actionModalNotif.type.toUpperCase()}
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
              {/* Action 1: Delete this notification */}
              <Pressable
                onPress={handleDeleteNotification}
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
                    Delete Notification
                  </Text>
                  <Text style={[styles.actionItemDesc, { color: colors.mutedForeground }]}>
                    Remove this notification from your feed
                  </Text>
                </View>
              </Pressable>

              <View style={[styles.actionItemDivider, { backgroundColor: colors.border }]} />

              {/* Action 2: Remove All Read */}
              <Pressable
                onPress={handleRemoveAllRead}
                style={({ pressed }) => [
                  styles.actionItemRow,
                  { backgroundColor: pressed ? colors.card : 'transparent' },
                ]}
              >
                <View style={[styles.actionItemIconWrap, { backgroundColor: colors.primary + '18' }]}>
                  <Ionicons name="checkmark-done-circle-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.actionItemTextWrap}>
                  <Text style={[styles.actionItemTitle, { color: colors.foreground }]}>
                    Remove All Read
                  </Text>
                  <Text style={[styles.actionItemDesc, { color: colors.mutedForeground }]}>
                    Clear all already-read notifications
                  </Text>
                </View>
              </Pressable>

              {/* Action 3: Block User (if sender exists) */}
              {Boolean(actionModalNotif?.senderName) && (
                <>
                  <View style={[styles.actionItemDivider, { backgroundColor: colors.border }]} />
                  <Pressable
                    onPress={handleBlockSender}
                    style={({ pressed }) => [
                      styles.actionItemRow,
                      { backgroundColor: pressed ? colors.card : 'transparent' },
                    ]}
                  >
                    <View style={[styles.actionItemIconWrap, { backgroundColor: '#EF444418' }]}>
                      <Ionicons name="ban-outline" size={18} color="#EF4444" />
                    </View>
                    <View style={styles.actionItemTextWrap}>
                      <Text style={[styles.actionItemTitle, { color: '#EF4444' }]}>
                        Block {actionModalNotif?.senderName}
                      </Text>
                      <Text style={[styles.actionItemDesc, { color: colors.mutedForeground }]}>
                        Block messages and updates from this user
                      </Text>
                    </View>
                  </Pressable>
                </>
              )}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  headerTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    letterSpacing: -0.2,
  },
  markReadBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingBottom: 30,
  },
  headerSectionWrap: {
    paddingHorizontal: 20,
  },
  heroCard: {
    borderRadius: 20,
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    marginTop: 4,
    marginBottom: 16,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroCopy: {
    flex: 1,
    gap: 2,
  },
  heroLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1.4,
  },
  heroTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 17,
    letterSpacing: -0.3,
  },
  heroSub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    lineHeight: 15,
  },
  filterSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  filterSectionLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1.3,
  },
  notifRow: {
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notifCopy: {
    flex: 1,
    paddingVertical: 12,
    gap: 3,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  topTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleWithDot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  notifTitle: {
    fontSize: 15,
    flex: 1,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  notifMessage: {
    fontSize: 13,
  },
  timeText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },
  listContentEmpty: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  emptyCard: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 8,
    width: '100%',
    paddingVertical: 32,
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
  emptySub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 290,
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
});
