import type { Db } from '../../shared/database/prisma';

export type Restaurant = { id: string; slug: string; name: string; timezone: string };

export function findRestaurantBySlug(db: Db, slug: string): Promise<Restaurant | null> {
  return db.restaurant.findUnique({ where: { slug } });
}

export function findRestaurantById(db: Db, id: string) {
  return db.restaurant.findUniqueOrThrow({ where: { id } });
}
