import type { Request, Response } from 'express';
import type { AppDeps } from '../../shared/deps';
import { closingParams } from './closing.schema';
import * as service from './closing.service';

export async function closeDay(deps: AppDeps, req: Request, res: Response) {
  const { date } = closingParams.parse(req.params);
  res.json(await service.closeDay({ ...deps, logger: req.log }, res.locals.manager, date));
}
