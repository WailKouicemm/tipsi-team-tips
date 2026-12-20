import { STATUS_LABELS } from '../../shared/labels';
import { formatCents } from '../../shared/money';
import type { Dashboard } from '../../shared/types';

const ORDER = ['succeeded', 'pending', 'failed'] as const;

export function Totals({ totals }: { totals: Dashboard['totals'] }) {
  return (
    <section className="card">
      <h2>Pourboires du jour</h2>
      <div className="row">
        {ORDER.map((status) => (
          <div key={status}>
            <div className="muted">{STATUS_LABELS[status]}</div>
            <strong>{formatCents(totals[status].amountCents)}</strong>
            <div className="muted">{totals[status].count} pourboire(s)</div>
          </div>
        ))}
      </div>
    </section>
  );
}
