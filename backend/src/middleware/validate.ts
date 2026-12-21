import type { NextFunction, Request, Response } from 'express';
import type { ZodType, ZodTypeDef } from 'zod';
import { Errors } from '../utils/errors';

export function validateBody<T>(schema: ZodType<T, ZodTypeDef, unknown>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return next(Errors.badRequest('Invalid request body', 'VALIDATION_ERROR', parsed.error.flatten()));
    }
    req.body = parsed.data;
    return next();
  };
}

export function validateQuery<T>(schema: ZodType<T, ZodTypeDef, unknown>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      return next(Errors.badRequest('Invalid query parameters', 'VALIDATION_ERROR', parsed.error.flatten()));
    }
    req.query = parsed.data as unknown as Request['query'];
    return next();
  };
}
