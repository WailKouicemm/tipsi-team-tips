import { Router } from 'express';
import type { Deps } from '../../shared/deps';
import * as controller from './payments.controller';

export function paymentsRoutes(deps: Deps): Router {
  const router = Router();
  router.post('/payments', (req, res) => controller.createPayment(deps, req, res));
  router.get('/payments', (req, res) => controller.findPaymentByReference(deps, req, res));
  router.get('/payments/:id', (req, res) => controller.getPayment(deps, req, res));
  router.post('/payments/:id/resend-webhook', (req, res) => controller.resendWebhook(deps, req, res));
  return router;
}
