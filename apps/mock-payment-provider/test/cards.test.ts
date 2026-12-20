import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { buildTestApp } from './helpers';

const nextYear = new Date().getFullYear() + 1;
const card = (number: string) => ({ number, expMonth: 12, expYear: nextYear, cvc: '123' });

describe('POST /tokens', () => {
  it('turns a test card into a token, keeping only the last 4 digits', async () => {
    const { app } = buildTestApp();

    const res = await request(app).post('/tokens').send(card('4242 4242 4242 4242'));

    expect(res.status).toBe(201);
    expect(res.body.id).toMatch(/^tok_[0-9a-f]{16}$/);
    expect(res.body.card).toEqual({ brand: 'visa', last4: '4242', expMonth: 12, expYear: nextYear });
    expect(JSON.stringify(res.body)).not.toContain('4242424242424242');
    expect(JSON.stringify(res.body)).not.toContain('123');
  });

  it('refuses a card that is not a test card (400 CARD_NOT_SUPPORTED)', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post('/tokens').send(card('4111 1111 1111 1111'));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('CARD_NOT_SUPPORTED');
  });

  it('refuses an expired card (400 CARD_EXPIRED)', async () => {
    const { app } = buildTestApp();
    const res = await request(app)
      .post('/tokens')
      .send({ ...card('4242424242424242'), expMonth: 1, expYear: 2020 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('CARD_EXPIRED');
  });

  it.each([
    ['letters in the number', { number: '4242abcd42424242' }],
    ['a 2-digit CVC', { cvc: '12' }],
    ['month 13', { expMonth: 13 }],
  ])('refuses %s (400 VALIDATION_ERROR)', async (_label, change) => {
    const { app } = buildTestApp();
    const res = await request(app)
      .post('/tokens')
      .send({ ...card('4242424242424242'), ...change });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /payments with a card token', () => {
  async function pay(cardNumber: string) {
    const { app, sentEvents } = buildTestApp();
    const token = await request(app).post('/tokens').send(card(cardNumber));
    const res = await request(app)
      .post('/payments')
      .set('Idempotency-Key', 'key-card')
      .send({ amountCents: 500, currency: 'EUR', reference: 'tip-card', paymentMethod: token.body.id });
    return { res, sentEvents };
  }

  it('the accepted test card is charged', async () => {
    const { res, sentEvents } = await pay('4242424242424242');
    expect(res.status).toBe(202);
    await vi.waitFor(() => expect(sentEvents).toHaveLength(1));
    expect(sentEvents[0].type).toBe('payment.succeeded');
  });

  it('the declined test card fails with card_declined', async () => {
    const { res, sentEvents } = await pay('4000000000000002');
    expect(res.status).toBe(202);
    await vi.waitFor(() => expect(sentEvents).toHaveLength(1));
    expect(sentEvents[0]).toMatchObject({ type: 'payment.failed', data: { failureReason: 'card_declined' } });
  });

  it('an unknown token is refused (400 INVALID_PAYMENT_METHOD)', async () => {
    const { app } = buildTestApp();
    const res = await request(app)
      .post('/payments')
      .set('Idempotency-Key', 'key-unknown-token')
      .send({ amountCents: 500, currency: 'EUR', reference: 'tip-x', paymentMethod: 'tok_0000000000000000' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_PAYMENT_METHOD');
  });
});
