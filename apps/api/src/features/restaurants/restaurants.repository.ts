import type { PrismaClient } from '../../generated/prisma/client';

export type Restaurant = { id: string; slug: string; name: string; timezone: string };

export function findRestaurantBySlug(db: PrismaClient, slug: string): Promise<Restaurant | null> {
  return db.restaurant.findUnique({ where: { slug } });
}
