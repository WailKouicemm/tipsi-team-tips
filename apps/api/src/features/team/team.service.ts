import { randomUUID } from 'node:crypto';
import type { AppDeps } from '../../shared/deps';
import { dayClosed, notFound, validationError } from '../../shared/errors';
import { isUuid } from '../../shared/utils/uuid';
import { findClosingCovering } from '../closing/closing.repository';
import {
  findActiveMemberIds,
  insertMember,
  listMembers,
  listPresentMemberIds,
  replaceShift,
  setMemberActive,
} from './team.repository';

export function listTeam(deps: AppDeps, restaurantId: string) {
  return listMembers(deps.db, restaurantId);
}

export function addMember(deps: AppDeps, restaurantId: string, displayName: string) {
  return insertMember(deps.db, { id: randomUUID(), restaurantId, displayName, now: deps.clock.now() });
}

export async function updateMemberActive(
  deps: AppDeps,
  restaurantId: string,
  memberId: string,
  active: boolean,
) {
  const member = isUuid(memberId) ? await setMemberActive(deps.db, restaurantId, memberId, active) : null;
  if (!member) throw notFound('Member not found.');
  return member;
}

export async function replacePresence(
  deps: AppDeps,
  restaurantId: string,
  date: string,
  requestedIds: string[],
) {
  const memberIds = [...new Set(requestedIds.map((id) => id.toLowerCase()))];

  await deps.db.$transaction(async (tx) => {
    if (await findClosingCovering(tx, restaurantId, date)) throw dayClosed();
    const activeIds = new Set(await findActiveMemberIds(tx, restaurantId, memberIds.filter(isUuid)));
    // in case a member was deactivated: they keep the day they already worked
    const alreadyPresent = new Set(await listPresentMemberIds(tx, restaurantId, date));
    const rejected = memberIds.filter((id) => !activeIds.has(id) && !alreadyPresent.has(id));
    if (rejected.length > 0) throw validationError('Unknown or inactive member.', { memberIds: rejected });
    await replaceShift(tx, restaurantId, date, memberIds);
  });
  return { date, memberIds };
}
