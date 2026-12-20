import { Router } from 'express';
import type { AppDeps } from '../../shared/deps';
import { requireManager } from '../../shared/middlewares/requireManager';
import * as controller from './dashboard.controller';

export function dashboardRoutes(deps: AppDeps): Router {
  const router = Router();
  const managerOnly = requireManager(deps);
  router.get('/api/manager/dashboard', managerOnly, (req, res) => controller.getDashboard(deps, req, res));
  router.get('/api/manager/tips/:id/events', managerOnly, (req, res) =>
    controller.getTipTimeline(deps, req, res),
  );
  return router;
}
