import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { buildTestApp, neverEndingSleep } from './helpers';

const body = { amountCents: 500, currency: 'EUR', reference: 'tip-1', simulate: 'succeed' };

describe('POST /payments', () => {
  it('creates a pending payment (202), then decides and sends the webhook', async () => {
    const { app, sentEvents } = buildTestApp();

    const res = await request(app).post('/payments').set('Idempotency-Key', 'key-1').send(body);

    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({
      status: 'pending',
      amountCents: 500,
      currency: 'EUR',
      reference: 'tip-1',
      failureReason: null,
    });
    expect(res.body.id).toMatch(/^pay_[0-9a-f]{16}$/);

    await vi.waitFor(() => expect(sentEvents).toHaveLength(1));
    expect(sentEvents[0].id).toMatch(/^evt_[0-9a-f]{16}$/);
    expect(sentEvents[0]).toMatchObject({
      type: 'payment.succeeded',
      data: {
        paymentId: res.body.id,
        reference: 'tip-1',
        amountCents: 500,
        currency: 'EUR',
        failureReason: null,
      },
    });
    const after = await request(app).get(`/payments/${res.body.id}`);
    expect(after.body.status).toBe('succeeded');
  });

  it('simulate fail: payment declined (card_declined) and payment.failed event', async () => {
    const { app, sentEvents } = buildTestApp();

    const res = await request(app)
      .post('/payments')
      .set('Idempotency-Key', 'key-1')
      .send({ ...body, simulate: 'fail' });

    await vi.waitFor(() => expect(sentEvents).toHaveLength(1));
    expect(sentEvents[0]).toMatchObject({ type: 'payment.failed', data: { failureReason: 'card_declined' } });
    const after = await request(app).get(`/payments/${res.body.id}`);
    expect(after.body).toMatchObject({ status: 'failed', failureReason: 'card_declined' });
  });

  it('same key → same payment (200), only one decision and one webhook', async () => {
    const { app, sentEvents } = buildTestApp();

    const first = await request(app).post('/payments').set('Idempotency-Key', 'key-1').send(body);
    await vi.waitFor(() => expect(sentEvents).toHaveLength(1));
    const replay = await request(app).post('/payments').set('Idempotency-Key', 'key-1').send(body);

    expect(first.status).toBe(202);
    expect(replay.status).toBe(200);
    expect(replay.body.id).toBe(first.body.id);
    expect(replay.body.status).toBe('succeeded');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(sentEvents).toHaveLength(1);
  });

  it('same key while the payment is still pending → same payment (200)', async () => {
    const { app } = buildTestApp({ sleep: neverEndingSleep });

    const first = await request(app).post('/payments').set('Idempotency-Key', 'key-1').send(body);
    const replay = await request(app).post('/payments').set('Idempotency-Key', 'key-1').send(body);

    expect(replay.status).toBe(200);
    expect(replay.body).toEqual(first.body);
  });

  it('400 IDEMPOTENCY_KEY_REQUIRED without Idempotency-Key header', async () => {
    const { app, sentEvents } = buildTestApp();

    const res = await request(app).post('/payments').send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
    expect(sentEvents).toHaveLength(0);
  });

  it.each([
    ['zero amount', { ...body, amountCents: 0 }],
    ['decimal amount', { ...body, amountCents: 5.5 }],
    ['amount as text', { ...body, amountCents: '500' }],
    ['other currency', { ...body, currency: 'USD' }],
    ['missing reference', { amountCents: 500, currency: 'EUR' }],
    ['unknown simulate', { ...body, simulate: 'maybe' }],
  ])('400 VALIDATION_ERROR: %s', async (_label, invalidBody) => {
    const { app } = buildTestApp();

    const res = await request(app).post('/payments').set('Idempotency-Key', 'key-1').send(invalidBody);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('400 VALIDATION_ERROR if the JSON is unreadable', async () => {
    const { app } = buildTestApp();

    const res = await request(app)
      .post('/payments')
      .set('Idempotency-Key', 'key-1')
      .set('Content-Type', 'application/json')
      .send('{"amountCents": 5');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('deliberate duplicate: with DUPLICATE_RATE = 1, the same event is sent twice', async () => {
    const { app, sentEvents } = buildTestApp({ config: { DUPLICATE_RATE: 1 } });

    await request(app).post('/payments').set('Idempotency-Key', 'key-1').send(body);

    await vi.waitFor(() => expect(sentEvents).toHaveLength(2));
    expect(sentEvents[1]).toEqual(sentEvents[0]);
  });
});

describe('GET /payments', () => {
  it('by id: 200 with the payment, 404 if unknown', async () => {
    const { app } = buildTestApp({ sleep: neverEndingSleep });
    const created = await request(app).post('/payments').set('Idempotency-Key', 'key-1').send(body);

    const found = await request(app).get(`/payments/${created.body.id}`);
    const missing = await request(app).get('/payments/pay_0000000000000000');

    expect(found.status).toBe(200);
    expect(found.body).toEqual(created.body);
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
  });

  it('by reference: the most recent payment, 404 if unknown, 400 if missing', async () => {
    const { app } = buildTestApp({ sleep: neverEndingSleep });
    await request(app).post('/payments').set('Idempotency-Key', 'key-1').send(body);
    const latest = await request(app).post('/payments').set('Idempotency-Key', 'key-2').send(body);

    const found = await request(app).get('/payments').query({ reference: 'tip-1' });
    const missing = await request(app).get('/payments').query({ reference: 'tip-unknown' });
    const noReference = await request(app).get('/payments');

    expect(found.status).toBe(200);
    expect(found.body.id).toBe(latest.body.id);
    expect(missing.status).toBe(404);
    expect(noReference.status).toBe(400);
  });
});

describe('POST /payments/:id/resend-webhook', () => {
  it('resends the last event with the same id (202)', async () => {
    const { app, sentEvents } = buildTestApp();
    const created = await request(app).post('/payments').set('Idempotency-Key', 'key-1').send(body);
    await vi.waitFor(() => expect(sentEvents).toHaveLength(1));

    const res = await request(app).post(`/payments/${created.body.id}/resend-webhook`);

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ eventId: sentEvents[0].id });
    await vi.waitFor(() => expect(sentEvents).toHaveLength(2));
    expect(sentEvents[1]).toEqual(sentEvents[0]);
  });

  it('409 while the payment is not decided', async () => {
    const { app, sentEvents } = buildTestApp({ sleep: neverEndingSleep });
    const created = await request(app).post('/payments').set('Idempotency-Key', 'key-1').send(body);

    const res = await request(app).post(`/payments/${created.body.id}/resend-webhook`);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PAYMENT_PENDING');
    expect(sentEvents).toHaveLength(0);
  });

  it('404 if the payment is unknown', async () => {
    const { app } = buildTestApp();

    const res = await request(app).post('/payments/pay_0000000000000000/resend-webhook');

    expect(res.status).toBe(404);
  });
});

describe('GET /health and unknown routes', () => {
  it('GET /health → 200', async () => {
    const { app } = buildTestApp();

    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('unknown route → 404 in the contract error format', async () => {
    const { app } = buildTestApp();

    const res = await request(app).get('/nope');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Unknown route.' } });
  });
});
