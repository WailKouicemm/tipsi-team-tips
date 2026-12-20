import { formatCents } from '../../shared/money';
import type { Dashboard } from '../../shared/types';

export function Shares({ shares, unallocatedCents }: Pick<Dashboard, 'shares' | 'unallocatedCents'>) {
  return (
    <section className="card">
      <h2>Répartition</h2>
      {shares.length === 0 ? (
        <p className="muted">Cochez l’équipe présente pour répartir {formatCents(unallocatedCents)}.</p>
      ) : (
        <table>
          <tbody>
            {shares.map((share) => (
              <tr key={share.memberId}>
                <td>{share.displayName}</td>
                <td className="amount">{formatCents(share.amountCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="muted">Seuls les pourboires confirmés sont répartis, à parts égales, au centime près.</p>
    </section>
  );
}
