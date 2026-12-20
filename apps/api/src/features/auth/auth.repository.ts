import type { Db } from '../../shared/database/prisma';

export function findManagerByUsername(db: Db, username: string) {
  return db.manager.findUnique({ where: { username }, include: { restaurant: true } });
}

export function findManagerById(db: Db, id: string) {
  return db.manager.findUnique({ where: { id }, include: { restaurant: true } });
}
