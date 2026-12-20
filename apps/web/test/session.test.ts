import { describe, expect, it } from 'vitest';
import { readStoredSession } from '../src/features/manager/session';

const session = {
  token: 'abc.def',
  expiresAt: '2026-12-20T21:00:00.000Z',
  restaurant: { slug: 'le-bistrot', name: 'Le Bistrot' },
};
const NOW = new Date('2026-12-20T13:00:00.000Z');

describe('stored manager session', () => {
  it('gives back a session that is still valid', () => {
    expect(readStoredSession(JSON.stringify(session), NOW)).toEqual(session);
  });

  it('forgets an expired session, so the login form shows up again', () => {
    expect(readStoredSession(JSON.stringify(session), new Date('2026-12-20T21:00:00.000Z'))).toBeNull();
  });

  it.each([null, '', 'not json', '{"token":1}'])('ignores what cannot be a session: %s', (stored) => {
    expect(readStoredSession(stored, NOW)).toBeNull();
  });
});
