import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text, TextInput } from '@/context/theme-context';
import { Feather, Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Dimensions, FlatList, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CurvedCardBackground } from '@/components/CurvedCardBackground';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { SegmentedFilter } from '@/components/SegmentedFilter';
import { MediaViewerModal } from '@/components/chat/MediaViewerModal';
import { AppVideo as Video, ResizeMode } from '@/components/common/AppVideo';
import { isImagePreloaded, markImageLoaded } from '@/services/mediaPreload';
import { Conversation, normalizeServerMediaUrl } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';

interface SharedMediaModalProps {
  visible: boolean;
  onClose: () => void;
  conversation?: Conversation;
}

export type MediaTab = 'all' | 'media' | 'files' | 'links';

interface MediaItem {
  id: string;
  type: 'image' | 'video';
  url: string;
  duration?: string;
  timestamp: string;
  title: string;
}

interface FileItem {
  id: string;
  name: string;
  extension: 'pdf' | 'fig' | 'zip' | 'docx' | 'xlsx' | 'code';
  size: string;
  timestamp: string;
  color: string;
}

interface LinkItem {
  id: string;
  title: string;
  url: string;
  domain: string;
  timestamp: string;
  description?: string;
}

const SCREEN_WIDTH = Dimensions.get('window').width;
const GRID_SPACING = 8;
const GRID_COLUMNS = 3;
const GRID_ITEM_SIZE = (SCREEN_WIDTH - 32 - GRID_SPACING * (GRID_COLUMNS - 1)) / GRID_COLUMNS;

const getApiBaseUrl = () => {
  if (Platform.OS === 'android') return 'http://10.0.2.2:8000/api';
  return 'http://127.0.0.1:8000/api';
};

function SharedMediaThumbnail({
  item,
  colors,
}: {
  item: MediaItem;
  colors: ReturnType<typeof useColors>;
}) {
  const compact = colors.compactUi;
  const resolvedUri = normalizeServerMediaUrl(item.url) || item.url;
  const [isLoading, setIsLoading] = useState(() =>
    item.type === 'video' ? true : !isImagePreloaded(resolvedUri),
  );

  if (item.type === 'video') {
    const videoSource = resolvedUri.includes('#t=') ? resolvedUri : `${resolvedUri}#t=0.5`;
    return (
      <View style={[styles.mediaThumbnail, { backgroundColor: colors.muted }]}>
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Video
            source={{ uri: videoSource }}
            style={styles.mediaThumbnail}
            videoStyle={{ objectFit: 'cover', width: '100%', height: '100%' } as any}
            resizeMode={ResizeMode.COVER}
            useNativeControls={false}
            isLooping={false}
            shouldPlay={false}
            positionMillis={500}
            onLoadStart={() => setIsLoading(true)}
            onLoad={() => setIsLoading(false)}
            onReadyForDisplay={() => setIsLoading(false)}
            onError={() => setIsLoading(false)}
          />
        </View>

        {isLoading && (
          <View style={[StyleSheet.absoluteFill, styles.thumbnailLoadingWrap, { backgroundColor: colors.card }]}>
            <ActivityIndicator size="small" color={colors.primary} />
          </View>
        )}

        <View style={[styles.videoBadge, compact && styles.videoBadgeCompact]}>
          <Ionicons name="play" size={compact ? 9 : 10} color="#FFFFFF" />
          {Boolean(item.duration) && (
            <Text style={[styles.videoDurationText, compact && styles.videoDurationTextCompact]}>
              {item.duration}
            </Text>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.mediaThumbnail, { backgroundColor: colors.muted }]}>
      <Image
        source={{ uri: resolvedUri }}
        style={styles.mediaThumbnail}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={isImagePreloaded(resolvedUri) ? 0 : 120}
        onLoadStart={() => {
          if (!isImagePreloaded(resolvedUri)) setIsLoading(true);
        }}
        onLoad={() => {
          markImageLoaded(resolvedUri);
          setIsLoading(false);
        }}
        onError={() => setIsLoading(false)}
      />
      {isLoading && (
        <View style={[StyleSheet.absoluteFill, styles.thumbnailLoadingWrap, { backgroundColor: colors.card }]}>
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      )}
    </View>
  );
}

export function SharedMediaModal({
  visible,
  onClose,
  conversation,
}: SharedMediaModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 44);
  const gridSpacing = compact ? 6 : GRID_SPACING;
  const horizontalPadding = compact ? 12 : 16;
  const gridItemSize = (SCREEN_WIDTH - horizontalPadding * 2 - gridSpacing * (GRID_COLUMNS - 1)) / GRID_COLUMNS;

  const [activeTab, setActiveTab] = useState<MediaTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [isSearchingBackend, setIsSearchingBackend] = useState(false);
  const [backendResults, setBackendResults] = useState<{
    media: MediaItem[];
    files: FileItem[];
    links: LinkItem[];
  } | null>(null);

  const [previewMedia, setPreviewMedia] = useState<MediaItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const contactName = conversation?.name || 'Contact';

  // Debounce search query before sending to backend
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Fetch authentic shared media and search queries directly from backend database
  useEffect(() => {
    if (!visible || !conversation?.id) return;

    let isMounted = true;
    (async () => {
      setIsSearchingBackend(true);
      try {
        const token = await AsyncStorage.getItem('@minichat_access_token');
        const headers: Record<string, string> = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const qParam = debouncedQuery ? `?q=${encodeURIComponent(debouncedQuery)}` : '';
        const res = await fetch(`${getApiBaseUrl()}/chats/${conversation.id}/shared-media${qParam}`, {
          headers,
        });

        if (res.ok && isMounted) {
          const data = await res.json();
          setBackendResults({
            media: data.media || [],
            files: data.files || [],
            links: data.links || [],
          });
        }
      } catch (err) {
        console.warn('Error fetching shared media from backend:', err);
      } finally {
        if (isMounted) setIsSearchingBackend(false);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [visible, conversation?.id, debouncedQuery]);

  // Fallback / client baseline extracted from active conversation messages
  const { localMediaItems, localFileItems, localLinkItems } = useMemo(() => {
    const messages = conversation?.messages || [];
    const mediaList: MediaItem[] = [];
    const fileList: FileItem[] = [];
    const linkList: LinkItem[] = [];

    const urlRegex = /(https?:\/\/[^\s]+)/g;

    messages.forEach((msg, idx) => {
      const timeStr = msg.createdAt
        ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : 'Recently';

      // 1. Media extraction
      if (msg.mediaUrl) {
        const isVid = (msg.mediaType as string) === 'video' || Boolean(msg.mediaUrl.match(/\.(mp4|mov|webm|m4v)/i));
        const isDoc = msg.mediaType === 'document' || Boolean(msg.mediaUrl.match(/\.(pdf|fig|zip|docx|xlsx|txt|doc|csv)/i));

        if (isVid || msg.mediaType === 'image' || (!isDoc && msg.mediaType !== 'audio')) {
          mediaList.push({
            id: `msg-media-${msg.id || idx}`,
            type: isVid ? 'video' : 'image',
            url: msg.mediaUrl,
            timestamp: timeStr,
            title: msg.text || (isVid ? 'Video Attachment' : 'Photo Attachment'),
          });
        } else if (isDoc) {
          const extMatch = msg.mediaUrl.match(/\.([a-zA-Z0-9]+)(\?|$)/);
          const rawExt = (extMatch ? extMatch[1].toLowerCase() : 'pdf') as any;
          const ext: FileItem['extension'] = ['pdf', 'fig', 'zip', 'docx', 'xlsx', 'code'].includes(rawExt)
            ? rawExt
            : 'pdf';

          const colorMap: Record<string, string> = {
            pdf: '#FF5A5F',
            fig: '#A259FF',
            zip: '#F59E0B',
            xlsx: '#10B981',
            docx: '#3B82F6',
            code: '#6366F1',
          };

          fileList.push({
            id: `msg-file-${msg.id || idx}`,
            name: msg.text || `Document_${idx + 1}.${ext}`,
            extension: ext,
            size: 'Attached File',
            timestamp: timeStr,
            color: colorMap[ext] || '#3B82F6',
          });
        }
      }

      // 2. Link extraction from message text
      if (msg.text) {
        const matches = msg.text.match(urlRegex);
        if (matches) {
          matches.forEach((matchedUrl, linkIdx) => {
            try {
              let domain = 'web link';
              const parsed = new URL(matchedUrl);
              domain = parsed.hostname.replace(/^www\./, '');
              linkList.push({
                id: `msg-link-${msg.id || idx}-${linkIdx}`,
                title: msg.text.replace(matchedUrl, '').trim() || matchedUrl,
                url: matchedUrl,
                domain: domain,
                timestamp: timeStr,
                description: matchedUrl,
              });
            } catch {
              linkList.push({
                id: `msg-link-${msg.id || idx}-${linkIdx}`,
                title: matchedUrl,
                url: matchedUrl,
                domain: 'link',
                timestamp: timeStr,
              });
            }
          });
        }
      }
    });

    return {
      localMediaItems: mediaList.reverse(),
      localFileItems: fileList.reverse(),
      localLinkItems: linkList.reverse(),
    };
  }, [conversation?.messages]);

  // Use backend results when available, otherwise local message extraction filtered
  const filteredMedia = useMemo(() => {
    if (backendResults) return backendResults.media;
    if (!searchQuery.trim()) return localMediaItems;
    const q = searchQuery.toLowerCase();
    return localMediaItems.filter((item) =>
      item.title.toLowerCase().includes(q)
    );
  }, [backendResults, localMediaItems, searchQuery]);

  const filteredFiles = useMemo(() => {
    if (backendResults) return backendResults.files;
    if (!searchQuery.trim()) return localFileItems;
    const q = searchQuery.toLowerCase();
    return localFileItems.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.extension.toLowerCase().includes(q)
    );
  }, [backendResults, localFileItems, searchQuery]);

  const filteredLinks = useMemo(() => {
    if (backendResults) return backendResults.links;
    if (!searchQuery.trim()) return localLinkItems;
    const q = searchQuery.toLowerCase();
    return localLinkItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q) ||
        item.domain.toLowerCase().includes(q)
    );
  }, [backendResults, localLinkItems, searchQuery]);

  const handleOpenLink = async (url: string) => {
    Haptics.selectionAsync();
    try {
      if (Platform.OS !== 'web') {
        await WebBrowser.openBrowserAsync(url);
      } else {
        window.open(url, '_blank');
      }
    } catch {
      // Fallback
    }
  };

  const handleCopyLink = (id: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId(null);
    }, 2000);
  };

  const renderFileIcon = (ext: FileItem['extension']) => {
    const iconSize = compact ? 20 : 24;
    switch (ext) {
      case 'pdf':
        return <Ionicons name="document-text" size={iconSize} color="#FF5A5F" />;
      case 'fig':
        return <Ionicons name="color-palette" size={iconSize} color="#A259FF" />;
      case 'zip':
        return <Ionicons name="archive" size={iconSize} color="#F59E0B" />;
      case 'xlsx':
        return <Ionicons name="stats-chart" size={iconSize} color="#10B981" />;
      case 'docx':
        return <Ionicons name="newspaper" size={iconSize} color="#3B82F6" />;
      default:
        return <Ionicons name="document" size={iconSize} color={colors.primary} />;
    }
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <Pressable
          style={styles.backdrop}
          onPress={() => {
            Haptics.selectionAsync();
            onClose();
          }}
        />

        <View
          style={[
            styles.sheetContainer,
            compact && styles.sheetContainerCompact,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
            },
          ]}
        >
          {/* Header Bar */}
          <View style={[styles.topBar, compact && styles.topBarCompact]}>
            <View style={styles.headerTitleContainer}>
              <Text style={[styles.modalTitle, compact && styles.modalTitleCompact, { color: colors.foreground }]}>
                Shared Media
              </Text>
              <Text
                style={[styles.modalSubtitle, compact && styles.modalSubtitleCompact, { color: colors.mutedForeground }]}
                numberOfLines={1}
              >
                with {contactName}
              </Text>
            </View>

            <ModalCloseButton onPress={onClose} />
          </View>

        {/* Search Bar (Compact) */}
        <View style={[styles.searchContainer, compact && styles.searchContainerCompact]}>
          <View
            style={[
              styles.searchBar,
              compact && styles.searchBarCompact,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Ionicons name="search" size={compact ? 14 : 15} color={colors.mutedForeground} />
            <TextInput
              style={[styles.searchInput, compact && styles.searchInputCompact, { color: colors.foreground }]}
              placeholder={`Search shared items...`}
              placeholderTextColor={colors.mutedForeground}
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
              textAlignVertical="center"
              clearButtonMode="while-editing"
            />
            {searchQuery.length > 0 && (
              <Pressable
                onPress={() => setSearchQuery('')}
                hitSlop={8}
                style={styles.clearSearchBtn}
              >
                <Ionicons
                  name="close-circle"
                  size={compact ? 13 : 14}
                  color={colors.mutedForeground}
                />
              </Pressable>
            )}
          </View>
        </View>

        {/* Count & Inline Filter Pills */}
        <View style={[styles.sectionHeaderRow, compact && styles.sectionHeaderRowCompact]}>
          <Text style={[styles.sectionCount, compact && styles.sectionCountCompact, { color: colors.mutedForeground }]}>
            {activeTab === 'all'
              ? `${filteredMedia.length + filteredFiles.length + filteredLinks.length} ITEMS SHARED`
              : activeTab === 'media'
              ? `${filteredMedia.length} ${filteredMedia.length === 1 ? 'MEDIA ITEM' : 'MEDIA SHARED'}`
              : activeTab === 'files'
              ? `${filteredFiles.length} ${filteredFiles.length === 1 ? 'FILE' : 'FILES SHARED'}`
              : `${filteredLinks.length} ${filteredLinks.length === 1 ? 'LINK' : 'LINKS SHARED'}`}
          </Text>
          <SegmentedFilter
            options={['all', 'media', 'files', 'links'] as const}
            value={activeTab}
            onChange={setActiveTab}
            accessibilityLabel="Filter shared media"
          />
        </View>

        {/* Content Tabs */}
        {activeTab === 'all' && (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.scrollListContent,
              compact && styles.scrollListContentCompact,
              { paddingBottom: Math.max(insets.bottom, compact ? 16 : 24) + (compact ? 14 : 20), gap: compact ? 14 : 20 },
            ]}
          >
            {/* Media Section */}
            <View style={{ gap: compact ? 8 : 10 }}>
              <View style={styles.groupedSectionHeader}>
                <Text style={[styles.groupedSectionTitle, compact && styles.groupedSectionTitleCompact, { color: colors.foreground }]}>
                  Media ({filteredMedia.length})
                </Text>
                <Pressable onPress={() => setActiveTab('media')}>
                  <Text style={[styles.seeAllText, compact && styles.seeAllTextCompact, { color: colors.primary }]}>See all</Text>
                </Pressable>
              </View>
              <View style={[styles.mediaGrid, { gap: gridSpacing }]}>
                {filteredMedia.slice(0, 6).map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setPreviewMedia(item);
                    }}
                    style={({ pressed }) => [
                      styles.mediaGridItem,
                      compact && styles.mediaGridItemCompact,
                      { width: gridItemSize, height: gridItemSize, opacity: pressed ? 0.85 : 1 },
                    ]}
                  >
                    <SharedMediaThumbnail item={item} colors={colors} />
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Files Section */}
            <View style={{ gap: compact ? 8 : 10 }}>
              <View style={styles.groupedSectionHeader}>
                <Text style={[styles.groupedSectionTitle, compact && styles.groupedSectionTitleCompact, { color: colors.foreground }]}>
                  Files ({filteredFiles.length})
                </Text>
                <Pressable onPress={() => setActiveTab('files')}>
                  <Text style={[styles.seeAllText, compact && styles.seeAllTextCompact, { color: colors.primary }]}>See all</Text>
                </Pressable>
              </View>
              <View style={[styles.filesList, compact && styles.filesListCompact]}>
                {filteredFiles.slice(0, 3).map((file) => (
                  <View
                    key={file.id}
                    style={[
                      styles.fileCard,
                      compact && styles.fileCardCompact,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.fileIconBox,
                        compact && styles.fileIconBoxCompact,
                        { backgroundColor: `${file.color}15` },
                      ]}
                    >
                      {renderFileIcon(file.extension)}
                    </View>
                    <View style={[styles.fileDetails, compact && styles.fileDetailsCompact]}>
                      <Text
                        style={[styles.fileName, compact && styles.fileNameCompact, { color: colors.foreground }]}
                        numberOfLines={1}
                      >
                        {file.name}
                      </Text>
                      <View style={styles.fileMetaRow}>
                        <View
                          style={[
                            styles.fileExtBadge,
                            compact && styles.fileExtBadgeCompact,
                            { backgroundColor: `${file.color}25` },
                          ]}
                        >
                          <Text
                            style={[
                              styles.fileExtText,
                              compact && styles.fileExtTextCompact,
                              { color: file.color },
                            ]}
                          >
                            {file.extension.toUpperCase()}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.fileMetaText,
                            compact && styles.fileMetaTextCompact,
                            { color: colors.mutedForeground },
                          ]}
                        >
                          {file.size} · {file.timestamp}
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      onPress={() => {
                        Haptics.notificationAsync(
                          Haptics.NotificationFeedbackType.Success
                        );
                        handleCopyLink(file.id);
                      }}
                      style={({ pressed }) => [
                        styles.fileDownloadBtn,
                        compact && styles.fileDownloadBtnCompact,
                        {
                          backgroundColor:
                            copiedId === file.id
                              ? '#10B981'
                              : colors.background,
                          borderColor: colors.border,
                          opacity: pressed ? 0.7 : 1,
                        },
                      ]}
                    >
                      <Ionicons
                        name={
                          copiedId === file.id
                            ? 'checkmark'
                            : 'arrow-down-outline'
                        }
                        size={compact ? 15 : 17}
                        color={
                          copiedId === file.id ? '#FFFFFF' : colors.foreground
                        }
                      />
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>

            {/* Links Section */}
            <View style={{ gap: compact ? 8 : 10 }}>
              <View style={styles.groupedSectionHeader}>
                <Text style={[styles.groupedSectionTitle, compact && styles.groupedSectionTitleCompact, { color: colors.foreground }]}>
                  Links ({filteredLinks.length})
                </Text>
                <Pressable onPress={() => setActiveTab('links')}>
                  <Text style={[styles.seeAllText, compact && styles.seeAllTextCompact, { color: colors.primary }]}>See all</Text>
                </Pressable>
              </View>
              <View style={[styles.linksList, compact && styles.linksListCompact]}>
                {filteredLinks.slice(0, 3).map((link) => (
                  <View
                    key={link.id}
                    style={[
                      styles.linkCard,
                      compact && styles.linkCardCompact,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <View style={styles.linkHeaderRow}>
                      <View
                        style={[
                          styles.linkDomainBadge,
                          compact && styles.linkDomainBadgeCompact,
                          {
                            backgroundColor: `${colors.primary}20`,
                          },
                        ]}
                      >
                        <Ionicons
                          name="globe-outline"
                          size={compact ? 11.5 : 13}
                          color={colors.primary}
                        />
                        <Text
                          style={[
                            styles.linkDomainText,
                            compact && styles.linkDomainTextCompact,
                            { color: colors.primary },
                          ]}
                        >
                          {link.domain}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.linkTimestamp,
                          compact && styles.linkTimestampCompact,
                          { color: colors.mutedForeground },
                        ]}
                      >
                        {link.timestamp}
                      </Text>
                    </View>
                    <Text
                      style={[styles.linkTitle, compact && styles.linkTitleCompact, { color: colors.foreground }]}
                      numberOfLines={2}
                    >
                      {link.title}
                    </Text>
                    <View style={[styles.linkActionsRow, compact && styles.linkActionsRowCompact]}>
                      <Pressable
                        onPress={() => handleOpenLink(link.url)}
                        style={({ pressed }) => [
                          styles.linkPrimaryAction,
                          compact && styles.linkPrimaryActionCompact,
                          {
                            backgroundColor: colors.primary,
                            opacity: pressed ? 0.85 : 1,
                          },
                        ]}
                      >
                        <Ionicons name="open-outline" size={compact ? 13 : 14} color="#FFFFFF" />
                        <Text style={[styles.linkPrimaryActionText, compact && styles.linkPrimaryActionTextCompact]}>
                          Open Link
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => handleCopyLink(link.id)}
                        style={({ pressed }) => [
                          styles.linkSecondaryAction,
                          compact && styles.linkSecondaryActionCompact,
                          {
                            backgroundColor:
                              copiedId === link.id
                                ? '#10B981'
                                : colors.background,
                            borderColor: colors.border,
                            opacity: pressed ? 0.7 : 1,
                          },
                        ]}
                      >
                        <Ionicons
                          name={
                            copiedId === link.id
                              ? 'checkmark'
                              : 'copy-outline'
                          }
                          size={compact ? 13 : 14}
                          color={
                            copiedId === link.id
                              ? '#FFFFFF'
                              : colors.foreground
                          }
                        />
                        <Text
                          style={[
                            styles.linkSecondaryActionText,
                            compact && styles.linkSecondaryActionTextCompact,
                            {
                              color:
                                copiedId === link.id
                                  ? '#FFFFFF'
                                  : colors.foreground,
                            },
                          ]}
                        >
                          {copiedId === link.id ? 'Copied' : 'Copy'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          </ScrollView>
        )}
        {activeTab === 'media' && (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.scrollGridContent,
              compact && styles.scrollGridContentCompact,
              { paddingBottom: Math.max(insets.bottom, compact ? 16 : 24) + (compact ? 14 : 20) },
            ]}
          >
            {filteredMedia.length === 0 ? (
              <View style={[styles.emptyState, compact && styles.emptyStateCompact]}>
                <Ionicons
                  name="images-outline"
                  size={compact ? 36 : 44}
                  color={colors.mutedForeground}
                />
                <Text style={[styles.emptyText, compact && styles.emptyTextCompact, { color: colors.foreground }]}>
                  No media found
                </Text>
              </View>
            ) : (
              <View style={[styles.mediaGrid, { gap: gridSpacing }]}>
                {filteredMedia.map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setPreviewMedia(item);
                    }}
                    style={({ pressed }) => [
                      styles.mediaGridItem,
                      compact && styles.mediaGridItemCompact,
                      { width: gridItemSize, height: gridItemSize, opacity: pressed ? 0.85 : 1 },
                    ]}
                  >
                    <SharedMediaThumbnail item={item} colors={colors} />
                  </Pressable>
                ))}
              </View>
            )}
          </ScrollView>
        )}

        {activeTab === 'files' && (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.scrollListContent,
              compact && styles.scrollListContentCompact,
              { paddingBottom: Math.max(insets.bottom, compact ? 16 : 24) + (compact ? 14 : 20) },
            ]}
          >
            {filteredFiles.length === 0 ? (
              <View style={[styles.emptyState, compact && styles.emptyStateCompact]}>
                <Ionicons
                  name="folder-open-outline"
                  size={compact ? 36 : 44}
                  color={colors.mutedForeground}
                />
                <Text style={[styles.emptyText, compact && styles.emptyTextCompact, { color: colors.foreground }]}>
                  No files found
                </Text>
              </View>
            ) : (
              <View style={[styles.filesList, compact && styles.filesListCompact]}>
                {filteredFiles.map((file) => (
                  <View
                    key={file.id}
                    style={[
                      styles.fileCard,
                      compact && styles.fileCardCompact,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.fileIconBox,
                        compact && styles.fileIconBoxCompact,
                        { backgroundColor: `${file.color}15` },
                      ]}
                    >
                      {renderFileIcon(file.extension)}
                    </View>

                    <View style={[styles.fileDetails, compact && styles.fileDetailsCompact]}>
                      <Text
                        style={[styles.fileName, compact && styles.fileNameCompact, { color: colors.foreground }]}
                        numberOfLines={1}
                      >
                        {file.name}
                      </Text>
                      <View style={styles.fileMetaRow}>
                        <View
                          style={[
                            styles.fileExtBadge,
                            compact && styles.fileExtBadgeCompact,
                            { backgroundColor: `${file.color}25` },
                          ]}
                        >
                          <Text
                            style={[
                              styles.fileExtText,
                              compact && styles.fileExtTextCompact,
                              { color: file.color },
                            ]}
                          >
                            {file.extension.toUpperCase()}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.fileMetaText,
                            compact && styles.fileMetaTextCompact,
                            { color: colors.mutedForeground },
                          ]}
                        >
                          {file.size} · {file.timestamp}
                        </Text>
                      </View>
                    </View>

                    <Pressable
                      onPress={() => {
                        Haptics.notificationAsync(
                          Haptics.NotificationFeedbackType.Success
                        );
                        handleCopyLink(file.id);
                      }}
                      style={({ pressed }) => [
                        styles.fileDownloadBtn,
                        compact && styles.fileDownloadBtnCompact,
                        {
                          backgroundColor:
                            copiedId === file.id
                              ? '#10B981'
                              : colors.background,
                          borderColor: colors.border,
                          opacity: pressed ? 0.7 : 1,
                        },
                      ]}
                    >
                      <Ionicons
                        name={
                          copiedId === file.id
                            ? 'checkmark'
                            : 'arrow-down-outline'
                        }
                        size={compact ? 15 : 17}
                        color={
                          copiedId === file.id ? '#FFFFFF' : colors.foreground
                        }
                      />
                    </Pressable>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        )}

        {activeTab === 'links' && (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.scrollListContent,
              compact && styles.scrollListContentCompact,
              { paddingBottom: Math.max(insets.bottom, compact ? 16 : 24) + (compact ? 14 : 20) },
            ]}
          >
            {filteredLinks.length === 0 ? (
              <View style={[styles.emptyState, compact && styles.emptyStateCompact]}>
                <Ionicons
                  name="link-outline"
                  size={compact ? 36 : 44}
                  color={colors.mutedForeground}
                />
                <Text style={[styles.emptyText, compact && styles.emptyTextCompact, { color: colors.foreground }]}>
                  No links found
                </Text>
              </View>
            ) : (
              <View style={[styles.linksList, compact && styles.linksListCompact]}>
                {filteredLinks.map((link) => (
                  <View
                    key={link.id}
                    style={[
                      styles.linkCard,
                      compact && styles.linkCardCompact,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <View style={styles.linkHeaderRow}>
                      <View
                        style={[
                          styles.linkDomainBadge,
                          compact && styles.linkDomainBadgeCompact,
                          {
                            backgroundColor: `${colors.primary}20`,
                          },
                        ]}
                      >
                        <Ionicons
                          name="globe-outline"
                          size={compact ? 11.5 : 13}
                          color={colors.primary}
                        />
                        <Text
                          style={[
                            styles.linkDomainText,
                            compact && styles.linkDomainTextCompact,
                            { color: colors.primary },
                          ]}
                        >
                          {link.domain}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.linkTimestamp,
                          compact && styles.linkTimestampCompact,
                          { color: colors.mutedForeground },
                        ]}
                      >
                        {link.timestamp}
                      </Text>
                    </View>

                    <Text
                      style={[styles.linkTitle, compact && styles.linkTitleCompact, { color: colors.foreground }]}
                      numberOfLines={2}
                    >
                      {link.title}
                    </Text>

                    {link.description && (
                      <Text
                        style={[
                          styles.linkDescription,
                          compact && styles.linkDescriptionCompact,
                          { color: colors.mutedForeground },
                        ]}
                        numberOfLines={2}
                      >
                        {link.description}
                      </Text>
                    )}

                    <View style={[styles.linkActionsRow, compact && styles.linkActionsRowCompact]}>
                      <Pressable
                        onPress={() => handleOpenLink(link.url)}
                        style={({ pressed }) => [
                          styles.linkPrimaryAction,
                          compact && styles.linkPrimaryActionCompact,
                          {
                            backgroundColor: colors.primary,
                            opacity: pressed ? 0.85 : 1,
                          },
                        ]}
                      >
                        <Ionicons name="open-outline" size={compact ? 13 : 14} color="#FFFFFF" />
                        <Text style={[styles.linkPrimaryActionText, compact && styles.linkPrimaryActionTextCompact]}>
                          Open Link
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => handleCopyLink(link.id)}
                        style={({ pressed }) => [
                          styles.linkSecondaryAction,
                          compact && styles.linkSecondaryActionCompact,
                          {
                            backgroundColor:
                              copiedId === link.id
                                ? '#10B981'
                                : colors.background,
                            borderColor: colors.border,
                            opacity: pressed ? 0.7 : 1,
                          },
                        ]}
                      >
                        <Ionicons
                          name={
                            copiedId === link.id
                              ? 'checkmark'
                              : 'copy-outline'
                          }
                          size={compact ? 13 : 14}
                          color={
                            copiedId === link.id
                              ? '#FFFFFF'
                              : colors.foreground
                          }
                        />
                        <Text
                          style={[
                            styles.linkSecondaryActionText,
                            compact && styles.linkSecondaryActionTextCompact,
                            {
                              color:
                                copiedId === link.id
                                  ? '#FFFFFF'
                                  : colors.foreground,
                            },
                          ]}
                        >
                          {copiedId === link.id ? 'Copied' : 'Copy'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        )}

        {/* Media Lightbox / Fullscreen Preview Modal */}
        {previewMedia && (
          <MediaViewerModal
            visible={!!previewMedia}
            onClose={() => setPreviewMedia(null)}
            mediaUrl={normalizeServerMediaUrl(previewMedia.url) || previewMedia.url}
            mediaType={previewMedia.type}
            caption={previewMedia.title}
            timestamp={previewMedia.timestamp}
            items={filteredMedia.map((m) => ({
              uri: normalizeServerMediaUrl(m.url) || m.url,
              type: m.type,
              caption: m.title,
              timestamp: m.timestamp,
            }))}
            initialIndex={Math.max(0, filteredMedia.findIndex((m) => m.id === previewMedia.id))}
          />
        )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheetContainer: {
    height: '90%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    borderWidth: 1,
    borderBottomWidth: 0,
  },
  handleContainer: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 2,
  },
  dragHandle: {
    width: 38,
    height: 4.5,
    borderRadius: 2.25,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleContainer: {
    flex: 1,
    alignItems: 'flex-start',
    justifyContent: 'center',
    marginRight: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  modalSubtitle: {
    fontSize: 12,
    fontWeight: '400',
    marginTop: 2,
  },
  searchContainer: {
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    height: 35,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    padding: 0,
    paddingVertical: 0,
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  clearSearchBtn: {
    padding: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  sectionCount: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1.3,
  },
  groupedSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  groupedSectionTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
  },
  seeAllText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12.5,
  },
  scrollGridContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  scrollListContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  mediaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_SPACING,
  },
  mediaGridItem: {
    width: GRID_ITEM_SIZE,
    height: GRID_ITEM_SIZE,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: 'rgba(128, 128, 128, 0.08)',
  },
  thumbnailLoadingWrap: {
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 2,
  },
  mediaThumbnail: {
    width: '100%',
    height: '100%',
  },
  videoBadge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 3,
  },
  videoDurationText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '700',
  },
  filesList: {
    gap: 10,
  },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  fileIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileDetails: {
    flex: 1,
    gap: 4,
  },
  fileName: {
    fontSize: 14,
    fontWeight: '600',
  },
  fileMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  fileExtBadge: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  fileExtText: {
    fontSize: 10,
    fontWeight: '700',
  },
  fileMetaText: {
    fontSize: 12,
  },
  fileDownloadBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  linksList: {
    gap: 12,
  },
  linkCard: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
  },
  linkHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  linkDomainBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 4,
  },
  linkDomainText: {
    fontSize: 11,
    fontWeight: '600',
  },
  linkTimestamp: {
    fontSize: 11.5,
  },
  linkTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    lineHeight: 20,
  },
  linkDescription: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  linkActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  linkPrimaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    gap: 5,
  },
  linkPrimaryActionText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
  },
  linkSecondaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    gap: 5,
  },
  linkSecondaryActionText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: 12,
  },
  emptyText: {
    fontSize: 15,
    fontWeight: '500',
  },
  lightboxOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.94)',
    justifyContent: 'center',
  },
  lightboxBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  lightboxTopBar: {
    position: 'absolute',
    top: 50,
    left: 20,
    right: 20,
    zIndex: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lightboxTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    maxWidth: 240,
  },
  lightboxTimestamp: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 12,
    marginTop: 2,
  },
  lightboxImageContainer: {
    width: '100%',
    height: '75%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxImage: {
    width: '100%',
    height: '100%',
  },
  lightboxPlayOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxPlayCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 4,
  },
  sheetContainerCompact: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  topBarCompact: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  modalTitleCompact: {
    fontSize: 15.5,
  },
  modalSubtitleCompact: {
    fontSize: 11,
    marginTop: 1,
  },
  searchContainerCompact: {
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  searchBarCompact: {
    paddingHorizontal: 8,
    height: 32,
    borderRadius: 9,
    gap: 5,
  },
  searchInputCompact: {
    fontSize: 12.5,
  },
  sectionHeaderRowCompact: {
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  sectionCountCompact: {
    fontSize: 9.5,
  },
  groupedSectionTitleCompact: {
    fontSize: 13,
  },
  seeAllTextCompact: {
    fontSize: 11.5,
  },
  scrollGridContentCompact: {
    paddingHorizontal: 12,
    paddingTop: 2,
  },
  scrollListContentCompact: {
    paddingHorizontal: 12,
    paddingTop: 2,
  },
  mediaGridItemCompact: {
    borderRadius: 9,
  },
  videoBadgeCompact: {
    bottom: 4,
    left: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
    gap: 2,
  },
  videoDurationTextCompact: {
    fontSize: 9,
  },
  filesListCompact: {
    gap: 7,
  },
  fileCardCompact: {
    padding: 9,
    borderRadius: 12,
    gap: 9,
  },
  fileIconBoxCompact: {
    width: 36,
    height: 36,
    borderRadius: 10,
  },
  fileDetailsCompact: {
    gap: 2,
  },
  fileNameCompact: {
    fontSize: 13,
  },
  fileExtBadgeCompact: {
    paddingHorizontal: 4,
    paddingVertical: 1.5,
  },
  fileExtTextCompact: {
    fontSize: 9.5,
  },
  fileMetaTextCompact: {
    fontSize: 11,
  },
  fileDownloadBtnCompact: {
    width: 32,
    height: 32,
    borderRadius: 10,
  },
  linksListCompact: {
    gap: 8,
  },
  linkCardCompact: {
    padding: 10,
    borderRadius: 12,
    gap: 6,
  },
  linkDomainBadgeCompact: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    gap: 3,
  },
  linkDomainTextCompact: {
    fontSize: 10.5,
  },
  linkTimestampCompact: {
    fontSize: 10.5,
  },
  linkTitleCompact: {
    fontSize: 13.5,
    lineHeight: 18,
  },
  linkDescriptionCompact: {
    fontSize: 11.5,
    lineHeight: 15.5,
  },
  linkActionsRowCompact: {
    gap: 8,
    marginTop: 2,
  },
  linkPrimaryActionCompact: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    gap: 4,
  },
  linkPrimaryActionTextCompact: {
    fontSize: 11.5,
  },
  linkSecondaryActionCompact: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    gap: 4,
  },
  linkSecondaryActionTextCompact: {
    fontSize: 11.5,
  },
  emptyStateCompact: {
    paddingVertical: 40,
    gap: 8,
  },
  emptyTextCompact: {
    fontSize: 13.5,
  },
});
