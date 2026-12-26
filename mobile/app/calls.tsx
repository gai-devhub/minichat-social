import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackButton } from '@/components/common/BackButton';
import { SegmentedFilter } from '@/components/common/SegmentedFilter';
import { UserAvatar } from '@/components/common/UserAvatar';
import { Text } from '@/context/theme-context';
import { useCall } from '@/context/call-context';
import { useColors } from '@/hooks/useColors';
import { getApiBaseUrl } from '@/services/uploadService';

interface CallHistoryItem {
  id: string;
  conversation_id: string;
  call_type: 'voice' | 'video';
  direction: 'outgoing' | 'incoming';
  status: string;
  duration_seconds: number;
  is_team: boolean;
  peer_name: string;
  peer_avatar_url?: string | null;
  peer_username?: string | null;
  created_at?: string | null;
}

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function CallsHistoryScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { startCall } = useCall();
  const [calls, setCalls] = useState<CallHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<'all' | 'missed'>('all');

  const loadCalls = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      if (!token) {
        setCalls([]);
        return;
      }
      const res = await fetch(`${getApiBaseUrl()}/chats/calls`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as CallHistoryItem[];
        setCalls(Array.isArray(data) ? data : []);
      }
    } catch {
      /* ignore network failure */
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadCalls();
  }, [loadCalls]);

  const visibleCalls = useMemo(() => {
    if (filter === 'all') return calls;
    return calls.filter(
      (c) => c.duration_seconds <= 0 && (c.status === 'missed' || c.status === 'declined' || !c.status),
    );
  }, [calls, filter]);

  const triggerCallBack = (item: CallHistoryItem, type: 'voice' | 'video') => {
    Haptics.selectionAsync();
    startCall({
      type,
      callerName: item.peer_name,
      callerHandle: item.peer_username ? `@${item.peer_username}` : '',
      callerAvatarUrl: item.peer_avatar_url || '',
      conversationId: item.conversation_id,
      teamName: item.is_team ? item.peer_name : undefined,
      teamUsername: item.is_team && item.peer_username ? `@${item.peer_username}` : undefined,
      teamAvatarUrl: item.is_team ? item.peer_avatar_url || undefined : undefined,
    });
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.canvas }]}>
      <View
        style={[
          styles.scene,
          {
            backgroundColor: colors.background,
            paddingTop: Math.max(insets.top, 16) + 6,
            paddingBottom: insets.bottom,
          },
        ]}
      >
        <View style={[styles.header, colors.compactUi && { paddingHorizontal: 14, paddingBottom: 10 }]}>
          <BackButton />
          <View style={styles.headerText}>
            <Text style={[styles.eyebrow, { color: colors.primary }]}>ACTIVITY</Text>
            <Text style={[styles.title, { color: colors.foreground }]}>Calls</Text>
          </View>
          <SegmentedFilter
            options={[
              { key: 'all', label: 'All' },
              { key: 'missed', label: 'Missed' },
            ]}
            value={filter}
            onChange={(next) => setFilter(next as 'all' | 'missed')}
            accessibilityLabel="Filter calls"
          />
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : visibleCalls.length === 0 ? (
          <View style={styles.center}>
            <Ionicons name="call-outline" size={38} color={colors.mutedForeground} />
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              {filter === 'missed' ? 'No missed calls' : 'No call history yet'}
            </Text>
            <Text style={[styles.emptyCopy, { color: colors.mutedForeground }]}>
              {filter === 'missed'
                ? 'Missed and unanswered calls will show up here.'
                : 'Your voice and video calls will appear here.'}
            </Text>
          </View>
        ) : (
          <FlatList
            data={visibleCalls}
            keyExtractor={(item) => item.id}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void loadCalls(true)}
                tintColor={colors.primary}
              />
            }
            contentContainerStyle={{ paddingBottom: 24 }}
            ItemSeparatorComponent={() => (
              <View style={[styles.separator, { backgroundColor: colors.border }]} />
            )}
            renderItem={({ item }) => {
              const isMissed =
                item.duration_seconds <= 0 &&
                (item.status === 'missed' || item.status === 'declined' || !item.status);
              const duration = formatDuration(item.duration_seconds);
              const detailText = isMissed
                ? (item.direction === 'outgoing' ? 'No answer' : 'Missed')
                : duration
                ? `${item.direction === 'outgoing' ? 'Outgoing' : 'Incoming'} · ${duration}`
                : item.direction === 'outgoing'
                ? 'Outgoing'
                : 'Incoming';

              return (
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    router.push(`/chat/${item.conversation_id}` as any);
                  }}
                  style={({ pressed }) => [
                    styles.row,
                    colors.compactUi && { paddingVertical: 8, paddingHorizontal: 14, gap: 10 },
                    { backgroundColor: pressed ? colors.card : 'transparent' },
                  ]}
                >
                  <UserAvatar
                    name={item.peer_name}
                    url={item.peer_avatar_url || undefined}
                    size={colors.compactUi ? 40 : 46}
                    showStatusDot={false}
                  />
                  <View style={styles.rowBody}>
                    <Text style={[styles.rowName, { color: colors.foreground }]} numberOfLines={1}>
                      {item.peer_name}
                    </Text>
                    <View style={styles.rowMeta}>
                      <Ionicons
                        name={
                          isMissed
                            ? 'call-outline'
                            : item.direction === 'outgoing'
                            ? 'arrow-up-outline'
                            : 'arrow-down-outline'
                        }
                        size={13}
                        color={isMissed ? '#EF4444' : colors.mutedForeground}
                      />
                      <Text
                        style={[
                          styles.rowMetaText,
                          { color: isMissed ? '#EF4444' : colors.mutedForeground },
                        ]}
                        numberOfLines={1}
                      >
                        {item.call_type === 'video' ? 'Video' : 'Voice'} · {detailText}
                        {item.created_at ? ` · ${formatRelativeTime(item.created_at)}` : ''}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.rowActions}>
                    <Pressable
                      onPress={() => triggerCallBack(item, 'voice')}
                      hitSlop={8}
                      style={({ pressed }) => [styles.callBtn, { opacity: pressed ? 0.6 : 1 }]}
                      accessibilityLabel={`Voice call ${item.peer_name}`}
                    >
                      <Ionicons name="call-outline" size={18} color={colors.mutedForeground} />
                    </Pressable>
                    <Pressable
                      onPress={() => triggerCallBack(item, 'video')}
                      hitSlop={8}
                      style={({ pressed }) => [styles.callBtn, { opacity: pressed ? 0.6 : 1 }]}
                      accessibilityLabel={`Video call ${item.peer_name}`}
                    >
                      <Ionicons name="videocam-outline" size={18} color={colors.mutedForeground} />
                    </Pressable>
                  </View>
                </Pressable>
              );
            }}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scene: {
    flex: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  headerText: {
    flex: 1,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginTop: 6,
  },
  emptyCopy: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 19,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  rowName: {
    fontSize: 15,
    fontWeight: '600',
  },
  rowMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  rowMetaText: {
    fontSize: 12.5,
    flexShrink: 1,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  callBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 78,
  },
});
