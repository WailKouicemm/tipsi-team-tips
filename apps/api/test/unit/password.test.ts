import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../src/shared/utils/password';

describe('password hashing', () => {
  it('never stores the password itself, and a random salt makes every hash different', async () => {
    const first = await hashPassword('bistrot-demo');
    const second = await hashPassword('bistrot-demo');

    expect(first).not.toContain('bistrot-demo');
    expect(first).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
    expect(second).not.toBe(first);
  });

  it('recognizes the right password, and only that one', async () => {
    const hash = await hashPassword('bistrot-demo');

    expect(await verifyPassword('bistrot-demo', hash)).toBe(true);
    expect(await verifyPassword('bistrot-dem0', hash)).toBe(false);
    expect(await verifyPassword('', hash)).toBe(false);
  });

  it.each(['', 'plain-text', 'scrypt$abc', 'md5$00$00'])(
    'a malformed stored hash "%s" is refused',
    async (hash) => {
      expect(await verifyPassword('bistrot-demo', hash)).toBe(false);
    },
  );
});
