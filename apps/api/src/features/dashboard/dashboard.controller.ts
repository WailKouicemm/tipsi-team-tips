import type { Request, Response } from 'express';
import type { AppDeps } from '../../shared/deps';
import { dashboardQuery } from './dashboard.schema';
import * as service from './dashboard.service';

export async function getDashboard(deps: AppDeps, req: Request, res: Response) {
  const { date } = dashboardQuery.parse(req.query);
  res.json(await service.getDashboard(deps, res.locals.manager.restaurantId, date));
}

export async function getTipTimeline(deps: AppDeps, req: Request, res: Response) {
  res.json(await service.getTipTimeline(deps, res.locals.manager.restaurantId, String(req.params.id)));
}
