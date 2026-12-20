import { Fragment, useState } from 'react';
import { formatTime, STATUS_LABELS } from '../../shared/labels';
import { formatCents } from '../../shared/money';
import type { Tip } from '../../shared/types';
import { TipHistory } from './TipHistory';

type Props = { tips: Tip[]; timeZone: string; token: string };

export function TipList({ tips, timeZone, token }: Props) {
  const [openTipId, setOpenTipId] = useState<string | null>(null);

  return (
    <section className="card">
      <h2>Pourboires de la journée</h2>
      {tips.length === 0 ? (
        <p className="empty">Aucun pourboire ce jour-là.</p>
      ) : (
        <>
          <p className="muted">Touchez une ligne pour voir son historique.</p>
          <table>
            <tbody>
              {tips.map((tip) => (
                <Fragment key={tip.id}>
                  <tr
                    className="clickable"
                    onClick={() => setOpenTipId(openTipId === tip.id ? null : tip.id)}
                  >
                    <td>{formatTime(tip.createdAt, timeZone)}</td>
                    <td>{formatCents(tip.amountCents)}</td>
                    <td className="amount">
                      <span className={`badge badge-${tip.status}`}>{STATUS_LABELS[tip.status]}</span>
                    </td>
                  </tr>
                  {openTipId === tip.id && (
                    <tr>
                      <td colSpan={3}>
                        <TipHistory tipId={tip.id} timeZone={timeZone} token={token} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
