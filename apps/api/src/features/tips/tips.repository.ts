import type { Tip as TipRow } from '../../generated/prisma/client';
import { dateToDay, dayToDate, type Db } from '../../shared/database/prisma';
import type { FinalStatus, TipStatus } from './tips.domain';

export type Tip = {
  id: string;
  restaurantId: string;
  amountCents: number;
  currency: string;
  status: TipStatus;
  failureReason: string | null;
  idempotencyKey: string;
  requestHash: string;
  providerPaymentId: string | null;
  businessDate: string;
  createdAt: Date;
  updatedAt: Date;
};

export type NewTip = {
  id: string;
  restaurantId: string;
  amountCents: number;
  idempotencyKey: string;
  requestHash: string;
  businessDate: string;
  now: Date;
};

function toTip(row: TipRow): Tip {
  return { ...row, status: row.status as TipStatus, businessDate: dateToDay(row.businessDate) };
}

export async function insertTipIfNew(db: Db, tip: NewTip): Promise<Tip | null> {
  const rows = await db.tip.createManyAndReturn({
    data: [
      {
        id: tip.id,
        restaurantId: tip.restaurantId,
        amountCents: tip.amountCents,
        idempotencyKey: tip.idempotencyKey,
        requestHash: tip.requestHash,
        businessDate: dayToDate(tip.businessDate),
        createdAt: tip.now,
        updatedAt: tip.now,
      },
    ],
    skipDuplicates: true,
  });
  return rows[0] ? toTip(rows[0]) : null;
}

export async function listTipsForDay(db: Db, restaurantId: string, date: string): Promise<Tip[]> {
  const rows = await db.tip.findMany({
    where: { restaurantId, businessDate: dayToDate(date) },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  return rows.map(toTip);
}

export async function findTipById(db: Db, id: string): Promise<Tip | null> {
  const row = await db.tip.findUnique({ where: { id } });
  return row ? toTip(row) : null;
}

export async function listPendingTipsCreatedBefore(db: Db, before: Date, limit: number): Promise<Tip[]> {
  const rows = await db.tip.findMany({
    where: { status: 'pending', createdAt: { lt: before } },
    orderBy: { createdAt: 'asc' },
    take: limit,
  });
  return rows.map(toTip);
}

export async function lockTipById(db: Db, id: string): Promise<Tip | null> {
  // Prisma cannot write FOR UPDATE: the row stays locked until the transaction ends
  await db.$queryRaw`SELECT id FROM tips WHERE id = ${id}::uuid FOR UPDATE`;
  return findTipById(db, id);
}

export async function updateStatusIfPending(
  db: Db,
  tipId: string,
  status: FinalStatus,
  failureReason: string | null,
  now: Date,
): Promise<boolean> {
  const result = await db.tip.updateMany({
    where: { id: tipId, status: 'pending' },
    data: { status, failureReason, updatedAt: now },
  });
  return result.count === 1;
}

export async function setProviderPaymentId(
  db: Db,
  tipId: string,
  paymentId: string,
  now: Date,
): Promise<void> {
  await db.tip.updateMany({
    where: { id: tipId, providerPaymentId: null },
    data: { providerPaymentId: paymentId, updatedAt: now },
  });
}

export async function findTipByIdempotencyKey(
  db: Db,
  restaurantId: string,
  idempotencyKey: string,
): Promise<Tip | null> {
  const row = await db.tip.findUnique({
    where: { restaurantId_idempotencyKey: { restaurantId, idempotencyKey } },
  });
  return row ? toTip(row) : null;
}
