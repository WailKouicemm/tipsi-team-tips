import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifySignature } from '../../src/payments/webhookSignature';

const SECRET = 'whsec_test';
const NOW_MS = Date.parse('2026-12-20T13:00:00.000Z');
const NOW_SECONDS = NOW_MS / 1000;
const BODY = Buffer.from('{"id":"evt_1","type":"payment.succeeded"}');

function sign(body: Buffer, timestamp = NOW_SECONDS, secret = SECRET): string {
  const v1 = createHmac('sha256', secret).update(`${timestamp}.`).update(body).digest('hex');
  return `t=${timestamp},v1=${v1}`;
}

describe('verifySignature', () => {
  it('accepts a body signed with our secret, a few seconds ago', () => {
    expect(verifySignature(BODY, sign(BODY, NOW_SECONDS - 10), SECRET, NOW_MS)).toBe(true);
  });

  it('refuses a body changed after signing, even by one character', () => {
    const changed = Buffer.from(BODY.toString().replace('succeeded', 'succeedeD'));
    expect(verifySignature(changed, sign(BODY), SECRET, NOW_MS)).toBe(false);
  });

  it('refuses a signature made with another secret', () => {
    expect(verifySignature(BODY, sign(BODY, NOW_SECONDS, 'whsec_attacker'), SECRET, NOW_MS)).toBe(false);
  });

  it('refuses a signature older than 5 minutes: a captured webhook cannot be replayed later', () => {
    expect(verifySignature(BODY, sign(BODY, NOW_SECONDS - 301), SECRET, NOW_MS)).toBe(false);
  });

  it('refuses a timestamp changed to look recent: the timestamp is part of what is signed', () => {
    const oldSignature = sign(BODY, NOW_SECONDS - 600);
    const forged = oldSignature.replace(`t=${NOW_SECONDS - 600}`, `t=${NOW_SECONDS}`);
    expect(verifySignature(BODY, forged, SECRET, NOW_MS)).toBe(false);
  });

  it.each(['', 'garbage', `t=${NOW_SECONDS}`, 'v1=abcd', `t=abc,v1=abcd`, `t=${NOW_SECONDS},v1=zz`])(
    'refuses a malformed header "%s" without throwing',
    (header) => {
      expect(verifySignature(BODY, header, SECRET, NOW_MS)).toBe(false);
    },
  );
});
