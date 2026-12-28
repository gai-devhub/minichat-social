import React, { useEffect, useId, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, Image as SvgImage, LinearGradient as SvgLinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Text, type ChatBubbleStyle, type ChatTickStyle } from '@/context/theme-context';
import { LinkifiedMessageText } from '@/components/chat/LinkPreviewCard';
import { MessageTick } from '@/components/chat/MessageTick';
import { useColors } from '@/hooks/useColors';
import {
  getCachedImageFileUriSync,
  resolveLocalCachedImageUri,
  subscribeImageLoaded,
} from '@/services/mediaPreload';

export interface BubbleStyleOption {
  id: ChatBubbleStyle;
  label: string;
}

export const CHAT_BUBBLE_STYLES: BubbleStyleOption[] = [
  { id: 'line', label: 'Editorial' },
  { id: 'bubble', label: 'Classic' },
  { id: 'outlined', label: 'Outlined' },
  { id: 'gradient', label: 'Aurora' },
  { id: 'glass', label: 'Frosted' },
  { id: 'minimal', label: 'Soft Pill' },
  { id: 'leaf', label: 'Leaf' },
  { id: 'neo', label: 'Squircle' },
  { id: 'elevated', label: 'Accent Card' },
];

export function getBubbleStyleLabel(style?: ChatBubbleStyle): string {
  return CHAT_BUBBLE_STYLES.find((s) => s.id === style)?.label || 'Editorial';
}

function shiftHexColor(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + amount));
  const b = Math.min(255, Math.max(0, (num & 255) + amount));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function blendHex(fgHex: string, bgHex: string, ratio: number): string {
  const f = fgHex.replace('#', '');
  const b = bgHex.replace('#', '');
  if (f.length !== 6 || b.length !== 6) return fgHex;
  const fn = parseInt(f, 16);
  const bn = parseInt(b, 16);
  const r = Math.round(((fn >> 16) & 255) * ratio + ((bn >> 16) & 255) * (1 - ratio));
  const g = Math.round(((fn >> 8) & 255) * ratio + ((bn >> 8) & 255) * (1 - ratio));
  const bl = Math.round((fn & 255) * ratio + (bn & 255) * (1 - ratio));
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

const TAIL_PROTRUSION = 7;

/**
 * Builds a single continuous bubble + pointy tail SVG path.
 * Body spans x:[pad, pad + w], y:[pad, pad + h], with the pointy tail extending
 * to x = pad + w + tail on the bottom-right corner.
 * Mirror horizontally for received bubbles, and vertically for top-tailed Leaf bubbles.
 */
function buildPointyBubblePath(
  w: number,
  h: number,
  radius: number,
  pad: number,
  tail = TAIL_PROTRUSION,
): string {
  const r = Math.min(radius, w / 2, h / 2);
  const x0 = pad;
  const y0 = pad;
  const x1 = pad + w;
  const y1 = pad + h;
  const tailStartH = Math.min(13, Math.max(8, h * 0.42));
  const tailY = y1 - tailStartH;
  const joinX = Math.max(x0 + r, x1 - 11);
  const tuckX = Math.max(x0 + r, x1 - 4.2);

  return [
    `M ${x0},${y0 + r}`,
    `A ${r},${r} 0 0,1 ${x0 + r},${y0}`,
    `L ${x1 - r},${y0}`,
    `A ${r},${r} 0 0,1 ${x1},${y0 + r}`,
    `L ${x1},${tailY}`,
    `C ${x1},${y1 - tailStartH * 0.42} ${x1 + tail * 0.36},${y1 - 1.4} ${x1 + tail},${y1}`,
    `C ${x1 + tail * 0.34},${y1 + 0.15} ${x1 - 1.2},${y1 - 0.5} ${tuckX},${y1 - 2.1}`,
    `C ${tuckX - 1.8},${y1 - 0.5} ${joinX + 2.4},${y1} ${joinX},${y1}`,
    `L ${x0 + r},${y1}`,
    `A ${r},${r} 0 0,1 ${x0},${y1 - r}`,
    'Z',
  ].join(' ');
}

export type MediaTailCorner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left' | null;

export function getMediaTailCorner(bubbleStyle: ChatBubbleStyle, mine: boolean): MediaTailCorner {
  if (bubbleStyle === 'line') return null;
  if (bubbleStyle === 'leaf') return mine ? 'top-right' : 'top-left';
  return mine ? 'bottom-right' : 'bottom-left';
}

/**
 * Renders ONLY the 7px curved pointy speech-bubble tail on the corner of a photo/video,
 * clipped to the exact same `buildPointyBubblePath` curve as text bubbles and filled
 * directly with the image's own edge pixels (no card behind the image).
 */
export function PointyMediaTail({
  corner,
  tileWidth,
  tileHeight,
  imageUri,
  fallbackColor = '#18181B',
  radius = 16,
}: {
  corner: MediaTailCorner;
  tileWidth: number;
  tileHeight: number;
  imageUri?: string;
  fallbackColor?: string;
  radius?: number;
}) {
  const clipId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [resolvedTailUri, setResolvedTailUri] = useState<string | undefined>(() =>
    getCachedImageFileUriSync(imageUri),
  );

  useEffect(() => {
    if (!imageUri) {
      setResolvedTailUri(undefined);
      return;
    }
    let cancelled = false;
    const syncCached = getCachedImageFileUriSync(imageUri);
    if (syncCached) {
      setResolvedTailUri(syncCached);
    } else {
      setResolvedTailUri(undefined);
    }

    const loadCachedFile = () => {
      void resolveLocalCachedImageUri(imageUri).then((localUri) => {
        if (!cancelled && localUri) {
          setResolvedTailUri(localUri);
        }
      });
    };

    loadCachedFile();
    const unsub = subscribeImageLoaded(() => {
      if (!cancelled) loadCachedFile();
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [imageUri]);

  if (!corner || tileWidth <= 0 || tileHeight <= 0) return null;

  const displayUri = resolvedTailUri || imageUri;
  const isRight = corner === 'bottom-right' || corner === 'top-right';
  const isBottom = corner === 'bottom-right' || corner === 'bottom-left';
  const overlapX = 14;
  const sliceW = TAIL_PROTRUSION + overlapX;
  const sliceH = 18;

  const pathD = buildPointyBubblePath(tileWidth, tileHeight, radius, 0, TAIL_PROTRUSION);
  const pathTransformParts: string[] = [];
  if (!isRight) pathTransformParts.push(`translate(${tileWidth}, 0) scale(-1, 1)`);
  if (!isBottom) pathTransformParts.push(`translate(0, ${tileHeight}) scale(1, -1)`);
  const pathTransform = pathTransformParts.join(' ');

  const vbX = isRight ? tileWidth - overlapX : -TAIL_PROTRUSION;
  const vbY = isBottom ? tileHeight - sliceH : 0;

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: sliceW,
        height: sliceH,
        ...(isRight ? { right: -TAIL_PROTRUSION } : { left: -TAIL_PROTRUSION }),
        ...(isBottom ? { bottom: 0 } : { top: 0 }),
      }}
    >
      <Svg width={sliceW} height={sliceH} viewBox={`${vbX} ${vbY} ${sliceW} ${sliceH}`}>
        <Defs>
          <ClipPath id={clipId}>
            <Path d={pathD} transform={pathTransform || undefined} />
          </ClipPath>
        </Defs>
        {!imageUri && (
          <Rect
            x={vbX}
            y={vbY}
            width={sliceW}
            height={sliceH}
            fill={fallbackColor}
            clipPath={`url(#${clipId})`}
          />
        )}
        {Boolean(displayUri) && (
          <SvgImage
            key={displayUri}
            href={{ uri: displayUri }}
            x={isRight ? 0 : -TAIL_PROTRUSION}
            y={0}
            width={tileWidth + TAIL_PROTRUSION}
            height={tileHeight}
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${clipId})`}
          />
        )}
      </Svg>
    </View>
  );
}

/**
 * Zero-layout-delay fallback backdrop + pointy corner tail shown on frame 0 before
 * `onLayout` reports the exact bubble dimensions for the unified SVG path.
 */
function InstantBubbleBackdrop({
  mine,
  topTail,
  fill,
  strokeWidth,
  strokeColor,
  cornerRadius,
}: {
  mine: boolean;
  topTail: boolean;
  fill: string;
  strokeWidth: number;
  strokeColor: string;
  cornerRadius: number;
}) {
  const refW = 48;
  const refH = 36;
  const overlapX = 14;
  const sliceW = TAIL_PROTRUSION + overlapX;
  const sliceH = 18;
  const tailPathD = buildPointyBubblePath(refW, refH, cornerRadius, 0, TAIL_PROTRUSION);
  const tailTransforms: Array<{ scaleX: number } | { scaleY: number }> = [];
  if (!mine) tailTransforms.push({ scaleX: -1 });
  if (topTail) tailTransforms.push({ scaleY: -1 });

  return (
    <>
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: fill,
            borderRadius: cornerRadius,
            borderWidth: strokeWidth > 0 ? strokeWidth : 0,
            borderColor: strokeWidth > 0 ? strokeColor : 'transparent',
          },
        ]}
      />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: sliceW,
          height: sliceH,
          ...(mine ? { right: -TAIL_PROTRUSION } : { left: -TAIL_PROTRUSION }),
          ...(topTail ? { top: 0 } : { bottom: 0 }),
          ...(tailTransforms.length > 0 ? { transform: tailTransforms } : {}),
        }}
      >
        <Svg
          width={sliceW}
          height={sliceH}
          viewBox={`${refW - overlapX} ${refH - sliceH} ${sliceW} ${sliceH}`}
        >
          <Path d={tailPathD} fill={fill} />
        </Svg>
      </View>
    </>
  );
}

export interface StyledBubbleFrameProps {
  bubbleStyle: ChatBubbleStyle;
  mine: boolean;
  accentColor: string;
  padding?: number;
  maxWidth?: `${number}%` | number;
  children: React.ReactNode;
}

/**
 * Wraps media, albums, and view-once content in the user's selected chat bubble style.
 * Shows the vertical editorial line ONLY when bubbleStyle === 'line'.
 */
export function StyledBubbleFrame({
  bubbleStyle,
  mine,
  accentColor,
  padding = 3,
  maxWidth = '84%',
  children,
}: StyledBubbleFrameProps) {
  const colors = useColors();
  const isDark = colors.scheme === 'dark';
  const gradId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - size.w) > 0.5 || Math.abs(height - size.h) > 0.5) {
      setSize({ w: width, h: height });
    }
  };

  if (bubbleStyle === 'line') {
    return (
      <View
        style={[
          styles.editorialRow,
          mine ? { alignSelf: 'flex-end', justifyContent: 'flex-end' } : { alignSelf: 'flex-start' },
          { maxWidth },
        ]}
      >
        {!mine && <View style={[styles.editorialBar, { backgroundColor: colors.foreground }]} />}
        <View style={[styles.editorialBody, mine && { alignItems: 'flex-end' }]}>{children}</View>
        {mine && <View style={[styles.editorialBar, { backgroundColor: accentColor }]} />}
      </View>
    );
  }

  const receivedSurface = isDark ? '#232A34' : '#FFFFFF';
  const subtleSurface = isDark ? '#262E3A' : '#EEF1F5';
  const solidTintMine = (lightRatio: number, darkRatio: number) =>
    blendHex(accentColor, isDark ? '#1B212A' : '#FFFFFF', isDark ? darkRatio : lightRatio);

  let fill = mine ? accentColor : receivedSurface;
  let strokeWidth = 0;
  let strokeColor = 'transparent';
  let cornerRadius = 16;
  let useGradient = false;
  let topTail = false;
  let useShadow = true;
  let sideStripeColor: string | null = null;

  switch (bubbleStyle) {
    case 'outlined':
      fill = mine ? solidTintMine(0.12, 0.22) : receivedSurface;
      strokeWidth = 1.25;
      strokeColor = mine ? accentColor : colors.border;
      cornerRadius = 16;
      useShadow = false;
      break;
    case 'gradient':
      useGradient = mine;
      fill = receivedSurface;
      cornerRadius = 16;
      break;
    case 'glass':
      fill = mine ? solidTintMine(0.18, 0.28) : receivedSurface;
      strokeWidth = 1;
      strokeColor = mine ? solidTintMine(0.45, 0.5) : colors.border;
      cornerRadius = 16;
      useShadow = false;
      break;
    case 'minimal':
      fill = mine ? solidTintMine(0.16, 0.26) : subtleSurface;
      cornerRadius = 18;
      useShadow = false;
      break;
    case 'leaf':
      fill = mine ? (isDark ? shiftHexColor(accentColor, -26) : accentColor) : receivedSurface;
      cornerRadius = 15;
      topTail = true;
      break;
    case 'neo':
      fill = mine ? accentColor : receivedSurface;
      strokeWidth = StyleSheet.hairlineWidth;
      strokeColor = mine ? accentColor : colors.border;
      cornerRadius = 10;
      break;
    case 'elevated':
      fill = receivedSurface;
      strokeWidth = StyleSheet.hairlineWidth;
      strokeColor = colors.border;
      sideStripeColor = mine ? accentColor : colors.mutedForeground;
      cornerRadius = 12;
      break;
    case 'bubble':
    default:
      cornerRadius = 16;
      break;
  }

  const svgPad = strokeWidth > 0 ? Math.ceil(strokeWidth) : 0;
  const svgW = size.w + TAIL_PROTRUSION + svgPad * 2;
  const svgH = size.h + svgPad * 2;
  const pathD =
    size.w > 0 && size.h > 0
      ? buildPointyBubblePath(size.w, size.h, cornerRadius, svgPad, TAIL_PROTRUSION)
      : '';

  const svgTransforms: Array<{ scaleX: number } | { scaleY: number }> = [];
  if (!mine) svgTransforms.push({ scaleX: -1 });
  if (topTail) svgTransforms.push({ scaleY: -1 });

  return (
    <View
      style={[
        {
          alignSelf: mine ? 'flex-end' : 'flex-start',
          paddingLeft: mine ? 0 : TAIL_PROTRUSION,
          paddingRight: mine ? TAIL_PROTRUSION : 0,
          maxWidth,
        },
        useShadow ? (bubbleStyle === 'neo' ? styles.neoShadow : styles.softShadow) : undefined,
      ]}
    >
      <View onLayout={handleLayout} style={{ position: 'relative', padding }}>
        {Boolean(pathD) ? (
          <View
            pointerEvents="none"
            style={[
              styles.svgBackdrop,
              {
                top: -svgPad,
                left: mine ? -svgPad : -(TAIL_PROTRUSION + svgPad),
                width: svgW,
                height: svgH,
                ...(svgTransforms.length > 0 ? { transform: svgTransforms } : {}),
              },
            ]}
          >
            <Svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`}>
              {useGradient && (
                <Defs>
                  <SvgLinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
                    <Stop offset="0%" stopColor={shiftHexColor(accentColor, 18)} />
                    <Stop offset="55%" stopColor={accentColor} />
                    <Stop offset="100%" stopColor={shiftHexColor(accentColor, -26)} />
                  </SvgLinearGradient>
                </Defs>
              )}
              <Path
                d={pathD}
                fill={useGradient ? `url(#${gradId})` : fill}
                stroke={strokeWidth > 0 ? strokeColor : undefined}
                strokeWidth={strokeWidth > 0 ? strokeWidth : undefined}
                strokeLinejoin="round"
              />
            </Svg>
          </View>
        ) : (
          <InstantBubbleBackdrop
            mine={mine}
            topTail={topTail}
            fill={useGradient ? accentColor : fill}
            strokeWidth={strokeWidth}
            strokeColor={strokeColor}
            cornerRadius={cornerRadius}
          />
        )}
        {sideStripeColor ? (
          <View style={styles.elevatedInner}>
            {!mine && <View style={[styles.sideStripe, { backgroundColor: sideStripeColor }]} />}
            <View style={{ flexShrink: 1 }}>{children}</View>
            {mine && <View style={[styles.sideStripe, { backgroundColor: sideStripeColor }]} />}
          </View>
        ) : (
          children
        )}
      </View>
    </View>
  );
}

export interface StyledMessageBubbleProps {
  bubbleStyle: ChatBubbleStyle;
  mine: boolean;
  text: string;
  time: string;
  accentColor: string;
  fontFamily: string;
  fontSize?: number;
  tickStyle?: ChatTickStyle;
  status?: 'sent' | 'read' | 'blocked';
  isDeleted?: boolean;
  headerSlot?: React.ReactNode;
  footerSlot?: React.ReactNode;
  customContent?: React.ReactNode;
  maxWidth?: `${number}%` | number;
}

export function StyledMessageBubble({
  bubbleStyle,
  mine,
  text,
  time,
  accentColor,
  fontFamily,
  fontSize = 15,
  tickStyle = 'classic',
  status = 'read',
  isDeleted = false,
  headerSlot,
  footerSlot,
  customContent,
  maxWidth = '84%',
}: StyledMessageBubbleProps) {
  const colors = useColors();
  const isDark = colors.scheme === 'dark';
  const lineHeight = Math.round(fontSize * 1.32);
  const gradId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - size.w) > 0.5 || Math.abs(height - size.h) > 0.5) {
      setSize({ w: width, h: height });
    }
  };

  // 1. Editorial (Signature MiniChat vertical bar — unchanged)
  if (bubbleStyle === 'line') {
    return (
      <View
        style={[
          styles.editorialRow,
          mine ? { alignSelf: 'flex-end', justifyContent: 'flex-end' } : { alignSelf: 'flex-start' },
          { maxWidth },
        ]}
      >
        {!mine && <View style={[styles.editorialBar, { backgroundColor: colors.foreground }]} />}
        <View style={[styles.editorialBody, mine && { alignItems: 'flex-end' }]}>
          {headerSlot}
          {customContent ? (
            customContent
          ) : (
            <Text
              {...({ preserveFont: true } as any)}
              style={[
                styles.msgText,
                {
                  color: colors.foreground,
                  fontFamily,
                  fontSize,
                  lineHeight,
                  textAlign: mine ? 'right' : 'left',
                  fontStyle: isDeleted ? 'italic' : 'normal',
                  opacity: isDeleted ? 0.65 : 1,
                },
              ]}
            >
              {text}
            </Text>
          )}
          {footerSlot}
          {Boolean(time) && (
            <View style={[styles.metaRow, { marginTop: 3 }]}>
              <Text style={[styles.timeText, { color: colors.mutedForeground }]}>{time}</Text>
              {mine && (
                <MessageTick
                  status={status}
                  tickStyle={tickStyle}
                  accentColor={accentColor}
                  mutedColor={colors.mutedForeground}
                  size={12}
                />
              )}
            </View>
          )}
        </View>
        {mine && <View style={[styles.editorialBar, { backgroundColor: accentColor }]} />}
      </View>
    );
  }

  // Compute palette & geometry per bubble style (solid opaque fills so background doodles stay behind cards)
  const receivedSurface = isDark ? '#232A34' : '#FFFFFF';
  const subtleSurface = isDark ? '#262E3A' : '#EEF1F5';
  const solidTintMine = (lightRatio: number, darkRatio: number) =>
    blendHex(accentColor, isDark ? '#1B212A' : '#FFFFFF', isDark ? darkRatio : lightRatio);

  let fill = mine ? accentColor : receivedSurface;
  let textColor = mine ? '#FFFFFF' : colors.foreground;
  let timeColor = mine ? 'rgba(255,255,255,0.82)' : colors.mutedForeground;
  let tickColor = mine ? '#FFFFFF' : accentColor;
  let strokeWidth = 0;
  let strokeColor = 'transparent';
  let cornerRadius = 16;
  let useGradient = false;
  let topTail = false;
  let useShadow = true;
  let sideStripeColor: string | null = null;

  switch (bubbleStyle) {
    case 'outlined': {
      fill = mine ? solidTintMine(0.12, 0.22) : receivedSurface;
      textColor = colors.foreground;
      timeColor = colors.mutedForeground;
      tickColor = accentColor;
      strokeWidth = 1.25;
      strokeColor = mine ? accentColor : colors.border;
      cornerRadius = 16;
      useShadow = false;
      break;
    }
    case 'gradient': {
      useGradient = mine;
      fill = receivedSurface;
      textColor = mine ? '#FFFFFF' : colors.foreground;
      timeColor = mine ? 'rgba(255,255,255,0.84)' : colors.mutedForeground;
      tickColor = '#FFFFFF';
      cornerRadius = 16;
      break;
    }
    case 'glass': {
      fill = mine ? solidTintMine(0.18, 0.28) : receivedSurface;
      textColor = colors.foreground;
      timeColor = colors.mutedForeground;
      tickColor = accentColor;
      strokeWidth = 1;
      strokeColor = mine ? solidTintMine(0.45, 0.5) : colors.border;
      cornerRadius = 16;
      useShadow = false;
      break;
    }
    case 'minimal': {
      fill = mine ? solidTintMine(0.16, 0.26) : subtleSurface;
      textColor = colors.foreground;
      timeColor = mine ? (isDark ? 'rgba(255,255,255,0.72)' : accentColor) : colors.mutedForeground;
      tickColor = accentColor;
      cornerRadius = 18;
      useShadow = false;
      break;
    }
    case 'leaf': {
      fill = mine
        ? (isDark ? shiftHexColor(accentColor, -26) : accentColor)
        : receivedSurface;
      textColor = mine ? '#FFFFFF' : colors.foreground;
      timeColor = mine ? 'rgba(255,255,255,0.82)' : colors.mutedForeground;
      tickColor = '#FFFFFF';
      cornerRadius = 15;
      topTail = true;
      break;
    }
    case 'neo': {
      fill = mine ? accentColor : receivedSurface;
      textColor = mine ? '#FFFFFF' : colors.foreground;
      timeColor = mine ? 'rgba(255,255,255,0.82)' : colors.mutedForeground;
      tickColor = '#FFFFFF';
      strokeWidth = StyleSheet.hairlineWidth;
      strokeColor = mine ? accentColor : colors.border;
      cornerRadius = 10;
      break;
    }
    case 'elevated': {
      fill = receivedSurface;
      textColor = colors.foreground;
      timeColor = colors.mutedForeground;
      tickColor = accentColor;
      strokeWidth = StyleSheet.hairlineWidth;
      strokeColor = colors.border;
      sideStripeColor = mine ? accentColor : colors.mutedForeground;
      cornerRadius = 12;
      break;
    }
    case 'bubble':
    default:
      cornerRadius = 16;
      break;
  }

  const svgPad = strokeWidth > 0 ? Math.ceil(strokeWidth) : 0;
  const svgW = size.w + TAIL_PROTRUSION + svgPad * 2;
  const svgH = size.h + svgPad * 2;
  const pathD =
    size.w > 0 && size.h > 0
      ? buildPointyBubblePath(size.w, size.h, cornerRadius, svgPad, TAIL_PROTRUSION)
      : '';

  const svgTransforms: Array<{ scaleX: number } | { scaleY: number }> = [];
  if (!mine) svgTransforms.push({ scaleX: -1 });
  if (topTail) svgTransforms.push({ scaleY: -1 });

  return (
    <View
      style={[
        {
          alignSelf: mine ? 'flex-end' : 'flex-start',
          paddingLeft: mine ? 0 : TAIL_PROTRUSION,
          paddingRight: mine ? TAIL_PROTRUSION : 0,
          maxWidth,
        },
        useShadow ? (bubbleStyle === 'neo' ? styles.neoShadow : styles.softShadow) : undefined,
      ]}
    >
      <View onLayout={handleLayout} style={styles.bubbleContentWrap}>
        {Boolean(pathD) ? (
          <View
            pointerEvents="none"
            style={[
              styles.svgBackdrop,
              {
                top: -svgPad,
                left: mine ? -svgPad : -(TAIL_PROTRUSION + svgPad),
                width: svgW,
                height: svgH,
                ...(svgTransforms.length > 0 ? { transform: svgTransforms } : {}),
              },
            ]}
          >
            <Svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`}>
              {useGradient && (
                <Defs>
                  <SvgLinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
                    <Stop offset="0%" stopColor={shiftHexColor(accentColor, 18)} />
                    <Stop offset="55%" stopColor={accentColor} />
                    <Stop offset="100%" stopColor={shiftHexColor(accentColor, -26)} />
                  </SvgLinearGradient>
                </Defs>
              )}
              <Path
                d={pathD}
                fill={useGradient ? `url(#${gradId})` : fill}
                stroke={strokeWidth > 0 ? strokeColor : undefined}
                strokeWidth={strokeWidth > 0 ? strokeWidth : undefined}
                strokeLinejoin="round"
              />
            </Svg>
          </View>
        ) : (
          <InstantBubbleBackdrop
            mine={mine}
            topTail={topTail}
            fill={useGradient ? accentColor : fill}
            strokeWidth={strokeWidth}
            strokeColor={strokeColor}
            cornerRadius={cornerRadius}
          />
        )}

        <View style={sideStripeColor ? styles.elevatedInner : undefined}>
          {sideStripeColor && !mine && (
            <View style={[styles.sideStripe, { backgroundColor: sideStripeColor }]} />
          )}
          <View style={sideStripeColor ? { flexShrink: 1 } : undefined}>
            {headerSlot}
            {(() => {
              const isShortSingleLine =
                !customContent &&
                !headerSlot &&
                !footerSlot &&
                text.length <= 24 &&
                !text.includes('\n');
              const metaNode = Boolean(time) ? (
                <View style={[styles.inlineMeta, !isShortSingleLine && styles.stackedMeta]}>
                  <Text style={[styles.timeText, { color: timeColor }]}>{time}</Text>
                  {mine && (
                    <MessageTick
                      status={status}
                      tickStyle={tickStyle}
                      accentColor={tickColor}
                      mutedColor={timeColor}
                      size={12}
                    />
                  )}
                </View>
              ) : null;

              const resolvedLinkColor =
                textColor === '#FFFFFF' ? '#FFFFFF' : accentColor;

              if (customContent) {
                return (
                  <View style={styles.stackedCol}>
                    {customContent}
                    {metaNode}
                  </View>
                );
              }

              if (isShortSingleLine) {
                return (
                  <View style={styles.singleLineRow}>
                    <LinkifiedMessageText
                      text={text}
                      isDeleted={isDeleted}
                      linkColor={resolvedLinkColor}
                      style={[
                        styles.msgText,
                        {
                          color: textColor,
                          fontFamily,
                          fontSize,
                          lineHeight,
                          fontStyle: isDeleted ? 'italic' : 'normal',
                          opacity: isDeleted ? 0.65 : 1,
                        },
                      ]}
                    />
                    {metaNode}
                  </View>
                );
              }

              return (
                <View style={styles.stackedCol}>
                  <LinkifiedMessageText
                    text={text}
                    isDeleted={isDeleted}
                    linkColor={resolvedLinkColor}
                    style={[
                      styles.msgText,
                      {
                        color: textColor,
                        fontFamily,
                        fontSize,
                        lineHeight,
                        textAlign: 'left',
                        fontStyle: isDeleted ? 'italic' : 'normal',
                        opacity: isDeleted ? 0.65 : 1,
                      },
                    ]}
                  />
                  {metaNode}
                </View>
              );
            })()}
            {footerSlot}
          </View>
          {sideStripeColor && mine && (
            <View style={[styles.sideStripe, { backgroundColor: sideStripeColor }]} />
          )}
        </View>
      </View>
    </View>
  );
}

function MiniPointySvg({
  mine,
  topTail = false,
  fill,
  stroke,
  strokeWidth = 0,
  radius = 6,
  gradientColors,
}: {
  mine: boolean;
  topTail?: boolean;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
  radius?: number;
  gradientColors?: [string, string];
}) {
  const gradId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const w = 44;
  const h = 14;
  const tail = 4;
  const pad = strokeWidth > 0 ? 1 : 0;
  const d = buildPointyBubblePath(w, h, radius, pad, tail);
  const svgW = w + tail + pad * 2;
  const svgH = h + pad * 2;
  const transforms: Array<{ scaleX: number } | { scaleY: number }> = [];
  if (!mine) transforms.push({ scaleX: -1 });
  if (topTail) transforms.push({ scaleY: -1 });

  return (
    <View
      style={{
        alignSelf: mine ? 'flex-end' : 'flex-start',
        ...(transforms.length > 0 ? { transform: transforms } : {}),
      }}
    >
      <Svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`}>
        {gradientColors && (
          <Defs>
            <SvgLinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor={gradientColors[0]} />
              <Stop offset="100%" stopColor={gradientColors[1]} />
            </SvgLinearGradient>
          </Defs>
        )}
        <Path
          d={d}
          fill={gradientColors ? `url(#${gradId})` : fill}
          stroke={strokeWidth > 0 ? stroke : undefined}
          strokeWidth={strokeWidth > 0 ? strokeWidth : undefined}
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

/**
 * Miniature visual preview used in the 3x3 Style selector grid.
 */
export function BubbleStyleMiniPreview({
  styleId,
  accentColor,
}: {
  styleId: ChatBubbleStyle;
  accentColor: string;
}) {
  const colors = useColors();
  const isDark = colors.scheme === 'dark';
  const recvBg = isDark ? '#2B3442' : '#E7E3DC';

  if (styleId === 'line') {
    return (
      <View style={styles.miniStage}>
        <View style={styles.miniEditorialLeft}>
          <View style={[styles.miniBar, { backgroundColor: colors.foreground }]} />
          <View style={[styles.miniLine, { width: '64%', backgroundColor: colors.border }]} />
        </View>
        <View style={styles.miniEditorialRight}>
          <View style={[styles.miniLine, { width: '54%', backgroundColor: colors.border }]} />
          <View style={[styles.miniBar, { backgroundColor: accentColor }]} />
        </View>
      </View>
    );
  }

  if (styleId === 'gradient') {
    return (
      <View style={styles.miniStage}>
        <MiniPointySvg mine={false} fill={recvBg} />
        <MiniPointySvg
          mine
          fill={accentColor}
          gradientColors={[shiftHexColor(accentColor, 22), shiftHexColor(accentColor, -28)]}
        />
      </View>
    );
  }

  if (styleId === 'outlined') {
    return (
      <View style={styles.miniStage}>
        <MiniPointySvg mine={false} fill="transparent" stroke={colors.border} strokeWidth={1.2} />
        <MiniPointySvg mine fill={`${accentColor}16`} stroke={accentColor} strokeWidth={1.2} />
      </View>
    );
  }

  if (styleId === 'glass') {
    return (
      <View style={styles.miniStage}>
        <MiniPointySvg
          mine={false}
          fill={isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.07)'}
          stroke={colors.border}
          strokeWidth={1}
        />
        <MiniPointySvg mine fill={`${accentColor}2E`} stroke={`${accentColor}66`} strokeWidth={1} />
      </View>
    );
  }

  if (styleId === 'minimal') {
    return (
      <View style={styles.miniStage}>
        <MiniPointySvg mine={false} fill={recvBg} radius={7} />
        <MiniPointySvg mine fill={`${accentColor}26`} radius={7} />
      </View>
    );
  }

  if (styleId === 'leaf') {
    return (
      <View style={styles.miniStage}>
        <MiniPointySvg mine={false} topTail fill={recvBg} />
        <MiniPointySvg mine topTail fill={accentColor} />
      </View>
    );
  }

  if (styleId === 'neo') {
    return (
      <View style={styles.miniStage}>
        <MiniPointySvg mine={false} fill={recvBg} radius={4} />
        <MiniPointySvg mine fill={accentColor} radius={4} />
      </View>
    );
  }

  if (styleId === 'elevated') {
    return (
      <View style={styles.miniStage}>
        <MiniPointySvg mine={false} fill={colors.card} stroke={colors.border} strokeWidth={1} radius={4} />
        <MiniPointySvg mine fill={colors.card} stroke={accentColor} strokeWidth={1.1} radius={4} />
      </View>
    );
  }

  // Classic ('bubble')
  return (
    <View style={styles.miniStage}>
      <MiniPointySvg mine={false} fill={recvBg} />
      <MiniPointySvg mine fill={accentColor} />
    </View>
  );
}

const styles = StyleSheet.create({
  editorialRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  editorialBar: {
    width: 3,
    borderRadius: 2,
    alignSelf: 'stretch',
    minHeight: 30,
  },
  editorialBody: {
    flexShrink: 1,
  },
  bubbleContentWrap: {
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    position: 'relative',
  },
  svgBackdrop: {
    position: 'absolute',
  },
  softShadow: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  neoShadow: {
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 3,
    elevation: 3,
  },
  elevatedInner: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  sideStripe: {
    width: 3,
    borderRadius: 2,
  },
  singleLineRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  stackedCol: {
    alignItems: 'flex-start',
  },
  stackedMeta: {
    alignSelf: 'flex-end',
    marginTop: 2,
  },
  msgText: {
    fontSize: 15,
  },
  inlineMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginBottom: 0.5,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timeText: {
    fontSize: 10.5,
  },
  // Mini preview styles
  miniStage: {
    width: '100%',
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 2,
  },
  miniEditorialLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  miniEditorialRight: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  miniBar: {
    width: 2.5,
    height: 12,
    borderRadius: 2,
  },
  miniLine: {
    height: 6,
    borderRadius: 3,
  },
});
