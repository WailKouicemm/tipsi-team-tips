import { Router } from 'express';
import type { AppDeps } from '../../shared/deps';
import { requireManager } from '../../shared/middlewares/requireManager';
import * as controller from './closing.controller';

export function closingRoutes(deps: AppDeps): Router {
  const router = Router();
  router.post('/manager/days/:date/close', requireManager(deps), (req, res) =>
    controller.closeDay(deps, req, res),
  );
  return router;
}
