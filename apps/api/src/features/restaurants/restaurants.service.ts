import type { PrismaClient } from '../../generated/prisma/client';
import type { AppDeps } from '../../shared/deps';
import { notFound } from '../../shared/errors';
import { CURRENCY, MAX_AMOUNT_CENTS, MIN_AMOUNT_CENTS, PRESET_AMOUNTS_CENTS } from '../../shared/utils/money';
import { findRestaurantBySlug, type Restaurant } from './restaurants.repository';

export async function getRestaurantOrThrow(db: PrismaClient, slug: string): Promise<Restaurant> {
  const restaurant = await findRestaurantBySlug(db, slug);
  if (!restaurant) throw notFound('Restaurant not found.');
  return restaurant;
}

export async function getPublicRestaurant(deps: AppDeps, slug: string) {
  const restaurant = await getRestaurantOrThrow(deps.db, slug);
  return {
    slug: restaurant.slug,
    name: restaurant.name,
    currency: CURRENCY,
    presetAmountsCents: PRESET_AMOUNTS_CENTS,
    minAmountCents: MIN_AMOUNT_CENTS,
    maxAmountCents: MAX_AMOUNT_CENTS,
    demoMode: deps.config.DEMO_MODE,
  };
}
