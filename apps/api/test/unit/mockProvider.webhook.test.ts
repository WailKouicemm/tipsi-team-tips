import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseMockProviderWebhook } from '../../src/payments/mockProvider/mockProvider.webhook';

const SECRET = 'whsec_test';
const NOW_MS = Date.parse('2026-12-20T13:00:00.000Z');

function signed(payload: unknown) {
  const body = Buffer.from(typeof payload === 'string' ? payload : JSON.stringify(payload));
  const timestamp = NOW_MS / 1000;
  const v1 = createHmac('sha256', SECRET).update(`${timestamp}.`).update(body).digest('hex');
  return { body, header: `t=${timestamp},v1=${v1}` };
}

const paymentData = {
  paymentId: 'pay_1',
  reference: 'tip-1',
  amountCents: 500,
  currency: 'EUR',
};

describe('parseMockProviderWebhook', () => {
  it('translates payment.succeeded into our payment event', () => {
    const { body, header } = signed({
      id: 'evt_1',
      type: 'payment.succeeded',
      created: 1,
      data: paymentData,
    });

    expect(parseMockProviderWebhook(body, header, SECRET, NOW_MS)).toEqual({
      kind: 'payment',
      event: {
        eventId: 'evt_1',
        type: 'payment.succeeded',
        to: 'succeeded',
        ...paymentData,
        failureReason: null,
      },
    });
  });

  it('translates payment.failed with its failure reason', () => {
    const data = { ...paymentData, failureReason: 'card_declined' };
    const { body, header } = signed({ id: 'evt_2', type: 'payment.failed', created: 1, data });

    expect(parseMockProviderWebhook(body, header, SECRET, NOW_MS)).toMatchObject({
      kind: 'payment',
      event: { to: 'failed', failureReason: 'card_declined' },
    });
  });

  it('checks the signature before reading anything', () => {
    const { body } = signed({ id: 'evt_1', type: 'payment.succeeded', created: 1, data: paymentData });

    expect(parseMockProviderWebhook(body, undefined, SECRET, NOW_MS)).toEqual({ kind: 'invalid_signature' });
    expect(parseMockProviderWebhook(body, 't=1,v1=00', SECRET, NOW_MS)).toEqual({
      kind: 'invalid_signature',
    });
  });

  it('a type we do not handle is ignored, with its event id', () => {
    const { body, header } = signed({ id: 'evt_3', type: 'payment.refunded', created: 1, data: {} });

    expect(parseMockProviderWebhook(body, header, SECRET, NOW_MS)).toEqual({
      kind: 'ignored',
      eventId: 'evt_3',
      type: 'payment.refunded',
    });
  });

  it('a type named like an Object method is ignored too, not mistaken for a handled type', () => {
    const { body, header } = signed({ id: 'evt_4', type: 'toString', created: 1, data: {} });

    expect(parseMockProviderWebhook(body, header, SECRET, NOW_MS)).toMatchObject({ kind: 'ignored' });
  });

  it.each([
    ['not JSON', 'not json'],
    ['no event id', { type: 'payment.succeeded', created: 1, data: paymentData }],
    ['payment data missing', { id: 'evt_5', type: 'payment.succeeded', created: 1, data: {} }],
    [
      'amount as text',
      { id: 'evt_6', type: 'payment.succeeded', created: 1, data: { ...paymentData, amountCents: '5' } },
    ],
  ])('a signed but unreadable body (%s) is invalid_body', (_case, payload) => {
    const { body, header } = signed(payload);

    expect(parseMockProviderWebhook(body, header, SECRET, NOW_MS)).toEqual({ kind: 'invalid_body' });
  });
});
