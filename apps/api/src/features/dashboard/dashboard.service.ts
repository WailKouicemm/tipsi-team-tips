import type { AppDeps } from '../../shared/deps';
import { notFound } from '../../shared/errors';
import { businessDate } from '../../shared/utils/businessDate';
import { isUuid } from '../../shared/utils/uuid';
import { findRestaurantById } from '../restaurants/restaurants.repository';
import { listMembers, listPresentMemberIds } from '../team/team.repository';
import type { TipStatus } from '../tips/tips.domain';
import { listTipEvents } from '../tips/tipEvents.repository';
import { findTipById, listTipsForDay } from '../tips/tips.repository';
import { toTipDetails } from '../tips/tips.views';
import { splitEqually } from './dashboard.domain';

type Total = { count: number; amountCents: number };

export async function getDashboard(deps: AppDeps, restaurantId: string, date?: string) {
  const restaurant = await findRestaurantById(deps.db, restaurantId);
  const day = date ?? businessDate(deps.clock.now(), restaurant.timezone);
  const tips = await listTipsForDay(deps.db, restaurantId, day);
  const members = await listMembers(deps.db, restaurantId);
  const presentIds = new Set(await listPresentMemberIds(deps.db, restaurantId, day));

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

  return {
    restaurant: { slug: restaurant.slug, name: restaurant.name, timezone: restaurant.timezone },
    date: day,
    totals,
    tips: tips.map(toTipDetails),
    members: members.map((member) => ({ ...member, present: presentIds.has(member.id) })),
    shares: present.map((member) => ({
      memberId: member.id,
      displayName: member.displayName,
      amountCents: sharesById.get(member.id) ?? 0,
    })),
    unallocatedCents: present.length === 0 ? totals.succeeded.amountCents : 0,
  };
}

export async function getTipTimeline(deps: AppDeps, restaurantId: string, tipId: string) {
  const tip = isUuid(tipId) ? await findTipById(deps.db, tipId) : null;
  if (!tip || tip.restaurantId !== restaurantId) throw notFound('Tip not found.');
  return { tip: toTipDetails(tip), events: await listTipEvents(deps.db, tip.id) };
}
