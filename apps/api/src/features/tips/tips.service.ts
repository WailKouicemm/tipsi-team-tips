import { createHash, randomUUID } from 'node:crypto';
import type { AppDeps } from '../../shared/deps';
import { businessDate } from '../../shared/utils/businessDate';
import { getRestaurantOrThrow } from '../restaurants/restaurants.service';
import { insertTipEvent } from './tipEvents.repository';
import { insertTip } from './tips.repository';
import { toTipPublic, type TipPublic } from './tips.views';

export type CreateTipInput = { slug: string; idempotencyKey: string; amountCents: number };

export async function createTip(deps: AppDeps, input: CreateTipInput): Promise<TipPublic> {
  const { db, clock, logger } = deps;
  const restaurant = await getRestaurantOrThrow(db, input.slug);
  const requestHash = createHash('sha256')
    .update(JSON.stringify({ amountCents: input.amountCents }))
    .digest('hex');
  const now = clock.now();

  const tip = await db.$transaction(async (tx) => {
    const created = await insertTip(tx, {
      id: randomUUID(),
      restaurantId: restaurant.id,
      amountCents: input.amountCents,
      idempotencyKey: input.idempotencyKey,
      requestHash,
      businessDate: businessDate(now, restaurant.timezone),
      now,
    });
    await insertTipEvent(tx, created.id, 'created', { amountCents: created.amountCents }, now);
    return created;
  });

  logger.info({ event: 'tip.created', tipId: tip.id, amountCents: tip.amountCents }, 'Tip created');
  return toTipPublic(tip);
}
