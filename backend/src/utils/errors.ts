export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export const Errors = {
  badRequest: (message: string, code = 'BAD_REQUEST', details?: unknown) =>
    new AppError(400, code, message, details),
  unauthorized: (message = 'Authentication required', code = 'UNAUTHORIZED') =>
    new AppError(401, code, message),
  forbidden: (message = 'Forbidden', code = 'FORBIDDEN', details?: unknown) =>
    new AppError(403, code, message, details),
  notFound: (message = 'Resource not found', code = 'NOT_FOUND') =>
    new AppError(404, code, message),
  conflict: (message: string, code = 'CONFLICT', details?: unknown) =>
    new AppError(409, code, message, details),
  unprocessable: (message: string, code = 'UNPROCESSABLE', details?: unknown) =>
    new AppError(422, code, message, details),
  serviceUnavailable: (message: string, code = 'SERVICE_UNAVAILABLE') =>
    new AppError(503, code, message),
};
