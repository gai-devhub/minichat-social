import React, { useMemo, useState } from 'react';
import { Text, TextInput } from '@/context/theme-context';
import { ActivityIndicator, Dimensions, FlatList, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { ModalSheetHandle } from '@/components/common/ModalSheetHeader';
import { UserAvatar } from '@/components/common/UserAvatar';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export interface StoryLiker {
  id: string;
  name: string;
  avatar: string;
  role?: string;
  time: string;
  reaction?: string;
}

export interface StoryLikesModalProps {
  visible: boolean;
  likesCount: number;
  likers?: StoryLiker[];
  isRefreshing?: boolean;
  onClose: () => void;
}

export function StoryLikesModal({
  visible,
  likesCount,
  likers = [],
  isRefreshing = false,
  onClose,
}: StoryLikesModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const [searchQuery, setSearchQuery] = useState('');

  // Assemble the display likers list from authentic database records
  const displayLikers = useMemo(() => {
    let list = Array.isArray(likers) ? likers : [];
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      return list.filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          (item.role && item.role.toLowerCase().includes(q))
      );
    }
    return list;
  }, [likers, searchQuery]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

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
          <View style={[styles.header, { marginBottom: compact ? 3 : 4 }]}>
            <View style={[styles.titleRow, { gap: compact ? 6 : 8 }]}>
              <View
                style={[
                  styles.heartBadge,
                  {
                    width: compact ? 22 : 26,
                    height: compact ? 22 : 26,
                    borderRadius: compact ? 11 : 13,
                  },
                ]}
              >
                <Ionicons name="heart" size={compact ? 13 : 15} color="#FF6B55" />
              </View>
              <Text style={[styles.title, { color: colors.foreground, fontSize: compact ? 14.5 : 16 }]}>
                Liked by ({likesCount || displayLikers.length})
              </Text>
            </View>

            <ModalCloseButton onPress={onClose} />
          </View>

          {/* Subtitle Notice */}
          <Text
            style={[
              styles.subtitleNotice,
              {
                color: colors.mutedForeground,
                fontSize: compact ? 11 : 12,
                marginBottom: compact ? 10 : 14,
              },
            ]}
          >
            Only you can see reactions on your status updates.
          </Text>

          {/* Search Bar if multiple likers */}
          {likesCount > 4 && (
            <View
              style={[
                styles.searchBar,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  height: compact ? 32 : 38,
                  borderRadius: compact ? 16 : 19,
                  paddingHorizontal: compact ? 10 : 12,
                  gap: compact ? 6 : 8,
                  marginBottom: compact ? 10 : 14,
                },
              ]}
            >
              <Ionicons name="search-outline" size={compact ? 14 : 16} color={colors.mutedForeground} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search reactions..."
                placeholderTextColor={colors.mutedForeground}
                autoCapitalize="none"
                autoCorrect={false}
                style={[
                  styles.searchInput,
                  { color: colors.foreground, fontSize: compact ? 12 : 13 },
                  Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                ]}
              />
              {Boolean(searchQuery) && (
                <Pressable onPress={() => setSearchQuery('')} hitSlop={6}>
                  <Ionicons name="close-circle" size={compact ? 14 : 16} color={colors.mutedForeground} />
                </Pressable>
              )}
            </View>
          )}

          {/* Likers List */}
          <FlatList
            data={displayLikers}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.listContent,
              { gap: compact ? 8 : 14, paddingBottom: compact ? 10 : 16 },
            ]}
            renderItem={({ item }) => (
              <View
                style={[
                  styles.likerItemRow,
                  { gap: compact ? 10 : 12, paddingVertical: compact ? 2 : 4 },
                ]}
              >
                <UserAvatar
                  url={item.avatar}
                  name={item.name}
                  size={compact ? 34 : 42}
                  shape="squircle"
                  badge={
                    <View
                      style={[
                        styles.avatarHeartBadge,
                        {
                          width: compact ? 14 : 16,
                          height: compact ? 14 : 16,
                          borderRadius: compact ? 7 : 8,
                        },
                      ]}
                    >
                      <Ionicons name="heart" size={compact ? 8 : 10} color="#FFFFFF" />
                    </View>
                  }
                />

                <View style={[styles.likerCopy, { gap: compact ? 1 : 2 }]}>
                  <Text style={[styles.likerName, { color: colors.foreground, fontSize: compact ? 13 : 14 }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                  {Boolean(item.role) && (
                    <Text style={[styles.likerRole, { color: colors.mutedForeground, fontSize: compact ? 11 : 12 }]} numberOfLines={1}>
                      {item.role}
                    </Text>
                  )}
                </View>

                <Text style={[styles.likerTime, { color: colors.mutedForeground, fontSize: compact ? 11 : 12 }]}>
                  {item.time}
                </Text>
              </View>
            )}
            ListEmptyComponent={
              <View style={[styles.emptyWrap, { paddingVertical: compact ? 24 : 36, gap: compact ? 6 : 8 }]}>
                {isRefreshing ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Ionicons name="heart-dislike-outline" size={compact ? 28 : 36} color={colors.mutedForeground} />
                )}
                <Text style={[styles.emptyText, { color: colors.mutedForeground, fontSize: compact ? 12 : 13 }]}>
                  {isRefreshing ? 'Loading reactions…' : searchQuery ? 'No matching reactions found.' : 'No likes yet on this status.'}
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
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  sheet: {
    height: SCREEN_HEIGHT * 0.58,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    
    borderBottomWidth: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignSelf: 'center',
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heartBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,107,85,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
  },
  subtitleNotice: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginBottom: 14,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 38,
    borderRadius: 19,
    
    paddingHorizontal: 12,
    gap: 8,
    marginBottom: 14,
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
  },
  listContent: {
    gap: 14,
    paddingBottom: 16,
  },
  likerItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  avatarWrap: {
    position: 'relative',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 14,
  },
  avatarHeartBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#FF6B55',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#000',
  },
  likerCopy: {
    flex: 1,
    gap: 2,
  },
  likerName: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },
  likerRole: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
  },
  likerTime: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    gap: 8,
  },
  emptyText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    textAlign: 'center',
  },
});
