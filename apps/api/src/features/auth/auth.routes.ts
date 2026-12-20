import { Router } from 'express';
import type { AppDeps } from '../../shared/deps';
import { limitPerMinute } from '../../shared/middlewares/rateLimit';
import { requireManager } from '../../shared/middlewares/requireManager';
import * as controller from './auth.controller';

const LOGIN_ATTEMPTS_PER_MINUTE = 10;

export function authRoutes(deps: AppDeps): Router {
  const router = Router();
  router.post('/api/manager/login', limitPerMinute(LOGIN_ATTEMPTS_PER_MINUTE), (req, res) =>
    controller.login(deps, req, res),
  );
  router.get('/api/manager/me', requireManager(deps), (req, res) => controller.getMe(deps, req, res));
  return router;
}
