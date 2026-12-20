import { PaymentProviderError } from '../../payments/paymentProvider';
import type { AppDeps } from '../../shared/deps';
import { amountMismatch } from '../../shared/utils/money';
import type { FinalStatus } from '../tips/tips.domain';
import { listPendingTipsCreatedBefore, setProviderPaymentId, type Tip } from '../tips/tips.repository';
import { transitionTip } from '../tips/transition.service';

const BATCH_SIZE = 100;
const NOT_SUBMITTED_AFTER_MS = 5 * 60_000;

let isRunning = false;

export async function reconcilePendingTips(deps: AppDeps): Promise<number | null> {
  if (isRunning) return null;
  isRunning = true;
  try {
    const before = new Date(deps.clock.now().getTime() - deps.config.RECONCILE_AFTER_MS);
    const tips = await listPendingTipsCreatedBefore(deps.db, before, BATCH_SIZE);
    for (const tip of tips) await reconcileTipSafely(deps, tip);
    return tips.length;
  } finally {
    isRunning = false;
  }
}

async function reconcileTipSafely(deps: AppDeps, tip: Tip): Promise<void> {
  try {
    await reconcileTip(deps, tip);
  } catch (err) {
    if (err instanceof PaymentProviderError) {
      deps.logger.warn(
        { event: 'reconcile.provider_unavailable', tipId: tip.id, kind: err.kind },
        'Will retry',
      );
    } else {
      deps.logger.error({ err, event: 'reconcile.error', tipId: tip.id }, 'Reconciliation error');
    }
  }
}

async function reconcileTip(deps: AppDeps, tip: Tip): Promise<void> {
  const { paymentProvider, clock, logger } = deps;
  const ageMs = clock.now().getTime() - tip.createdAt.getTime();
  const payment = tip.providerPaymentId
    ? await paymentProvider.getPayment(tip.providerPaymentId)
    : await paymentProvider.findPaymentByReference(tip.id);

  if (!payment) {
    if (tip.providerPaymentId) return closeTip(deps, tip, 'failed', 'provider_lost', null);
    if (ageMs > NOT_SUBMITTED_AFTER_MS) return closeTip(deps, tip, 'failed', 'not_submitted', null);
    return;
  }
  if (amountMismatch(tip, payment.amountCents, payment.currency)) {
    const expected = { amountCents: tip.amountCents, currency: tip.currency };
    const received = { amountCents: payment.amountCents, currency: payment.currency };
    logger.error(
      {
        event: 'tip.anomaly',
        reason: 'amount_mismatch',
        tipId: tip.id,
        source: 'reconciliation',
        expected,
        received,
      },
      'Tip anomaly',
    );
    return;
  }
  if (payment.status === 'pending') return;

  const reason = payment.status === 'failed' ? (payment.failureReason ?? 'card_declined') : null;
  await closeTip(deps, tip, payment.status, reason, payment.id);
}

async function closeTip(
  deps: AppDeps,
  tip: Tip,
  to: FinalStatus,
  reason: string | null,
  paymentId: string | null,
) {
  await deps.db.$transaction(async (tx) => {
    if (paymentId) await setProviderPaymentId(tx, tip.id, paymentId, deps.clock.now());
    await transitionTip(tx, deps, { tipId: tip.id, to, reason, source: 'reconciliation' });
  });
}
