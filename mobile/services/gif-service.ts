export interface MediaItem {
  id: string;
  url: string;
  previewUrl: string;
  title: string;
  width?: number;
  height?: number;
}

export interface StickerPack {
  id: string;
  title: string;
  icon: string;
  stickers: MediaItem[];
}

// Curated high-res stickers
export const STICKER_PACKS: StickerPack[] = [
  {
    id: 'cute_cats',
    title: 'Cute Cats',
    icon: '🐱',
    stickers: [
      { id: 'cat-1', url: 'https://images.unsplash.com/photo-1574158622682-e40e69881006?w=300&auto=format&fit=crop&q=80', previewUrl: 'https://images.unsplash.com/photo-1574158622682-e40e69881006?w=150&auto=format&fit=crop&q=80', title: 'Wink Cat' },
      { id: 'cat-2', url: 'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=300&auto=format&fit=crop&q=80', previewUrl: 'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=150&auto=format&fit=crop&q=80', title: 'Curious Cat' },
      { id: 'cat-3', url: 'https://images.unsplash.com/photo-1535268647677-300dbf3d78d1?w=300&auto=format&fit=crop&q=80', previewUrl: 'https://images.unsplash.com/photo-1535268647677-300dbf3d78d1?w=150&auto=format&fit=crop&q=80', title: 'Chill Cat' },
      { id: 'cat-4', url: 'https://images.unsplash.com/photo-1561948955-570b270e7c36?w=300&auto=format&fit=crop&q=80', previewUrl: 'https://images.unsplash.com/photo-1561948955-570b270e7c36?w=150&auto=format&fit=crop&q=80', title: 'Surprised Cat' },
      { id: 'cat-5', url: 'https://images.unsplash.com/photo-1518791841217-8f162f1e1131?w=300&auto=format&fit=crop&q=80', previewUrl: 'https://images.unsplash.com/photo-1518791841217-8f162f1e1131?w=150&auto=format&fit=crop&q=80', title: 'Playful Cat' },
      { id: 'cat-6', url: 'https://images.unsplash.com/photo-1495360010541-f48722b34f7d?w=300&auto=format&fit=crop&q=80', previewUrl: 'https://images.unsplash.com/photo-1495360010541-f48722b34f7d?w=150&auto=format&fit=crop&q=80', title: 'Sleepy Cat' },
    ],
  },
  {
    id: 'happy_dogs',
    title: 'Happy Dogs',
    icon: '🐶',
    stickers: [
      { id: 'dog-1', url: 'https://images.unsplash.com/photo-1543466835-00a7907e9de1?w=300&auto=format&fit=crop&q=80', previewUrl: 'https://images.unsplash.com/photo-1543466835-00a7907e9de1?w=150&auto=format&fit=crop&q=80', title: 'Happy Dog' },
      { id: 'dog-2', url: 'https://images.unsplash.com/photo-1537151608828-ea2b11777ee8?w=300&auto=format&fit=crop&q=80', previewUrl: 'https://images.unsplash.com/photo-1537151608828-ea2b11777ee8?w=150&auto=format&fit=crop&q=80', title: 'Puppy Love' },
      { id: 'dog-3', url: 'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=300&auto=format&fit=crop&q=80', previewUrl: 'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=150&auto=format&fit=crop&q=80', title: 'Cool Shades' },
      { id: 'dog-4', url: 'https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=300&auto=format&fit=crop&q=80', previewUrl: 'https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=150&auto=format&fit=crop&q=80', title: 'Sweet Pup' },
      { id: 'dog-5', url: 'https://images.unsplash.com/photo-1552053831-71594a27632d?w=300&auto=format&fit=crop&q=80', previewUrl: 'https://images.unsplash.com/photo-1552053831-71594a27632d?w=150&auto=format&fit=crop&q=80', title: 'Golden Smile' },
      { id: 'dog-6', url: 'https://images.unsplash.com/photo-1530281700549-e82e7bf110d6?w=300&auto=format&fit=crop&q=80', previewUrl: 'https://images.unsplash.com/photo-1530281700549-e82e7bf110d6?w=150&auto=format&fit=crop&q=80', title: 'Playful Dog' },
    ],
  },
  {
    id: 'reactions',
    title: 'Reactions',
    icon: '🔥',
    stickers: [
      { id: 'rx-1', url: 'https://images.unsplash.com/photo-1518020382113-a7e8fc38eac9?w=300&auto=format&fit=crop&q=80', previewUrl: 'https://images.unsplash.com/photo-1518020382113-a7e8fc38eac9?w=150&auto=format&fit=crop&q=80', title: 'Party Confetti' },
      { id: 'rx-2', url: 'https://images.unsplash.com/photo-1516280440614-37939bbacd81?w=300&auto=format&fit=crop&q=80', previewUrl: 'https://images.unsplash.com/photo-1516280440614-37939bbacd81?w=150&auto=format&fit=crop&q=80', title: 'Rock Concert' },
      { id: 'rx-3', url: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300&auto=format&fit=crop&q=80', previewUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=150&auto=format&fit=crop&q=80', title: 'Music Grooves' },
      { id: 'rx-4', url: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=300&auto=format&fit=crop&q=80', previewUrl: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=150&auto=format&fit=crop&q=80', title: 'Fireworks' },
    ],
  },
];

// Fallback high quality animated GIFs
export const FALLBACK_GIFS: MediaItem[] = [
  {
    id: 'g-1',
    title: 'Party Cat',
    url: 'https://media.giphy.com/media/JIX9t2j0ZTN9S/giphy.gif',
    previewUrl: 'https://media.giphy.com/media/JIX9t2j0ZTN9S/200w.gif',
  },
  {
    id: 'g-2',
    title: 'Happy Dance',
    url: 'https://media.giphy.com/media/blSTtZehjAZ8I/giphy.gif',
    previewUrl: 'https://media.giphy.com/media/blSTtZehjAZ8I/200w.gif',
  },
  {
    id: 'g-3',
    title: 'Mind Blown',
    url: 'https://media.giphy.com/media/26ufdipQqU2lhNA4g/giphy.gif',
    previewUrl: 'https://media.giphy.com/media/26ufdipQqU2lhNA4g/200w.gif',
  },
  {
    id: 'g-4',
    title: 'Applause',
    url: 'https://media.giphy.com/media/l3q2XhfQ8oCkm1GhO/giphy.gif',
    previewUrl: 'https://media.giphy.com/media/l3q2XhfQ8oCkm1GhO/200w.gif',
  },
  {
    id: 'g-5',
    title: 'Popcorn Eating',
    url: 'https://media.giphy.com/media/gl0mkIZOW6Nwc/giphy.gif',
    previewUrl: 'https://media.giphy.com/media/gl0mkIZOW6Nwc/200w.gif',
  },
  {
    id: 'g-6',
    title: 'Cat Vibes',
    url: 'https://media.giphy.com/media/jpbnoe3UIa8TU8LM13/giphy.gif',
    previewUrl: 'https://media.giphy.com/media/jpbnoe3UIa8TU8LM13/200w.gif',
  },
  {
    id: 'g-7',
    title: 'Heart Love',
    url: 'https://media.giphy.com/media/l4pTdcifPZLpDjL1e/giphy.gif',
    previewUrl: 'https://media.giphy.com/media/l4pTdcifPZLpDjL1e/200w.gif',
  },
  {
    id: 'g-8',
    title: 'Thumbs Up',
    url: 'https://media.giphy.com/media/111ebonMs90YLu/giphy.gif',
    previewUrl: 'https://media.giphy.com/media/111ebonMs90YLu/200w.gif',
  },
];

/**
 * Fetch live GIFs from GIPHY API or fallback
 */
export async function searchGiphy(query: string, limit = 24): Promise<MediaItem[]> {
  const clean = query.trim();
  const endpoint = clean
    ? `https://api.giphy.com/v1/gifs/search?api_key=dc6zaTOxFJmzC&q=${encodeURIComponent(clean)}&limit=${limit}&rating=g`
    : `https://api.giphy.com/v1/gifs/trending?api_key=dc6zaTOxFJmzC&limit=${limit}&rating=g`;

  const res = await fetch(endpoint);
  if (!res.ok) throw new Error(`GIPHY API returned ${res.status}`);
  const json = await res.json();

  if (Array.isArray(json.data) && json.data.length > 0) {
    return json.data.map((item: any) => ({
      id: `giphy-${item.id}`,
      title: item.title?.replace(/GIF.*$/i, '').trim() || 'GIF',
      url: item.images?.original?.url || item.images?.downsized?.url || item.url,
      previewUrl: item.images?.fixed_width?.url || item.images?.downsized_medium?.url || item.url,
      width: item.images?.fixed_width?.width ? parseInt(item.images.fixed_width.width, 10) : undefined,
      height: item.images?.fixed_width?.height ? parseInt(item.images.fixed_width.height, 10) : undefined,
    }));
  }
  return [];
}

/**
 * Fetch live GIFs from Tenor API
 */
export async function searchTenor(query: string, limit = 24): Promise<MediaItem[]> {
  const clean = query.trim();
  const endpoint = clean
    ? `https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(clean)}&key=LIVDSRZULELA&limit=${limit}&media_filter=gif,tinygif`
    : `https://tenor.googleapis.com/v2/featured?key=LIVDSRZULELA&limit=${limit}&media_filter=gif,tinygif`;

  const res = await fetch(endpoint);
  if (!res.ok) throw new Error(`Tenor API returned ${res.status}`);
  const json = await res.json();

  if (Array.isArray(json.results) && json.results.length > 0) {
    return json.results.map((item: any) => {
      const media = item.media_formats || {};
      const gifObj = media.gif || media.mediumgif || {};
      const tinyGif = media.tinygif || media.nanogif || gifObj;

      return {
        id: `tenor-${item.id}`,
        title: item.content_description || item.title || 'GIF',
        url: gifObj.url || item.url,
        previewUrl: tinyGif.url || gifObj.url || item.url,
        width: tinyGif.dims?.[0],
        height: tinyGif.dims?.[1],
      };
    });
  }
  return [];
}

/**
 * Main GIF search function with GIPHY -> Tenor -> Curated Fallbacks cascade
 */
export async function searchGifs(query: string, limit = 24): Promise<MediaItem[]> {
  // 1. Try GIPHY first
  try {
    const giphyResults = await searchGiphy(query, limit);
    if (giphyResults.length > 0) return giphyResults;
  } catch {
    // Continue to Tenor fallback
  }

  // 2. Try Tenor second
  try {
    const tenorResults = await searchTenor(query, limit);
    if (tenorResults.length > 0) return tenorResults;
  } catch {
    // Fall back to curated library
  }

  // 3. Filter curated fallback library
  if (query.trim()) {
    const q = query.toLowerCase();
    const filtered = FALLBACK_GIFS.filter((g) => g.title.toLowerCase().includes(q));
    return filtered.length > 0 ? filtered : FALLBACK_GIFS;
  }
  return FALLBACK_GIFS;
}
