import { useEffect, useState } from 'react';
import { apiFetch } from '../../shared/api';
import { failureLabel } from '../../shared/labels';
import { formatCents } from '../../shared/money';
import type { TipPublic } from '../../shared/types';

const POLL_EVERY_MS = 1_000;
const STOP_AFTER_MS = 60_000;

type Props = { tipId: string; onRestart: () => void };

export function TipTracker({ tipId, onRestart }: Props) {
  const [tip, setTip] = useState<TipPublic | null>(null);
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    const startedAt = Date.now();
    const timer = setInterval(async () => {
      if (Date.now() - startedAt > STOP_AFTER_MS) {
        setIsSlow(true);
        return clearInterval(timer);
      }
      try {
        const latest = await apiFetch<TipPublic>(`/public/tips/${encodeURIComponent(tipId)}`);
        setTip(latest);
        if (latest.status !== 'pending') clearInterval(timer);
      } catch {
        // in case of a network drop: we simply try again at the next tick
      }
    }, POLL_EVERY_MS);
    return () => clearInterval(timer);
  }, [tipId]);

  if (tip?.status === 'succeeded') {
    return (
      <section className="card center">
        <h2>Merci !</h2>
        <p>Votre pourboire de {formatCents(tip.amountCents)} a bien été reçu.</p>
        <button onClick={onRestart}>Laisser un autre pourboire</button>
      </section>
    );
  }

  if (tip?.status === 'failed') {
    return (
      <section className="card center">
        <h2 className="error">{failureLabel(tip.failureReason)}</h2>
        <p>Aucun montant n’a été débité.</p>
        <button className="primary" onClick={onRestart}>
          Réessayer
        </button>
      </section>
    );
  }

  return (
    <section className="card center">
      <h2>Paiement en cours…</h2>
      <p className="muted">
        {isSlow
          ? 'La confirmation prend plus de temps que prévu. Vous pouvez fermer la page.'
          : 'Quelques secondes.'}
      </p>
    </section>
  );
}
