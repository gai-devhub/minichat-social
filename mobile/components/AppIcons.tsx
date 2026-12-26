import React from 'react';
import { Image, type ImageSourcePropType } from 'react-native';
import { detectOccasionForDate, type OccasionId } from '@/utils/occasions';

export type AppIconId =
  | 'auto'
  | 'classic'
  | 'christmas'
  | 'new_year'
  | 'valentine'
  | 'easter'
  | 'eid_al_fitr'
  | 'eid_al_adha'
  | 'halloween'
  | 'diwali'
  | 'sunset'
  | 'ocean'
  | 'emerald'
  | 'aurora'
  | 'gold_noir'
  | 'minimal_light'
  | 'cyber_neon'
  | 'sakura'
  | 'midnight_violet'
  | 'crimson_carbon'
  | 'frosted_glass'
  | 'amber_bronze'
  | 'mint_matcha'
  | 'daylight_white'
  | 'cloud_sky'
  | 'cobalt_sapphire'
  | 'rose_gold'
  | 'obsidian_chrome';

export type ConcreteAppIconId = Exclude<AppIconId, 'auto'>;

export interface AppIconOption {
  id: ConcreteAppIconId;
  name: string;
  category: 'classic' | 'occasion' | 'style';
  source: ImageSourcePropType;
}

export const APP_ICON_CATALOG: AppIconOption[] = [
  { id: 'classic', name: 'Classic', category: 'classic', source: require('@/assets/images/icons/classic.png') },
  // 8 Occasion Icons
  { id: 'christmas', name: 'Christmas', category: 'occasion', source: require('@/assets/images/icons/christmas.png') },
  { id: 'new_year', name: 'New Year', category: 'occasion', source: require('@/assets/images/icons/new_year.png') },
  { id: 'valentine', name: "Valentine's", category: 'occasion', source: require('@/assets/images/icons/valentine.png') },
  { id: 'easter', name: 'Easter', category: 'occasion', source: require('@/assets/images/icons/easter.png') },
  { id: 'eid_al_fitr', name: 'Eid al-Fitr', category: 'occasion', source: require('@/assets/images/icons/eid_al_fitr.png') },
  { id: 'eid_al_adha', name: 'Eid al-Adha', category: 'occasion', source: require('@/assets/images/icons/eid_al_adha.png') },
  { id: 'halloween', name: 'Halloween', category: 'occasion', source: require('@/assets/images/icons/halloween.png') },
  { id: 'diwali', name: 'Diwali', category: 'occasion', source: require('@/assets/images/icons/diwali.png') },
  // 7 Custom User-Selectable Style Icons
  { id: 'sunset', name: 'Sunset', category: 'style', source: require('@/assets/images/icons/sunset.png') },
  { id: 'ocean', name: 'Ocean', category: 'style', source: require('@/assets/images/icons/ocean.png') },
  { id: 'emerald', name: 'Emerald', category: 'style', source: require('@/assets/images/icons/emerald.png') },
  { id: 'aurora', name: 'Aurora', category: 'style', source: require('@/assets/images/icons/aurora.png') },
  { id: 'gold_noir', name: 'Gold Noir', category: 'style', source: require('@/assets/images/icons/gold_noir.png') },
  { id: 'minimal_light', name: 'Pearl Light', category: 'style', source: require('@/assets/images/icons/minimal_light.png') },
  { id: 'cyber_neon', name: 'Cyber Neon', category: 'style', source: require('@/assets/images/icons/cyber_neon.png') },
  { id: 'sakura', name: 'Sakura', category: 'style', source: require('@/assets/images/icons/sakura.png') },
  { id: 'midnight_violet', name: 'Royal Violet', category: 'style', source: require('@/assets/images/icons/midnight_violet.png') },
  { id: 'crimson_carbon', name: 'Crimson Carbon', category: 'style', source: require('@/assets/images/icons/crimson_carbon.png') },
  { id: 'frosted_glass', name: 'Frosted Ice', category: 'style', source: require('@/assets/images/icons/frosted_glass.png') },
  { id: 'amber_bronze', name: 'Amber Honey', category: 'style', source: require('@/assets/images/icons/amber_bronze.png') },
  { id: 'mint_matcha', name: 'Matcha', category: 'style', source: require('@/assets/images/icons/mint_matcha.png') },
  { id: 'daylight_white', name: 'Daylight', category: 'style', source: require('@/assets/images/icons/daylight_white.png') },
  { id: 'cloud_sky', name: 'Cloud Sky', category: 'style', source: require('@/assets/images/icons/cloud_sky.png') },
  { id: 'cobalt_sapphire', name: 'Cobalt Sapphire', category: 'style', source: require('@/assets/images/icons/cobalt_sapphire.png') },
  { id: 'rose_gold', name: 'Rose Gold', category: 'style', source: require('@/assets/images/icons/rose_gold.png') },
  { id: 'obsidian_chrome', name: 'Obsidian Chrome', category: 'style', source: require('@/assets/images/icons/obsidian_chrome.png') },
];

export function resolveAppIconId(
  selected: AppIconId,
  activeOccasion?: OccasionId | null,
): ConcreteAppIconId {
  if (selected === 'auto') {
    const occ = activeOccasion !== undefined ? activeOccasion : detectOccasionForDate();
    return occ ?? 'classic';
  }
  return selected;
}

export function getAppIconOption(id: ConcreteAppIconId): AppIconOption {
  return APP_ICON_CATALOG.find((item) => item.id === id) ?? APP_ICON_CATALOG[0];
}

export function MiniChatAppIcon({
  iconId,
  size = 44,
}: {
  iconId: ConcreteAppIconId;
  size?: number;
}) {
  const spec = getAppIconOption(iconId);
  const radius = Math.round(size * 0.24);

  return (
    <Image
      source={spec.source}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
      }}
      resizeMode="cover"
    />
  );
}
