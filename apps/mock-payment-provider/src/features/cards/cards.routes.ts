import { Router } from 'express';
import type { Deps } from '../../shared/deps';
import * as controller from './cards.controller';

export function cardsRoutes(deps: Deps): Router {
  const router = Router();
  router.post('/tokens', (req, res) => controller.createToken(deps, req, res));
  return router;
}
