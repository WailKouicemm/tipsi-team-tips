import type { AppDeps } from '../../shared/deps';
import { reconcilePendingTips } from './reconciliation.service';

export function startReconciliationJob(deps: AppDeps): () => void {
  const timer = setInterval(() => {
    reconcilePendingTips(deps).catch((err) =>
      deps.logger.error({ err, event: 'reconcile.failed' }, 'Reconciliation failed'),
    );
  }, deps.config.RECONCILE_INTERVAL_MS);
  return () => clearInterval(timer);
}
