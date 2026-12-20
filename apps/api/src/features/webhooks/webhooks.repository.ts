import type { Db } from '../../shared/database/prisma';

export async function insertWebhookEventIfNew(
  db: Db,
  event: { eventId: string; type: string; tipId: string | null; receivedAt: Date },
): Promise<boolean> {
  const result = await db.webhookEvent.createMany({ data: [event], skipDuplicates: true });
  return result.count === 1;
}
