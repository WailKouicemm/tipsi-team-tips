import { describe, expect, it } from 'vitest';
import { createSessionToken, readSessionToken } from '../../src/shared/utils/session';

const SECRET = 'test-session-secret';
const NOW = new Date('2026-12-20T13:00:00.000Z');
const MANAGER = {
  managerId: '00000000-0000-4000-8000-0000000000b1',
  restaurantId: '00000000-0000-4000-8000-000000000001',
};
const hoursLater = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000);

describe('session token', () => {
  it('gives back who is logged in, and expires 8 hours later', () => {
    const { token, expiresAt } = createSessionToken(MANAGER, SECRET, NOW);

    expect(expiresAt.toISOString()).toBe('2026-12-20T21:00:00.000Z');
    expect(readSessionToken(token, SECRET, hoursLater(7))).toEqual(MANAGER);
  });

  it('an expired token is refused', () => {
    const { token } = createSessionToken(MANAGER, SECRET, NOW);

    expect(readSessionToken(token, SECRET, hoursLater(8))).toBeNull();
  });

  it('a token signed with another secret is refused', () => {
    const { token } = createSessionToken(MANAGER, 'attacker-secret', NOW);

    expect(readSessionToken(token, SECRET, NOW)).toBeNull();
  });

  it('a token whose content was changed is refused: no access to another restaurant', () => {
    const { token } = createSessionToken(MANAGER, SECRET, NOW);
    const [, signature] = token.split('.');
    const otherRestaurant = Buffer.from(
      JSON.stringify({
        ...MANAGER,
        restaurantId: '00000000-0000-4000-8000-000000000002',
        exp: hoursLater(8).getTime(),
      }),
    ).toString('base64url');

    expect(readSessionToken(`${otherRestaurant}.${signature}`, SECRET, NOW)).toBeNull();
  });

  it.each(['', 'garbage', 'a.b.c', 'only-one-part.', '.only-signature'])(
    'a malformed token "%s" is refused',
    (token) => {
      expect(readSessionToken(token, SECRET, NOW)).toBeNull();
    },
  );
});
