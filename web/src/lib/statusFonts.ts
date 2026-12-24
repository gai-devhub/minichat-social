export interface StatusFontOption {
  id: string;
  label: string;
  family: string;
  mobileId: string;
  googleSpec?: string;
}

export const STATUS_FONTS: StatusFontOption[] = [
  // Classic & System
  { id: 'system', label: 'System Default', family: 'system-ui, -apple-system, sans-serif', mobileId: 'System' },
  { id: 'arial', label: 'Arial', family: 'Arial, Helvetica, sans-serif', mobileId: 'Arial' },
  { id: 'helvetica', label: 'Helvetica', family: '"Helvetica Neue", Helvetica, Arial, sans-serif', mobileId: 'Helvetica Neue' },
  { id: 'tahoma', label: 'Tahoma', family: 'Tahoma, Verdana, sans-serif', mobileId: 'Tahoma' },
  { id: 'verdana', label: 'Verdana', family: 'Verdana, Geneva, sans-serif', mobileId: 'Verdana' },
  { id: 'trebuchet-ms', label: 'Trebuchet MS', family: '"Trebuchet MS", "Lucida Grande", sans-serif', mobileId: 'Trebuchet MS' },
  { id: 'georgia', label: 'Georgia', family: 'Georgia, serif', mobileId: 'Georgia' },
  { id: 'times-new-roman', label: 'Times New Roman', family: '"Times New Roman", Times, serif', mobileId: 'Times New Roman' },
  { id: 'courier-new', label: 'Courier New', family: '"Courier New", Courier, monospace', mobileId: 'Courier New' },
  { id: 'impact', label: 'Impact', family: 'Impact, Haettenschweiler, sans-serif', mobileId: 'Impact' },
  { id: 'palatino', label: 'Palatino', family: 'Palatino, "Palatino Linotype", "Book Antiqua", serif', mobileId: 'Palatino' },
  { id: 'comic-sans', label: 'Comic Sans MS', family: '"Comic Sans MS", "Comic Sans", cursive', mobileId: 'Comic Sans MS' },

  // Sans-Serif
  { id: 'inter', label: 'Inter', family: '"Inter", system-ui, sans-serif', mobileId: 'Inter_600SemiBold', googleSpec: 'Inter:wght@400;600;700' },
  { id: 'roboto', label: 'Roboto', family: '"Roboto", sans-serif', mobileId: 'Roboto_700Bold', googleSpec: 'Roboto:wght@400;700' },
  { id: 'open-sans', label: 'Open Sans', family: '"Open Sans", sans-serif', mobileId: 'OpenSans_700Bold', googleSpec: 'Open+Sans:wght@400;700' },
  { id: 'poppins', label: 'Poppins', family: '"Poppins", sans-serif', mobileId: 'Poppins_700Bold', googleSpec: 'Poppins:wght@400;600;700' },
  { id: 'lato', label: 'Lato', family: '"Lato", sans-serif', mobileId: 'Lato_700Bold', googleSpec: 'Lato:wght@400;700' },
  { id: 'montserrat', label: 'Montserrat', family: '"Montserrat", sans-serif', mobileId: 'Montserrat_700Bold', googleSpec: 'Montserrat:wght@400;700' },
  { id: 'nunito', label: 'Nunito', family: '"Nunito", sans-serif', mobileId: 'Nunito_700Bold', googleSpec: 'Nunito:wght@400;700' },
  { id: 'plus-jakarta', label: 'Plus Jakarta Sans', family: '"Plus Jakarta Sans", sans-serif', mobileId: 'PlusJakartaSans_700Bold', googleSpec: 'Plus+Jakarta+Sans:wght@400;700' },
  { id: 'dm-sans', label: 'DM Sans', family: '"DM Sans", sans-serif', mobileId: 'DMSans_700Bold', googleSpec: 'DM+Sans:wght@400;700' },
  { id: 'outfit', label: 'Outfit', family: '"Outfit", sans-serif', mobileId: 'Outfit_700Bold', googleSpec: 'Outfit:wght@400;700' },
  { id: 'raleway', label: 'Raleway', family: '"Raleway", sans-serif', mobileId: 'Raleway_700Bold', googleSpec: 'Raleway:wght@400;700' },
  { id: 'quicksand', label: 'Quicksand', family: '"Quicksand", sans-serif', mobileId: 'Quicksand_700Bold', googleSpec: 'Quicksand:wght@400;700' },
  { id: 'ubuntu', label: 'Ubuntu', family: '"Ubuntu", sans-serif', mobileId: 'Ubuntu_700Bold', googleSpec: 'Ubuntu:wght@400;700' },
  { id: 'oswald', label: 'Oswald', family: '"Oswald", sans-serif', mobileId: 'Oswald_700Bold', googleSpec: 'Oswald:wght@400;700' },

  // Serif
  { id: 'playfair', label: 'Playfair Display', family: '"Playfair Display", serif', mobileId: 'PlayfairDisplay_700Bold', googleSpec: 'Playfair+Display:wght@400;700' },
  { id: 'merriweather', label: 'Merriweather', family: '"Merriweather", serif', mobileId: 'Merriweather_700Bold', googleSpec: 'Merriweather:wght@400;700' },
  { id: 'lora', label: 'Lora', family: '"Lora", serif', mobileId: 'Lora_700Bold', googleSpec: 'Lora:wght@400;700' },
  { id: 'cinzel', label: 'Cinzel', family: '"Cinzel", serif', mobileId: 'Cinzel_700Bold', googleSpec: 'Cinzel:wght@400;700' },
  { id: 'cormorant', label: 'Cormorant Garamond', family: '"Cormorant Garamond", serif', mobileId: 'CormorantGaramond_700Bold', googleSpec: 'Cormorant+Garamond:wght@400;700' },
  { id: 'bree-serif', label: 'Bree Serif', family: '"Bree Serif", serif', mobileId: 'BreeSerif_400Regular', googleSpec: 'Bree+Serif' },

  // Monospace
  { id: 'fira-code', label: 'Fira Code', family: '"Fira Code", monospace', mobileId: 'FiraCode_600SemiBold', googleSpec: 'Fira+Code:wght@400;600' },
  { id: 'roboto-mono', label: 'Roboto Mono', family: '"Roboto Mono", monospace', mobileId: 'RobotoMono_600SemiBold', googleSpec: 'Roboto+Mono:wght@400;600' },
  { id: 'space-mono', label: 'Space Mono', family: '"Space Mono", monospace', mobileId: 'SpaceMono_700Bold', googleSpec: 'Space+Mono:wght@400;700' },
  { id: 'source-code', label: 'Source Code Pro', family: '"Source Code Pro", monospace', mobileId: 'SourceCodePro_600SemiBold', googleSpec: 'Source+Code+Pro:wght@400;600' },

  // Handwriting & Script
  { id: 'caveat', label: 'Caveat', family: '"Caveat", cursive', mobileId: 'Caveat_700Bold', googleSpec: 'Caveat:wght@400;700' },
  { id: 'dancing', label: 'Dancing Script', family: '"Dancing Script", cursive', mobileId: 'DancingScript_700Bold', googleSpec: 'Dancing+Script:wght@400;700' },
  { id: 'kalam', label: 'Kalam', family: '"Kalam", cursive', mobileId: 'Kalam_700Bold', googleSpec: 'Kalam:wght@400;700' },
  { id: 'shadows', label: 'Shadows Into Light', family: '"Shadows Into Light", cursive', mobileId: 'ShadowsIntoLight_400Regular', googleSpec: 'Shadows+Into+Light' },
  { id: 'satisfy', label: 'Satisfy', family: '"Satisfy", cursive', mobileId: 'Satisfy_400Regular', googleSpec: 'Satisfy' },
  { id: 'pacifico', label: 'Pacifico', family: '"Pacifico", cursive', mobileId: 'Pacifico_400Regular', googleSpec: 'Pacifico' },

  // Display & Creative
  { id: 'syne', label: 'Syne', family: '"Syne", sans-serif', mobileId: 'Syne_700Bold', googleSpec: 'Syne:wght@400;700' },
  { id: 'comfortaa', label: 'Comfortaa', family: '"Comfortaa", sans-serif', mobileId: 'Comfortaa_700Bold', googleSpec: 'Comfortaa:wght@400;700' },
  { id: 'fredoka', label: 'Fredoka', family: '"Fredoka", sans-serif', mobileId: 'Fredoka_700Bold', googleSpec: 'Fredoka:wght@400;700' },
  { id: 'bebas', label: 'Bebas Neue', family: '"Bebas Neue", sans-serif', mobileId: 'BebasNeue_400Regular', googleSpec: 'Bebas+Neue' },
  { id: 'righteous', label: 'Righteous', family: '"Righteous", sans-serif', mobileId: 'Righteous_400Regular', googleSpec: 'Righteous' },
  { id: 'orbitron', label: 'Orbitron', family: '"Orbitron", sans-serif', mobileId: 'Orbitron_700Bold', googleSpec: 'Orbitron:wght@400;700' },
  { id: 'exo-2', label: 'Exo 2', family: '"Exo 2", sans-serif', mobileId: 'Exo2_700Bold', googleSpec: 'Exo+2:wght@400;700' },
  { id: 'lobster', label: 'Lobster', family: '"Lobster", cursive', mobileId: 'Lobster_400Regular', googleSpec: 'Lobster' },
  { id: 'amatic', label: 'Amatic SC', family: '"Amatic SC", cursive', mobileId: 'AmaticSC_700Bold', googleSpec: 'Amatic+SC:wght@400;700' },
  { id: 'anton', label: 'Anton', family: '"Anton", sans-serif', mobileId: 'Anton_400Regular', googleSpec: 'Anton' },
  { id: 'abril', label: 'Abril Fatface', family: '"Abril Fatface", serif', mobileId: 'AbrilFatface_400Regular', googleSpec: 'Abril+Fatface' },
  { id: 'marker', label: 'Permanent Marker', family: '"Permanent Marker", cursive', mobileId: 'PermanentMarker_400Regular', googleSpec: 'Permanent+Marker' },
];

export const PRIMARY_STATUS_COLORS = ['#0E7490', '#38BDF8', '#4B5563', '#111827', '#22C55E'];

export function resolveStatusFontCss(fontValue?: string | null): string {
  if (!fontValue) return STATUS_FONTS[0].family;
  const match = STATUS_FONTS.find(
    (f) => f.family === fontValue || f.mobileId === fontValue || f.id === fontValue || f.label.toLowerCase() === fontValue.toLowerCase(),
  );
  if (match) return match.family;
  const clean = fontValue.split('_')[0];
  return `"${clean}", sans-serif`;
}

let fontsInjected = false;
export function ensureStatusFontsLoaded(): void {
  if (fontsInjected || typeof document === 'undefined') return;
  fontsInjected = true;
  const specs = STATUS_FONTS.map((f) => f.googleSpec).filter((s): s is string => Boolean(s));
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?${specs.map((f) => `family=${f}`).join('&')}&display=swap`;
  document.head.appendChild(link);
}
