import { Router } from 'express';
import type { AppDeps } from '../../shared/deps';
import * as controller from './restaurants.controller';

export function restaurantsRoutes(deps: AppDeps): Router {
  const router = Router();
  router.get('/api/public/restaurants/:slug', (req, res) => controller.getRestaurant(deps, req, res));
  return router;
}
