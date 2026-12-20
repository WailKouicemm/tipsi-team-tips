import { useState, type FormEvent } from 'react';
import { apiFetch } from '../../shared/api';
import { errorLabel } from '../../shared/labels';
import type { Session } from '../../shared/types';

export function LoginForm({ onLogin }: { onLogin: (session: Session) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  async function login(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsSending(true);
    try {
      onLogin(await apiFetch<Session>('/manager/login', { method: 'POST', body: { username, password } }));
    } catch (err) {
      setError(errorLabel(err));
    } finally {
      setIsSending(false);
    }
  }

  return (
    <form className="card" onSubmit={login}>
      <h2>Connexion</h2>
      <label htmlFor="username">Identifiant</label>
      <input
        id="username"
        autoComplete="username"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
      />
      <label htmlFor="password">Mot de passe</label>
      <input
        id="password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {error && <p className="error">{error}</p>}
      <button className="primary" type="submit" disabled={isSending || !username || !password}>
        Se connecter
      </button>
    </form>
  );
}
