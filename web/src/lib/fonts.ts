export type FontCategory =
  | 'Classic'
  | 'Sans-Serif'
  | 'Serif'
  | 'Monospace'
  | 'Handwriting'
  | 'Display';

export interface FontOption {
  id: string;
  name: string;
  category: FontCategory;
  cssFamily: string;
  googleFont?: string;
}

export const FONT_CATEGORIES: FontCategory[] = [
  'Classic',
  'Sans-Serif',
  'Serif',
  'Monospace',
  'Handwriting',
  'Display',
];

export const FONTS_LIST: FontOption[] = [
  // Classic (12)
  { id: 'system', name: 'System Default', category: 'Classic', cssFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' },
  { id: 'arial', name: 'Arial', category: 'Classic', cssFamily: 'Arial, Helvetica, sans-serif' },
  { id: 'helvetica', name: 'Helvetica', category: 'Classic', cssFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif' },
  { id: 'tahoma', name: 'Tahoma', category: 'Classic', cssFamily: 'Tahoma, Geneva, sans-serif' },
  { id: 'verdana', name: 'Verdana', category: 'Classic', cssFamily: 'Verdana, Geneva, sans-serif' },
  { id: 'trebuchet-ms', name: 'Trebuchet MS', category: 'Classic', cssFamily: '"Trebuchet MS", Helvetica, sans-serif' },
  { id: 'georgia', name: 'Georgia', category: 'Classic', cssFamily: 'Georgia, serif' },
  { id: 'times-new-roman', name: 'Times New Roman', category: 'Classic', cssFamily: '"Times New Roman", Times, serif' },
  { id: 'courier-new', name: 'Courier New', category: 'Classic', cssFamily: '"Courier New", Courier, monospace' },
  { id: 'impact', name: 'Impact', category: 'Classic', cssFamily: 'Impact, Charcoal, sans-serif' },
  { id: 'palatino', name: 'Palatino', category: 'Classic', cssFamily: '"Palatino Linotype", "Book Antiqua", Palatino, serif' },
  { id: 'comic-sans', name: 'Comic Sans MS', category: 'Classic', cssFamily: '"Comic Sans MS", cursive, sans-serif' },

  // Sans-Serif (14)
  { id: 'inter', name: 'Inter', category: 'Sans-Serif', cssFamily: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif', googleFont: 'Inter:wght@400;500;600;700' },
  { id: 'roboto', name: 'Roboto', category: 'Sans-Serif', cssFamily: '"Roboto", sans-serif', googleFont: 'Roboto:wght@400;500;700' },
  { id: 'open-sans', name: 'Open Sans', category: 'Sans-Serif', cssFamily: '"Open Sans", sans-serif', googleFont: 'Open+Sans:wght@400;600;700' },
  { id: 'poppins', name: 'Poppins', category: 'Sans-Serif', cssFamily: '"Poppins", sans-serif', googleFont: 'Poppins:wght@400;500;600;700' },
  { id: 'lato', name: 'Lato', category: 'Sans-Serif', cssFamily: '"Lato", sans-serif', googleFont: 'Lato:wght@400;700' },
  { id: 'montserrat', name: 'Montserrat', category: 'Sans-Serif', cssFamily: '"Montserrat", sans-serif', googleFont: 'Montserrat:wght@400;600;700' },
  { id: 'nunito', name: 'Nunito', category: 'Sans-Serif', cssFamily: '"Nunito", sans-serif', googleFont: 'Nunito:wght@400;600;700' },
  { id: 'plus-jakarta-sans', name: 'Plus Jakarta Sans', category: 'Sans-Serif', cssFamily: '"Plus Jakarta Sans", sans-serif', googleFont: 'Plus+Jakarta+Sans:wght@400;600;700' },
  { id: 'dm-sans', name: 'DM Sans', category: 'Sans-Serif', cssFamily: '"DM Sans", sans-serif', googleFont: 'DM+Sans:wght@400;500;700' },
  { id: 'outfit', name: 'Outfit', category: 'Sans-Serif', cssFamily: '"Outfit", sans-serif', googleFont: 'Outfit:wght@400;600;700' },
  { id: 'raleway', name: 'Raleway', category: 'Sans-Serif', cssFamily: '"Raleway", sans-serif', googleFont: 'Raleway:wght@400;600;700' },
  { id: 'quicksand', name: 'Quicksand', category: 'Sans-Serif', cssFamily: '"Quicksand", sans-serif', googleFont: 'Quicksand:wght@400;600;700' },
  { id: 'ubuntu', name: 'Ubuntu', category: 'Sans-Serif', cssFamily: '"Ubuntu", sans-serif', googleFont: 'Ubuntu:wght@400;500;700' },
  { id: 'oswald', name: 'Oswald', category: 'Sans-Serif', cssFamily: '"Oswald", sans-serif', googleFont: 'Oswald:wght@400;600;700' },

  // Serif (6)
  { id: 'playfair-display', name: 'Playfair Display', category: 'Serif', cssFamily: '"Playfair Display", Georgia, serif', googleFont: 'Playfair+Display:wght@400;600;700' },
  { id: 'merriweather', name: 'Merriweather', category: 'Serif', cssFamily: '"Merriweather", Georgia, serif', googleFont: 'Merriweather:wght@400;700' },
  { id: 'lora', name: 'Lora', category: 'Serif', cssFamily: '"Lora", Georgia, serif', googleFont: 'Lora:wght@400;600;700' },
  { id: 'cinzel', name: 'Cinzel', category: 'Serif', cssFamily: '"Cinzel", Georgia, serif', googleFont: 'Cinzel:wght@400;600;700' },
  { id: 'cormorant-garamond', name: 'Cormorant Garamond', category: 'Serif', cssFamily: '"Cormorant Garamond", Georgia, serif', googleFont: 'Cormorant+Garamond:wght@400;600;700' },
  { id: 'bree-serif', name: 'Bree Serif', category: 'Serif', cssFamily: '"Bree Serif", Georgia, serif', googleFont: 'Bree+Serif:wght@400' },

  // Monospace (4)
  { id: 'fira-code', name: 'Fira Code', category: 'Monospace', cssFamily: '"Fira Code", monospace', googleFont: 'Fira+Code:wght@400;600;700' },
  { id: 'roboto-mono', name: 'Roboto Mono', category: 'Monospace', cssFamily: '"Roboto Mono", monospace', googleFont: 'Roboto+Mono:wght@400;600;700' },
  { id: 'space-mono', name: 'Space Mono', category: 'Monospace', cssFamily: '"Space Mono", monospace', googleFont: 'Space+Mono:wght@400;700' },
  { id: 'source-code-pro', name: 'Source Code Pro', category: 'Monospace', cssFamily: '"Source Code Pro", monospace', googleFont: 'Source+Code+Pro:wght@400;600;700' },

  // Handwriting (6)
  { id: 'caveat', name: 'Caveat', category: 'Handwriting', cssFamily: '"Caveat", cursive', googleFont: 'Caveat:wght@400;600;700' },
  { id: 'dancing-script', name: 'Dancing Script', category: 'Handwriting', cssFamily: '"Dancing Script", cursive', googleFont: 'Dancing+Script:wght@400;600;700' },
  { id: 'kalam', name: 'Kalam', category: 'Handwriting', cssFamily: '"Kalam", cursive', googleFont: 'Kalam:wght@400;700' },
  { id: 'shadows-into-light', name: 'Shadows Into Light', category: 'Handwriting', cssFamily: '"Shadows Into Light", cursive', googleFont: 'Shadows+Into+Light:wght@400' },
  { id: 'satisfy', name: 'Satisfy', category: 'Handwriting', cssFamily: '"Satisfy", cursive', googleFont: 'Satisfy:wght@400' },
  { id: 'pacifico', name: 'Pacifico', category: 'Handwriting', cssFamily: '"Pacifico", cursive', googleFont: 'Pacifico:wght@400' },

  // Display (12)
  { id: 'syne', name: 'Syne', category: 'Display', cssFamily: '"Syne", sans-serif', googleFont: 'Syne:wght@400;600;700' },
  { id: 'comfortaa', name: 'Comfortaa', category: 'Display', cssFamily: '"Comfortaa", sans-serif', googleFont: 'Comfortaa:wght@400;600;700' },
  { id: 'fredoka', name: 'Fredoka', category: 'Display', cssFamily: '"Fredoka", sans-serif', googleFont: 'Fredoka:wght@400;600;700' },
  { id: 'bebas-neue', name: 'Bebas Neue', category: 'Display', cssFamily: '"Bebas Neue", sans-serif', googleFont: 'Bebas+Neue:wght@400' },
  { id: 'righteous', name: 'Righteous', category: 'Display', cssFamily: '"Righteous", sans-serif', googleFont: 'Righteous:wght@400' },
  { id: 'orbitron', name: 'Orbitron', category: 'Display', cssFamily: '"Orbitron", sans-serif', googleFont: 'Orbitron:wght@400;600;700' },
  { id: 'exo-2', name: 'Exo 2', category: 'Display', cssFamily: '"Exo 2", sans-serif', googleFont: 'Exo+2:wght@400;600;700' },
  { id: 'lobster', name: 'Lobster', category: 'Display', cssFamily: '"Lobster", cursive', googleFont: 'Lobster:wght@400' },
  { id: 'amatic-sc', name: 'Amatic SC', category: 'Display', cssFamily: '"Amatic SC", cursive', googleFont: 'Amatic+SC:wght@400;700' },
  { id: 'anton', name: 'Anton', category: 'Display', cssFamily: '"Anton", sans-serif', googleFont: 'Anton:wght@400' },
  { id: 'abril-fatface', name: 'Abril Fatface', category: 'Display', cssFamily: '"Abril Fatface", serif', googleFont: 'Abril+Fatface:wght@400' },
  { id: 'permanent-marker', name: 'Permanent Marker', category: 'Display', cssFamily: '"Permanent Marker", cursive', googleFont: 'Permanent+Marker:wght@400' },
];

const loadedGoogleFonts = new Set<string>();

export function getFontById(id: string): FontOption {
  return FONTS_LIST.find((f) => f.id === id) ?? FONTS_LIST.find((f) => f.id === 'inter')!;
}

export function ensureFontLoaded(font: FontOption): void {
  if (typeof document === 'undefined' || !font.googleFont || loadedGoogleFonts.has(font.id)) {
    return;
  }
  loadedGoogleFonts.add(font.id);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${font.googleFont}&display=swap`;
  document.head.appendChild(link);
}
