import type { Request, Response } from 'express';
import type { AppDeps } from '../../shared/deps';
import { memberPatchBody, newMemberBody, shiftBody, shiftParams } from './team.schema';
import * as service from './team.service';

export async function listMembers(deps: AppDeps, _req: Request, res: Response) {
  res.json({ members: await service.listTeam(deps, res.locals.manager.restaurantId) });
}

export async function addMember(deps: AppDeps, req: Request, res: Response) {
  const { displayName } = newMemberBody.parse(req.body);
  res.status(201).json(await service.addMember(deps, res.locals.manager.restaurantId, displayName));
}

export async function updateMember(deps: AppDeps, req: Request, res: Response) {
  const { active } = memberPatchBody.parse(req.body);
  const restaurantId = res.locals.manager.restaurantId;
  res.json(await service.updateMemberActive(deps, restaurantId, String(req.params.id), active));
}

export async function replaceShifts(deps: AppDeps, req: Request, res: Response) {
  const { date } = shiftParams.parse(req.params);
  const { memberIds } = shiftBody.parse(req.body);
  res.json(await service.replacePresence(deps, res.locals.manager.restaurantId, date, memberIds));
}
