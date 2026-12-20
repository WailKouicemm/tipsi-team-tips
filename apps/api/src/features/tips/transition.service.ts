import type { Clock } from '../../shared/clock';
import type { Tx } from '../../shared/database/prisma';
import type { Logger } from '../../shared/logger';
import { insertTipEvent } from './tipEvents.repository';
import type { FinalStatus } from './tips.domain';
import { updateStatusIfPending } from './tips.repository';

export type TransitionSource = 'provider_call' | 'webhook' | 'reconciliation';

export type TipTransition = {
  tipId: string;
  to: FinalStatus;
  reason: string | null;
  source: TransitionSource;
};

export async function transitionTip(
  tx: Tx,
  deps: { clock: Clock; logger: Logger },
  change: TipTransition,
): Promise<boolean> {
  const now = deps.clock.now();
  const changed = await updateStatusIfPending(tx, change.tipId, change.to, change.reason, now);
  if (!changed) return false;

  const data = { from: 'pending', to: change.to, reason: change.reason, source: change.source };
  const eventType = change.source === 'reconciliation' ? 'reconciled' : 'status_changed';
  await insertTipEvent(tx, change.tipId, eventType, data, now);
  deps.logger.info({ event: `tip.${change.to}`, tipId: change.tipId, ...data }, `Tip ${change.to}`);
  return true;
}
