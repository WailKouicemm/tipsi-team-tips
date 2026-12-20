import type { PaymentEvent } from '../../payments/paymentProvider';
import type { Tx } from '../../shared/database/prisma';
import type { AppDeps } from '../../shared/deps';
import { isUuid } from '../../shared/utils/uuid';
import { insertTipEvent } from '../tips/tipEvents.repository';
import { lockTipById } from '../tips/tips.repository';
import { transitionTip } from '../tips/transition.service';
import { insertWebhookEventIfNew } from './webhooks.repository';

export async function applyPaymentEvent(tx: Tx, deps: AppDeps, event: PaymentEvent): Promise<void> {
  const now = deps.clock.now();
  const tip = isUuid(event.reference) ? await lockTipById(tx, event.reference) : null;
  if (!tip) return;

  // in case of two copies at the same time: the second one waited on the lock and finds the first one here
  const isNew = await insertWebhookEventIfNew(tx, {
    eventId: event.eventId,
    type: event.type,
    tipId: tip.id,
    receivedAt: now,
  });
  if (!isNew) {
    await insertTipEvent(tx, tip.id, 'webhook_duplicate_ignored', { eventId: event.eventId }, now);
    deps.logger.info(
      { event: 'webhook.duplicate_ignored', eventId: event.eventId, tipId: tip.id },
      'Duplicate webhook',
    );
    return;
  }

  const received = { eventId: event.eventId, type: event.type, paymentId: event.paymentId };
  await insertTipEvent(tx, tip.id, 'webhook_received', received, now);

  const reason = event.to === 'failed' ? (event.failureReason ?? 'card_declined') : null;
  await transitionTip(tx, deps, { tipId: tip.id, to: event.to, reason, source: 'webhook' });
}
