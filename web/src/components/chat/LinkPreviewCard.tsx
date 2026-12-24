import { useEffect, useState } from 'react';
import { ExternalLink, Globe } from 'lucide-react';
import { getApiBaseUrl } from '../../lib/api';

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
const inflightMap = new Map<string, Promise<LinkPreviewData | null>>();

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

async function fetchLinkPreview(url: string): Promise<LinkPreviewData | null> {
  const cached = previewCache.get(url);
  if (cached) return cached;

  const existing = inflightMap.get(url);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/link-preview?url=${encodeURIComponent(url)}`);
      if (!res.ok) throw new Error('preview failed');
      const data = (await res.json()) as LinkPreviewData;
      previewCache.set(url, data);
      return data;
    } catch {
      const fallback = buildFallbackPreview(url);
      previewCache.set(url, fallback);
      return fallback;
    } finally {
      inflightMap.delete(url);
    }
  })();

  inflightMap.set(url, promise);
  return promise;
}

export function LinkPreviewCard({
  url,
  mine = false,
}: {
  url: string;
  mine?: boolean;
}) {
  const [data, setData] = useState<LinkPreviewData | null>(() => previewCache.get(url) ?? null);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    let active = true;
    setImgError(false);
    void fetchLinkPreview(url).then((result) => {
      if (active && result) setData(result);
    });
    return () => {
      active = false;
    };
  }, [url]);

  if (!data) return null;

  return (
    <a
      href={data.url}
      target="_blank"
      rel="noopener noreferrer"
      className={`link-preview-card${mine ? ' is-mine' : ''}`}
      onClick={(e) => e.stopPropagation()}
    >
      {data.image && !imgError && (
        <div className="link-preview-card__thumb">
          <img
            src={data.image}
            alt={data.title}
            loading="lazy"
            onError={() => setImgError(true)}
          />
        </div>
      )}
      <div className="link-preview-card__body">
        <div className="link-preview-card__site">
          {data.favicon ? (
            <img
              src={data.favicon}
              alt=""
              className="link-preview-card__favicon"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            <Globe size={12} />
          )}
          <span>{data.site_name || data.domain}</span>
          <ExternalLink size={11} className="link-preview-card__ext" />
        </div>
        <div className="link-preview-card__title">{data.title}</div>
        {data.description && (
          <div className="link-preview-card__desc">{data.description}</div>
        )}
      </div>
    </a>
  );
}
