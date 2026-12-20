import { useState } from 'react';
import { DashboardView } from '../features/manager/DashboardView';
import { LoginForm } from '../features/manager/LoginForm';
import { loadSession, saveSession } from '../features/manager/session';
import type { Session } from '../shared/types';

export function ManagerPage() {
  const [session, setSession] = useState<Session | null>(loadSession);

  function changeSession(next: Session | null) {
    saveSession(next);
    setSession(next);
  }

  return (
    <main className={session ? 'page page-wide' : 'page'}>
      {session ? (
        <DashboardView session={session} onLogout={() => changeSession(null)} />
      ) : (
        <>
          <h1>Espace gérant</h1>
          <p className="muted">Suivez les pourboires du jour et leur répartition.</p>
          <LoginForm onLogin={changeSession} />
        </>
      )}
    </main>
  );
}
