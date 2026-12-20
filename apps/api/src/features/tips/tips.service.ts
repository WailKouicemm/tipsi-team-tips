import { createHash, randomUUID } from 'node:crypto';
import type { AppDeps } from '../../shared/deps';
import { idempotencyKeyReused, notFound } from '../../shared/errors';
import { businessDate } from '../../shared/utils/businessDate';
import { isUuid } from '../../shared/utils/uuid';
import { getRestaurantOrThrow } from '../restaurants/restaurants.service';
import { submitPayment } from './paymentSubmission.service';
import { insertTipEvent } from './tipEvents.repository';
import { findTipById, findTipByIdempotencyKey, insertTipIfNew } from './tips.repository';
import { toTipPublic, type TipPublic } from './tips.views';

export type CreateTipInput = {
  slug: string;
  idempotencyKey: string;
  amountCents: number;
  paymentMethod?: string;
  requestId?: string;
};

export async function createTip(
  deps: AppDeps,
  input: CreateTipInput,
): Promise<{ tip: TipPublic; replayed: boolean }> {
  const { db, clock, logger } = deps;
  const restaurant = await getRestaurantOrThrow(db, input.slug);
  const requestHash = createHash('sha256')
    .update(JSON.stringify({ amountCents: input.amountCents, paymentMethod: input.paymentMethod }))
    .digest('hex');
  const now = clock.now();

  const created = await db.$transaction(async (tx) => {
    const tip = await insertTipIfNew(tx, {
      id: randomUUID(),
      restaurantId: restaurant.id,
      amountCents: input.amountCents,
      idempotencyKey: input.idempotencyKey,
      requestHash,
      businessDate: businessDate(now, restaurant.timezone),
      now,
    });
    if (tip) {
      await insertTipEvent(tx, tip.id, 'created', { amountCents: tip.amountCents }, now);
      await insertTipEvent(tx, tip.id, 'provider_requested', {}, now);
    }
    return tip;
  });

  if (!created) {
    const existing = await findTipByIdempotencyKey(db, restaurant.id, input.idempotencyKey);
    if (!existing) throw new Error('Key already used, but tip not found');
    if (existing.requestHash !== requestHash) {
      logger.warn(
        { event: 'tip.idempotency_key_reused', tipId: existing.id },
        'Key reused for another request',
      );
      throw idempotencyKeyReused();
    }
    return { tip: toTipPublic(existing), replayed: true };
  }

  logger.info({ event: 'tip.created', tipId: created.id, amountCents: created.amountCents }, 'Tip created');
  await submitPayment(deps, created, input.paymentMethod, input.requestId);
  const fresh = await findTipById(db, created.id);
  return { tip: toTipPublic(fresh ?? created), replayed: false };
}

export async function getPublicTip(deps: AppDeps, tipId: string): Promise<TipPublic> {
  // in case the id is not a UUID: PostgreSQL would refuse the query
  const tip = isUuid(tipId) ? await findTipById(deps.db, tipId) : null;
  if (!tip) throw notFound('Tip not found.');
  return toTipPublic(tip);
}
