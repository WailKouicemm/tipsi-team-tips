import type { RequestHandler } from 'express';
import type { AppDeps } from '../deps';
import { unauthorized } from '../errors';
import { readSessionToken } from '../utils/session';

export function requireManager(deps: AppDeps): RequestHandler {
  return (req, res, next) => {
    const header = req.get('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
    const session = readSessionToken(token, deps.config.SESSION_SECRET, deps.clock.now());
    if (!session) {
      req.log.warn({ event: 'auth.unauthorized' }, 'Missing or invalid session token');
      throw unauthorized();
    }
    res.locals.manager = session;
    next();
  };
}
