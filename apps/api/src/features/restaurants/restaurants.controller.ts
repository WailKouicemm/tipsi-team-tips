import type { Request, Response } from 'express';
import type { AppDeps } from '../../shared/deps';
import * as service from './restaurants.service';

export async function getRestaurant(deps: AppDeps, req: Request, res: Response) {
  res.json(await service.getPublicRestaurant(deps, String(req.params.slug)));
}
