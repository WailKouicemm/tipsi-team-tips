import { formatCents } from '../../shared/money';
import type { Dashboard } from '../../shared/types';

export function Shares({ shares, unallocatedCents }: Pick<Dashboard, 'shares' | 'unallocatedCents'>) {
  const total = shares.reduce((sum, share) => sum + share.amountCents, 0);

  return (
    <section className="card">
      <h2>Part de chacun</h2>
      {shares.length === 0 ? (
        <p className="empty">
          {unallocatedCents > 0
            ? `${formatCents(unallocatedCents)} à répartir : cochez l’équipe présente.`
            : 'Rien à répartir pour l’instant.'}
        </p>
      ) : (
        <>
          <p className="muted">
            {formatCents(total)} partagés entre {shares.length} personne(s)
          </p>
          <table>
            <tbody>
              {shares.map((share) => (
                <tr key={share.memberId}>
                  <td>{share.displayName}</td>
                  <td className="amount">
                    <strong>{formatCents(share.amountCents)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
