import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { seedDemoData } from '../../src/shared/database/seed';
import {
  buildApp,
  createFakeProvider,
  prismaFor,
  signedWebhook,
  startDatabase,
  type FakeProvider,
} from '../helpers';

const NOW_MS = Date.parse('2026-12-20T13:00:00.000Z');

describe('a payment webhook changes the tip status', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;
  let provider: FakeProvider;
  let tipId: string;
  let paymentId: string;

  beforeAll(async () => {
    ({ container, pool } = await startDatabase());
    await runMigrations(pool);
    await seedDemoData(prismaFor(pool));
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE tip_events, webhook_events, tips');
    provider = createFakeProvider();
    const created = await request(app())
      .post('/api/public/restaurants/le-bistrot/tips')
      .set('Idempotency-Key', 'key-00000001')
      .send({ amountCents: 500 });
    tipId = created.body.tipId;
    [paymentId] = provider.payments.keys();
  });

  afterAll(async () => {
    await pool.end();
    await container.stop();
  });

  function app() {
    return buildApp({ pool, paymentProvider: provider });
  }

  function sendPaymentWebhook(type: string, extra: Record<string, unknown> = {}, eventId = 'evt_1') {
    const data = { paymentId, reference: tipId, amountCents: 500, currency: 'EUR', ...extra };
    const { body, signature } = signedWebhook({ id: eventId, type, created: 1, data }, NOW_MS);
    return request(app())
      .post('/api/webhooks/payment-provider')
      .set('Content-Type', 'application/json')
      .set('Webhook-Signature', signature)
      .send(body);
  }

  async function tipRow() {
    const { rows } = await pool.query('SELECT status, failure_reason FROM tips WHERE id = $1', [tipId]);
    return rows[0];
  }

  async function timeline() {
    const { rows } = await pool.query('SELECT type, data FROM tip_events WHERE tip_id = $1 ORDER BY id', [
      tipId,
    ]);
    return rows;
  }

  it('payment.succeeded: the tip becomes succeeded, with the webhook in its timeline', async () => {
    const res = await sendPaymentWebhook('payment.succeeded');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: true });
    expect(await tipRow()).toEqual({ status: 'succeeded', failure_reason: null });
    expect((await timeline()).slice(-2)).toEqual([
      { type: 'webhook_received', data: { eventId: 'evt_1', type: 'payment.succeeded', paymentId } },
      { type: 'status_changed', data: { from: 'pending', to: 'succeeded', reason: null, source: 'webhook' } },
    ]);
  });

  it('payment.failed: the tip becomes failed, with the reason given by the provider', async () => {
    await sendPaymentWebhook('payment.failed', { failureReason: 'card_declined' });

    expect(await tipRow()).toEqual({ status: 'failed', failure_reason: 'card_declined' });
  });

  it('the customer sees the final status', async () => {
    await sendPaymentWebhook('payment.succeeded');

    const res = await request(app()).get(`/api/public/tips/${tipId}`);
    expect(res.body.status).toBe('succeeded');
  });
});
