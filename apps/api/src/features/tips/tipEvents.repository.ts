import type { Prisma } from '../../generated/prisma/client';
import type { Db } from '../../shared/database/prisma';

export type TipEventType =
  | 'created'
  | 'provider_requested'
  | 'provider_responded'
  | 'provider_timeout'
  | 'provider_error'
  | 'webhook_received'
  | 'webhook_duplicate_ignored'
  | 'status_changed'
  | 'anomaly'
  | 'reconciled';

export async function insertTipEvent(
  db: Db,
  tipId: string,
  type: TipEventType,
  data: Record<string, unknown>,
  at: Date,
): Promise<void> {
  await db.tipEvent.create({ data: { tipId, type, data: data as Prisma.InputJsonObject, createdAt: at } });
}

export async function listTipEvents(db: Db, tipId: string) {
  const rows = await db.tipEvent.findMany({ where: { tipId }, orderBy: { id: 'asc' } });
  return rows.map((row) => ({
    id: Number(row.id),
    type: row.type as TipEventType,
    data: row.data,
    createdAt: row.createdAt,
  }));
}
