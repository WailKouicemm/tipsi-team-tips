import type { Request, Response } from 'express';
import type { AppDeps } from '../../shared/deps';
import * as service from './webhooks.service';

export async function receivePaymentWebhook(deps: AppDeps, req: Request, res: Response) {
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  res.json(await service.handlePaymentWebhook({ ...deps, logger: req.log }, rawBody, req.headers));
}
