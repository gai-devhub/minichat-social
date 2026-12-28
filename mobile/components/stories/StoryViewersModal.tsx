import React, { useMemo, useState } from 'react';
import { Text, TextInput } from '@/context/theme-context';
import { Dimensions, FlatList, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { ModalSheetHandle } from '@/components/common/ModalSheetHeader';
import { UserAvatar } from '@/components/common/UserAvatar';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export interface StoryViewer {
  id: string;
  name: string;
  avatar: string;
  time: string;
  role?: string;
}

export interface StoryViewersModalProps {
  visible: boolean;
  viewsCount?: number;
  viewers?: StoryViewer[];
  onClose: () => void;
}

export function StoryViewersModal({
  visible,
  viewsCount = 0,
  viewers = [],
  onClose,
}: StoryViewersModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const isDark = colors.scheme === 'dark';
  const [searchQuery, setSearchQuery] = useState('');

  // Resolve authentic list of viewers from PostgreSQL database
  const resolvedList = useMemo(() => {
    return Array.isArray(viewers) ? viewers : [];
  }, [viewers]);

  const displayCount = resolvedList.length || viewsCount || 0;

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return resolvedList;
    return resolvedList.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        (v.role && v.role.toLowerCase().includes(q))
    );
  }, [resolvedList, searchQuery]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        setSearchQuery('');
        onClose();
      }}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            setSearchQuery('');
            onClose();
          }}
        />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderTopLeftRadius: compact ? 22 : 28,
              borderTopRightRadius: compact ? 22 : 28,
              paddingHorizontal: compact ? 14 : 20,
              paddingTop: compact ? 10 : 12,
              paddingBottom: compact ? 16 : 24,
            },
          ]}
        >
          <ModalSheetHandle style={{ paddingTop: 0, paddingBottom: compact ? 6 : 8 }} />
          {/* Header */}
          <View style={[styles.headerRow, { marginBottom: compact ? 10 : 14 }]}>
            <View style={[styles.titleWithIcon, { gap: compact ? 8 : 10 }]}>
              <View
                style={[
                  styles.iconPill,
                  {
                    backgroundColor: `${colors.primary}18`,
                    width: compact ? 26 : 32,
                    height: compact ? 26 : 32,
                    borderRadius: compact ? 13 : 16,
                  },
                ]}
              >
                <Ionicons name="eye" size={compact ? 14 : 17} color={colors.primary} />
              </View>
              <Text style={[styles.headerTitle, { color: colors.foreground, fontSize: compact ? 15 : 17 }]}>
                Viewed by ({displayCount})
              </Text>
            </View>

            <ModalCloseButton
              onPress={() => {
                setSearchQuery('');
                onClose();
              }}
            />
          </View>

          {/* Search Bar if multiple viewers exist */}
          {resolvedList.length > 3 && (
            <View
              style={[
                styles.searchWrap,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : colors.card,
                  borderColor: colors.border,
                  height: compact ? 32 : 38,
                  borderRadius: compact ? 10 : 12,
                  paddingHorizontal: compact ? 10 : 12,
                  gap: compact ? 6 : 8,
                  marginBottom: compact ? 8 : 12,
                },
              ]}
            >
              <Ionicons name="search" size={compact ? 13 : 15} color={colors.mutedForeground} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search viewers..."
                placeholderTextColor={colors.mutedForeground}
                autoCapitalize="none"
                autoCorrect={false}
                style={[
                  styles.searchInput,
                  { color: colors.foreground, fontSize: compact ? 12 : 13 },
                  Platform.OS === 'web' && ({ outlineStyle: 'none', outlineWidth: 0 } as any),
                ]}
                clearButtonMode="while-editing"
              />
              {Boolean(searchQuery) && (
                <Pressable onPress={() => setSearchQuery('')} hitSlop={6}>
                  <Ionicons name="close" size={compact ? 14 : 16} color={colors.mutedForeground} />
                </Pressable>
              )}
            </View>
          )}

          {/* Viewers List */}
          <FlatList
            data={filteredList}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.listContainer, { paddingBottom: compact ? 10 : 16 }]}
            renderItem={({ item }) => (
              <View
                style={[
                  styles.viewerRow,
                  {
                    borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)',
                    paddingVertical: compact ? 7 : 10,
                    gap: compact ? 10 : 12,
                  },
                ]}
              >
                <UserAvatar
                  url={item.avatar}
                  name={item.name}
                  size={compact ? 34 : 42}
                  shape="squircle"
                />

                <View style={[styles.viewerInfo, { gap: compact ? 1 : 2 }]}>
                  <Text style={[styles.viewerName, { color: colors.foreground, fontSize: compact ? 13 : 14.5 }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                  {Boolean(item.role) && (
                    <Text style={[styles.viewerRole, { color: colors.mutedForeground, fontSize: compact ? 10.5 : 11.5 }]} numberOfLines={1}>
                      {item.role}
                    </Text>
                  )}
                  <Text style={[styles.viewerTime, { color: colors.mutedForeground, fontSize: compact ? 10.5 : 11.5 }]}>
                    {item.time}
                  </Text>
                </View>

                <View
                  style={[
                    styles.viewedIndicator,
                    {
                      backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)',
                      width: compact ? 24 : 28,
                      height: compact ? 24 : 28,
                      borderRadius: compact ? 12 : 14,
                    },
                  ]}
                >
                  <Ionicons name="checkmark-done" size={compact ? 12 : 14} color={colors.primary} />
                </View>
              </View>
            )}
            ListEmptyComponent={
              <View style={[styles.emptyState, { paddingVertical: compact ? 32 : 48, gap: compact ? 8 : 10 }]}>
                <View
                  style={[
                    styles.emptyIconCircle,
                    {
                      backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : colors.card,
                      width: compact ? 52 : 64,
                      height: compact ? 52 : 64,
                      borderRadius: compact ? 26 : 32,
                    },
                  ]}
                >
                  <Ionicons name="eye-off-outline" size={compact ? 26 : 32} color={colors.mutedForeground} />
                </View>
                <Text style={[styles.emptyTitle, { color: colors.foreground, fontSize: compact ? 13.5 : 15 }]}>
                  {searchQuery ? 'No viewers found' : 'No views yet'}
                </Text>
                <Text
                  style={[
                    styles.emptySubtitle,
                    { color: colors.mutedForeground, fontSize: compact ? 12 : 13, lineHeight: compact ? 16 : 18 },
                  ]}
                >
                  {searchQuery
                    ? `No matching results for "${searchQuery}".`
                    : 'When teammates view your status, they will appear here.'}
                </Text>
              </View>
            }
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  sheet: {
    height: SCREEN_HEIGHT * 0.58,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    
    borderBottomWidth: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
      },
      android: {
        elevation: 12,
      },
      web: {
        boxShadow: '0 -4px 24px rgba(0,0,0,0.3)',
      } as any,
    }),
  },
  handleBar: {
    width: 38,
    height: 4.5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  titleWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconPill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 17,
  },
  closeBtn: {
    padding: 4,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 38,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    gap: 8,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    paddingVertical: 0,
    textAlignVertical: 'center',
    includeFontPadding: false,
    height: '100%',
    borderWidth: 0,
  },
  listContainer: {
    paddingBottom: 16,
  },
  viewerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
  },
  viewerInfo: {
    flex: 1,
    gap: 2,
  },
  viewerName: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14.5,
  },
  viewerRole: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11.5,
  },
  viewerTime: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11.5,
  },
  viewedIndicator: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 10,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
  },
  emptySubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    textAlign: 'center',
    maxWidth: '80%',
    lineHeight: 18,
  },
});
