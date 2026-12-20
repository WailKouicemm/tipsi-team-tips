import { Router } from 'express';
import type { AppDeps } from '../../shared/deps';
import { requireManager } from '../../shared/middlewares/requireManager';
import * as controller from './team.controller';

export function teamRoutes(deps: AppDeps): Router {
  const router = Router();
  const managerOnly = requireManager(deps);
  router.get('/api/manager/members', managerOnly, (req, res) => controller.listMembers(deps, req, res));
  router.post('/api/manager/members', managerOnly, (req, res) => controller.addMember(deps, req, res));
  router.patch('/api/manager/members/:id', managerOnly, (req, res) =>
    controller.updateMember(deps, req, res),
  );
  router.put('/api/manager/shifts/:date', managerOnly, (req, res) =>
    controller.replaceShifts(deps, req, res),
  );
  return router;
}
