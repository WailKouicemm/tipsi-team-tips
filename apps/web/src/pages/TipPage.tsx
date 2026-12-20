import { useEffect, useState } from 'react';
import { apiFetch } from '../shared/api';
import { errorLabel } from '../shared/labels';
import { TipForm } from '../features/tip/TipForm';
import { TipTracker } from '../features/tip/TipTracker';
import type { Restaurant } from '../shared/types';

export function TipPage({ slug }: { slug: string }) {
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tipId, setTipId] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<Restaurant>(`/public/restaurants/${encodeURIComponent(slug)}`)
      .then(setRestaurant)
      .catch((err) => setError(errorLabel(err)));
  }, [slug]);

  if (error) {
    return (
      <main className="page">
        <p className="error">{error}</p>
      </main>
    );
  }
  if (!restaurant) return <main className="page muted">Chargement…</main>;

  return (
    <main className="page">
      <h1>{restaurant.name}</h1>
      <p className="muted">Merci de laisser un pourboire à l’équipe.</p>
      {tipId ? (
        <TipTracker tipId={tipId} onRestart={() => setTipId(null)} />
      ) : (
        <TipForm restaurant={restaurant} onPaid={setTipId} />
      )}
    </main>
  );
}
