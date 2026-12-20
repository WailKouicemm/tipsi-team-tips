export class AppError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const validationError = (message = 'Invalid request.', details?: unknown) =>
  new AppError('VALIDATION_ERROR', 400, message, details);
export const idempotencyKeyRequired = () =>
  new AppError('IDEMPOTENCY_KEY_REQUIRED', 400, 'The Idempotency-Key header is required.');
export const invalidSignature = () => new AppError('INVALID_SIGNATURE', 400, 'Invalid signature.');
export const unauthorized = () => new AppError('UNAUTHORIZED', 401, 'Authentication required.');
export const invalidCredentials = () =>
  new AppError('INVALID_CREDENTIALS', 401, 'Invalid username or password.');
export const notFound = (message = 'Resource not found.') => new AppError('NOT_FOUND', 404, message);
export const rateLimited = () =>
  new AppError('RATE_LIMITED', 429, 'Too many attempts, try again in a minute.');
export const serviceUnavailable = () =>
  new AppError('SERVICE_UNAVAILABLE', 503, 'Service temporarily unavailable.');
export const idempotencyKeyReused = () =>
  new AppError('IDEMPOTENCY_KEY_REUSED', 409, 'This key was already used for another amount.');
export const dayClosed = () =>
  new AppError('DAY_CLOSED', 409, 'This day is closed: its presence can no longer change.');
export const internalError = () => new AppError('INTERNAL_ERROR', 500, 'Internal error.');
