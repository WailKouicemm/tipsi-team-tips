import type { AppDeps } from '../../shared/deps';
import type { FinalStatus } from '../tips/tips.domain';
import { listPendingTipsCreatedBefore, setProviderPaymentId, type Tip } from '../tips/tips.repository';
import { transitionTip } from '../tips/transition.service';

const BATCH_SIZE = 100;
const NOT_SUBMITTED_AFTER_MS = 5 * 60_000;

export async function reconcilePendingTips(deps: AppDeps): Promise<number> {
  const before = new Date(deps.clock.now().getTime() - deps.config.RECONCILE_AFTER_MS);
  const tips = await listPendingTipsCreatedBefore(deps.db, before, BATCH_SIZE);
  for (const tip of tips) await reconcileTip(deps, tip);
  return tips.length;
}

async function reconcileTip(deps: AppDeps, tip: Tip): Promise<void> {
  const { paymentProvider, clock } = deps;
  const ageMs = clock.now().getTime() - tip.createdAt.getTime();
  const payment = tip.providerPaymentId
    ? await paymentProvider.getPayment(tip.providerPaymentId)
    : await paymentProvider.findPaymentByReference(tip.id);
  if (!payment) {
    if (tip.providerPaymentId) return closeTip(deps, tip, 'failed', 'provider_lost', null);
    if (ageMs > NOT_SUBMITTED_AFTER_MS) return closeTip(deps, tip, 'failed', 'not_submitted', null);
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
