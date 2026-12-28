import { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';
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

const URL_SPLIT_REGEX = /(https?:\/\/[^\s<>()]+)/gi;

export function LinkifiedMessageText({ text }: { text: string }) {
  const trimmed = text.trim();
  const singleMatch = trimmed.match(/https?:\/\/[^\s<>()]+/i);
  const isPureLink = Boolean(singleMatch && singleMatch[0] === trimmed);

  if (isPureLink) {
    const clean = trimmed.replace(/[.,!?;:)\]]+$/, '');
    return (
      <a
        href={clean}
        target="_blank"
        rel="noopener noreferrer"
        className="chat-link-anchor chat-link-anchor--clamp"
        onClick={(e) => e.stopPropagation()}
      >
        {clean}
      </a>
    );
  }

  const parts = text.split(URL_SPLIT_REGEX);
  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (/^https?:\/\//i.test(part)) {
          const clean = part.replace(/[.,!?;:)\]]+$/, '');
          const trailing = part.slice(clean.length);
          const display = clean.length > 66 ? `${clean.slice(0, 65)}…` : clean;
          return (
            <span key={`u-${idx}`}>
              <a
                href={clean}
                target="_blank"
                rel="noopener noreferrer"
                className="chat-link-anchor"
                onClick={(e) => e.stopPropagation()}
              >
                {display}
              </a>
              {trailing}
            </span>
          );
        }
        return <span key={`t-${idx}`}>{part}</span>;
      })}
    </>
  );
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
  const [siteIconStage, setSiteIconStage] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    let active = true;
    setImgError(false);
    setSiteIconStage(0);
    void fetchLinkPreview(url).then((result) => {
      if (active && result) setData(result);
    });
    return () => {
      active = false;
    };
  }, [url]);

  if (!data) return null;

  const hasBanner = Boolean(data.image) && !imgError;
  const googleFaviconUrl = data.domain
    ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(data.domain)}&sz=128`
    : null;
  const siteIconUrl =
    siteIconStage === 0
      ? (data.favicon || googleFaviconUrl)
      : siteIconStage === 1 && data.favicon && googleFaviconUrl && data.favicon !== googleFaviconUrl
        ? googleFaviconUrl
        : null;
  const smallThumbUrl =
    !hasBanner && data.favicon
      ? data.favicon
      : !hasBanner && googleFaviconUrl
        ? googleFaviconUrl
        : null;

  return (
    <a
      href={data.url}
      target="_blank"
      rel="noopener noreferrer"
      className={`link-preview-card${mine ? ' is-mine' : ''}`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className={smallThumbUrl ? 'link-preview-card__compact' : 'link-preview-card__body'}>
        <div className="link-preview-card__text">
          <div className="link-preview-card__site">
            {siteIconUrl ? (
              <img
                src={siteIconUrl}
                alt=""
                width={14}
                height={14}
                style={{ width: 14, height: 14, borderRadius: 3, objectFit: 'contain', flexShrink: 0 }}
                loading="lazy"
                onError={() => setSiteIconStage((prev) => (prev === 0 ? 1 : 2))}
              />
            ) : (
              <Globe size={12} />
            )}
            <span>{data.site_name || data.domain}</span>
          </div>
          <div className="link-preview-card__title">{data.title}</div>
          {data.description && (
            <div className="link-preview-card__desc">{data.description}</div>
          )}
        </div>
        {smallThumbUrl && (
          <div className="link-preview-card__small-thumb">
            <img
              src={smallThumbUrl}
              alt=""
              loading="lazy"
              onError={(e) => {
                (e.currentTarget.parentElement as HTMLElement | null)?.remove();
              }}
            />
          </div>
        )}
      </div>
      {hasBanner && (
        <div className="link-preview-card__thumb">
          <img
            src={data.image!}
            alt={data.title}
            loading="lazy"
            onError={() => setImgError(true)}
          />
        </div>
      )}
    </a>
  );
}
