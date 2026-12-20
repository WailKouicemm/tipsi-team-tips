import type { AppDeps } from '../../shared/deps';
import { insertTipEvent } from './tipEvents.repository';
import { setProviderPaymentId, type Tip } from './tips.repository';

export async function submitPayment(deps: AppDeps, tip: Tip, requestId?: string): Promise<void> {
  const { db, paymentProvider, clock, logger } = deps;
  const payment = await paymentProvider.createPayment({
    idempotencyKey: tip.id,
    reference: tip.id,
    amountCents: tip.amountCents,
    currency: tip.currency,
    requestId,
  });

  await db.$transaction(async (tx) => {
    await setProviderPaymentId(tx, tip.id, payment.id, clock.now());
    await insertTipEvent(tx, tip.id, 'provider_responded', { paymentId: payment.id }, clock.now());
  });
  logger.info(
    { event: 'provider.payment_created', tipId: tip.id, paymentId: payment.id },
    'Payment created at the provider',
  );
}
