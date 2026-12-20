import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { signPayload } from '../src/features/webhooks/webhookSignature';

describe('signPayload', () => {
  const rawBody = '{"id":"evt_0123456789abcdef","type":"payment.succeeded"}';

  it('gives t in seconds and v1 = hex HMAC-SHA256 of `t.body`', () => {
    const header = signPayload(rawBody, 'whsec_test', 1766152800999);

    const expected = createHmac('sha256', 'whsec_test').update(`1766152800.${rawBody}`).digest('hex');
    expect(header).toBe(`t=1766152800,v1=${expected}`);
  });

  it('changes if the body, the secret or the timestamp changes', () => {
    const reference = signPayload(rawBody, 'whsec_test', 1766152800000);

    expect(signPayload(rawBody.replace('succeeded', 'failed'), 'whsec_test', 1766152800000)).not.toBe(
      reference,
    );
    expect(signPayload(rawBody, 'other_secret', 1766152800000)).not.toBe(reference);
    expect(signPayload(rawBody, 'whsec_test', 1766152801000)).not.toBe(reference);
  });
});
