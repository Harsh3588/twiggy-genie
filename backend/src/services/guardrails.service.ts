import type { DietPreference, VegType } from '@prisma/client';
import { normalizeAllergen, normalizeAllergens } from '../utils/normalize';

export interface DishSafetySubject {
  id: string;
  name: string;
  vegType: VegType | null | undefined;
  jainFriendly: boolean | null | undefined;
  allergens: string[] | null | undefined;
  price: number;
  isAvailable?: boolean;
}

export interface UserSafetyProfile {
  diet: DietPreference;
  allergens: string[];
  defaultBudget?: number | null;
}

export interface SafetyCheckResult {
  safe: boolean;
  violations: string[];
  matchedAllergens: string[];
}

export const FREE_DELIVERY_THRESHOLD_INR = 499;
export const BASE_DELIVERY_FEE_INR = 35;
export const PLATFORM_FEE_INR = 5;
export const TAX_RATE = 0.05;

export interface PricingBreakdown {
  subtotal: number;
  deliveryFee: number;
  platformFee: number;
  taxAmount: number;
  totalAmount: number;
}

export function calculateOrderTotals(subtotal: number): PricingBreakdown {
  const safeSubtotal = Math.max(0, Math.round(subtotal));
  if (safeSubtotal === 0) {
    return { subtotal: 0, deliveryFee: 0, platformFee: 0, taxAmount: 0, totalAmount: 0 };
  }
  const deliveryFee = safeSubtotal >= FREE_DELIVERY_THRESHOLD_INR ? 0 : BASE_DELIVERY_FEE_INR;
  const platformFee = PLATFORM_FEE_INR;
  const taxAmount = Math.round(safeSubtotal * TAX_RATE);
  const totalAmount = safeSubtotal + deliveryFee + platformFee + taxAmount;
  return { subtotal: safeSubtotal, deliveryFee, platformFee, taxAmount, totalAmount };
}

/**
 * Checks whether a dish complies with the user's dietary preference.
 * Fails closed when vegType or jainFriendly is missing/ambiguous.
 */
export function isDietCompatible(
  diet: DietPreference,
  vegType: VegType | null | undefined,
  jainFriendly: boolean | null | undefined
): { ok: boolean; reason?: string } {
  if (!vegType) {
    return { ok: false, reason: 'Dietary classification is missing; blocked conservatively.' };
  }
  switch (diet) {
    case 'veg':
      if (vegType !== 'veg') {
        return {
          ok: false,
          reason: `Dish is classified as "${vegType}" which is not allowed for vegetarian profile.`,
        };
      }
      return { ok: true };
    case 'jain':
      if (vegType !== 'veg') {
        return {
          ok: false,
          reason: `Dish is classified as "${vegType}" which is not allowed for Jain profile.`,
        };
      }
      if (jainFriendly !== true) {
        return {
          ok: false,
          reason: 'Dish is not marked Jain-friendly.',
        };
      }
      return { ok: true };
    case 'eggetarian':
      if (vegType !== 'veg' && vegType !== 'egg') {
        return {
          ok: false,
          reason: `Dish is classified as "${vegType}" which is not allowed for eggetarian profile.`,
        };
      }
      return { ok: true };
    case 'nonveg':
      return { ok: true };
    default:
      return { ok: false, reason: `Unknown dietary profile "${String(diet)}".` };
  }
}

/**
 * Secondary name-based allergen heuristic for defense-in-depth when dataset
 * names unmistakably mention an allergen (e.g. "Peanut Chikki", "Prawn Curry", "Egg Fried Rice").
 */
const NAME_ALLERGEN_HINTS: Array<{ allergen: string; pattern: RegExp }> = [
  { allergen: 'peanut', pattern: /\b(peanuts?|groundnuts?)\b/i },
  { allergen: 'shellfish', pattern: /\b(prawns?|shrimps?|crabs?|lobsters?|shellfish)\b/i },
  { allergen: 'egg', pattern: /\b(eggs?|omelettes?|omlettes?)\b/i },
  { allergen: 'dairy', pattern: /\b(paneer|cheese|butter|ghee|milk|cream|malai|curd|yogurt|lassi|rabri|kheer|gulab\s+jamun|rasmalai)\b/i },
  { allergen: 'tree_nut', pattern: /\b(cashews?|almonds?|pistachios?|walnuts?|badam|kaju|pista)\b/i },
  { allergen: 'soy', pattern: /\b(soy|soya|tofu)\b/i },
  { allergen: 'gluten', pattern: /\b(naan|roti|paratha|chapati|kulcha|bhatura|poori|puri|noodles?|pasta|bread|bun|burger|pizza|samosa)\b/i },
];

export function checkAllergenSafety(
  dishAllergens: string[] | null | undefined,
  dishName: string,
  userAllergens: string[]
): { ok: boolean; matched: string[]; reason?: string } {
  const blocked = normalizeAllergens(userAllergens);
  if (blocked.length === 0) return { ok: true, matched: [] };

  // Treat missing allergen metadata conservatively if user has active allergies.
  if (!Array.isArray(dishAllergens)) {
    return {
      ok: false,
      matched: ['unknown'],
      reason: 'Dish allergen information is missing; blocked conservatively for your allergy profile.',
    };
  }

  const normalizedDishAllergens = new Set(dishAllergens.map((a) => normalizeAllergen(a)));
  const matched = new Set<string>();

  for (const allergen of blocked) {
    if (normalizedDishAllergens.has(allergen)) {
      matched.add(allergen);
    }
  }

  // Defense-in-depth check on dish name for obvious allergen ingredients.
  for (const hint of NAME_ALLERGEN_HINTS) {
    if (blocked.includes(hint.allergen) && hint.pattern.test(dishName)) {
      matched.add(hint.allergen);
    }
  }

  if (matched.size > 0) {
    const list = Array.from(matched).sort();
    return {
      ok: false,
      matched: list,
      reason: `Dish contains or may contain allergen(s) you avoid: ${list.join(', ')}.`,
    };
  }

  return { ok: true, matched: [] };
}

/**
 * Full server-side safety check combining availability, diet, and allergens.
 */
export function evaluateDishSafety(
  dish: DishSafetySubject,
  profile: UserSafetyProfile
): SafetyCheckResult {
  const violations: string[] = [];

  if (dish.isAvailable === false) {
    violations.push(`"${dish.name}" is currently unavailable.`);
  }

  const dietCheck = isDietCompatible(profile.diet, dish.vegType, dish.jainFriendly);
  if (!dietCheck.ok && dietCheck.reason) {
    violations.push(dietCheck.reason);
  }

  const allergenCheck = checkAllergenSafety(dish.allergens, dish.name, profile.allergens);
  if (!allergenCheck.ok && allergenCheck.reason) {
    violations.push(allergenCheck.reason);
  }

  return {
    safe: violations.length === 0,
    violations,
    matchedAllergens: allergenCheck.matched,
  };
}
