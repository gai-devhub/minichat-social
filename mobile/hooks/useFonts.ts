import { useMemo, useState } from 'react';
import { useThemePreference } from '@/context/theme-context';

// Google Fonts imports
import { AbrilFatface_400Regular } from '@expo-google-fonts/abril-fatface';
import { AmaticSC_400Regular, AmaticSC_700Bold } from '@expo-google-fonts/amatic-sc';
import { Anton_400Regular } from '@expo-google-fonts/anton';
import { BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue';
import { BreeSerif_400Regular } from '@expo-google-fonts/bree-serif';
import { Caveat_400Regular, Caveat_700Bold } from '@expo-google-fonts/caveat';
import { Cinzel_400Regular, Cinzel_700Bold } from '@expo-google-fonts/cinzel';
import { Comfortaa_400Regular, Comfortaa_700Bold } from '@expo-google-fonts/comfortaa';
import { CormorantGaramond_400Regular, CormorantGaramond_700Bold } from '@expo-google-fonts/cormorant-garamond';
import { DancingScript_400Regular, DancingScript_700Bold } from '@expo-google-fonts/dancing-script';
import { DMSans_400Regular, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import { Exo2_400Regular, Exo2_700Bold } from '@expo-google-fonts/exo-2';
import { FiraCode_400Regular, FiraCode_600SemiBold } from '@expo-google-fonts/fira-code';
import { Fredoka_400Regular, Fredoka_600SemiBold, Fredoka_700Bold } from '@expo-google-fonts/fredoka';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { Kalam_400Regular, Kalam_700Bold } from '@expo-google-fonts/kalam';
import { Lato_400Regular, Lato_700Bold } from '@expo-google-fonts/lato';
import { Lobster_400Regular } from '@expo-google-fonts/lobster';
import { Lora_400Regular, Lora_700Bold } from '@expo-google-fonts/lora';
import { Merriweather_400Regular, Merriweather_700Bold } from '@expo-google-fonts/merriweather';
import { Montserrat_400Regular, Montserrat_700Bold } from '@expo-google-fonts/montserrat';
import { Nunito_400Regular, Nunito_700Bold } from '@expo-google-fonts/nunito';
import { OpenSans_400Regular, OpenSans_700Bold } from '@expo-google-fonts/open-sans';
import { Orbitron_400Regular, Orbitron_700Bold } from '@expo-google-fonts/orbitron';
import { Oswald_400Regular, Oswald_700Bold } from '@expo-google-fonts/oswald';
import { Outfit_400Regular, Outfit_700Bold } from '@expo-google-fonts/outfit';
import { Pacifico_400Regular } from '@expo-google-fonts/pacifico';
import { PermanentMarker_400Regular } from '@expo-google-fonts/permanent-marker';
import { PlayfairDisplay_400Regular, PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display';
import { PlusJakartaSans_400Regular, PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans';
import { Poppins_400Regular, Poppins_600SemiBold, Poppins_700Bold } from '@expo-google-fonts/poppins';
import { Quicksand_400Regular, Quicksand_700Bold } from '@expo-google-fonts/quicksand';
import { Raleway_400Regular, Raleway_700Bold } from '@expo-google-fonts/raleway';
import { Righteous_400Regular } from '@expo-google-fonts/righteous';
import { Roboto_400Regular, Roboto_700Bold } from '@expo-google-fonts/roboto';
import { RobotoMono_400Regular, RobotoMono_600SemiBold } from '@expo-google-fonts/roboto-mono';
import { Satisfy_400Regular } from '@expo-google-fonts/satisfy';
import { ShadowsIntoLight_400Regular } from '@expo-google-fonts/shadows-into-light';
import { SourceCodePro_400Regular, SourceCodePro_600SemiBold } from '@expo-google-fonts/source-code-pro';
import { SpaceMono_400Regular, SpaceMono_700Bold } from '@expo-google-fonts/space-mono';
import { Syne_400Regular, Syne_700Bold } from '@expo-google-fonts/syne';
import { Ubuntu_400Regular, Ubuntu_700Bold } from '@expo-google-fonts/ubuntu';

/**
 * Global Font Map for useFonts loader in root layout
 */
export const APP_FONTS_MAP = {
  AbrilFatface_400Regular,
  AmaticSC_400Regular,
  AmaticSC_700Bold,
  Anton_400Regular,
  BebasNeue_400Regular,
  BreeSerif_400Regular,
  Caveat_400Regular,
  Caveat_700Bold,
  Cinzel_400Regular,
  Cinzel_700Bold,
  Comfortaa_400Regular,
  Comfortaa_700Bold,
  CormorantGaramond_400Regular,
  CormorantGaramond_700Bold,
  DancingScript_400Regular,
  DancingScript_700Bold,
  DMSans_400Regular,
  DMSans_700Bold,
  Exo2_400Regular,
  Exo2_700Bold,
  FiraCode_400Regular,
  FiraCode_600SemiBold,
  Fredoka_400Regular,
  Fredoka_600SemiBold,
  Fredoka_700Bold,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Kalam_400Regular,
  Kalam_700Bold,
  Lato_400Regular,
  Lato_700Bold,
  Lobster_400Regular,
  Lora_400Regular,
  Lora_700Bold,
  Merriweather_400Regular,
  Merriweather_700Bold,
  Montserrat_400Regular,
  Montserrat_700Bold,
  Nunito_400Regular,
  Nunito_700Bold,
  OpenSans_400Regular,
  OpenSans_700Bold,
  Orbitron_400Regular,
  Orbitron_700Bold,
  Oswald_400Regular,
  Oswald_700Bold,
  Outfit_400Regular,
  Outfit_700Bold,
  Pacifico_400Regular,
  PermanentMarker_400Regular,
  PlayfairDisplay_400Regular,
  PlayfairDisplay_700Bold,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_700Bold,
  Poppins_400Regular,
  Poppins_600SemiBold,
  Poppins_700Bold,
  Quicksand_400Regular,
  Quicksand_700Bold,
  Raleway_400Regular,
  Raleway_700Bold,
  Righteous_400Regular,
  Roboto_400Regular,
  Roboto_700Bold,
  RobotoMono_400Regular,
  RobotoMono_600SemiBold,
  Satisfy_400Regular,
  ShadowsIntoLight_400Regular,
  SourceCodePro_400Regular,
  SourceCodePro_600SemiBold,
  SpaceMono_400Regular,
  SpaceMono_700Bold,
  Syne_400Regular,
  Syne_700Bold,
  Ubuntu_400Regular,
  Ubuntu_700Bold,
};

import { Platform } from 'react-native';

export type FontCategory = 'all' | 'classic' | 'sans-serif' | 'serif' | 'monospace' | 'handwriting' | 'display';

export interface FontItem {
  id: string;
  name: string;
  fontFamily: string;
  fontFamilyBold?: string;
  category: Exclude<FontCategory, 'all'>;
  tag: string;
  sampleText?: string;
  isClassic?: boolean;
}

export const FONT_CATEGORIES: { id: FontCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'classic', label: 'Classic' },
  { id: 'sans-serif', label: 'Sans-Serif' },
  { id: 'serif', label: 'Serif' },
  { id: 'monospace', label: 'Monospace' },
  { id: 'handwriting', label: 'Handwriting' },
  { id: 'display', label: 'Display' },
];

export const FONTS_LIST: FontItem[] = [
  // Classic & World Known Fonts
  {
    id: 'system',
    name: 'System Default',
    fontFamily: Platform.select({ ios: 'System', android: 'sans-serif', default: 'System' }) as string,
    category: 'classic',
    tag: 'Native · Default',
    sampleText: 'The standard device system typography',
    isClassic: true,
  },
  {
    id: 'arial',
    name: 'Arial',
    fontFamily: Platform.select({ ios: 'Arial', android: 'sans-serif', web: 'Arial, Helvetica, sans-serif', default: 'Arial' }) as string,
    fontFamilyBold: Platform.select({ ios: 'Arial-BoldMT', android: 'sans-serif-medium', web: 'Arial, sans-serif', default: 'Arial' }) as string,
    category: 'classic',
    tag: 'World Standard · Universal',
    sampleText: 'The world’s most recognized sans-serif font',
    isClassic: true,
  },
  {
    id: 'helvetica',
    name: 'Helvetica',
    fontFamily: Platform.select({ ios: 'Helvetica Neue', android: 'sans-serif', web: '"Helvetica Neue", Helvetica, Arial, sans-serif', default: 'Helvetica' }) as string,
    fontFamilyBold: Platform.select({ ios: 'HelveticaNeue-Bold', android: 'sans-serif-medium', web: '"Helvetica Neue", Helvetica, Arial, sans-serif', default: 'Helvetica' }) as string,
    category: 'classic',
    tag: 'Swiss Design · Iconic',
    sampleText: 'Clean modernist Swiss graphic design',
    isClassic: true,
  },
  {
    id: 'tahoma',
    name: 'Tahoma',
    fontFamily: Platform.select({ ios: 'Tahoma', android: 'sans-serif', web: 'Tahoma, Verdana, Segoe, sans-serif', default: 'Tahoma' }) as string,
    fontFamilyBold: Platform.select({ ios: 'Tahoma-Bold', android: 'sans-serif-medium', web: 'Tahoma, sans-serif', default: 'Tahoma' }) as string,
    category: 'classic',
    tag: 'Microsoft Classic · Crisp',
    sampleText: 'Tight letter spacing and clean screen clarity',
    isClassic: true,
  },
  {
    id: 'verdana',
    name: 'Verdana',
    fontFamily: Platform.select({ ios: 'Verdana', android: 'sans-serif', web: 'Verdana, Geneva, sans-serif', default: 'Verdana' }) as string,
    fontFamilyBold: Platform.select({ ios: 'Verdana-Bold', android: 'sans-serif-medium', web: 'Verdana, Geneva, sans-serif', default: 'Verdana' }) as string,
    category: 'classic',
    tag: 'Wide · Ultra Legible',
    sampleText: 'Wide proportions built for great screen reading',
    isClassic: true,
  },
  {
    id: 'trebuchet-ms',
    name: 'Trebuchet MS',
    fontFamily: Platform.select({ ios: 'Trebuchet MS', android: 'sans-serif', web: '"Trebuchet MS", "Lucida Grande", sans-serif', default: 'Trebuchet MS' }) as string,
    fontFamilyBold: Platform.select({ ios: 'TrebuchetMS-Bold', android: 'sans-serif-medium', web: '"Trebuchet MS", sans-serif', default: 'Trebuchet MS' }) as string,
    category: 'classic',
    tag: 'Humanist · Expressive',
    sampleText: 'Humanist sans-serif with vibrant personality',
    isClassic: true,
  },
  {
    id: 'georgia',
    name: 'Georgia',
    fontFamily: Platform.select({ ios: 'Georgia', android: 'serif', web: 'Georgia, serif', default: 'Georgia' }) as string,
    fontFamilyBold: Platform.select({ ios: 'Georgia-Bold', android: 'serif', web: 'Georgia, serif', default: 'Georgia' }) as string,
    category: 'classic',
    tag: 'Screen Serif · Elegant',
    sampleText: 'Elegant serif designed for comfortable reading',
    isClassic: true,
  },
  {
    id: 'times-new-roman',
    name: 'Times New Roman',
    fontFamily: Platform.select({ ios: 'Times New Roman', android: 'serif', web: '"Times New Roman", Times, serif', default: 'Times New Roman' }) as string,
    fontFamilyBold: Platform.select({ ios: 'TimesNewRomanPS-BoldMT', android: 'serif', web: '"Times New Roman", Times, serif', default: 'Times New Roman' }) as string,
    category: 'classic',
    tag: 'Editorial · World Known',
    sampleText: 'The historic standard for published newspapers',
    isClassic: true,
  },
  {
    id: 'courier-new',
    name: 'Courier New',
    fontFamily: Platform.select({ ios: 'Courier New', android: 'monospace', web: '"Courier New", Courier, monospace', default: 'Courier New' }) as string,
    fontFamilyBold: Platform.select({ ios: 'CourierNewPS-BoldMT', android: 'monospace', web: '"Courier New", Courier, monospace', default: 'Courier New' }) as string,
    category: 'classic',
    tag: 'Typewriter · Monospace',
    sampleText: 'Classic monospaced typewriter character',
    isClassic: true,
  },
  {
    id: 'impact',
    name: 'Impact',
    fontFamily: Platform.select({ ios: 'Impact', android: 'sans-serif-condensed', web: 'Impact, Haettenschweiler, sans-serif', default: 'Impact' }) as string,
    category: 'classic',
    tag: 'Heavy · Poster Headline',
    sampleText: 'BOLD HEADLINES AND MAXIMUM IMPACT',
    isClassic: true,
  },
  {
    id: 'palatino',
    name: 'Palatino',
    fontFamily: Platform.select({ ios: 'Palatino', android: 'serif', web: 'Palatino, "Palatino Linotype", "Book Antiqua", serif', default: 'Palatino' }) as string,
    fontFamilyBold: Platform.select({ ios: 'Palatino-Bold', android: 'serif', web: 'Palatino, serif', default: 'Palatino' }) as string,
    category: 'classic',
    tag: 'Renaissance · Literary',
    sampleText: 'Renaissance proportions with graceful calligraphic touch',
    isClassic: true,
  },
  {
    id: 'comic-sans',
    name: 'Comic Sans MS',
    fontFamily: Platform.select({ ios: 'Comic Sans MS', android: 'casual', web: '"Comic Sans MS", "Comic Sans", cursive', default: 'Comic Sans MS' }) as string,
    fontFamilyBold: Platform.select({ ios: 'ComicSansMS-Bold', android: 'casual', web: '"Comic Sans MS", cursive', default: 'Comic Sans MS' }) as string,
    category: 'classic',
    tag: 'Famous · Casual Script',
    sampleText: 'Informal friendly comic book lettering',
    isClassic: true,
  },

  // Sans-Serif
  {
    id: 'inter',
    name: 'Inter',
    fontFamily: 'Inter_400Regular',
    fontFamilyBold: 'Inter_700Bold',
    category: 'sans-serif',
    tag: 'Default · Clean',
    sampleText: 'The quick brown fox jumps over the lazy dog',
  },
  {
    id: 'roboto',
    name: 'Roboto',
    fontFamily: 'Roboto_400Regular',
    fontFamilyBold: 'Roboto_700Bold',
    category: 'sans-serif',
    tag: 'Classic · Neutral',
    sampleText: 'Modern clarity and balanced typography',
  },
  {
    id: 'open-sans',
    name: 'Open Sans',
    fontFamily: 'OpenSans_400Regular',
    fontFamilyBold: 'OpenSans_700Bold',
    category: 'sans-serif',
    tag: 'Friendly · Legible',
    sampleText: 'Friendly open letterforms for chats',
  },
  {
    id: 'poppins',
    name: 'Poppins',
    fontFamily: 'Poppins_400Regular',
    fontFamilyBold: 'Poppins_700Bold',
    category: 'sans-serif',
    tag: 'Geometric · Modern',
    sampleText: 'Smooth geometric aesthetic for messages',
  },
  {
    id: 'lato',
    name: 'Lato',
    fontFamily: 'Lato_400Regular',
    fontFamilyBold: 'Lato_700Bold',
    category: 'sans-serif',
    tag: 'Warm · Professional',
    sampleText: 'Warm curves with a stable backbone',
  },
  {
    id: 'montserrat',
    name: 'Montserrat',
    fontFamily: 'Montserrat_400Regular',
    fontFamilyBold: 'Montserrat_700Bold',
    category: 'sans-serif',
    tag: 'Urban · Stylish',
    sampleText: 'Inspired by traditional Buenos Aires posters',
  },
  {
    id: 'nunito',
    name: 'Nunito',
    fontFamily: 'Nunito_400Regular',
    fontFamilyBold: 'Nunito_700Bold',
    category: 'sans-serif',
    tag: 'Soft · Rounded',
    sampleText: 'Soft rounded terminals and cozy feel',
  },
  {
    id: 'plus-jakarta-sans',
    name: 'Plus Jakarta Sans',
    fontFamily: 'PlusJakartaSans_400Regular',
    fontFamilyBold: 'PlusJakartaSans_700Bold',
    category: 'sans-serif',
    tag: 'Contemporary · Tech',
    sampleText: 'Next-generation clean interface typeface',
  },
  {
    id: 'dm-sans',
    name: 'DM Sans',
    fontFamily: 'DMSans_400Regular',
    fontFamilyBold: 'DMSans_700Bold',
    category: 'sans-serif',
    tag: 'Minimal · Geometric',
    sampleText: 'Low contrast design made for readability',
  },
  {
    id: 'outfit',
    name: 'Outfit',
    fontFamily: 'Outfit_400Regular',
    fontFamilyBold: 'Outfit_700Bold',
    category: 'sans-serif',
    tag: 'Modern · Bold',
    sampleText: 'Sharp and energetic screen presence',
  },
  {
    id: 'raleway',
    name: 'Raleway',
    fontFamily: 'Raleway_400Regular',
    fontFamilyBold: 'Raleway_700Bold',
    category: 'sans-serif',
    tag: 'Elegant · Thin',
    sampleText: 'Sophisticated headings and fluid rhythm',
  },
  {
    id: 'quicksand',
    name: 'Quicksand',
    fontFamily: 'Quicksand_400Regular',
    fontFamilyBold: 'Quicksand_700Bold',
    category: 'sans-serif',
    tag: 'Playful · Rounded',
    sampleText: 'Clear rounded sans serif styling',
  },
  {
    id: 'ubuntu',
    name: 'Ubuntu',
    fontFamily: 'Ubuntu_400Regular',
    fontFamilyBold: 'Ubuntu_700Bold',
    category: 'sans-serif',
    tag: 'Humanist · Distinct',
    sampleText: 'Crisp personality on mobile screens',
  },
  {
    id: 'oswald',
    name: 'Oswald',
    fontFamily: 'Oswald_400Regular',
    fontFamilyBold: 'Oswald_700Bold',
    category: 'sans-serif',
    tag: 'Condensed · Strong',
    sampleText: 'Classic gothic condensed proportions',
  },

  // Serif
  {
    id: 'playfair-display',
    name: 'Playfair Display',
    fontFamily: 'PlayfairDisplay_400Regular',
    fontFamilyBold: 'PlayfairDisplay_700Bold',
    category: 'serif',
    tag: 'Editorial · High Contrast',
    sampleText: 'Refined editorial styling with grace',
  },
  {
    id: 'merriweather',
    name: 'Merriweather',
    fontFamily: 'Merriweather_400Regular',
    fontFamilyBold: 'Merriweather_700Bold',
    category: 'serif',
    tag: 'Readable · Classic',
    sampleText: 'Engineered specifically for screen reading',
  },
  {
    id: 'lora',
    name: 'Lora',
    fontFamily: 'Lora_400Regular',
    fontFamilyBold: 'Lora_700Bold',
    category: 'serif',
    tag: 'Literary · Balanced',
    sampleText: 'Contemporary serif with rooted calligraphy',
  },
  {
    id: 'cinzel',
    name: 'Cinzel',
    fontFamily: 'Cinzel_400Regular',
    fontFamilyBold: 'Cinzel_700Bold',
    category: 'serif',
    tag: 'Roman · Regal',
    sampleText: 'Classical Roman inscription proportions',
  },
  {
    id: 'cormorant-garamond',
    name: 'Cormorant Garamond',
    fontFamily: 'CormorantGaramond_400Regular',
    fontFamilyBold: 'CormorantGaramond_700Bold',
    category: 'serif',
    tag: 'Artisan · Delicate',
    sampleText: 'Traditional Garamond heritage aesthetic',
  },
  {
    id: 'bree-serif',
    name: 'Bree Serif',
    fontFamily: 'BreeSerif_400Regular',
    category: 'serif',
    tag: 'Friendly · Slab',
    sampleText: 'Charming slab serif with warm flair',
  },

  // Monospace
  {
    id: 'fira-code',
    name: 'Fira Code',
    fontFamily: 'FiraCode_400Regular',
    fontFamilyBold: 'FiraCode_600SemiBold',
    category: 'monospace',
    tag: 'Developer · Clean',
    sampleText: 'const message = "Hello, Developer!";',
  },
  {
    id: 'roboto-mono',
    name: 'Roboto Mono',
    fontFamily: 'RobotoMono_400Regular',
    fontFamilyBold: 'RobotoMono_600SemiBold',
    category: 'monospace',
    tag: 'Engineered · Crisp',
    sampleText: 'echo "Precision terminal typography"',
  },
  {
    id: 'space-mono',
    name: 'Space Mono',
    fontFamily: 'SpaceMono_400Regular',
    fontFamilyBold: 'SpaceMono_700Bold',
    category: 'monospace',
    tag: 'Retro · Sci-Fi',
    sampleText: '1960s headline monospace character',
  },
  {
    id: 'source-code-pro',
    name: 'Source Code Pro',
    fontFamily: 'SourceCodePro_400Regular',
    fontFamilyBold: 'SourceCodePro_600SemiBold',
    category: 'monospace',
    tag: 'Coding · Legible',
    sampleText: 'Optimized monospaced character forms',
  },

  // Handwriting
  {
    id: 'caveat',
    name: 'Caveat',
    fontFamily: 'Caveat_400Regular',
    fontFamilyBold: 'Caveat_700Bold',
    category: 'handwriting',
    tag: 'Casual · Notes',
    sampleText: 'Hey there! How is your day going?',
  },
  {
    id: 'dancing-script',
    name: 'Dancing Script',
    fontFamily: 'DancingScript_400Regular',
    fontFamilyBold: 'DancingScript_700Bold',
    category: 'handwriting',
    tag: 'Lively · Cursive',
    sampleText: 'Spontaneous bouncy handwritten script',
  },
  {
    id: 'kalam',
    name: 'Kalam',
    fontFamily: 'Kalam_400Regular',
    fontFamilyBold: 'Kalam_700Bold',
    category: 'handwriting',
    tag: 'Ballpoint · Natural',
    sampleText: 'Natural handwritten ballpoint pen notes',
  },
  {
    id: 'shadows-into-light',
    name: 'Shadows Into Light',
    fontFamily: 'ShadowsIntoLight_400Regular',
    category: 'handwriting',
    tag: 'Neat · Personal',
    sampleText: 'Neat and personal handwritten touch',
  },
  {
    id: 'satisfy',
    name: 'Satisfy',
    fontFamily: 'Satisfy_400Regular',
    category: 'handwriting',
    tag: 'Flowing · Brush',
    sampleText: 'Timeless brush script with charm',
  },
  {
    id: 'pacifico',
    name: 'Pacifico',
    fontFamily: 'Pacifico_400Regular',
    category: 'handwriting',
    tag: 'Surf · Retro Script',
    sampleText: 'Delicious 1950s American surf script',
  },

  // Display
  {
    id: 'syne',
    name: 'Syne',
    fontFamily: 'Syne_400Regular',
    fontFamilyBold: 'Syne_700Bold',
    category: 'display',
    tag: 'Avant-Garde · Art',
    sampleText: 'Bold artistic design with flair',
  },
  {
    id: 'comfortaa',
    name: 'Comfortaa',
    fontFamily: 'Comfortaa_400Regular',
    fontFamilyBold: 'Comfortaa_700Bold',
    category: 'display',
    tag: 'Smooth · Ultra Rounded',
    sampleText: 'Delightfully soft rounded typography',
  },
  {
    id: 'fredoka',
    name: 'Fredoka',
    fontFamily: 'Fredoka_400Regular',
    fontFamilyBold: 'Fredoka_700Bold',
    category: 'display',
    tag: 'Cute · Modern',
    sampleText: 'Friendly chunky font for playful chats',
  },
  {
    id: 'bebas-neue',
    name: 'Bebas Neue',
    fontFamily: 'BebasNeue_400Regular',
    category: 'display',
    tag: 'Poster · Impact',
    sampleText: 'ALL CAPS STRONG DISPLAY POWER',
  },
  {
    id: 'righteous',
    name: 'Righteous',
    fontFamily: 'Righteous_400Regular',
    category: 'display',
    tag: 'Deco · Futuristic',
    sampleText: 'Retro 80s arcade and poster vibe',
  },
  {
    id: 'orbitron',
    name: 'Orbitron',
    fontFamily: 'Orbitron_400Regular',
    fontFamilyBold: 'Orbitron_700Bold',
    category: 'display',
    tag: 'Cyberpunk · Sci-Fi',
    sampleText: 'Futuristic geometric terminal font',
  },
  {
    id: 'exo-2',
    name: 'Exo 2',
    fontFamily: 'Exo2_400Regular',
    fontFamilyBold: 'Exo2_700Bold',
    category: 'display',
    tag: 'Techno · Dynamic',
    sampleText: 'Technological feel with organic curves',
  },
  {
    id: 'lobster',
    name: 'Lobster',
    fontFamily: 'Lobster_400Regular',
    category: 'display',
    tag: 'Vintage · Banner',
    sampleText: 'Hearty bold vintage script style',
  },
  {
    id: 'amatic-sc',
    name: 'Amatic SC',
    fontFamily: 'AmaticSC_400Regular',
    fontFamilyBold: 'AmaticSC_700Bold',
    category: 'display',
    tag: 'Indie · Condensed',
    sampleText: 'Hand drawn condensed capitals aesthetic',
  },
  {
    id: 'anton',
    name: 'Anton',
    fontFamily: 'Anton_400Regular',
    category: 'display',
    tag: 'Heavy · Headline',
    sampleText: 'Bold traditional advertising display',
  },
  {
    id: 'abril-fatface',
    name: 'Abril Fatface',
    fontFamily: 'AbrilFatface_400Regular',
    category: 'display',
    tag: 'Dramatic · Titling',
    sampleText: 'Classic 19th-century heavy titling',
  },
  {
    id: 'permanent-marker',
    name: 'Permanent Marker',
    fontFamily: 'PermanentMarker_400Regular',
    category: 'display',
    tag: 'Marker · Street',
    sampleText: 'Bold felt-tip marker handwriting',
  },
];

export function getFontFamilyById(fontId: string): string {
  const found = FONTS_LIST.find((f) => f.id === fontId);
  return found?.fontFamily || 'Inter_400Regular';
}

export function getFontBoldFamilyById(fontId: string): string {
  const found = FONTS_LIST.find((f) => f.id === fontId);
  return found?.fontFamilyBold || found?.fontFamily || 'Inter_700Bold';
}

export function getFontItemById(fontId: string): FontItem {
  return FONTS_LIST.find((f) => f.id === fontId) || FONTS_LIST[0];
}

/**
 * useFonts hook to filter, search, and manage chat fonts.
 */
export function useFonts(initialCategory: FontCategory = 'all') {
  const { chatFont = 'inter', setChatFont, systemFont = 'inter', setSystemFont } = useThemePreference();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<FontCategory>(initialCategory);

  const filteredFonts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return FONTS_LIST.filter((item) => {
      const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
      if (!matchesCategory) return false;

      if (!query) return true;
      return (
        item.name.toLowerCase().includes(query) ||
        item.tag.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        (item.sampleText && item.sampleText.toLowerCase().includes(query))
      );
    });
  }, [searchQuery, selectedCategory]);

  const activeFontItem = useMemo(() => {
    return getFontItemById(chatFont);
  }, [chatFont]);

  const activeSystemFontItem = useMemo(() => {
    return getFontItemById(systemFont);
  }, [systemFont]);

  const activeChatFontFamily = activeFontItem.fontFamily;
  const activeChatFontBold = activeFontItem.fontFamilyBold || activeFontItem.fontFamily;
  const activeSystemFontFamily = activeSystemFontItem.fontFamily;
  const activeSystemFontBold = activeSystemFontItem.fontFamilyBold || activeSystemFontItem.fontFamily;

  return {
    fonts: filteredFonts,
    allFonts: FONTS_LIST,
    totalCount: FONTS_LIST.length,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    categories: FONT_CATEGORIES,
    activeChatFont: chatFont,
    activeFontItem,
    activeChatFontFamily,
    activeChatFontBold,
    setChatFont,
    activeSystemFont: systemFont,
    activeSystemFontItem,
    activeSystemFontFamily,
    activeSystemFontBold,
    setSystemFont,
    getFontById: getFontItemById,
    getFontFamily: getFontFamilyById,
  };
}
