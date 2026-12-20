import type { ErrorRequestHandler } from 'express';
import { AppError } from '../errors';

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent || !(err instanceof AppError)) return next(err);
  req.log.info({ code: err.code }, err.message);
  res.status(err.status).json({
    error: { code: err.code, message: err.message, details: err.details, requestId: String(req.id) },
  });
};
