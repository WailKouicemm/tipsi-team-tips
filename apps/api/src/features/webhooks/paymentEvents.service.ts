import type { PaymentEvent } from '../../payments/paymentProvider';
import type { Tx } from '../../shared/database/prisma';
import type { AppDeps } from '../../shared/deps';
import { amountMismatch } from '../../shared/utils/money';
import { isUuid } from '../../shared/utils/uuid';
import { insertTipEvent } from '../tips/tipEvents.repository';
import { lockTipById, setProviderPaymentId } from '../tips/tips.repository';
import { transitionTip } from '../tips/transition.service';
import { insertWebhookEventIfNew } from './webhooks.repository';

export async function applyPaymentEvent(tx: Tx, deps: AppDeps, event: PaymentEvent): Promise<void> {
  const { clock, logger } = deps;
  const now = clock.now();
  const context = {
    eventId: event.eventId,
    type: event.type,
    paymentId: event.paymentId,
    tipId: event.reference,
  };
  const tip = isUuid(event.reference) ? await lockTipById(tx, event.reference) : null;

  // in case of two copies at the same time: the second one waited on the lock and finds the first one here
  const isNew = await insertWebhookEventIfNew(tx, {
    eventId: event.eventId,
    type: event.type,
    tipId: tip?.id ?? null,
    receivedAt: now,
  });
  if (!isNew) {
    if (tip) await insertTipEvent(tx, tip.id, 'webhook_duplicate_ignored', { eventId: event.eventId }, now);
    logger.info({ event: 'webhook.duplicate_ignored', ...context }, 'Duplicate webhook');
    return;
  }
  if (!tip) {
    logger.warn({ event: 'webhook.orphan', ...context }, 'Webhook with no matching tip');
    return;
  }

  const received = { eventId: event.eventId, type: event.type, paymentId: event.paymentId };
  await insertTipEvent(tx, tip.id, 'webhook_received', received, now);

  if (amountMismatch(tip, event.amountCents, event.currency)) {
    return reportAnomaly(tx, deps, tip.id, {
      reason: 'amount_mismatch',
      eventId: event.eventId,
      expected: { amountCents: tip.amountCents, currency: tip.currency },
      received: { amountCents: event.amountCents, currency: event.currency },
    });
  }
  // in case the webhook arrived before the answer to our call
  if (!tip.providerPaymentId) await setProviderPaymentId(tx, tip.id, event.paymentId, now);

  if (tip.status !== 'pending') {
    if (tip.status !== event.to) {
      await reportAnomaly(tx, deps, tip.id, {
        reason: 'contradicting_status',
        eventId: event.eventId,
        current: tip.status,
        received: event.to,
      });
    }
    return;
  }

  const reason = event.to === 'failed' ? (event.failureReason ?? 'card_declined') : null;
  await transitionTip(tx, deps, { tipId: tip.id, to: event.to, reason, source: 'webhook' });
}

async function reportAnomaly(tx: Tx, deps: AppDeps, tipId: string, details: Record<string, unknown>) {
  await insertTipEvent(tx, tipId, 'anomaly', details, deps.clock.now());
  deps.logger.error({ event: 'tip.anomaly', tipId, ...details }, 'Tip anomaly');
}
