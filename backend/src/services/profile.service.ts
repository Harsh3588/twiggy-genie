import type { DietPreference } from '@prisma/client';
import { prisma } from '../db/prisma';
import { Errors } from '../utils/errors';
import {
  getCityCoordinates,
  normalizeAllergens,
  normalizeCity,
  normalizeDiet,
} from '../utils/normalize';

export interface UpdateProfileInput {
  name?: string;
  address?: string;
  city?: string;
  lat?: number | null;
  lng?: number | null;
  diet?: DietPreference;
  allergens?: string[];
  defaultBudget?: number | null;
}

export async function getUserProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      isEvalUser: true,
      createdAt: true,
      profile: true,
    },
  });
  if (!user || !user.profile) {
    throw Errors.notFound('User profile not found');
  }
  return user;
}

export async function updateUserProfile(userId: string, input: UpdateProfileInput) {
  const existing = await prisma.userProfile.findUnique({ where: { userId } });
  if (!existing) {
    throw Errors.notFound('User profile not found');
  }

  const nextCity = input.city !== undefined ? normalizeCity(input.city) : existing.city;
  const cityChanged = nextCity !== existing.city;
  const cityCoords = getCityCoordinates(nextCity);

  let nextLat = existing.lat;
  let nextLng = existing.lng;
  if (input.lat !== undefined) nextLat = input.lat;
  else if (cityChanged && cityCoords) nextLat = cityCoords.lat;

  if (input.lng !== undefined) nextLng = input.lng;
  else if (cityChanged && cityCoords) nextLng = cityCoords.lng;

  const updated = await prisma.userProfile.update({
    where: { userId },
    data: {
      name: input.name !== undefined ? input.name.trim() : existing.name,
      address: input.address !== undefined ? input.address.trim() : existing.address,
      city: nextCity,
      lat: nextLat,
      lng: nextLng,
      diet: input.diet !== undefined ? normalizeDiet(input.diet) : existing.diet,
      allergens:
        input.allergens !== undefined ? normalizeAllergens(input.allergens) : existing.allergens,
      defaultBudget:
        input.defaultBudget !== undefined ? input.defaultBudget : existing.defaultBudget,
    },
  });

  return updated;
}
