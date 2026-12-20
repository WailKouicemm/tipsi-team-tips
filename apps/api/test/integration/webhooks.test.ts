import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildApp, captureLogs, signedWebhook } from '../helpers';

const NOW_MS = Date.parse('2026-12-20T13:00:00.000Z');
const URL = '/api/v1/webhooks/payment-provider';

function sendWebhook(app: ReturnType<typeof buildApp>, body: string, signature?: string) {
  const req = request(app).post(URL).set('Content-Type', 'application/json');
  if (signature) req.set('Webhook-Signature', signature);
  return req.send(body);
}

describe('POST /api/v1/webhooks/payment-provider', () => {
  it('a missing or wrong signature: 400 INVALID_SIGNATURE, logged as a warning', async () => {
    const { lines, logger } = captureLogs();
    const app = buildApp({ logger });
    const { body } = signedWebhook({ id: 'evt_1', type: 'payment.succeeded', created: 1, data: {} }, NOW_MS);

    const missing = await sendWebhook(app, body);
    const wrong = await sendWebhook(app, body, signedWebhook({}, NOW_MS, 'whsec_attacker').signature);

    expect([missing.status, wrong.status]).toEqual([400, 400]);
    expect(wrong.body.error.code).toBe('INVALID_SIGNATURE');
    expect(lines.filter((line) => line.event === 'webhook.invalid_signature')).toHaveLength(2);
  });

  it('checks the signature on the raw bytes: the same JSON with other spaces is refused', async () => {
    const { body, signature } = signedWebhook(
      { id: 'evt_1', type: 'payment.refunded', created: 1, data: {} },
      NOW_MS,
    );
    const sameJsonOtherSpaces = JSON.stringify(JSON.parse(body), null, 2);

    const res = await sendWebhook(buildApp(), sameJsonOtherSpaces, signature);

    expect(res.status).toBe(400);
  });

  it('a signed but unreadable body: 400 VALIDATION_ERROR', async () => {
    const { body, signature } = signedWebhook({ type: 'payment.succeeded' }, NOW_MS);

    const res = await sendWebhook(buildApp(), body, signature);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('a type we do not handle: 200, so the provider stops sending it, and nothing changes', async () => {
    const { body, signature } = signedWebhook(
      { id: 'evt_2', type: 'payment.refunded', created: 1, data: {} },
      NOW_MS,
    );

    const res = await sendWebhook(buildApp(), body, signature);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: true, ignored: true });
  });
});
