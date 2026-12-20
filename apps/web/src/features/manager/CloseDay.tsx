import { useState } from 'react';
import { formatTime } from '../../shared/labels';
import { formatCents } from '../../shared/money';
import type { Dashboard } from '../../shared/types';

type Props = { dashboard: Dashboard; isSaving: boolean; onClose: () => void };

export function CloseDay({ dashboard, isSaving, onClose }: Props) {
  const [isConfirming, setIsConfirming] = useState(false);
  const { closing, confirmedAfterClosingCents, restaurant } = dashboard;

  if (closing) {
    return (
      <section className="card closed">
        <strong>Journée clôturée à {formatTime(closing.closedAt, restaurant.timezone)}</strong>
        <p className="muted">Les parts sont enregistrées et ne changent plus.</p>
        {confirmedAfterClosingCents > 0 && (
          <p>{formatCents(confirmedAfterClosingCents)} confirmés après la clôture, à répartir à part.</p>
        )}
      </section>
    );
  }

  return (
    <section className="card">
      {isConfirming ? (
        <>
          <p>
            Clôturer la journée ? Les parts actuelles seront enregistrées et la présence ne pourra plus
            changer.
          </p>
          <div className="row">
            <button onClick={() => setIsConfirming(false)}>Annuler</button>
            <button className="primary" disabled={isSaving} onClick={onClose}>
              Confirmer la clôture
            </button>
          </div>
        </>
      ) : (
        <button className="primary" onClick={() => setIsConfirming(true)}>
          Clôturer la journée
        </button>
      )}
    </section>
  );
}
