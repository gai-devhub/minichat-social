import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Text, TextInput } from '@/context/theme-context';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import emojiDataByGroup from 'unicode-emoji-json/data-by-group.json';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import {
  FALLBACK_GIFS,
  MediaItem,
  STICKER_PACKS,
  searchGifs,
} from '@/services/gif-service';

export function KeyboardGlyphIcon({
  size = 20,
  color = '#2DD4BF',
}: {
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x="2.5"
        y="5.5"
        width="19"
        height="13"
        rx="2.5"
        stroke={color}
        strokeWidth="1.65"
      />
      <Circle cx="6.5" cy="9" r="0.9" fill={color} />
      <Circle cx="10" cy="9" r="0.9" fill={color} />
      <Circle cx="13.5" cy="9" r="0.9" fill={color} />
      <Circle cx="17.5" cy="9" r="0.9" fill={color} />
      <Circle cx="6.5" cy="12" r="0.9" fill={color} />
      <Circle cx="10" cy="12" r="0.9" fill={color} />
      <Circle cx="13.5" cy="12" r="0.9" fill={color} />
      <Circle cx="17.5" cy="12" r="0.9" fill={color} />
      <Line
        x1="7"
        y1="15.2"
        x2="17"
        y2="15.2"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </Svg>
  );
}

const categoryIcons: Record<string, keyof typeof Ionicons.glyphMap> = {
  smileys_emotion: 'happy-outline',
  people_body: 'people-outline',
  animals_nature: 'leaf-outline',
  food_drink: 'pizza-outline',
  travel_places: 'airplane-outline',
  activities: 'football-outline',
  objects: 'bulb-outline',
  symbols: 'ban-outline',
  flags: 'flag-outline',
};

const gifQuickTags = ['Trending', 'Laugh', 'Love', 'Party', 'Dance', 'Mindblown', 'Vibes', 'Applause'];

interface EmojiKeyboardDrawerProps {
  visible: boolean;
  activeAccent: string;
  onInsertEmoji: (emoji: string) => void;
  onSendSticker?: (url: string) => void;
  onSendGif?: (url: string) => void;
  onBackspace: () => void;
}

export function EmojiKeyboardDrawer({
  visible,
  activeAccent,
  onInsertEmoji,
  onSendSticker,
  onSendGif,
  onBackspace,
}: EmojiKeyboardDrawerProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 14);

  const [activeMediaTag, setActiveMediaTag] = useState<'emoji' | 'stickers' | 'gifs'>('emoji');
  const [activeCategorySlug, setActiveCategorySlug] = useState('smileys_emotion');
  const [activeStickerPackId, setActiveStickerPackId] = useState<string>(STICKER_PACKS[0]?.id || 'cute_cats');
  const [activeGifTag, setActiveGifTag] = useState<string>('Trending');
  const [emojiSearchQuery, setEmojiSearchQuery] = useState('');
  const [isEmojiSearchExpanded, setIsEmojiSearchExpanded] = useState(false);
  const emojiSearchInputRef = useRef<TextInput>(null);

  const [gifs, setGifs] = useState<MediaItem[]>(FALLBACK_GIFS);
  const [isLoadingGifs, setIsLoadingGifs] = useState(false);

  // Filtered Emojis
  const filteredEmojiGroups = useMemo(() => {
    if (emojiSearchQuery.trim()) {
      const q = emojiSearchQuery.trim().toLowerCase();
      const matched: { name: string; emoji: string }[] = [];
      for (const group of emojiDataByGroup) {
        for (const item of group.emojis) {
          if (item.name.toLowerCase().includes(q)) {
            matched.push(item);
          }
        }
      }
      return [{ name: `Results for "${emojiSearchQuery}"`, slug: 'search_results', emojis: matched }];
    }
    const currentGroup = emojiDataByGroup.find((g) => g.slug === activeCategorySlug);
    return currentGroup ? [currentGroup] : emojiDataByGroup.slice(0, 1);
  }, [emojiSearchQuery, activeCategorySlug]);

  // Filtered Stickers
  const filteredStickerPacks = useMemo(() => {
    if (emojiSearchQuery.trim()) {
      const q = emojiSearchQuery.trim().toLowerCase();
      return STICKER_PACKS.map((pack) => ({
        ...pack,
        stickers: pack.stickers.filter(
          (s) => s.title.toLowerCase().includes(q) || pack.title.toLowerCase().includes(q)
        ),
      })).filter((pack) => pack.stickers.length > 0);
    }
    const targetPack = STICKER_PACKS.filter((pack) => pack.id === activeStickerPackId);
    return targetPack.length > 0 ? targetPack : STICKER_PACKS;
  }, [emojiSearchQuery, activeStickerPackId]);

  // Load GIFs when active tag or search query changes
  useEffect(() => {
    if (activeMediaTag !== 'gifs') return;
    let isMounted = true;
    const q = emojiSearchQuery.trim() || activeGifTag;
    setIsLoadingGifs(true);
    searchGifs(q)
      .then((items) => {
        if (isMounted) {
          setGifs(items.length > 0 ? items : FALLBACK_GIFS);
          setIsLoadingGifs(false);
        }
      })
      .catch(() => {
        if (isMounted) {
          setGifs(FALLBACK_GIFS);
          setIsLoadingGifs(false);
        }
      });
    return () => {
      isMounted = false;
    };
  }, [activeMediaTag, activeGifTag, emojiSearchQuery]);

  if (!visible) return null;

  return (
    <View style={[styles.inlineEmojiDrawer, { height: 290 + bottomInset }]}>
      {/* Top Category / Filter Bar with integrated expandable search */}
      <View style={[styles.emojiDrawerTopBar, { borderBottomColor: colors.border }]}>
        {/* Expandable Search Button / Input */}
        {isEmojiSearchExpanded || Boolean(emojiSearchQuery) ? (
          <View
            style={[
              styles.emojiDrawerSearchPillExpanded,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Ionicons name="search-outline" size={15} color={colors.mutedForeground} />
            <TextInput
              ref={emojiSearchInputRef}
              value={emojiSearchQuery}
              onChangeText={setEmojiSearchQuery}
              placeholder={
                activeMediaTag === 'gifs'
                  ? 'Search GIFs...'
                  : activeMediaTag === 'stickers'
                    ? 'Search stickers...'
                    : 'Search...'
              }
              placeholderTextColor={colors.mutedForeground}
              style={[styles.emojiDrawerSearchInput, { color: colors.foreground }]}
            />
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setEmojiSearchQuery('');
                setIsEmojiSearchExpanded(false);
              }}
              hitSlop={6}
              style={styles.emojiSearchClearBtn}
            >
              <Ionicons name="close-circle" size={15} color={colors.mutedForeground} />
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              setIsEmojiSearchExpanded(true);
              setTimeout(() => emojiSearchInputRef.current?.focus(), 80);
            }}
            style={({ pressed }) => [
              styles.emojiDrawerSearchIconBtn,
              { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.75 : 1 },
            ]}
            hitSlop={4}
          >
            <Ionicons name="search-outline" size={17} color={colors.foreground} />
          </Pressable>
        )}

        {/* Scrollable Categories / Sticker Packs / GIF Tags alongside */}
        <ScrollView
          horizontal
          style={styles.emojiDrawerCatScrollView}
          scrollEnabled={activeMediaTag !== 'emoji' || isEmojiSearchExpanded || Boolean(emojiSearchQuery)}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.emojiDrawerCatScroll,
            activeMediaTag === 'emoji' && !isEmojiSearchExpanded && !emojiSearchQuery && styles.emojiDrawerEmojiCats,
          ]}
        >
          {activeMediaTag === 'emoji' &&
            emojiDataByGroup.map((group) => {
              const iconName = categoryIcons[group.slug] || 'happy-outline';
              const isActive = activeCategorySlug === group.slug && !emojiSearchQuery;
              return (
                <Pressable
                  key={group.slug}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setActiveCategorySlug(group.slug);
                    if (emojiSearchQuery) setEmojiSearchQuery('');
                  }}
                  style={[
                    styles.emojiDrawerCatBtn,
                    activeMediaTag === 'emoji' && styles.emojiDrawerEmojiCatBtn,
                    isActive && { backgroundColor: colors.muted },
                  ]}
                  hitSlop={4}
                >
                  <Ionicons
                    name={iconName}
                    size={16}
                    color={isActive ? activeAccent : colors.mutedForeground}
                  />
                </Pressable>
              );
            })}

          {activeMediaTag === 'stickers' &&
            STICKER_PACKS.map((pack) => {
              const isActive = activeStickerPackId === pack.id && !emojiSearchQuery;
              return (
                <Pressable
                  key={pack.id}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setActiveStickerPackId(pack.id);
                    setEmojiSearchQuery('');
                  }}
                  style={[
                    styles.emojiDrawerCatBtn,
                    isActive && { backgroundColor: colors.muted },
                    { flexDirection: 'row', gap: 4, paddingHorizontal: 10 },
                  ]}
                >
                  <Text style={{ fontSize: 16 }}>{pack.icon}</Text>
                  <Text
                    style={{
                      fontFamily: 'Inter_600SemiBold',
                      fontSize: 12,
                      color: isActive ? activeAccent : colors.mutedForeground,
                    }}
                  >
                    {pack.title}
                  </Text>
                </Pressable>
              );
            })}

          {activeMediaTag === 'gifs' &&
            gifQuickTags.map((tag) => {
              const isActive = activeGifTag === tag && !emojiSearchQuery;
              return (
                <Pressable
                  key={tag}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setActiveGifTag(tag);
                    setEmojiSearchQuery('');
                  }}
                  style={[
                    styles.emojiDrawerCatBtn,
                    isActive && { backgroundColor: colors.muted },
                    { paddingHorizontal: 10 },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: 'Inter_600SemiBold',
                      fontSize: 12,
                      color: isActive ? activeAccent : colors.mutedForeground,
                    }}
                  >
                    {tag}
                  </Text>
                </Pressable>
              );
            })}
        </ScrollView>
      </View>

      {/* Main Content Area: Emojis, Stickers, GIFs */}
      <ScrollView
        style={styles.emojiDrawerContentScroll}
        contentContainerStyle={styles.emojiDrawerContentContainer}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {activeMediaTag === 'emoji' && (
          filteredEmojiGroups.map((group) => (
            <View key={group.slug} style={styles.emojiGroupSection}>
              <Text style={[styles.emojiGroupHeader, { color: colors.mutedForeground }]}>
                {group.name.toUpperCase()}
              </Text>
              <View style={styles.emojiDrawerGrid}>
                {group.emojis.map((item, idx) => (
                  <Pressable
                    key={`${group.slug}-${idx}`}
                    onPress={() => onInsertEmoji(item.emoji)}
                    style={({ pressed }) => [
                      styles.emojiDrawerCell,
                      { transform: [{ scale: pressed ? 1.25 : 1 }] },
                    ]}
                    hitSlop={2}
                  >
                    <Text style={styles.emojiDrawerGlyph}>{item.emoji}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))
        )}

        {activeMediaTag === 'stickers' && (
          filteredStickerPacks.map((pack) => (
            <View key={pack.id} style={styles.emojiGroupSection}>
              <Text style={[styles.emojiGroupHeader, { color: colors.mutedForeground }]}>
                {pack.icon} {pack.title.toUpperCase()}
              </Text>
              <View style={styles.drawerStickersGrid}>
                {pack.stickers.map((sticker) => (
                  <Pressable
                    key={sticker.id}
                    onPress={() => onSendSticker?.(sticker.url)}
                    style={({ pressed }) => [
                      styles.drawerStickerCard,
                      { borderColor: colors.border, opacity: pressed ? 0.75 : 1 },
                    ]}
                  >
                    <Image source={{ uri: sticker.previewUrl }} style={styles.drawerStickerImg} contentFit="cover" />
                    <View style={styles.drawerStickerOverlay}>
                      <Text style={styles.drawerStickerText} numberOfLines={1}>{sticker.title}</Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            </View>
          ))
        )}

        {activeMediaTag === 'gifs' && (
          <View>
            {isLoadingGifs && (
              <View style={{ paddingVertical: 20, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={activeAccent} />
              </View>
            )}
            <View style={styles.drawerGifsGrid}>
              {gifs.map((gif) => (
                <Pressable
                  key={gif.id}
                  onPress={() => onSendGif?.(gif.url)}
                  style={({ pressed }) => [
                    styles.drawerGifCard,
                    { borderColor: colors.border, opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <Image
                    source={{ uri: gif.previewUrl }}
                    style={styles.drawerGifImg}
                    contentFit="cover"
                    autoplay={true}
                  />
                  <View style={styles.drawerGifOverlay}>
                    <Text style={styles.drawerGifText} numberOfLines={1}>{gif.title}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Floating Hover Bottom Tags Switcher Bar: Emoji  Stickers  GIFs   (⌫) */}
      <View
        style={[
          styles.emojiDrawerBottomTagsBar,
          { bottom: Math.max(bottomInset, 12) },
        ]}
        pointerEvents="box-none"
      >
        <View style={styles.emojiDrawerTagsPillGroup}>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              setActiveMediaTag('emoji');
            }}
            style={({ pressed }) => [
              styles.emojiDrawerTagPill,
              {
                backgroundColor: activeMediaTag === 'emoji' ? activeAccent : colors.card,
                borderColor: activeMediaTag === 'emoji' ? activeAccent : colors.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.emojiDrawerTagPillText,
                { color: activeMediaTag === 'emoji' ? '#FFFFFF' : colors.foreground },
              ]}
            >
              Emoji
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              setActiveMediaTag('stickers');
            }}
            style={({ pressed }) => [
              styles.emojiDrawerTagPill,
              {
                backgroundColor: activeMediaTag === 'stickers' ? activeAccent : colors.card,
                borderColor: activeMediaTag === 'stickers' ? activeAccent : colors.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.emojiDrawerTagPillText,
                { color: activeMediaTag === 'stickers' ? '#FFFFFF' : colors.foreground },
              ]}
            >
              Stickers
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              setActiveMediaTag('gifs');
            }}
            style={({ pressed }) => [
              styles.emojiDrawerTagPill,
              {
                backgroundColor: activeMediaTag === 'gifs' ? activeAccent : colors.card,
                borderColor: activeMediaTag === 'gifs' ? activeAccent : colors.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.emojiDrawerTagPillText,
                { color: activeMediaTag === 'gifs' ? '#FFFFFF' : colors.foreground },
              ]}
            >
              GIFs
            </Text>
          </Pressable>
        </View>

        {/* Quick Backspace button */}
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onBackspace();
          }}
          style={({ pressed }) => [
            styles.emojiDrawerBackspaceBtn,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
          hitSlop={6}
        >
          <Ionicons name="backspace-outline" size={18} color={colors.foreground} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  inlineEmojiDrawer: {
    height: 290,
    marginTop: 6,
    paddingHorizontal: 6,
    paddingTop: 8,
    paddingBottom: 0,
    overflow: 'hidden',
    position: 'relative',
  },
  emojiDrawerTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  emojiDrawerSearchIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 4,
  },
  emojiDrawerSearchPillExpanded: {
    width: 150,
    height: 32,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    gap: 4,
    marginRight: 6,
    overflow: 'hidden',
  },
  emojiSearchClearBtn: {
    width: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emojiDrawerSearchInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    paddingVertical: 0,
    paddingHorizontal: 2,
    margin: 0,
    ...(Platform.OS === 'web'
      ? ({
        outlineStyle: 'none',
        minWidth: 0,
      } as any)
      : {}),
  },
  emojiDrawerCatScrollView: {
    flex: 1,
    minWidth: 0,
  },
  emojiDrawerCatScroll: {
    gap: 4,
    paddingRight: 4,
  },
  emojiDrawerEmojiCats: {
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: 0,
    paddingRight: 0,
  },
  emojiDrawerEmojiCatBtn: {
    width: 25,
    height: 28,
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  emojiDrawerCatBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emojiDrawerContentScroll: {
    flex: 1,
  },
  emojiDrawerContentContainer: {
    paddingBottom: 64,
  },
  emojiGroupSection: {
    marginBottom: 12,
  },
  emojiGroupHeader: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1.2,
    marginTop: 8,
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  emojiDrawerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  emojiDrawerCell: {
    width: '12.5%',
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emojiDrawerGlyph: {
    fontSize: 24,
    textAlign: 'center',
  },
  drawerStickersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingVertical: 8,
    justifyContent: 'space-between',
  },
  drawerStickerCard: {
    width: '31%',
    height: 95,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    position: 'relative',
  },
  drawerStickerImg: {
    width: '100%',
    height: '100%',
  },
  drawerStickerOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingVertical: 3,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  drawerStickerText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_500Medium',
    fontSize: 9,
  },
  drawerGifsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 8,
    justifyContent: 'space-between',
  },
  drawerGifCard: {
    width: '48%',
    height: 110,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    position: 'relative',
  },
  drawerGifImg: {
    width: '100%',
    height: '100%',
  },
  drawerGifOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingVertical: 4,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  drawerGifText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_500Medium',
    fontSize: 10,
  },
  emojiDrawerBottomTagsBar: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'transparent',
  },
  emojiDrawerTagsPillGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  emojiDrawerTagPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 4,
  },
  emojiDrawerTagPillText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  emojiDrawerBackspaceBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 4,
  },
});
