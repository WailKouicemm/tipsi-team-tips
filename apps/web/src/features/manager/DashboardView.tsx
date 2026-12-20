import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiFetch } from '../../shared/api';
import { errorLabel, formatDate } from '../../shared/labels';
import type { Dashboard, Session } from '../../shared/types';
import { Presence } from './Presence';
import { Shares } from './Shares';
import { Totals } from './Totals';

type Props = { session: Session; onLogout: () => void };

export function DashboardView({ session, onLogout }: Props) {
  const [date, setDate] = useState('');
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) return onLogout();
      setError(errorLabel(err));
    },
    [onLogout],
  );

  const load = useCallback(async () => {
    try {
      const query = date ? `?date=${date}` : '';
      setDashboard(await apiFetch<Dashboard>(`/manager/dashboard${query}`, { token: session.token }));
      setError(null);
    } catch (err) {
      handleError(err);
    }
  }, [date, session.token, handleError]);

  useEffect(() => {
    load();
  }, [load]);

  async function savePresence(memberIds: string[]) {
    if (!dashboard) return;
    setIsSaving(true);
    try {
      await apiFetch(`/manager/shifts/${dashboard.date}`, {
        method: 'PUT',
        body: { memberIds },
        token: session.token,
      });
      await load();
    } catch (err) {
      handleError(err);
    } finally {
      setIsSaving(false);
    }
  }

  if (!dashboard) return <p className="muted">{error ?? 'Chargement…'}</p>;

  return (
    <>
      <div className="toolbar">
        <h1>{dashboard.restaurant.name}</h1>
        <input
          type="date"
          aria-label="Jour"
          value={dashboard.date}
          onChange={(e) => setDate(e.target.value)}
        />
        <button onClick={load}>Actualiser</button>
        <button onClick={onLogout}>Se déconnecter</button>
      </div>
      <p className="muted">Journée du {formatDate(dashboard.date)}</p>
      {error && <p className="error">{error}</p>}
      <Totals totals={dashboard.totals} />
      <div className="columns">
        <Presence members={dashboard.members} isSaving={isSaving} onChange={savePresence} />
        <Shares shares={dashboard.shares} unallocatedCents={dashboard.unallocatedCents} />
      </div>
    </>
  );
}
