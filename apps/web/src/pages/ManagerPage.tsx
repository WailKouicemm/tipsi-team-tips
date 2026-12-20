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
    <main className="page page-wide">
      {session ? (
        <DashboardView session={session} onLogout={() => changeSession(null)} />
      ) : (
        <>
          <h1>Espace gérant</h1>
          <LoginForm onLogin={changeSession} />
        </>
      )}
    </main>
  );
}
