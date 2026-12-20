import {
  PaymentProviderError,
  type Payment,
  type PaymentProviderErrorKind,
} from '../../payments/paymentProvider';
import type { AppDeps } from '../../shared/deps';
import { insertTipEvent } from './tipEvents.repository';
import { setProviderPaymentId, type Tip } from './tips.repository';
import { transitionTip } from './transition.service';

const FAILURE_REASON_BY_KIND: Partial<Record<PaymentProviderErrorKind, string>> = {
  unreachable: 'provider_unavailable',
  rejected: 'provider_rejected',
};

export async function submitPayment(
  deps: AppDeps,
  tip: Tip,
  paymentMethod?: string,
  requestId?: string,
): Promise<void> {
  const { db, paymentProvider, clock, logger } = deps;
  let payment: Payment;
  try {
    payment = await paymentProvider.createPayment({
      idempotencyKey: tip.id,
      reference: tip.id,
      amountCents: tip.amountCents,
      currency: tip.currency,
      paymentMethod,
      requestId,
    });
  } catch (err) {
    if (err instanceof PaymentProviderError) return handleProviderError(deps, tip, err);
    throw err;
  }

  await db.$transaction(async (tx) => {
    await setProviderPaymentId(tx, tip.id, payment.id, clock.now());
    await insertTipEvent(tx, tip.id, 'provider_responded', { paymentId: payment.id }, clock.now());
  });
  logger.info(
    { event: 'provider.payment_created', tipId: tip.id, paymentId: payment.id },
    'Payment created at the provider',
  );
}

async function handleProviderError(deps: AppDeps, tip: Tip, err: PaymentProviderError): Promise<void> {
  const { db, clock, logger } = deps;
  const context = { tipId: tip.id, kind: err.kind, httpStatus: err.httpStatus, error: err.message };

  const reason = FAILURE_REASON_BY_KIND[err.kind];
  if (reason) {
    logger[err.kind === 'rejected' ? 'error' : 'warn'](
      { event: `provider.${err.kind}`, ...context },
      'Payment failed',
    );
    await db.$transaction((tx) =>
      transitionTip(tx, deps, { tipId: tip.id, to: 'failed', reason, source: 'provider_call' }),
    );
    return;
  }

  // in case the provider charged anyway: the tip stays pending, reconciliation will decide
  const timedOut = err.kind === 'timeout';
  logger.warn(
    { event: timedOut ? 'provider.timeout' : 'provider.server_error', ...context },
    'Uncertain provider answer',
  );
  const data = { httpStatus: err.httpStatus ?? null };
  await insertTipEvent(db, tip.id, timedOut ? 'provider_timeout' : 'provider_error', data, clock.now());
}
