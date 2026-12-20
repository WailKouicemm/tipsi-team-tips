import type { Request, Response } from 'express';
import type { AppDeps } from '../../shared/deps';
import { idempotencyKeyRequired, validationError } from '../../shared/errors';
import { createTipBody, IDEMPOTENCY_KEY_PATTERN } from './tips.schema';
import * as service from './tips.service';

export async function createTip(deps: AppDeps, req: Request, res: Response) {
  const idempotencyKey = req.get('idempotency-key');
  if (!idempotencyKey) throw idempotencyKeyRequired();
  if (!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
    throw validationError('The Idempotency-Key header must be 8 to 128 characters from A-Z a-z 0-9 _ -.');
  }
  const body = createTipBody.parse(req.body);

  const result = await service.createTip(
    { ...deps, logger: req.log },
    { slug: String(req.params.slug), idempotencyKey, ...body, requestId: String(req.id) },
  );
  res.status(result.replayed ? 200 : 201).json(result.tip);
}

export async function getTip(deps: AppDeps, req: Request, res: Response) {
  res.json(await service.getPublicTip(deps, String(req.params.id)));
}
