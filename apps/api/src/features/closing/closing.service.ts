import type { AppDeps } from '../../shared/deps';
import { validationError } from '../../shared/errors';
import { businessDate } from '../../shared/utils/businessDate';
import type { ManagerSession } from '../../shared/utils/session';
import { computeDay } from '../dashboard/day.service';
import { findRestaurantById } from '../restaurants/restaurants.repository';
import { findClosingCovering, insertClosingIfNew } from './closing.repository';

export async function closeDay(deps: AppDeps, manager: ManagerSession, day: string) {
  const { db, clock, logger } = deps;
  const restaurant = await findRestaurantById(db, manager.restaurantId);
  if (day > businessDate(clock.now(), restaurant.timezone)) {
    throw validationError('This day has not started yet.');
  }

  const closing = await db.$transaction(async (tx) => {
    const { totals, shares } = await computeDay(tx, manager.restaurantId, day);
    const created = await insertClosingIfNew(
      tx,
      {
        restaurantId: manager.restaurantId,
        periodStart: day,
        periodEnd: day,
        totalCents: totals.succeeded.amountCents,
        closedBy: manager.managerId,
        closedAt: clock.now(),
      },
      shares.map(({ memberId, amountCents }) => ({ memberId, amountCents })),
    );
    if (created)
      logger.info({ event: 'day.closed', day, totalCents: totals.succeeded.amountCents }, 'Day closed');
    return findClosingCovering(tx, manager.restaurantId, day);
  });

  return { date: day, ...closing };
}
