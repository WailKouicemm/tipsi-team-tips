import { Router } from 'express';
import type { AppDeps } from '../../shared/deps';
import { limitPerMinute } from '../../shared/middlewares/rateLimit';
import * as controller from './tips.controller';

export function tipsRoutes(deps: AppDeps): Router {
  const router = Router();
  const createTipLimit = limitPerMinute(deps.config.RATE_LIMIT_PER_MINUTE);
  router.post('/api/public/restaurants/:slug/tips', createTipLimit, (req, res) =>
    controller.createTip(deps, req, res),
  );
  router.get('/api/public/tips/:id', (req, res) => controller.getTip(deps, req, res));
  return router;
}
