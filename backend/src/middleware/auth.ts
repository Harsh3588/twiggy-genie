import type { DietPreference } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../db/prisma';
import { sha256Hex, verifyJwt } from '../utils/crypto';
import { Errors } from '../utils/errors';

export interface AuthenticatedUser {
  id: string;
  email: string;
  isEvalUser: boolean;
  authMethod: 'jwt' | 'bearer_token';
  profile: {
    id: string;
    name: string;
    address: string;
    city: string;
    lat: number | null;
    lng: number | null;
    diet: DietPreference;
    allergens: string[];
    defaultBudget: number | null;
  };
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') return null;
  const token = parts[1].trim();
  return token.length > 0 ? token : null;
}

/**
 * Resolves either an opaque evaluation bearer token (stored SHA-256 hashed in `auth_tokens`)
 * or a signed application JWT into an AuthenticatedUser with profile.
 */
export async function authenticateBearerToken(rawToken: string): Promise<AuthenticatedUser | null> {
  if (!rawToken) return null;

  // 1. Check opaque AuthToken table first (evaluation & API tokens).
  const tokenHash = sha256Hex(rawToken);
  const stored = await prisma.authToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: { profile: true },
      },
    },
  });

  if (stored) {
    if (stored.revokedAt || stored.expiresAt <= new Date()) {
      return null;
    }
    if (!stored.user.profile) {
      return null;
    }
    // Fire-and-forget lastUsedAt update (do not block hot path).
    prisma.authToken
      .update({ where: { id: stored.id }, data: { lastUsedAt: new Date() } })
      .catch(() => {});

    return {
      id: stored.user.id,
      email: stored.user.email,
      isEvalUser: stored.user.isEvalUser,
      authMethod: 'bearer_token',
      profile: {
        id: stored.user.profile.id,
        name: stored.user.profile.name,
        address: stored.user.profile.address,
        city: stored.user.profile.city,
        lat: stored.user.profile.lat,
        lng: stored.user.profile.lng,
        diet: stored.user.profile.diet,
        allergens: stored.user.profile.allergens,
        defaultBudget: stored.user.profile.defaultBudget,
      },
    };
  }

  // 2. Fall back to signed JWT.
  try {
    const payload = verifyJwt(rawToken);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: { profile: true },
    });
    if (!user || !user.profile) return null;
    return {
      id: user.id,
      email: user.email,
      isEvalUser: user.isEvalUser,
      authMethod: 'jwt',
      profile: {
        id: user.profile.id,
        name: user.profile.name,
        address: user.profile.address,
        city: user.profile.city,
        lat: user.profile.lat,
        lng: user.profile.lng,
        diet: user.profile.diet,
        allergens: user.profile.allergens,
        defaultBudget: user.profile.defaultBudget,
      },
    };
  } catch {
    return null;
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return next(Errors.unauthorized('Missing or invalid Authorization: Bearer token'));
    }
    const user = await authenticateBearerToken(token);
    if (!user) {
      return next(Errors.unauthorized('Invalid or expired authentication token'));
    }
    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}
