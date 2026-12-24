import {
  todayIso,
  type AnimalSaleType,
  type DailyOperationType,
  type DailySession,
  type LivestockSpecies,
  type ProductionCategory,
  type ProductionSession,
} from '../types/farm';

export const GESTATION_DAYS: Record<LivestockSpecies, number> = {
  cattle: 283,
  sheep: 150,
  goat: 150,
  swine: 114,
  poultry: 21,
};

export const OPERATION_TYPE_META: Record<
  DailyOperationType,
  {
    label: string;
    defaultUnit: string;
    defaultItem: string;
    tone: 'good' | 'warning' | 'alert' | 'neutral' | 'water';
  }
> = {
  ration_feeding: {
    label: 'Dairy ration / feed',
    defaultUnit: 'kg',
    defaultItem: 'High-Yield Dairy TMR',
    tone: 'good',
  },
  milking: {
    label: 'Milking yield',
    defaultUnit: 'L',
    defaultItem: 'AM + PM Parlor Milking',
    tone: 'water',
  },
  water_intake: {
    label: 'Water intake',
    defaultUnit: 'L',
    defaultItem: 'Clean Trough Water',
    tone: 'water',
  },
  supplement: {
    label: 'Minerals & supplement',
    defaultUnit: 'kg',
    defaultItem: 'Calcium & Mineral Premix',
    tone: 'warning',
  },
  weight_bcs: {
    label: 'Weight / BCS',
    defaultUnit: 'BCS',
    defaultItem: 'Body Condition Score',
    tone: 'neutral',
  },
  grazing_rotation: {
    label: 'Grazing rotation',
    defaultUnit: 'hrs',
    defaultItem: 'Pasture Strip Grazing',
    tone: 'good',
  },
  cleaning_bedding: {
    label: 'Cleaning & bedding',
    defaultUnit: 'batch',
    defaultItem: 'Stall Bedding & Washdown',
    tone: 'neutral',
  },
  health_check: {
    label: 'Daily health check',
    defaultUnit: '°C',
    defaultItem: 'Temp & Gait Check',
    tone: 'warning',
  },
};

export const OPERATION_TYPE_ORDER: DailyOperationType[] = [
  'ration_feeding',
  'milking',
  'water_intake',
  'supplement',
  'weight_bcs',
  'grazing_rotation',
  'cleaning_bedding',
  'health_check',
];

export const SESSION_LABELS: Record<DailySession, string> = {
  morning: 'Morning',
  midday: 'Midday',
  evening: 'Evening',
  full_day: 'Full day',
};

export const PRODUCTION_SESSION_LABELS: Record<ProductionSession, string> = {
  morning: 'Morning',
  midday: 'Midday',
  evening: 'Evening',
  full_day: 'Full day',
  periodic: 'Periodic / Cycle',
};

export const PRODUCTION_CATEGORY_META: Record<
  ProductionCategory,
  {
    label: string;
    defaultUnit: string;
    isPeriodic: boolean;
    defaultSession: ProductionSession;
    tone: 'good' | 'warning' | 'alert' | 'neutral' | 'water';
  }
> = {
  milk: { label: 'Milk', defaultUnit: 'L', isPeriodic: false, defaultSession: 'full_day', tone: 'water' },
  eggs: { label: 'Eggs', defaultUnit: 'eggs', isPeriodic: false, defaultSession: 'full_day', tone: 'warning' },
  weight_gain: { label: 'Weight gain', defaultUnit: 'kg/day', isPeriodic: true, defaultSession: 'periodic', tone: 'good' },
  beef_meat: { label: 'Beef / Meat', defaultUnit: 'kg', isPeriodic: true, defaultSession: 'periodic', tone: 'alert' },
  wool: { label: 'Wool / Fleece', defaultUnit: 'kg', isPeriodic: true, defaultSession: 'periodic', tone: 'neutral' },
  manure: { label: 'Manure / Compost', defaultUnit: 'kg', isPeriodic: true, defaultSession: 'periodic', tone: 'good' },
  hides: { label: 'Hides / Skins', defaultUnit: 'pcs', isPeriodic: true, defaultSession: 'periodic', tone: 'neutral' },
  offspring: { label: 'Offspring / Calves', defaultUnit: 'head', isPeriodic: true, defaultSession: 'periodic', tone: 'good' },
  other: { label: 'Other output', defaultUnit: 'units', isPeriodic: true, defaultSession: 'periodic', tone: 'neutral' },
};

export const PRODUCTION_CATEGORY_ORDER: ProductionCategory[] = [
  'milk',
  'eggs',
  'weight_gain',
  'beef_meat',
  'wool',
  'manure',
  'hides',
  'offspring',
  'other',
];

export const SALE_TYPE_LABELS: Record<AnimalSaleType, string> = {
  live_weight: 'Live weight',
  carcass_meat: 'Carcass / Meat',
  breeding_stock: 'Breeding stock',
  cull: 'Cull disposal',
  offspring: 'Offspring sale',
};

export function formatProductionCategory(cat: ProductionCategory): string {
  return PRODUCTION_CATEGORY_META[cat]?.label || cat;
}

export function formatSaleType(saleType: AnimalSaleType): string {
  return SALE_TYPE_LABELS[saleType] || saleType;
}

export function computeAgeLabel(birthDate: string): string {
  if (!birthDate) return '—';
  const born = new Date(`${birthDate}T00:00:00`);
  if (Number.isNaN(born.getTime())) return '—';
  const diffDays = Math.floor((Date.now() - born.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'Upcoming';
  if (diffDays < 60) return `${diffDays}d`;
  const months = Math.floor(diffDays / 30.44);
  if (months < 24) return `${months} mo`;
  const years = Math.floor(months / 12);
  const rem = months % 12;
  return rem > 0 ? `${years}y ${rem}m` : `${years}y`;
}

export function daysFromToday(dateStr: string): number | null {
  if (!dateStr) return null;
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date(`${todayIso()}T00:00:00`);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function addDaysIso(dateStr: string, days: number): string {
  const base = new Date(`${dateStr || todayIso()}T00:00:00`);
  if (Number.isNaN(base.getTime())) return '';
  base.setDate(base.getDate() + days);
  return base.toISOString().slice(0, 10);
}
