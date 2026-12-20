import type { Db } from '../../shared/database/prisma';
import { listMembers, listPresentMemberIds } from '../team/team.repository';
import type { TipStatus } from '../tips/tips.domain';
import { listTipsForDay } from '../tips/tips.repository';
import { splitEqually } from './dashboard.domain';

type Total = { count: number; amountCents: number };

export async function computeDay(db: Db, restaurantId: string, day: string) {
  const tips = await listTipsForDay(db, restaurantId, day);
  const members = await listMembers(db, restaurantId);
  const presentIds = new Set(await listPresentMemberIds(db, restaurantId, day));

  const totals: Record<TipStatus, Total> = {
    succeeded: { count: 0, amountCents: 0 },
    pending: { count: 0, amountCents: 0 },
    failed: { count: 0, amountCents: 0 },
  };
  for (const tip of tips) {
    totals[tip.status].count += 1;
    totals[tip.status].amountCents += tip.amountCents;
  }

  const present = members.filter((member) => presentIds.has(member.id));
  const sharesById = splitEqually(
    totals.succeeded.amountCents,
    present.map((member) => member.id),
  );
  const shares = present.map((member) => ({
    memberId: member.id,
    displayName: member.displayName,
    amountCents: sharesById.get(member.id) ?? 0,
  }));

  return { tips, members, presentIds, totals, shares };
}
