import type { PaymentEvent } from '../../payments/paymentProvider';
import type { Tx } from '../../shared/database/prisma';
import type { AppDeps } from '../../shared/deps';
import { isUuid } from '../../shared/utils/uuid';
import { insertTipEvent } from '../tips/tipEvents.repository';
import { lockTipById } from '../tips/tips.repository';
import { transitionTip } from '../tips/transition.service';

export async function applyPaymentEvent(tx: Tx, deps: AppDeps, event: PaymentEvent): Promise<void> {
  const now = deps.clock.now();
  const tip = isUuid(event.reference) ? await lockTipById(tx, event.reference) : null;
  if (!tip) return;

  const received = { eventId: event.eventId, type: event.type, paymentId: event.paymentId };
  await insertTipEvent(tx, tip.id, 'webhook_received', received, now);

  const reason = event.to === 'failed' ? (event.failureReason ?? 'card_declined') : null;
  await transitionTip(tx, deps, { tipId: tip.id, to: event.to, reason, source: 'webhook' });
}
