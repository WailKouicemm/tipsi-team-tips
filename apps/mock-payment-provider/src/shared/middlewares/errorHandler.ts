import type { ErrorRequestHandler } from 'express';
import { sendError } from '../errors';

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof SyntaxError) {
    return sendError(res, 400, 'VALIDATION_ERROR', 'Unreadable JSON body.');
  }
  req.log.error({ err, event: 'request.unexpected_error' }, 'Unexpected error');
  sendError(res, 500, 'INTERNAL_ERROR', 'Internal error.');
};
