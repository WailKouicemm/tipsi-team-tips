import { rateLimit } from 'express-rate-limit';
import { rateLimited } from '../errors';

export function limitPerMinute(limit: number) {
  return rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, _res, next) => {
      req.log.warn({ event: 'rate_limited' }, 'Too many requests');
      next(rateLimited());
    },
  });
}
