import type { AppDeps } from '../../shared/deps';
import { notFound } from '../../shared/errors';
import { businessDate } from '../../shared/utils/businessDate';
import { isUuid } from '../../shared/utils/uuid';
import { findClosingCovering } from '../closing/closing.repository';
import { findRestaurantById } from '../restaurants/restaurants.repository';
import { listTipEvents } from '../tips/tipEvents.repository';
import { findTipById } from '../tips/tips.repository';
import { toTipDetails } from '../tips/tips.views';
import { computeDay } from './day.service';

export async function getDashboard(deps: AppDeps, restaurantId: string, date?: string) {
  const restaurant = await findRestaurantById(deps.db, restaurantId);
  const day = date ?? businessDate(deps.clock.now(), restaurant.timezone);
  const { tips, members, presentIds, totals, shares } = await computeDay(deps.db, restaurantId, day);
  const closing = await findClosingCovering(deps.db, restaurantId, day);

  // in case the day is closed: the saved shares are shown, never recomputed
  const shownShares = closing ? closing.shares : shares;
  const sharedTotal = closing ? closing.totalCents : totals.succeeded.amountCents;

  return {
    restaurant: { slug: restaurant.slug, name: restaurant.name, timezone: restaurant.timezone },
    date: day,
    totals,
    tips: tips.map(toTipDetails),
    members: members.map((member) => ({ ...member, present: presentIds.has(member.id) })),
    shares: shownShares,
    unallocatedCents: shownShares.length === 0 ? sharedTotal : 0,
    closing: closing ? { closedAt: closing.closedAt, totalCents: closing.totalCents } : null,
    confirmedAfterClosingCents: closing ? Math.max(0, totals.succeeded.amountCents - closing.totalCents) : 0,
  };
}

export async function getTipTimeline(deps: AppDeps, restaurantId: string, tipId: string) {
  const tip = isUuid(tipId) ? await findTipById(deps.db, tipId) : null;
  if (!tip || tip.restaurantId !== restaurantId) throw notFound('Tip not found.');
  return { tip: toTipDetails(tip), events: await listTipEvents(deps.db, tip.id) };
}
