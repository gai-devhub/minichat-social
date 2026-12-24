import React, { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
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
const previewCache = new Map<string, LinkPreviewData>();

export function extractFirstUrl(text?: string | null): string | null {
  if (!text) return null;
  const match = text.match(URL_REGEX);
  if (!match) return null;
  return match[0].replace(/[.,!?;:)\]]+$/, '');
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
      description: url,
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
}: {
  url: string;
  mine?: boolean;
}) {
  const colors = useColors();
  const [data, setData] = useState<LinkPreviewData | null>(() => previewCache.get(url) ?? null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    let mounted = true;
    setImgFailed(false);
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

  return (
    <Pressable
      onPress={() => {
        void Linking.openURL(data.url).catch(() => {});
      }}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: mine ? 'rgba(0,0,0,0.16)' : colors.muted,
          borderLeftColor: mine ? '#FFFFFF' : colors.primary,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      {Boolean(data.image) && !imgFailed && (
        <Image
          source={{ uri: data.image! }}
          style={styles.thumb}
          contentFit="cover"
          onError={() => setImgFailed(true)}
        />
      )}
      <View style={styles.body}>
        <View style={styles.siteRow}>
          <Ionicons
            name="globe-outline"
            size={12}
            color={mine ? 'rgba(255,255,255,0.8)' : colors.primary}
          />
          <Text
            style={[
              styles.siteName,
              { color: mine ? 'rgba(255,255,255,0.85)' : colors.primary },
            ]}
            numberOfLines={1}
          >
            {data.site_name || data.domain}
          </Text>
          <Ionicons
            name="open-outline"
            size={11}
            color={mine ? 'rgba(255,255,255,0.65)' : colors.mutedForeground}
          />
        </View>
        <Text
          style={[styles.title, { color: mine ? '#FFFFFF' : colors.foreground }]}
          numberOfLines={2}
        >
          {data.title}
        </Text>
        {Boolean(data.description) && (
          <Text
            style={[
              styles.desc,
              { color: mine ? 'rgba(255,255,255,0.78)' : colors.mutedForeground },
            ]}
            numberOfLines={2}
          >
            {data.description}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 6,
    borderRadius: 10,
    borderLeftWidth: 3,
    overflow: 'hidden',
  },
  thumb: {
    width: '100%',
    height: 120,
    backgroundColor: 'rgba(128,128,128,0.15)',
  },
  body: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 3,
  },
  siteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  siteName: {
    fontSize: 11,
    fontWeight: '600',
    flex: 1,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 17,
  },
  desc: {
    fontSize: 12,
    lineHeight: 16,
  },
});
