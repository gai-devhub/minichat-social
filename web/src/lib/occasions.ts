export type OccasionId =
  | 'christmas'
  | 'new_year'
  | 'valentine'
  | 'easter'
  | 'eid_al_fitr'
  | 'eid_al_adha'
  | 'halloween'
  | 'diwali';

export type SeasonalOverride = 'auto' | 'none' | OccasionId;

export interface OccasionConfig {
  id: OccasionId;
  name: string;
  shortLabel: string;
  greeting: string;
  hatLabel: string;
  primaryColor: string;
  secondaryColor: string;
  particleColors: string[];
  lightParticleColors?: string[];
  particleMotion: 'fall' | 'rise' | 'twinkle';
}

export const OCCASIONS: Record<OccasionId, OccasionConfig> = {
  christmas: {
    id: 'christmas',
    name: 'Christmas',
    shortLabel: 'Christmas',
    greeting: 'Merry Christmas',
    hatLabel: 'Santa Hat',
    primaryColor: '#DC2626',
    secondaryColor: '#F8FAFC',
    particleColors: ['#FFFFFF', '#E0F2FE', '#BAE6FD', '#FDE68A'],
    lightParticleColors: ['#3B82F6', '#0284C7', '#DC2626', '#D97706'],
    particleMotion: 'fall',
  },
  new_year: {
    id: 'new_year',
    name: 'New Year',
    shortLabel: 'New Year',
    greeting: 'Happy New Year',
    hatLabel: 'Party Hat',
    primaryColor: '#F59E0B',
    secondaryColor: '#6366F1',
    particleColors: ['#FBBF24', '#F472B6', '#60A5FA', '#34D399', '#A78BFA'],
    particleMotion: 'fall',
  },
  valentine: {
    id: 'valentine',
    name: "Valentine's Day",
    shortLabel: "Valentine's",
    greeting: "Happy Valentine's",
    hatLabel: 'Heart Crown',
    primaryColor: '#EC4899',
    secondaryColor: '#FB7185',
    particleColors: ['#FB7185', '#F472B6', '#FDA4AF', '#E11D48'],
    particleMotion: 'rise',
  },
  easter: {
    id: 'easter',
    name: 'Easter',
    shortLabel: 'Easter',
    greeting: 'Happy Easter',
    hatLabel: 'Bunny Ears',
    primaryColor: '#F472B6',
    secondaryColor: '#A78BFA',
    particleColors: ['#F9A8D4', '#C4B5FD', '#FDE68A', '#86EFAC', '#93C5FD'],
    particleMotion: 'fall',
  },
  eid_al_fitr: {
    id: 'eid_al_fitr',
    name: 'Eid al-Fitr',
    shortLabel: 'Eid al-Fitr',
    greeting: 'Eid Mubarak',
    hatLabel: 'Crescent & Lantern',
    primaryColor: '#F59E0B',
    secondaryColor: '#10B981',
    particleColors: ['#FCD34D', '#F59E0B', '#34D399', '#FEF3C7'],
    particleMotion: 'twinkle',
  },
  eid_al_adha: {
    id: 'eid_al_adha',
    name: 'Eid al-Adha',
    shortLabel: 'Eid al-Adha',
    greeting: 'Eid Mubarak',
    hatLabel: 'Golden Crescent',
    primaryColor: '#059669',
    secondaryColor: '#FBBF24',
    particleColors: ['#FBBF24', '#34D399', '#FDE68A', '#A7F3D0'],
    particleMotion: 'twinkle',
  },
  halloween: {
    id: 'halloween',
    name: 'Halloween',
    shortLabel: 'Halloween',
    greeting: 'Happy Halloween',
    hatLabel: 'Witch Hat',
    primaryColor: '#7C3AED',
    secondaryColor: '#F97316',
    particleColors: ['#FB923C', '#A78BFA', '#FACC15', '#C084FC'],
    particleMotion: 'fall',
  },
  diwali: {
    id: 'diwali',
    name: 'Diwali',
    shortLabel: 'Diwali',
    greeting: 'Happy Diwali',
    hatLabel: 'Glowing Diya',
    primaryColor: '#EA580C',
    secondaryColor: '#FACC15',
    particleColors: ['#FBBF24', '#FB923C', '#FDE047', '#F472B6'],
    particleMotion: 'rise',
  },
};

export const OCCASION_LIST: OccasionConfig[] = Object.values(OCCASIONS);

/** Anonymous Gregorian algorithm (Computus) for Easter Sunday. */
function getEasterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3 = March, 4 = April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function dayDiff(a: Date, b: Date): number {
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcA - utcB) / 86_400_000);
}

/** Approximate Islamic (Hijri) month/day via Intl, with fallback table for Eid dates. */
function getHijriMonthDay(date: Date): { month: number; day: number } | null {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(date);
    const month = Number(parts.find((p) => p.type === 'month')?.value);
    const day = Number(parts.find((p) => p.type === 'day')?.value);
    if (Number.isFinite(month) && Number.isFinite(day) && month >= 1 && month <= 12) {
      return { month, day };
    }
  } catch {
    // Fallback below
  }
  return null;
}

// Fallback Gregorian start dates (month 1-indexed, day) for Eid al-Fitr, Eid al-Adha, and Diwali.
const EID_AL_FITR_FALLBACK: Record<number, [number, number]> = {
  2025: [3, 30],
  2026: [3, 20],
  2027: [3, 9],
  2028: [2, 26],
  2029: [2, 14],
  2030: [2, 4],
  2031: [1, 24],
  2032: [1, 14],
  2033: [1, 2],
  2034: [12, 12],
  2035: [12, 1],
};

const EID_AL_ADHA_FALLBACK: Record<number, [number, number]> = {
  2025: [6, 6],
  2026: [5, 27],
  2027: [5, 16],
  2028: [5, 5],
  2029: [4, 24],
  2030: [4, 13],
  2031: [4, 2],
  2032: [3, 22],
  2033: [3, 11],
  2034: [3, 1],
  2035: [2, 18],
};

const DIWALI_DATES: Record<number, [number, number]> = {
  2025: [10, 20],
  2026: [11, 8],
  2027: [10, 29],
  2028: [10, 17],
  2029: [11, 5],
  2030: [10, 26],
  2031: [11, 14],
  2032: [11, 2],
  2033: [10, 22],
  2034: [11, 10],
  2035: [10, 30],
};

function isNearTableDate(
  date: Date,
  table: Record<number, [number, number]>,
  daysBefore: number,
  daysAfter: number,
): boolean {
  const entry = table[date.getFullYear()];
  if (!entry) return false;
  const target = new Date(date.getFullYear(), entry[0] - 1, entry[1]);
  const diff = dayDiff(date, target);
  return diff >= -daysBefore && diff <= daysAfter;
}

/** Detect the active seasonal occasion for a given date, or null if none. */
export function detectOccasionForDate(now: Date = new Date()): OccasionId | null {
  const year = now.getFullYear();
  const month = now.getMonth() + 1; // 1–12
  const day = now.getDate();

  // Christmas season: Dec 15 – Dec 28
  if (month === 12 && day >= 15 && day <= 28) {
    return 'christmas';
  }

  // New Year: Dec 29 – Jan 4
  if ((month === 12 && day >= 29) || (month === 1 && day <= 4)) {
    return 'new_year';
  }

  // Eid al-Fitr (Shawwal 1–4, or 29–30 Ramadan eve)
  const hijri = getHijriMonthDay(now);
  if (hijri) {
    if ((hijri.month === 9 && hijri.day >= 29) || (hijri.month === 10 && hijri.day <= 4)) {
      return 'eid_al_fitr';
    }
    if (hijri.month === 12 && hijri.day >= 9 && hijri.day <= 13) {
      return 'eid_al_adha';
    }
  } else {
    if (isNearTableDate(now, EID_AL_FITR_FALLBACK, 1, 3)) return 'eid_al_fitr';
    if (isNearTableDate(now, EID_AL_ADHA_FALLBACK, 1, 3)) return 'eid_al_adha';
  }

  // Easter: 4 days before Easter Sunday through Easter Monday (+1)
  const easter = getEasterSunday(year);
  const easterDiff = dayDiff(now, easter);
  if (easterDiff >= -4 && easterDiff <= 2) {
    return 'easter';
  }

  // Valentine's Day: Feb 10 – Feb 16
  if (month === 2 && day >= 10 && day <= 16) {
    return 'valentine';
  }

  // Halloween: Oct 24 – Nov 1
  if ((month === 10 && day >= 24) || (month === 11 && day === 1)) {
    return 'halloween';
  }

  // Diwali: ±2 days
  if (isNearTableDate(now, DIWALI_DATES, 2, 2)) {
    return 'diwali';
  }

  return null;
}

export function resolveActiveOccasion(
  enabled: boolean,
  override: SeasonalOverride,
  now: Date = new Date(),
): OccasionConfig | null {
  if (!enabled || override === 'none') return null;
  const id = override === 'auto' ? detectOccasionForDate(now) : override;
  return id ? OCCASIONS[id] ?? null : null;
}
