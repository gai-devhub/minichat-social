import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CameraView } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, TextInput } from '@/context/theme-context';
import { UserAvatar } from '@/components/common/UserAvatar';
import { ModalSheetHeader } from '@/components/common/ModalSheetHeader';
import { useColors } from '@/hooks/useColors';
import type { CallParticipant } from '@/context/call-context';
import { CallAudioWaveform } from './CallAudioWaveform';

export function sortCallParticipants(
  participants: CallParticipant[],
  pinnedId?: string | null,
): CallParticipant[] {
  const score = (p: CallParticipant): number => {
    if (pinnedId && p.id === pinnedId) return 1000;
    let s = 0;
    if (p.status === 'joined') s += 100;
    if (p.isSpeaking && !p.isMuted) s += 80;
    if (p.handRaised) s += 40;
    if (!p.isVideoOff && p.status === 'joined') s += 20;
    if (p.role === 'host') s += 10;
    if (p.isSelf) s += 5;
    return s;
  };
  return [...participants].sort((a, b) => score(b) - score(a));
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/* ============================================================================
 * 1. GROUP VOICE CALL STAGE (3-4 -> 5-12 -> 13-300 Stage + Listeners)
 * ============================================================================ */

interface GroupVoiceCallStageProps {
  participants: CallParticipant[];
  pinnedParticipantId: string | null;
  onPinParticipant: (id: string | null) => void;
  onOpenParticipants: () => void;
  isConnected: boolean;
  isMuted: boolean;
  compact?: boolean;
}

export function GroupVoiceCallStage({
  participants,
  pinnedParticipantId,
  onPinParticipant,
  onOpenParticipants,
  isConnected,
  isMuted,
  compact = false,
}: GroupVoiceCallStageProps) {
  const colors = useColors();
  const sorted = useMemo(
    () => sortCallParticipants(participants, pinnedParticipantId),
    [participants, pinnedParticipantId],
  );
  const count = sorted.length;

  // Tier 3 (13 - 300 members): Stage (Speaking + Raised Hands) + Virtualized Listeners Grid
  if (count >= 13) {
    const speakers = sorted.filter(
      (p) => p.role === 'host' || p.isSelf || (p.status === 'joined' && (!p.isMuted || p.isSpeaking)),
    );
    const stageSpeakers = (speakers.length > 0 ? speakers : sorted.slice(0, 6)).slice(0, 8);
    const stageIds = new Set(stageSpeakers.map((p) => p.id));
    const raisedHands = sorted.filter((p) => p.handRaised && !stageIds.has(p.id));
    const listeners = sorted.filter((p) => !stageIds.has(p.id));

    return (
      <View style={styles.stageContainer}>
        <FlatList
          data={listeners}
          keyExtractor={(item) => item.id}
          numColumns={4}
          showsVerticalScrollIndicator={false}
          initialNumToRender={16}
          maxToRenderPerBatch={16}
          windowSize={5}
          contentContainerStyle={styles.stageListContent}
          columnWrapperStyle={styles.listenerRow}
          ListHeaderComponent={
            <View style={styles.stageHeaderWrap}>
              <View style={styles.sectionLabelRow}>
                <Text style={styles.sectionLabel}>SPEAKING · {stageSpeakers.length}</Text>
                <Pressable onPress={onOpenParticipants} hitSlop={8}>
                  <Text style={[styles.sectionLink, { color: colors.primary }]}>
                    See all {count}
                  </Text>
                </Pressable>
              </View>

              <View style={styles.speakerGrid}>
                {stageSpeakers.map((p) => {
                  const speaking = p.isSpeaking && !p.isMuted;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => onPinParticipant(p.id)}
                      style={styles.stageSpeakerTile}
                    >
                      <View
                        style={[
                          styles.avatarRing,
                          speaking && { borderColor: colors.primary, borderWidth: 2.5 },
                          p.status === 'ringing' && { opacity: 0.55 },
                        ]}
                      >
                        <UserAvatar url={p.avatarUrl} name={p.name} size={compact ? 52 : 60} showStatusDot={false} />
                        {p.isMuted && (
                          <View style={styles.smallMuteBadge}>
                            <Ionicons name="mic-off" size={10} color="#FFFFFF" />
                          </View>
                        )}
                        {p.handRaised && (
                          <View style={styles.handBadge}>
                            <Ionicons name="hand-left" size={10} color="#111827" />
                          </View>
                        )}
                      </View>
                      <Text style={styles.tileNameSmall} numberOfLines={1}>
                        {p.isSelf ? 'You' : p.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {raisedHands.length > 0 && (
                <View style={styles.raisedStrip}>
                  <Ionicons name="hand-left" size={13} color="#FBBF24" />
                  <Text style={styles.raisedStripText} numberOfLines={1}>
                    {raisedHands.length} raised {raisedHands.length === 1 ? 'hand' : 'hands'}
                  </Text>
                </View>
              )}

              <View style={[styles.sectionLabelRow, { marginTop: 14 }]}>
                <Text style={styles.sectionLabel}>LISTENERS · {listeners.length}</Text>
              </View>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.listenerTile}>
              <View style={[styles.listenerAvatarWrap, item.status === 'ringing' && { opacity: 0.5 }]}>
                <UserAvatar url={item.avatarUrl} name={item.name} size={44} showStatusDot={false} />
                {item.handRaised && (
                  <View style={styles.handBadge}>
                    <Ionicons name="hand-left" size={9} color="#111827" />
                  </View>
                )}
              </View>
              <Text style={styles.listenerName} numberOfLines={1}>
                {item.isSelf ? 'You' : item.name}
              </Text>
            </View>
          )}
        />

        <View style={styles.stageWaveformBar}>
          <CallAudioWaveform isActive={isConnected} isMuted={isMuted} color={colors.primary} compact />
        </View>
      </View>
    );
  }

  // Tier 2 (5 - 12 members): 3-column scrollable avatar grid
  if (count >= 5) {
    return (
      <View style={styles.stageContainer}>
        <FlatList
          data={sorted}
          keyExtractor={(item) => item.id}
          numColumns={3}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.mediumGridContent}
          columnWrapperStyle={styles.mediumGridRow}
          renderItem={({ item }) => {
            const speaking = item.isSpeaking && !item.isMuted;
            return (
              <Pressable
                onPress={() => onPinParticipant(item.id)}
                style={[
                  styles.mediumVoiceCard,
                  speaking && { borderColor: colors.primary, borderWidth: 1.5 },
                ]}
              >
                <View style={[styles.avatarRing, item.status === 'ringing' && { opacity: 0.55 }]}>
                  <UserAvatar url={item.avatarUrl} name={item.name} size={compact ? 50 : 58} showStatusDot={false} />
                  {item.isMuted && (
                    <View style={styles.smallMuteBadge}>
                      <Ionicons name="mic-off" size={10} color="#FFFFFF" />
                    </View>
                  )}
                  {item.handRaised && (
                    <View style={styles.handBadge}>
                      <Ionicons name="hand-left" size={10} color="#111827" />
                    </View>
                  )}
                </View>
                <Text style={styles.tileNameSmall} numberOfLines={1}>
                  {item.isSelf ? 'You' : item.name}
                </Text>
                <Text style={styles.tileSubSmall} numberOfLines={1}>
                  {item.status === 'ringing' ? 'Ringing…' : item.role === 'host' ? 'Host' : speaking ? 'Speaking' : 'In call'}
                </Text>
              </Pressable>
            );
          }}
        />
        <View style={styles.stageWaveformBar}>
          <CallAudioWaveform isActive={isConnected} isMuted={isMuted} color={colors.primary} compact />
        </View>
      </View>
    );
  }

  // Tier 1 (3 - 4 members): 2x2 large avatar cards (for 3: 2 top + 1 centered bottom)
  return (
    <View style={styles.smallGroupWrap}>
      <View style={styles.smallGroupGrid}>
        {sorted.map((item) => {
          const speaking = item.isSpeaking && !item.isMuted;
          return (
            <Pressable
              key={item.id}
              onPress={() => onPinParticipant(item.id)}
              style={[
                styles.largeVoiceCard,
                count === 3 && styles.largeVoiceCardThird,
                speaking && { borderColor: colors.primary, borderWidth: 1.5 },
              ]}
            >
              <View style={[styles.avatarRing, item.status === 'ringing' && { opacity: 0.55 }]}>
                <UserAvatar url={item.avatarUrl} name={item.name} size={compact ? 62 : 74} showStatusDot={false} />
                {item.isMuted && (
                  <View style={styles.smallMuteBadge}>
                    <Ionicons name="mic-off" size={11} color="#FFFFFF" />
                  </View>
                )}
                {item.handRaised && (
                  <View style={styles.handBadge}>
                    <Ionicons name="hand-left" size={11} color="#111827" />
                  </View>
                )}
              </View>
              <Text style={styles.largeTileName} numberOfLines={1}>
                {item.isSelf ? 'You' : item.name}
              </Text>
              <Text style={styles.tileSubSmall} numberOfLines={1}>
                {item.status === 'ringing' ? 'Ringing…' : item.role === 'host' ? 'Host' : speaking ? 'Speaking' : 'Connected'}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.stageWaveformBar}>
        <CallAudioWaveform isActive={isConnected} isMuted={isMuted} color={colors.primary} compact={compact} />
      </View>
    </View>
  );
}

/* ============================================================================
 * 2. GROUP VIDEO CALL STAGE (3 -> 4 -> 5-6 -> 7-300 Paginated Grid / Spotlight)
 * ============================================================================ */

interface GroupVideoCallStageProps {
  participants: CallParticipant[];
  pinnedParticipantId: string | null;
  viewMode: 'grid' | 'speaker';
  onPinParticipant: (id: string | null) => void;
  isFrontCamera: boolean;
  cameraGranted: boolean;
  visible: boolean;
  compact?: boolean;
}

export function GroupVideoCallStage({
  participants,
  pinnedParticipantId,
  viewMode,
  onPinParticipant,
  isFrontCamera,
  cameraGranted,
  visible,
  compact = false,
}: GroupVideoCallStageProps) {
  const colors = useColors();
  const { width, height } = useWindowDimensions();
  const [pageIndex, setPageIndex] = useState(0);

  const sorted = useMemo(
    () => sortCallParticipants(participants, pinnedParticipantId),
    [participants, pinnedParticipantId],
  );

  const renderVideoTile = (
    item: CallParticipant,
    tileStyle: any,
    avatarSize: number,
    allowLiveCamera: boolean,
  ) => {
    const isPinned = pinnedParticipantId === item.id;
    const speaking = item.isSpeaking && !item.isMuted;
    const showLocalCamera = allowLiveCamera && item.isSelf && !item.isVideoOff && cameraGranted && visible;

    return (
      <Pressable
        key={item.id}
        onPress={() => {
          Haptics.selectionAsync();
          onPinParticipant(item.id);
        }}
        style={[
          styles.videoTile,
          tileStyle,
          speaking && { borderColor: colors.primary, borderWidth: 2 },
          isPinned && { borderColor: '#2DD4BF', borderWidth: 2 },
        ]}
      >
        {showLocalCamera ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing={isFrontCamera ? 'front' : 'back'}
            mirror={isFrontCamera}
            active={visible}
          />
        ) : (
          <View style={styles.videoTileFallback}>
            <View style={item.status === 'ringing' ? { opacity: 0.55 } : undefined}>
              <UserAvatar url={item.avatarUrl} name={item.name} size={avatarSize} showStatusDot={false} />
            </View>
            {item.status === 'ringing' && (
              <Text style={styles.ringingTag}>Ringing…</Text>
            )}
          </View>
        )}

        {/* Top-right badges */}
        <View style={styles.tileTopBadges}>
          {isPinned && (
            <View style={styles.pinBadge}>
              <Ionicons name="pin" size={11} color="#FFFFFF" />
            </View>
          )}
          {item.handRaised && (
            <View style={styles.handPill}>
              <Ionicons name="hand-left" size={11} color="#111827" />
            </View>
          )}
        </View>

        {/* Bottom-left name + mute pill */}
        <View style={styles.tileFooterPill}>
          <Ionicons
            name={item.isMuted ? 'mic-off' : 'mic'}
            size={11}
            color={item.isMuted ? '#EF4444' : '#2DD4BF'}
          />
          <Text style={styles.tileFooterText} numberOfLines={1}>
            {item.isSelf ? 'You' : item.name}
          </Text>
        </View>
      </Pressable>
    );
  };

  // Spotlight / Speaker View (for 7-300 or when pinned)
  if (viewMode === 'speaker' && sorted.length >= 2) {
    const featured = sorted[0];
    const strip = sorted.slice(1);

    return (
      <View style={styles.spotlightWrap}>
        <View style={styles.spotlightMain}>
          {renderVideoTile(featured, styles.fullTile, compact ? 76 : 92, true)}
        </View>
        <View style={styles.filmstripWrap}>
          <FlatList
            horizontal
            data={strip}
            keyExtractor={(item) => item.id}
            showsHorizontalScrollIndicator={false}
            initialNumToRender={6}
            maxToRenderPerBatch={8}
            windowSize={5}
            contentContainerStyle={styles.filmstripContent}
            renderItem={({ item }) =>
              renderVideoTile(item, styles.filmstripTile, 38, true)
            }
          />
        </View>
      </View>
    );
  }

  // Adaptive Grid Mode:
  // 3: 2 top + 1 wide bottom
  // 4: 2x2
  // 5-6: 2x3
  // 7-300: Horizontal swipeable pages (4/page on small screens, 6/page on larger screens)
  const isShortScreen = height < 720;
  const pageSize = sorted.length <= 4 ? 4 : isShortScreen ? 4 : 6;
  const pages = useMemo(() => chunkArray(sorted, pageSize), [sorted, pageSize]);
  const pageWidth = Math.max(280, width - 24);

  if (pages.length === 1) {
    const items = pages[0];
    const isThree = items.length === 3;
    const isFiveOrSix = items.length >= 5;
    return (
      <View style={styles.gridSinglePage}>
        {isThree ? (
          <>
            <View style={styles.gridRowHalf}>
              {renderVideoTile(items[0], styles.gridCellHalf, 56, true)}
              {renderVideoTile(items[1], styles.gridCellHalf, 56, true)}
            </View>
            <View style={styles.gridRowHalf}>
              {renderVideoTile(items[2], styles.fullTile, 64, true)}
            </View>
          </>
        ) : (
          <View style={styles.gridWrap}>
            {items.map((item) =>
              renderVideoTile(
                item,
                isFiveOrSix ? styles.gridCellSix : styles.gridCellFour,
                isFiveOrSix ? 44 : 56,
                true,
              ),
            )}
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={styles.paginatedGridWrap}>
      <FlatList
        horizontal
        pagingEnabled
        data={pages}
        keyExtractor={(_, idx) => `page-${idx}`}
        showsHorizontalScrollIndicator={false}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        windowSize={3}
        onMomentumScrollEnd={(e) => {
          const next = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
          setPageIndex(Math.max(0, Math.min(next, pages.length - 1)));
        }}
        renderItem={({ item: pageItems, index }) => {
          const isCurrentPage = index === pageIndex;
          const sixLayout = pageSize === 6;
          return (
            <View style={[styles.gridPage, { width: pageWidth }]}>
              <View style={styles.gridWrap}>
                {pageItems.map((p) =>
                  renderVideoTile(
                    p,
                    sixLayout ? styles.gridCellSix : styles.gridCellFour,
                    sixLayout ? 42 : 52,
                    isCurrentPage,
                  ),
                )}
              </View>
            </View>
          );
        }}
      />

      <View style={styles.pagePill}>
        <Text style={styles.pagePillText}>
          Page {pageIndex + 1} of {pages.length} · {sorted.length} in call
        </Text>
      </View>
    </View>
  );
}

/* ============================================================================
 * 3. SEARCHABLE PARTICIPANTS SHEET (scales cleanly to 300 members)
 * ============================================================================ */

interface CallParticipantsSheetProps {
  visible: boolean;
  onClose: () => void;
  participants: CallParticipant[];
  pinnedParticipantId: string | null;
  onPinParticipant: (id: string | null) => void;
  onMuteAll?: () => void;
  maxParticipants?: number;
}

export function CallParticipantsSheet({
  visible,
  onClose,
  participants,
  pinnedParticipantId,
  onPinParticipant,
  onMuteAll,
  maxParticipants = 300,
}: CallParticipantsSheetProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'speaking' | 'hands'>('all');

  const isHost = useMemo(() => participants.some((p) => p.isSelf && p.role === 'host'), [participants]);
  const raisedCount = useMemo(() => participants.filter((p) => p.handRaised).length, [participants]);

  const filtered = useMemo(() => {
    const sorted = sortCallParticipants(participants, pinnedParticipantId);
    const q = search.trim().toLowerCase();
    return sorted.filter((p) => {
      if (filter === 'speaking' && !(p.isSpeaking && !p.isMuted)) return false;
      if (filter === 'hands' && !p.handRaised) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.handle.toLowerCase().includes(q);
    });
  }, [participants, pinnedParticipantId, search, filter]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.sheetBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheetCard, { backgroundColor: colors.background, maxHeight: Math.round(height * 0.78) }]}>
          <ModalSheetHeader
            eyebrow="IN THIS CALL"
            title={`Participants (${participants.length}/${maxParticipants})`}
            onClose={onClose}
          />

          <View style={styles.sheetControls}>
            <View style={[styles.sheetSearchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name="search-outline" size={16} color={colors.mutedForeground} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search participants..."
                placeholderTextColor={colors.mutedForeground}
                style={[styles.sheetSearchInput, { color: colors.foreground }]}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {search.length > 0 && (
                <Pressable onPress={() => setSearch('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={16} color={colors.mutedForeground} />
                </Pressable>
              )}
            </View>

            <View style={styles.filterRow}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChips}>
                {([
                  { id: 'all', label: `All (${participants.length})` },
                  { id: 'speaking', label: 'Speaking' },
                  { id: 'hands', label: `Raised Hands (${raisedCount})` },
                ] as const).map((chip) => {
                  const active = filter === chip.id;
                  return (
                    <Pressable
                      key={chip.id}
                      onPress={() => setFilter(chip.id)}
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: active ? colors.primary : colors.card,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.filterChipText, { color: active ? '#FFFFFF' : colors.foreground }]}>
                        {chip.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {isHost && onMuteAll && (
                <Pressable
                  onPress={onMuteAll}
                  style={[styles.muteAllBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <Ionicons name="mic-off-outline" size={14} color={colors.primary} />
                  <Text style={[styles.muteAllText, { color: colors.primary }]}>Mute all</Text>
                </Pressable>
              )}
            </View>
          </View>

          <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            initialNumToRender={20}
            maxToRenderPerBatch={20}
            windowSize={7}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: Math.max(insets.bottom, 20) + 12 }}
            ListEmptyComponent={
              <View style={styles.emptySheet}>
                <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>No matching participants</Text>
              </View>
            }
            renderItem={({ item }) => {
              const isPinned = pinnedParticipantId === item.id;
              return (
                <View style={[styles.participantRow, { borderBottomColor: colors.border }]}>
                  <UserAvatar url={item.avatarUrl} name={item.name} size={40} showStatusDot={false} />
                  <View style={styles.participantRowInfo}>
                    <View style={styles.participantNameRow}>
                      <Text style={[styles.participantRowName, { color: colors.foreground }]} numberOfLines={1}>
                        {item.isSelf ? `${item.name} (You)` : item.name}
                      </Text>
                      {item.role === 'host' && (
                        <View style={[styles.roleBadge, { backgroundColor: `${colors.primary}22` }]}>
                          <Text style={[styles.roleBadgeText, { color: colors.primary }]}>Host</Text>
                        </View>
                      )}
                    </View>
                    <Text style={[styles.participantRowSub, { color: colors.mutedForeground }]} numberOfLines={1}>
                      {item.handle} · {item.status === 'ringing' ? 'Ringing…' : item.isSpeaking && !item.isMuted ? 'Speaking' : 'Connected'}
                    </Text>
                  </View>

                  <View style={styles.participantRowIcons}>
                    {item.handRaised && <Ionicons name="hand-left" size={16} color="#F59E0B" />}
                    <Ionicons
                      name={item.isMuted ? 'mic-off' : 'mic'}
                      size={16}
                      color={item.isMuted ? colors.mutedForeground : '#10B981'}
                    />
                    <Pressable
                      onPress={() => {
                        onPinParticipant(item.id);
                        onClose();
                      }}
                      hitSlop={8}
                      style={[
                        styles.pinRowBtn,
                        isPinned && { backgroundColor: `${colors.primary}20` },
                      ]}
                    >
                      <Ionicons
                        name={isPinned ? 'pin' : 'pin-outline'}
                        size={16}
                        color={isPinned ? colors.primary : colors.mutedForeground}
                      />
                    </Pressable>
                  </View>
                </View>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  stageContainer: {
    flex: 1,
    width: '100%',
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  stageListContent: {
    paddingBottom: 12,
  },
  stageHeaderWrap: {
    marginBottom: 8,
  },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  sectionLabel: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  sectionLink: {
    fontSize: 12,
    fontWeight: '600',
  },
  speakerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'flex-start',
  },
  stageSpeakerTile: {
    width: '22.5%',
    alignItems: 'center',
    gap: 5,
  },
  avatarRing: {
    padding: 3,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'transparent',
    position: 'relative',
  },
  smallMuteBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#121A20',
  },
  handBadge: {
    position: 'absolute',
    left: -2,
    top: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FBBF24',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#121A20',
  },
  tileNameSmall: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  tileSubSmall: {
    color: 'rgba(255,255,255,0.58)',
    fontSize: 10.5,
    textAlign: 'center',
  },
  raisedStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: 'rgba(251, 191, 36, 0.16)',
  },
  raisedStripText: {
    color: '#FDE68A',
    fontSize: 12,
    fontWeight: '600',
  },
  listenerRow: {
    justifyContent: 'flex-start',
    gap: 10,
    marginBottom: 12,
  },
  listenerTile: {
    width: '22.5%',
    alignItems: 'center',
    gap: 4,
  },
  listenerAvatarWrap: {
    position: 'relative',
  },
  listenerName: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 11,
    textAlign: 'center',
  },
  mediumGridContent: {
    paddingVertical: 8,
    gap: 10,
  },
  mediumGridRow: {
    gap: 10,
    justifyContent: 'flex-start',
  },
  mediumVoiceCard: {
    flex: 1,
    maxWidth: '32%',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  smallGroupWrap: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  smallGroupGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
  },
  largeVoiceCard: {
    width: '47%',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 22,
    paddingVertical: 20,
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  largeVoiceCardThird: {
    minHeight: 150,
  },
  largeTileName: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  stageWaveformBar: {
    alignItems: 'center',
    paddingVertical: 8,
  },

  // Video Grid & Spotlight
  spotlightWrap: {
    flex: 1,
    width: '100%',
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 10,
  },
  spotlightMain: {
    flex: 1,
    width: '100%',
  },
  filmstripWrap: {
    height: 112,
  },
  filmstripContent: {
    gap: 8,
  },
  filmstripTile: {
    width: 88,
    height: 110,
    borderRadius: 14,
  },
  gridSinglePage: {
    flex: 1,
    width: '100%',
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 8,
  },
  paginatedGridWrap: {
    flex: 1,
    width: '100%',
    paddingHorizontal: 12,
    paddingBottom: 10,
  },
  gridPage: {
    flex: 1,
  },
  gridRowHalf: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
  },
  gridWrap: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignContent: 'stretch',
  },
  fullTile: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  gridCellHalf: {
    flex: 1,
    height: '100%',
  },
  gridCellFour: {
    width: '48.6%',
    height: '48.6%',
  },
  gridCellSix: {
    width: '48.6%',
    height: '31.8%',
  },
  videoTile: {
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: 'rgba(18, 26, 32, 0.54)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    position: 'relative',
  },
  videoTileFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  ringingTag: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: 11,
  },
  tileTopBadges: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    gap: 4,
  },
  pinBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  handPill: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FBBF24',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileFooterPill: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    maxWidth: '84%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(11, 19, 27, 0.68)',
  },
  tileFooterText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '600',
  },
  pagePill: {
    alignSelf: 'center',
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(11, 19, 27, 0.72)',
  },
  pagePillText: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11.5,
    fontWeight: '600',
  },

  // Participants Sheet
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  sheetControls: {
    paddingHorizontal: 20,
    gap: 10,
    marginBottom: 8,
  },
  sheetSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sheetSearchInput: {
    flex: 1,
    fontSize: 13.5,
    height: '100%',
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  filterChips: {
    gap: 6,
    paddingRight: 6,
  },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  muteAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  muteAllText: {
    fontSize: 12,
    fontWeight: '600',
  },
  emptySheet: {
    alignItems: 'center',
    paddingVertical: 28,
  },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  participantRowInfo: {
    flex: 1,
    gap: 2,
  },
  participantNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  participantRowName: {
    fontSize: 14,
    fontWeight: '600',
    flexShrink: 1,
  },
  roleBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  roleBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  participantRowSub: {
    fontSize: 12,
  },
  participantRowIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pinRowBtn: {
    padding: 6,
    borderRadius: 8,
  },
});
