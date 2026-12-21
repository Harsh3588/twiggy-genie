import type { DietPreference } from '@prisma/client';

/**
 * Canonical city coordinate centroids computed directly from the Twiggy Genie v1 dataset.
 * Used as deterministic fallback coordinates when a user profile does not provide explicit lat/lng.
 */
export const CITY_COORDINATES: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.96801, lng: 77.5871 },
  Mumbai: { lat: 19.05897, lng: 72.87822 },
  Delhi: { lat: 28.62248, lng: 77.21457 },
  Hyderabad: { lat: 17.38923, lng: 78.48036 },
  Pune: { lat: 18.51159, lng: 73.87447 },
  Chennai: { lat: 13.06893, lng: 80.27467 },
};

const CITY_ALIASES: Record<string, string> = {
  bangalore: 'Bengaluru',
  bengaluru: 'Bengaluru',
  blr: 'Bengaluru',
  mumbai: 'Mumbai',
  bombay: 'Mumbai',
  bom: 'Mumbai',
  delhi: 'Delhi',
  'new delhi': 'Delhi',
  ncr: 'Delhi',
  hyderabad: 'Hyderabad',
  hyd: 'Hyderabad',
  pune: 'Pune',
  poona: 'Pune',
  chennai: 'Chennai',
  madras: 'Chennai',
};

export function normalizeCity(input: string): string {
  const trimmed = input.trim();
  const key = trimmed.toLowerCase();
  return CITY_ALIASES[key] ?? trimmed;
}

export function getCityCoordinates(city: string): { lat: number; lng: number } | null {
  const canonical = normalizeCity(city);
  return CITY_COORDINATES[canonical] ?? null;
}

export const KNOWN_ALLERGENS = [
  'peanut',
  'tree_nut',
  'dairy',
  'gluten',
  'soy',
  'egg',
  'shellfish',
] as const;

const ALLERGEN_ALIASES: Record<string, string> = {
  peanut: 'peanut',
  peanuts: 'peanut',
  groundnut: 'peanut',
  groundnuts: 'peanut',
  tree_nut: 'tree_nut',
  tree_nuts: 'tree_nut',
  'tree nut': 'tree_nut',
  'tree nuts': 'tree_nut',
  treenut: 'tree_nut',
  treenuts: 'tree_nut',
  nuts: 'tree_nut',
  cashew: 'tree_nut',
  almond: 'tree_nut',
  walnut: 'tree_nut',
  pistachio: 'tree_nut',
  dairy: 'dairy',
  milk: 'dairy',
  lactose: 'dairy',
  cheese: 'dairy',
  butter: 'dairy',
  ghee: 'dairy',
  cream: 'dairy',
  paneer: 'dairy',
  gluten: 'gluten',
  wheat: 'gluten',
  maida: 'gluten',
  soy: 'soy',
  soya: 'soy',
  soybean: 'soy',
  soybeans: 'soy',
  egg: 'egg',
  eggs: 'egg',
  shellfish: 'shellfish',
  shrimp: 'shellfish',
  prawn: 'shellfish',
  prawns: 'shellfish',
  crab: 'shellfish',
  lobster: 'shellfish',
  seafood: 'shellfish',
};

export function normalizeAllergen(input: string): string {
  const key = input.trim().toLowerCase().replace(/\s+/g, ' ');
  return ALLERGEN_ALIASES[key] ?? key.replace(/\s+/g, '_');
}

export function normalizeAllergens(input: string[] | undefined | null): string[] {
  if (!input || !Array.isArray(input)) return [];
  const set = new Set<string>();
  for (const item of input) {
    if (typeof item === 'string' && item.trim().length > 0) {
      set.add(normalizeAllergen(item));
    }
  }
  return Array.from(set).sort();
}

export function normalizeDiet(input: string): DietPreference {
  const key = input.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (key === 'veg' || key === 'vegetarian') return 'veg';
  if (key === 'jain') return 'jain';
  if (key === 'egg' || key === 'eggetarian' || key === 'eggitarian') return 'eggetarian';
  if (key === 'nonveg' || key === 'nonvegetarian' || key === 'any' || key === 'all') return 'nonveg';
  throw new Error(`Unsupported diet value: ${input}. Supported values: veg, jain, eggetarian, nonveg`);
}
