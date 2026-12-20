import { Router } from 'express';
import type { AppDeps } from '../../shared/deps';
import * as controller from './health.controller';

export function healthRoutes(deps: AppDeps): Router {
  const router = Router();
  router.get('/health', controller.getHealth);
  router.get('/ready', (req, res) => controller.getReadiness(deps, req, res));
  return router;
}
