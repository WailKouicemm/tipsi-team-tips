import type { Session } from '../../shared/types';

const STORAGE_KEY = 'manager-session';

export function readStoredSession(stored: string | null, now: Date): Session | null {
  try {
    const session = JSON.parse(stored ?? '') as Session;
    if (typeof session.token !== 'string' || typeof session.expiresAt !== 'string') return null;
    return new Date(session.expiresAt) > now ? session : null;
  } catch {
    return null;
  }
}

export function loadSession(): Session | null {
  return readStoredSession(sessionStorage.getItem(STORAGE_KEY), new Date());
}

export function saveSession(session: Session | null): void {
  if (session) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  else sessionStorage.removeItem(STORAGE_KEY);
}
