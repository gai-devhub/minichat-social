import React, { useEffect, useState } from 'react';
import { Linking, Pressable, StyleProp, StyleSheet, TextStyle, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Text } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import { getApiBaseUrl } from '@/services/apiBaseUrl';

export interface LinkPreviewData {
  url: string;
  domain: string;
  site_name: string;
  title: string;
  description: string;
  image?: string | null;
  favicon?: string | null;
}

const URL_REGEX = /https?:\/\/[^\s<>()]+/i;
const URL_SPLIT_REGEX = /(https?:\/\/[^\s<>()]+)/gi;
const previewCache = new Map<string, LinkPreviewData>();

export function extractFirstUrl(text?: string | null): string | null {
  if (!text) return null;
  const match = text.match(URL_REGEX);
  if (!match) return null;
  return match[0].replace(/[.,!?;:)\]]+$/, '');
}

function cleanUrlToken(raw: string): { url: string; trailing: string } {
  const cleaned = raw.replace(/[.,!?;:)\]]+$/, '');
  const trailing = raw.slice(cleaned.length);
  return { url: cleaned, trailing };
}

function shortenInlineUrl(url: string, maxChars = 66): string {
  if (url.length <= maxChars) return url;
  return `${url.slice(0, maxChars - 1)}…`;
}

/**
 * Renders message text with URLs highlighted in the accent color, tappable,
 * and neatly truncated with `...` if a link spans more than two lines.
 */
export function LinkifiedMessageText({
  text,
  style,
  linkColor,
  isDeleted = false,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  linkColor: string;
  isDeleted?: boolean;
}) {
  if (isDeleted || !URL_REGEX.test(text)) {
    return (
      <Text {...({ preserveFont: true } as any)} style={style}>
        {text}
      </Text>
    );
  }

  const trimmed = text.trim();
  const singleMatch = trimmed.match(URL_REGEX);
  const isPureLink = Boolean(singleMatch && singleMatch[0] === trimmed);

  if (isPureLink) {
    const { url } = cleanUrlToken(trimmed);
    return (
      <Text
        {...({ preserveFont: true } as any)}
        numberOfLines={2}
        ellipsizeMode="tail"
        onPress={() => {
          void Linking.openURL(url).catch(() => {});
        }}
        style={[
          style,
          {
            color: linkColor,
          },
        ]}
      >
        {url}
      </Text>
    );
  }

  const parts = text.split(URL_SPLIT_REGEX);
  return (
    <Text {...({ preserveFont: true } as any)} style={style}>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (/^https?:\/\//i.test(part)) {
          const { url, trailing } = cleanUrlToken(part);
          return (
            <React.Fragment key={`url-${idx}`}>
              <Text
                {...({ preserveFont: true } as any)}
                onPress={() => {
                  void Linking.openURL(url).catch(() => {});
                }}
                style={{
                  color: linkColor,
                }}
              >
                {shortenInlineUrl(url)}
              </Text>
              {trailing ? trailing : null}
            </React.Fragment>
          );
        }
        return <React.Fragment key={`txt-${idx}`}>{part}</React.Fragment>;
      })}
    </Text>
  );
}

function buildFallbackPreview(url: string): LinkPreviewData {
  try {
    const parsed = new URL(url);
    const domain = parsed.hostname.replace(/^www\./, '');
    return {
      url,
      domain,
      site_name: domain,
      title: parsed.pathname && parsed.pathname !== '/' ? `${domain}${parsed.pathname}` : domain,
      description: '',
      image: null,
      favicon: `${parsed.origin}/favicon.ico`,
    };
  } catch {
    return {
      url,
      domain: url,
      site_name: 'Link',
      title: url,
      description: '',
      image: null,
      favicon: null,
    };
  }
}

export function LinkPreviewCard({
  url,
  mine = false,
  onColoredBubble = false,
}: {
  url: string;
  mine?: boolean;
  onColoredBubble?: boolean;
}) {
  const colors = useColors();
  const isDark = colors.scheme === 'dark';
  const [data, setData] = useState<LinkPreviewData | null>(() => previewCache.get(url) ?? null);
  const [imgFailed, setImgFailed] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);
  const [siteIconStage, setSiteIconStage] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    let mounted = true;
    setImgFailed(false);
    setIconFailed(false);
    setSiteIconStage(0);
    if (previewCache.has(url)) {
      setData(previewCache.get(url) ?? null);
      return;
    }

    (async () => {
      try {
        const res = await fetch(`${getApiBaseUrl()}/link-preview?url=${encodeURIComponent(url)}`);
        if (!res.ok) throw new Error('link preview unavailable');
        const json = (await res.json()) as LinkPreviewData;
        previewCache.set(url, json);
        if (mounted) setData(json);
      } catch {
        const fallback = buildFallbackPreview(url);
        previewCache.set(url, fallback);
        if (mounted) setData(fallback);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [url]);

  if (!data) return null;

  const cardBg = onColoredBubble
    ? 'rgba(0,0,0,0.2)'
    : isDark
      ? 'rgba(255,255,255,0.08)'
      : 'rgba(0,0,0,0.05)';
  const siteColor = onColoredBubble ? 'rgba(255,255,255,0.78)' : colors.mutedForeground;
  const titleColor = onColoredBubble ? '#FFFFFF' : colors.foreground;
  const descColor = onColoredBubble ? 'rgba(255,255,255,0.76)' : colors.mutedForeground;
  const iconColor = onColoredBubble ? 'rgba(255,255,255,0.72)' : colors.mutedForeground;

  const hasBannerImage = Boolean(data.image) && !imgFailed;
  const googleFaviconUrl = data.domain
    ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(data.domain)}&sz=128`
    : null;
  const fallbackIconUrl = data.favicon || googleFaviconUrl;
  const siteIconUrl =
    siteIconStage === 0
      ? (data.favicon || googleFaviconUrl)
      : siteIconStage === 1 && data.favicon && googleFaviconUrl && data.favicon !== googleFaviconUrl
        ? googleFaviconUrl
        : null;
  const hasSmallThumb = !hasBannerImage && Boolean(fallbackIconUrl) && !iconFailed;

  return (
    <Pressable
      onPress={() => {
        void Linking.openURL(data.url).catch(() => {});
      }}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: cardBg,
          opacity: pressed ? 0.86 : 1,
        },
      ]}
    >
      <View style={hasSmallThumb ? styles.compactRow : styles.body}>
        <View style={hasSmallThumb ? styles.compactTextCol : styles.fullTextCol}>
          <View style={styles.siteRow}>
            {siteIconUrl ? (
              <Image
                source={{ uri: siteIconUrl }}
                style={{ width: 14, height: 14, borderRadius: 3 }}
                contentFit="contain"
                cachePolicy="memory-disk"
                onError={() => setSiteIconStage((prev) => (prev === 0 ? 1 : 2))}
              />
            ) : (
              <Ionicons name="globe-outline" size={12} color={iconColor} />
            )}
            <Text style={[styles.siteName, { color: siteColor }]} numberOfLines={1}>
              {data.site_name || data.domain}
            </Text>
          </View>
          <Text style={[styles.title, { color: titleColor }]} numberOfLines={2}>
            {data.title}
          </Text>
          {Boolean(data.description) && (
            <Text style={[styles.desc, { color: descColor }]} numberOfLines={2}>
              {data.description}
            </Text>
          )}
        </View>

        {hasSmallThumb && (
          <View style={styles.smallThumbWrap}>
            <Image
              source={{ uri: fallbackIconUrl! }}
              style={styles.smallThumb}
              contentFit="contain"
              cachePolicy="memory-disk"
              onError={() => setIconFailed(true)}
            />
          </View>
        )}
      </View>

      {hasBannerImage && (
        <View style={styles.thumbWrap}>
          <Image
            source={{ uri: data.image! }}
            style={styles.thumb}
            contentFit="cover"
            cachePolicy="memory-disk"
            onError={() => setImgFailed(true)}
          />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 7,
    borderRadius: 10,
    overflow: 'hidden',
  },
  body: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  fullTextCol: {
    gap: 3,
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 10,
  },
  compactTextCol: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  smallThumbWrap: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 6,
    flexShrink: 0,
  },
  smallThumb: {
    width: '100%',
    height: '100%',
  },
  siteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  siteName: {
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 17.5,
  },
  desc: {
    fontSize: 12,
    lineHeight: 16,
  },
  thumbWrap: {
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  thumb: {
    width: '100%',
    height: 126,
    borderRadius: 8,
    backgroundColor: 'rgba(128,128,128,0.14)',
  },
});
