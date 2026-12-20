import { dayToDate, type Db } from '../../shared/database/prisma';

export type SavedShare = { memberId: string; displayName: string; amountCents: number };
export type Closing = { closedAt: Date; totalCents: number; shares: SavedShare[] };
type NewClosing = {
  restaurantId: string;
  periodStart: string;
  periodEnd: string;
  totalCents: number;
  closedBy: string;
  closedAt: Date;
};

export async function findClosingCovering(
  db: Db,
  restaurantId: string,
  day: string,
): Promise<Closing | null> {
  const date = dayToDate(day);
  const closing = await db.closing.findFirst({
    where: { restaurantId, periodStart: { lte: date }, periodEnd: { gte: date } },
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

// in case the period overlaps an existing closing, the database skips it (EXCLUDE constraint)
export async function insertClosingIfNew(
  db: Db,
  closing: NewClosing,
  shares: { memberId: string; amountCents: number }[],
): Promise<boolean> {
  const created = await db.closing.createManyAndReturn({
    data: [
      {
        restaurantId: closing.restaurantId,
        periodStart: dayToDate(closing.periodStart),
        periodEnd: dayToDate(closing.periodEnd),
        totalCents: closing.totalCents,
        closedBy: closing.closedBy,
        closedAt: closing.closedAt,
      },
    ],
    skipDuplicates: true,
  });
  if (created.length === 0) return false;
  await db.closingShare.createMany({
    data: shares.map((share) => ({ closingId: created[0].id, ...share })),
  });
  return true;
}
