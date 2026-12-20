import { dayToDate, type Db } from '../../shared/database/prisma';

export type SavedShare = { memberId: string; displayName: string; amountCents: number };
export type Closing = { closedAt: Date; totalCents: number; shares: SavedShare[] };

export async function findClosing(db: Db, restaurantId: string, day: string): Promise<Closing | null> {
  const closing = await db.dayClosing.findUnique({
    where: { restaurantId_businessDate: { restaurantId, businessDate: dayToDate(day) } },
    include: { shares: { include: { member: true }, orderBy: { member: { displayName: 'asc' } } } },
  });
  if (!closing) return null;
  return {
    closedAt: closing.closedAt,
    totalCents: closing.totalCents,
    shares: closing.shares.map((share) => ({
      memberId: share.memberId,
      displayName: share.member.displayName,
      amountCents: share.amountCents,
    })),
  };
}

export async function insertClosingIfNew(
  db: Db,
  closing: { restaurantId: string; day: string; totalCents: number; closedBy: string; closedAt: Date },
  shares: { memberId: string; amountCents: number }[],
): Promise<boolean> {
  const businessDate = dayToDate(closing.day);
  const { count } = await db.dayClosing.createMany({
    data: [
      {
        restaurantId: closing.restaurantId,
        businessDate,
        totalCents: closing.totalCents,
        closedBy: closing.closedBy,
        closedAt: closing.closedAt,
      },
    ],
    skipDuplicates: true,
  });
  if (count === 0) return false;
  await db.dayShare.createMany({
    data: shares.map((share) => ({ restaurantId: closing.restaurantId, businessDate, ...share })),
  });
  return true;
}
