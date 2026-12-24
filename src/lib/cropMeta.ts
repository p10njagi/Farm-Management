import {
  todayIso,
  type CropActivity,
  type CropActivityType,
  type FieldStage,
} from '../types/farm';

export const FIELD_STAGES: FieldStage[] = [
  'fallow',
  'planting',
  'vegetative',
  'flowering',
  'maturing',
  'harvested',
];

export const STAGE_LABELS: Record<FieldStage, string> = {
  fallow: 'Fallow',
  planting: 'Planting',
  vegetative: 'Vegetative',
  flowering: 'Flowering',
  maturing: 'Maturing',
  harvested: 'Harvested',
};

export const STAGE_PROGRESS: Record<FieldStage, number> = {
  fallow: 0,
  planting: 18,
  vegetative: 42,
  flowering: 66,
  maturing: 86,
  harvested: 100,
};

export const ACTIVITY_TYPE_META: Record<
  CropActivityType,
  { label: string; defaultUnit: string; defaultPhi: number; defaultRei: number; desc: string }
> = {
  tillage: {
    label: 'Tillage / Prep',
    defaultUnit: 'ac',
    defaultPhi: 0,
    defaultRei: 0,
    desc: 'Plowing, disking, subsoiling, or seedbed preparation.',
  },
  planting: {
    label: 'Planting / Seeding',
    defaultUnit: 'kg',
    defaultPhi: 0,
    defaultRei: 0,
    desc: 'Direct seeding, transplanting, or cover crop establishment.',
  },
  fertilization: {
    label: 'Fertilization',
    defaultUnit: 'kg',
    defaultPhi: 0,
    defaultRei: 0,
    desc: 'Basal, top-dress, foliar, or fertigation nutrient applications.',
  },
  irrigation: {
    label: 'Irrigation',
    defaultUnit: 'mm',
    defaultPhi: 0,
    defaultRei: 0,
    desc: 'Center pivot, drip, furrow, or lateral move water events.',
  },
  spraying: {
    label: 'Spraying / Crop Care',
    defaultUnit: 'L',
    defaultPhi: 7,
    defaultRei: 12,
    desc: 'Herbicide, fungicide, insecticide, or biological spray pass.',
  },
  weeding: {
    label: 'Weeding / Cultivation',
    defaultUnit: 'ac',
    defaultPhi: 0,
    defaultRei: 0,
    desc: 'Mechanical cultivation or manual weeding passes.',
  },
  soil_amendment: {
    label: 'Soil Amendment',
    defaultUnit: 'tons',
    defaultPhi: 0,
    defaultRei: 0,
    desc: 'Lime, gypsum, compost, or manure incorporation.',
  },
  harvest_prep: {
    label: 'Harvest Prep',
    defaultUnit: 'ac',
    defaultPhi: 0,
    defaultRei: 0,
    desc: 'Swathing, desiccation check, or row clearing before harvest.',
  },
  other: {
    label: 'Other Operation',
    defaultUnit: 'units',
    defaultPhi: 0,
    defaultRei: 0,
    desc: 'General agronomy operation, fencing, or field maintenance.',
  },
};

export const ACTIVITY_TYPE_ORDER: CropActivityType[] = [
  'planting',
  'fertilization',
  'irrigation',
  'spraying',
  'tillage',
  'weeding',
  'soil_amendment',
  'harvest_prep',
  'other',
];

export function nextFieldStage(current: FieldStage): FieldStage | null {
  const idx = FIELD_STAGES.indexOf(current);
  if (idx < 0 || idx >= FIELD_STAGES.length - 1) return null;
  return FIELD_STAGES[idx + 1];
}

export function addDaysIso(isoDate: string, days: number): string {
  if (!isoDate) return '';
  const dt = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return '';
  dt.setDate(dt.getDate() + Math.round(days));
  return dt.toISOString().slice(0, 10);
}

export function daysBetween(startIso: string, endIso: string): number | null {
  if (!startIso || !endIso) return null;
  const a = new Date(`${startIso}T00:00:00`);
  const b = new Date(`${endIso}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function daysUntilDate(targetIso: string): number | null {
  return daysBetween(todayIso(), targetIso);
}

/**
 * Returns the latest active PHI safe-harvest date for a list of field activities,
 * plus whether harvest is currently locked by a Pre-Harvest Interval.
 */
export function getFieldPhiStatus(activities: CropActivity[]): {
  safeHarvestDate: string | null;
  daysRemaining: number;
  locked: boolean;
  sourceActivity: CropActivity | null;
} {
  const today = todayIso();
  let latestSafe = '';
  let source: CropActivity | null = null;
  for (const act of activities) {
    if (act.phiDays <= 0 || !act.date) continue;
    const safeDate = addDaysIso(act.date, act.phiDays);
    if (safeDate && safeDate > latestSafe) {
      latestSafe = safeDate;
      source = act;
    }
  }
  if (!latestSafe) {
    return { safeHarvestDate: null, daysRemaining: 0, locked: false, sourceActivity: null };
  }
  const rem = daysBetween(today, latestSafe) ?? 0;
  return {
    safeHarvestDate: latestSafe,
    daysRemaining: Math.max(0, rem),
    locked: rem > 0,
    sourceActivity: source,
  };
}

export function classifySoilPh(ph: number): { label: string; tone: 'good' | 'warning' | 'alert' } {
  if (ph >= 6.0 && ph <= 7.2) return { label: 'Optimal', tone: 'good' };
  if ((ph >= 5.5 && ph < 6.0) || (ph > 7.2 && ph <= 7.8)) {
    return { label: ph < 6 ? 'Slightly Acidic' : 'Slightly Alkaline', tone: 'warning' };
  }
  return { label: ph < 5.5 ? 'Acidic (Lime)' : 'Alkaline', tone: 'alert' };
}

export function suggestNextRotation(cropName: string): {
  family: string;
  suggestion: string;
  rationale: string;
} {
  const c = cropName.toLowerCase();
  if (c.includes('wheat') || c.includes('barley') || c.includes('oat') || c.includes('cereal')) {
    return {
      family: 'Cereal Grain',
      suggestion: 'Soybeans / Field Peas / Clover',
      rationale: 'Fixes atmospheric nitrogen and breaks cereal rust/take-all cycles.',
    };
  }
  if (c.includes('corn') || c.includes('maize') || c.includes('sorghum')) {
    return {
      family: 'Heavy-Feeder Grass',
      suggestion: 'Soybeans or Winter Cover Rye',
      rationale: 'Restores nitrogen depleted by corn and disrupts rootworm habitat.',
    };
  }
  if (c.includes('soy') || c.includes('bean') || c.includes('pea') || c.includes('legume') || c.includes('alfalfa')) {
    return {
      family: 'Legume (N-Fixer)',
      suggestion: 'Winter Wheat or Sweet Corn',
      rationale: 'Captures residual soil nitrogen left by rhizobia root nodules.',
    };
  }
  if (c.includes('tomato') || c.includes('potato') || c.includes('pepper') || c.includes('eggplant')) {
    return {
      family: 'Solanaceae',
      suggestion: 'Brassicas, Onions, or Ryegrass',
      rationale: 'Reduces soil-borne blight, verticillium wilt, and nematode pressure.',
    };
  }
  if (c.includes('ryegrass') || c.includes('clover') || c.includes('pasture') || c.includes('grass')) {
    return {
      family: 'Perennial Pasture',
      suggestion: 'Continue Grazing / Renovate Clover',
      rationale: 'Maintain 20–30% legume share and rest paddocks between cycles.',
    };
  }
  return {
    family: 'Row / Specialty Crop',
    suggestion: 'Legume Cover Crop + Compost',
    rationale: 'Builds organic matter, improves water infiltration, and balances N-P-K.',
  };
}

export function soilFamilyLabel(soilType: string): string {
  const s = soilType.toLowerCase();
  if (s.includes('clay')) return 'High water retention';
  if (s.includes('sandy')) return 'Fast draining';
  if (s.includes('peat')) return 'High organic matter';
  if (s.includes('alluvial')) return 'Fertile floodplain';
  return 'Balanced loam';
}
