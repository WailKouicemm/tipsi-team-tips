import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiFetch } from '../../shared/api';
import { errorLabel } from '../../shared/labels';
import type { Dashboard, Session } from '../../shared/types';
import { CloseDay } from './CloseDay';
import { shiftDay } from './days';
import { Presence } from './Presence';
import { Shares } from './Shares';
import { Team } from './Team';
import { TipList } from './TipList';
import { Totals } from './Totals';

const REFRESH_EVERY_MS = 15_000;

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
    // in case a tip is still pending: the totals follow without clicking
    const timer = setInterval(load, REFRESH_EVERY_MS);
    return () => clearInterval(timer);
  }, [load]);

  async function saveThenReload(path: string, method: 'POST' | 'PUT' | 'PATCH', body: unknown) {
    setIsSaving(true);
    try {
      await apiFetch(path, { method, body, token: session.token });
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
      <header className="toolbar">
        <h1>{dashboard.restaurant.name}</h1>
        <button onClick={onLogout}>Se déconnecter</button>
      </header>
      <nav className="day-nav">
        <button aria-label="Jour précédent" onClick={() => setDate(shiftDay(dashboard.date, -1))}>
          ←
        </button>
        <input
          type="date"
          aria-label="Jour"
          value={dashboard.date}
          onChange={(e) => setDate(e.target.value)}
        />
        <button aria-label="Jour suivant" onClick={() => setDate(shiftDay(dashboard.date, 1))}>
          →
        </button>
        <button onClick={() => setDate('')}>Aujourd’hui</button>
      </nav>
      {error && <p className="error">{error}</p>}
      <Totals totals={dashboard.totals} />
      <div className="columns">
        <Presence
          members={dashboard.members}
          isSaving={isSaving || dashboard.closing !== null}
          onChange={(memberIds) => saveThenReload(`/manager/shifts/${dashboard.date}`, 'PUT', { memberIds })}
        />
        <Shares shares={dashboard.shares} unallocatedCents={dashboard.unallocatedCents} />
      </div>
      <CloseDay
        dashboard={dashboard}
        isSaving={isSaving}
        onClose={() => saveThenReload(`/manager/days/${dashboard.date}/close`, 'POST', undefined)}
      />
      <TipList tips={dashboard.tips} timeZone={dashboard.restaurant.timezone} token={session.token} />
      <Team
        members={dashboard.members}
        onAdd={(displayName) => saveThenReload('/manager/members', 'POST', { displayName })}
        onSetActive={(memberId, active) =>
          saveThenReload(`/manager/members/${memberId}`, 'PATCH', { active })
        }
      />
    </>
  );
}
