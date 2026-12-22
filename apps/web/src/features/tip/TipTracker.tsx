import { useEffect, useState } from 'react';
import { apiFetch, ApiError } from '../../shared/api';
import { failureLabel } from '../../shared/labels';
import { formatCents } from '../../shared/money';
import type { TipPublic } from '../../shared/types';
import { isTrackingSlow, nextPollDelayMs } from './tipPolling';

type Props = { tipId: string; onRestart: () => void };

export function TipTracker({ tipId, onRestart }: Props) {
  const [tip, setTip] = useState<TipPublic | null>(null);
  const [isSlow, setIsSlow] = useState(false);
  const [isNotFound, setIsNotFound] = useState(false);

  useEffect(() => {
    const startedAt = Date.now();
    let isActive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function checkStatus() {
      try {
        const latest = await apiFetch<TipPublic>(`/public/tips/${encodeURIComponent(tipId)}`);
        if (!isActive) return;
        setTip(latest);
        if (latest.status !== 'pending') return;
      } catch (err) {
        if (!isActive) return;
        if (err instanceof ApiError && err.status === 404) return setIsNotFound(true);
        // in case of a network drop: we simply check again later
      }
      const elapsedMs = Date.now() - startedAt;
      setIsSlow(isTrackingSlow(elapsedMs));
      timer = setTimeout(checkStatus, nextPollDelayMs(elapsedMs));
    }

    void checkStatus();
    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [tipId]);

  if (isNotFound) {
    return (
      <section className="card center">
        <h2>Pourboire introuvable</h2>
        <p className="muted">Ce lien ne correspond à aucun pourboire.</p>
        <button className="primary" onClick={onRestart}>
          Laisser un pourboire
        </button>
      </section>
    );
  }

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
          ? 'La confirmation prend plus de temps que prévu. Vous pouvez fermer la page et revenir plus tard avec le même lien.'
          : 'Quelques secondes.'}
      </p>
    </section>
  );
}
