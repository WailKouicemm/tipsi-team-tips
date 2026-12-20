import { Router } from 'express';
import type { AppDeps } from '../../shared/deps';
import * as controller from './tips.controller';

export function tipsRoutes(deps: AppDeps): Router {
  const router = Router();
  router.post('/api/public/restaurants/:slug/tips', (req, res) => controller.createTip(deps, req, res));
  return router;
}
