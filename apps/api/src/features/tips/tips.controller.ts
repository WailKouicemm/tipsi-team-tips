import type { Request, Response } from 'express';
import type { AppDeps } from '../../shared/deps';
import * as service from './tips.service';

export async function createTip(deps: AppDeps, req: Request, res: Response) {
  const tip = await service.createTip(
    { ...deps, logger: req.log },
    {
      slug: String(req.params.slug),
      idempotencyKey: String(req.get('idempotency-key')),
      amountCents: req.body.amountCents,
    },
  );
  res.status(201).json(tip);
}
