import type { ErrorRequestHandler } from 'express';
import { z, ZodError } from 'zod';
import { AppError, internalError, validationError } from '../errors';
import type { Logger } from '../logger';

function isUnreadableBody(err: unknown): boolean {
  const error = err as { type?: unknown; status?: unknown } | null;
  return typeof error?.type === 'string' && error.status === 400;
}

function toAppError(err: unknown, log: Logger): AppError {
  if (err instanceof AppError) {
    log.info({ code: err.code }, err.message);
    return err;
  }
  if (err instanceof ZodError) {
    log.info({ code: 'VALIDATION_ERROR' }, 'Invalid request');
    return validationError('Invalid request.', z.flattenError(err).fieldErrors);
  }
  if (isUnreadableBody(err)) {
    log.info({ code: 'VALIDATION_ERROR' }, 'Unreadable request body');
    return validationError('Unreadable request body.');
  }
  log.error({ err, event: 'unexpected_error' }, 'Unexpected error');
  return internalError();
}

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const { status, code, message, details } = toAppError(err, req.log);
  res.status(status).json({ error: { code, message, details, requestId: String(req.id) } });
};
