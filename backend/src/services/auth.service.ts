import type { DietPreference } from '@prisma/client';
import crypto from 'crypto';
import { env } from '../config/env';
import { prisma } from '../db/prisma';
import {
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  signJwt,
  verifyPassword,
} from '../utils/crypto';
import { Errors } from '../utils/errors';
import {
  getCityCoordinates,
  normalizeAllergens,
  normalizeCity,
  normalizeDiet,
} from '../utils/normalize';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  address?: string;
  city: string;
  lat?: number | null;
  lng?: number | null;
  diet?: DietPreference;
  allergens?: string[];
  defaultBudget?: number | null;
}

export interface EvalTokenInput {
  diet: string;
  allergens?: string[];
  city: string;
  budget?: number | null;
  name?: string;
  address?: string;
  lat?: number | null;
  lng?: number | null;
}

export async function registerUser(input: RegisterInput) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw Errors.conflict('An account with this email already exists', 'EMAIL_EXISTS');
  }

  const city = normalizeCity(input.city);
  const coords = getCityCoordinates(city);
  const passwordHash = await hashPassword(input.password);
  const allergens = normalizeAllergens(input.allergens);
  const diet = normalizeDiet(input.diet ?? 'veg');

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      isEvalUser: false,
      profile: {
        create: {
          name: input.name.trim(),
          address: input.address?.trim() ?? `${city} City Center`,
          city,
          lat: input.lat ?? coords?.lat ?? null,
          lng: input.lng ?? coords?.lng ?? null,
          diet,
          allergens,
          defaultBudget: input.defaultBudget ?? null,
        },
      },
      cart: {
        create: { version: 1 },
      },
    },
    include: { profile: true },
  });

  const token = signJwt({ sub: user.id, email: user.email, isEvalUser: false });

  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      isEvalUser: user.isEvalUser,
      profile: user.profile!,
    },
  };
}

export async function loginUser(emailRaw: string, password: string) {
  const email = emailRaw.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email },
    include: { profile: true },
  });

  if (!user || user.isEvalUser) {
    throw Errors.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    throw Errors.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const token = signJwt({ sub: user.id, email: user.email, isEvalUser: false });

  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      isEvalUser: user.isEvalUser,
      profile: user.profile!,
    },
  };
}

/**
 * Creates a fresh isolated evaluation user with the requested profile
 * and returns a cryptographically secure opaque bearer token usable directly on /mcp.
 */
export async function createEvalToken(input: EvalTokenInput) {
  const diet = normalizeDiet(input.diet);
  const city = normalizeCity(input.city);
  const allergens = normalizeAllergens(input.allergens);
  const coords = getCityCoordinates(city);

  const uniqueSuffix = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}`;
  const email = `eval+${uniqueSuffix}@twiggy-genie.local`;
  const randomPassword = crypto.randomBytes(24).toString('base64url');
  const passwordHash = await hashPassword(randomPassword);

  const rawToken = generateOpaqueToken('tg_eval_');
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + env.EVAL_TOKEN_TTL_HOURS * 60 * 60 * 1000);

  await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email,
        passwordHash,
        isEvalUser: true,
        profile: {
          create: {
            name: input.name?.trim() || `Eval User (${diet}, ${city})`,
            address: input.address?.trim() || `${city} Central Area`,
            city,
            lat: input.lat ?? coords?.lat ?? null,
            lng: input.lng ?? coords?.lng ?? null,
            diet,
            allergens,
            defaultBudget: input.budget ?? null,
          },
        },
        cart: {
          create: { version: 1 },
        },
      },
    });

    await tx.authToken.create({
      data: {
        userId: user.id,
        tokenHash,
        label: 'eval-token',
        expiresAt,
      },
    });
  });

  return { token: rawToken };
}
