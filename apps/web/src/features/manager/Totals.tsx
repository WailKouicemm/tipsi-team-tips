import { formatCents } from '../../shared/money';
import type { Dashboard } from '../../shared/types';

export function Totals({ totals }: { totals: Dashboard['totals'] }) {
  return (
    <section className="totals">
      <div className="card total-main">
        <div className="muted">Pourboires confirmés</div>
        <div className="big">{formatCents(totals.succeeded.amountCents)}</div>
        <div className="muted">{totals.succeeded.count} pourboire(s)</div>
      </div>
      <div className="card">
        <div className="muted">En attente</div>
        <strong>{formatCents(totals.pending.amountCents)}</strong>
        <div className="muted">{totals.pending.count} pourboire(s)</div>
      </div>
      <div className="card">
        <div className="muted">Refusés</div>
        <strong>{formatCents(totals.failed.amountCents)}</strong>
        <div className="muted">{totals.failed.count} pourboire(s)</div>
      </div>
    </section>
  );
}
