import express, { Router } from 'express';
import type { AppDeps } from '../../shared/deps';
import * as controller from './webhooks.controller';

export function webhooksRoutes(deps: AppDeps): Router {
  const router = Router();
  // in case of re-serialized JSON the signature would no longer match: we keep the raw bytes
  const rawJson = express.raw({ type: 'application/json', limit: '100kb' });
  router.post('/api/webhooks/payment-provider', rawJson, (req, res) =>
    controller.receivePaymentWebhook(deps, req, res),
  );
  return router;
}
