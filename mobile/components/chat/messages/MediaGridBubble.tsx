import React from 'react';
import { View } from 'react-native';
import { Text, useThemePreference } from '@/context/theme-context';
import { Message, normalizeServerMediaUrl } from '@/context/chat-context';
import { ChatMediaTile, getMediaMosaicRows } from '@/components/chat/ChatMediaTile';
import {
  getMediaTailCorner,
  PointyMediaTail,
  StyledBubbleFrame,
} from '@/components/chat/StyledMessageBubble';
import { MessageTick } from '@/components/chat/MessageTick';
import { styles } from '@/components/chat/chat-thread-styles';
import { useColors } from '@/hooks/useColors';
import {
  formatMessageTime,
  getMediaCornerRadii,
  type MediaLoadingPolicy,
} from '@/components/chat/chat-helpers/messageUtils';

export interface MediaGridBubbleProps {
  messages: Message[];
  mine: boolean;
  activeColor: string;
  status: 'sent' | 'read' | 'blocked';
  createdAt: string;
  autoDownloadMedia: boolean;
  mediaLoadingPolicy: MediaLoadingPolicy;
  onPressMedia?: (
    message: Message,
    resolvedUri: string,
    groupMessages?: Message[],
    itemIndex?: number,
  ) => void;
}

export function MediaGridBubble({
  messages,
  mine,
  activeColor,
  status,
  createdAt,
  onPressMedia,
  autoDownloadMedia,
  mediaLoadingPolicy,
}: MediaGridBubbleProps) {
  const colors = useColors();
  const { systemPrefs } = useThemePreference();
  const chatBubbleStyle = systemPrefs.chatBubbleStyle ?? 'line';
  const chatTickStyle = systemPrefs.chatTickStyle ?? 'classic';
  const isLightTextBubble =
    mine &&
    (chatBubbleStyle === 'bubble' ||
      chatBubbleStyle === 'gradient' ||
      chatBubbleStyle === 'leaf' ||
      chatBubbleStyle === 'neo');
  const count = messages.length;
  const GRID_WIDTH = 264;
  const GAP = 2;
  const rowSizes = getMediaMosaicRows(count);
  const visibleCount = Math.min(count, 9);
  const extraCount = count > 9 ? count - 9 : 0;
  const combinedCaptions = messages.map((m) => m.text).filter(Boolean).join('\n');
  const hasCaption = Boolean(combinedCaptions);

  let cursor = 0;
  const rows = rowSizes.map((size) => {
    const slice = messages.slice(cursor, cursor + size).map((msg, offset) => ({
      msg,
      index: cursor + offset,
    }));
    cursor += size;
    return slice;
  });

  const getRowHeight = (rowLength: number, totalRows: number) => {
    if (rowLength === 1) return 146;
    if (rowLength === 2) return totalRows === 1 ? 168 : 148;
    return 104;
  };

  const renderTile = (msg: Message, index: number, width: number, height: number, compact = false) => {
    const rawMediaUri = msg.mediaUrl || '';
    const resolvedUri =
      normalizeServerMediaUrl(rawMediaUri) ||
      (msg.sender === 'me' && /^(file|content|ph|blob):/i.test(rawMediaUri) ? rawMediaUri : undefined);
    const isVideo =
      msg.mediaType !== 'audio' &&
      (msg.mediaType === 'video' ||
        (Boolean(msg.mediaUrl) && /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(msg.mediaUrl!)));
    const canAutoDownload =
      autoDownloadMedia && (isVideo ? mediaLoadingPolicy.videos : mediaLoadingPolicy.photos);
    const isLastVisible = index === visibleCount - 1;

    return (
      <ChatMediaTile
        key={msg.id}
        uri={resolvedUri}
        isVideo={isVideo}
        autoDownload={canAutoDownload}
        autoplayGifs={mediaLoadingPolicy.autoplayGifs}
        width={width}
        height={height}
        compact={compact}
        moreCount={isLastVisible && extraCount > 0 ? extraCount : undefined}
        timestampOverlay={
          isLastVisible && !hasCaption
            ? {
                text: formatMessageTime(createdAt),
                mine,
                status,
                tickStyle: chatTickStyle,
              }
            : undefined
        }
        style={{ borderRadius: 0 }}
        onOpen={() => resolvedUri && onPressMedia?.(msg, resolvedUri, messages, index)}
      />
    );
  };

  const mediaCorners = getMediaCornerRadii(chatBubbleStyle, mine);

  const mosaicNode = (
    <View
      style={[
        {
          width: GRID_WIDTH,
          overflow: 'hidden',
          gap: GAP,
          backgroundColor: 'transparent',
        },
        hasCaption && chatBubbleStyle !== 'line' ? { borderRadius: 13 } : mediaCorners,
      ]}
    >
      {count === 3 ? (
        <View style={{ flexDirection: 'row', gap: GAP }}>
          {renderTile(messages[0], 0, Math.round((GRID_WIDTH - GAP) * 0.62), 268)}
          <View style={{ gap: GAP }}>
            {renderTile(messages[1], 1, GRID_WIDTH - GAP - Math.round((GRID_WIDTH - GAP) * 0.62), 133)}
            {renderTile(messages[2], 2, GRID_WIDTH - GAP - Math.round((GRID_WIDTH - GAP) * 0.62), 133)}
          </View>
        </View>
      ) : (
        rows.map((row, rowIdx) => {
          const tileWidth = (GRID_WIDTH - GAP * (row.length - 1)) / row.length;
          const tileHeight = getRowHeight(row.length, rows.length);
          return (
            <View key={`row_${rowIdx}`} style={{ flexDirection: 'row', gap: GAP }}>
              {row.map(({ msg, index }) => renderTile(msg, index, tileWidth, tileHeight, row.length >= 3))}
            </View>
          );
        })
      )}
    </View>
  );

  // No card behind pure image/video albums — the corner image itself draws the pointy tail
  if (!hasCaption && chatBubbleStyle !== 'line') {
    const tailCorner = getMediaTailCorner(chatBubbleStyle, mine);
    const isRightTail = tailCorner === 'bottom-right' || tailCorner === 'top-right';
    const isBottomTail = tailCorner === 'bottom-right' || tailCorner === 'bottom-left';

    let cornerTileMsg: Message | undefined;
    let cornerTileW = GRID_WIDTH;
    let cornerTileH = 168;
    if (count === 3) {
      if (isRightTail) {
        cornerTileMsg = isBottomTail ? messages[2] : messages[1];
        cornerTileW = GRID_WIDTH - GAP - Math.round((GRID_WIDTH - GAP) * 0.62);
        cornerTileH = 133;
      } else {
        cornerTileMsg = messages[0];
        cornerTileW = Math.round((GRID_WIDTH - GAP) * 0.62);
        cornerTileH = 268;
      }
    } else if (rows.length > 0) {
      const targetRow = isBottomTail ? rows[rows.length - 1] : rows[0];
      const targetEntry = isRightTail ? targetRow[targetRow.length - 1] : targetRow[0];
      cornerTileMsg = targetEntry?.msg;
      cornerTileW = (GRID_WIDTH - GAP * (targetRow.length - 1)) / targetRow.length;
      cornerTileH = getRowHeight(targetRow.length, rows.length);
    }

    const cornerIsVideo =
      cornerTileMsg &&
      cornerTileMsg.mediaType !== 'audio' &&
      (cornerTileMsg.mediaType === 'video' ||
        (Boolean(cornerTileMsg.mediaUrl) && /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(cornerTileMsg.mediaUrl!)));
    const cornerRawUri = cornerTileMsg?.mediaUrl || '';
    const cornerImageUri = !cornerIsVideo
      ? normalizeServerMediaUrl(cornerRawUri) ||
        (cornerTileMsg?.sender === 'me' && /^(file|content|ph|blob):/i.test(cornerRawUri)
          ? cornerRawUri
          : undefined)
      : undefined;

    const videoTailFallback = mine ? activeColor : colors.scheme === 'dark' ? '#232A34' : '#FFFFFF';

    return (
      <View
        style={{
          paddingRight: isRightTail ? 7 : 0,
          paddingLeft: !isRightTail && tailCorner ? 7 : 0,
        }}
      >
        <View style={{ position: 'relative' }}>
          <PointyMediaTail
            corner={tailCorner}
            tileWidth={cornerTileW}
            tileHeight={cornerTileH}
            imageUri={cornerImageUri}
            fallbackColor={videoTailFallback}
            radius={chatBubbleStyle === 'neo' ? 10 : chatBubbleStyle === 'elevated' ? 12 : 16}
          />
          {mosaicNode}
        </View>
      </View>
    );
  }

  return (
    <StyledBubbleFrame
      bubbleStyle={chatBubbleStyle}
      mine={mine}
      accentColor={activeColor}
      padding={chatBubbleStyle === 'line' ? 0 : 3}
    >
      <View style={{ width: GRID_WIDTH }}>
        {mosaicNode}

        {hasCaption && (
          <View
            style={[
              styles.textContentWrap,
              mine && chatBubbleStyle === 'line' && { alignItems: 'flex-end' },
              {
                marginTop: 5,
                paddingHorizontal: chatBubbleStyle === 'line' ? 0 : 8,
                paddingBottom: chatBubbleStyle === 'line' ? 0 : 2,
                width: GRID_WIDTH,
              },
            ]}
          >
            <Text
              {...({ preserveFont: true } as any)}
              style={[
                styles.bubbleTextClean,
                {
                  color: isLightTextBubble ? '#FFFFFF' : colors.foreground,
                  textAlign: chatBubbleStyle === 'line' && mine ? 'right' : 'left',
                  fontFamily: colors.chatFontFamily,
                },
              ]}
            >
              {combinedCaptions}
            </Text>
          </View>
        )}

        {hasCaption && (
          <View
            style={[
              styles.bubbleMetaClean,
              mine ? { alignSelf: 'flex-end' } : { alignSelf: 'flex-start' },
              chatBubbleStyle !== 'line' && { paddingHorizontal: 8, paddingBottom: 4 },
            ]}
          >
            <Text
              style={[
                styles.bubbleTimeClean,
                { color: isLightTextBubble ? 'rgba(255,255,255,0.82)' : colors.mutedForeground },
              ]}
            >
              {formatMessageTime(createdAt)}
            </Text>
            {mine && (
              <MessageTick
                status={status}
                tickStyle={chatTickStyle}
                accentColor={isLightTextBubble ? '#FFFFFF' : activeColor}
                mutedColor={isLightTextBubble ? 'rgba(255,255,255,0.82)' : colors.mutedForeground}
                size={13}
              />
            )}
          </View>
        )}
      </View>
    </StyledBubbleFrame>
  );
}
