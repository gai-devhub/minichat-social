import { detectOccasionForDate, type OccasionId } from '../../lib/occasions';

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
  src: string;
}

export const APP_ICON_CATALOG: AppIconOption[] = [
  { id: 'classic', name: 'Classic', category: 'classic', src: './images/icons/classic.png' },
  // 8 Occasion Icons
  { id: 'christmas', name: 'Christmas', category: 'occasion', src: './images/icons/christmas.png' },
  { id: 'new_year', name: 'New Year', category: 'occasion', src: './images/icons/new_year.png' },
  { id: 'valentine', name: "Valentine's", category: 'occasion', src: './images/icons/valentine.png' },
  { id: 'easter', name: 'Easter', category: 'occasion', src: './images/icons/easter.png' },
  { id: 'eid_al_fitr', name: 'Eid al-Fitr', category: 'occasion', src: './images/icons/eid_al_fitr.png' },
  { id: 'eid_al_adha', name: 'Eid al-Adha', category: 'occasion', src: './images/icons/eid_al_adha.png' },
  { id: 'halloween', name: 'Halloween', category: 'occasion', src: './images/icons/halloween.png' },
  { id: 'diwali', name: 'Diwali', category: 'occasion', src: './images/icons/diwali.png' },
  // 7 Custom User-Selectable Style Icons
  { id: 'sunset', name: 'Sunset', category: 'style', src: './images/icons/sunset.png' },
  { id: 'ocean', name: 'Ocean', category: 'style', src: './images/icons/ocean.png' },
  { id: 'emerald', name: 'Emerald', category: 'style', src: './images/icons/emerald.png' },
  { id: 'aurora', name: 'Aurora', category: 'style', src: './images/icons/aurora.png' },
  { id: 'gold_noir', name: 'Gold Noir', category: 'style', src: './images/icons/gold_noir.png' },
  { id: 'minimal_light', name: 'Pearl Light', category: 'style', src: './images/icons/minimal_light.png' },
  { id: 'cyber_neon', name: 'Cyber Neon', category: 'style', src: './images/icons/cyber_neon.png' },
  { id: 'sakura', name: 'Sakura', category: 'style', src: './images/icons/sakura.png' },
  { id: 'midnight_violet', name: 'Royal Violet', category: 'style', src: './images/icons/midnight_violet.png' },
  { id: 'crimson_carbon', name: 'Crimson Carbon', category: 'style', src: './images/icons/crimson_carbon.png' },
  { id: 'frosted_glass', name: 'Frosted Ice', category: 'style', src: './images/icons/frosted_glass.png' },
  { id: 'amber_bronze', name: 'Amber Honey', category: 'style', src: './images/icons/amber_bronze.png' },
  { id: 'mint_matcha', name: 'Matcha', category: 'style', src: './images/icons/mint_matcha.png' },
  { id: 'daylight_white', name: 'Daylight', category: 'style', src: './images/icons/daylight_white.png' },
  { id: 'cloud_sky', name: 'Cloud Sky', category: 'style', src: './images/icons/cloud_sky.png' },
  { id: 'cobalt_sapphire', name: 'Cobalt Sapphire', category: 'style', src: './images/icons/cobalt_sapphire.png' },
  { id: 'rose_gold', name: 'Rose Gold', category: 'style', src: './images/icons/rose_gold.png' },
  { id: 'obsidian_chrome', name: 'Obsidian Chrome', category: 'style', src: './images/icons/obsidian_chrome.png' },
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
  className = '',
}: {
  iconId: ConcreteAppIconId;
  size?: number;
  className?: string;
}) {
  const spec = getAppIconOption(iconId);
  const radius = Math.round(size * 0.24);

  return (
    <img
      src={spec.src}
      alt={`MiniChat ${spec.name} icon`}
      width={size}
      height={size}
      className={className}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        objectFit: 'cover',
        display: 'block',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.22)',
      }}
    />
  );
}
