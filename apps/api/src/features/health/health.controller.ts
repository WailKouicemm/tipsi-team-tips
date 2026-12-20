import type { Request, Response } from 'express';
import type { AppDeps } from '../../shared/deps';
import { serviceUnavailable } from '../../shared/errors';

export function getHealth(_req: Request, res: Response) {
  res.json({ status: 'ok' });
}

export async function getReadiness(deps: AppDeps, req: Request, res: Response) {
  try {
    await deps.db.$queryRaw`SELECT 1`;
  } catch (err) {
    req.log.error({ err, event: 'db.unavailable' }, 'Database unreachable');
    throw serviceUnavailable();
  }
  res.json({ status: 'ready' });
}
