import type { Deps } from '../../shared/deps';
import { newId } from '../../shared/ids';
import type { Payment, Simulate, WebhookEvent } from '../../shared/types';
import { decide } from './payments.domain';

export async function decideAndNotify(
  payment: Payment,
  simulate: Simulate | undefined,
  deps: Deps,
): Promise<void> {
  const { config, store, random, sleep, sendWebhook } = deps;
  const log = deps.logger.child({ paymentId: payment.id, reference: payment.reference });

  await sleep(between(config.DECISION_MIN_MS, config.DECISION_MAX_MS, random()));

  const decision = decide(simulate, config.FAILURE_RATE, random());
  payment.status = decision.status;
  payment.failureReason = decision.failureReason;

  const event: WebhookEvent = {
    id: newId('evt'),
    type: decision.status === 'succeeded' ? 'payment.succeeded' : 'payment.failed',
    created: Math.floor(Date.now() / 1000),
    data: {
      paymentId: payment.id,
      reference: payment.reference,
      amountCents: payment.amountCents,
      currency: payment.currency,
      failureReason: payment.failureReason,
    },
  };
  store.saveLastEvent(event);
  log.info(
    {
      event: 'payment.decided',
      status: payment.status,
      failureReason: payment.failureReason,
      eventId: event.id,
    },
    'Payment decided',
  );

  const delivered = await sendWebhook(event);

  if (delivered && random() < config.DUPLICATE_RATE) {
    await sleep(between(2000, 3000, random()));
    const duplicateDelivered = await sendWebhook(event);
    log.info(
      { event: 'webhook.duplicate_sent', eventId: event.id, delivered: duplicateDelivered },
      'Deliberate duplicate sent',
    );
  }
}

function between(min: number, max: number, random: number): number {
  return Math.round(min + random * (max - min));
}
