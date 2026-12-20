import type { Tip as TipRow } from '../../generated/prisma/client';
import { dateToDay, dayToDate, type Db } from '../../shared/database/prisma';
import type { TipStatus } from './tips.domain';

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

export async function insertTip(db: Db, tip: NewTip): Promise<Tip> {
  const row = await db.tip.create({
    data: {
      id: tip.id,
      restaurantId: tip.restaurantId,
      amountCents: tip.amountCents,
      idempotencyKey: tip.idempotencyKey,
      requestHash: tip.requestHash,
      businessDate: dayToDate(tip.businessDate),
      createdAt: tip.now,
      updatedAt: tip.now,
    },
  });
  return toTip(row);
}
