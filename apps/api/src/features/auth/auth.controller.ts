import type { Request, Response } from 'express';
import type { AppDeps } from '../../shared/deps';
import { loginBody } from './auth.schema';
import * as service from './auth.service';

export async function login(deps: AppDeps, req: Request, res: Response) {
  const { username, password } = loginBody.parse(req.body);
  res.json(await service.login({ ...deps, logger: req.log }, username, password));
}

export async function getMe(deps: AppDeps, _req: Request, res: Response) {
  res.json(await service.getLoggedInManager(deps, res.locals.manager));
}
