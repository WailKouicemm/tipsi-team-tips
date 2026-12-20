import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { seedDemoData } from '../../src/shared/database/seed';
import { buildApp, createFakeProvider, prismaFor, signedWebhook, startDatabase } from '../helpers';

const NOW_MS = Date.parse('2026-12-20T13:00:00.000Z');

describe('the webhook arrives before the provider answers our call', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;

  beforeAll(async () => {
    ({ container, pool } = await startDatabase());
    await runMigrations(pool);
    await seedDemoData(prismaFor(pool));
  });

  afterAll(async () => {
    await pool.end();
    await container.stop();
  });

  it('the tip still ends succeeded, and the late answer overwrites nothing', async () => {
    const provider = createFakeProvider();
    const app = buildApp({ pool, paymentProvider: provider });
    let paymentIdSeenRightAfterWebhook: string | null = null;
    const answerNormally = provider.onCreatePayment;

    provider.onCreatePayment = async (input) => {
      const payment = await answerNormally(input);
      const data = { paymentId: payment.id, reference: input.reference, amountCents: 500, currency: 'EUR' };
      const { body, signature } = signedWebhook(
        { id: 'evt_early', type: 'payment.succeeded', created: 1, data },
        NOW_MS,
      );
      await request(app)
        .post('/api/v1/webhooks/payment-provider')
        .set('Content-Type', 'application/json')
        .set('Webhook-Signature', signature)
        .send(body);
      const { rows } = await pool.query('SELECT provider_payment_id FROM tips WHERE id = $1', [
        input.reference,
      ]);
      paymentIdSeenRightAfterWebhook = rows[0].provider_payment_id;
      return payment;
    };

    const res = await request(app)
      .post('/api/v1/public/restaurants/le-bistrot/tips')
      .set('Idempotency-Key', 'key-00000001')
      .send({ amountCents: 500 });

    const [paymentId] = provider.payments.keys();
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('succeeded');
    expect(paymentIdSeenRightAfterWebhook).toBe(paymentId);
    const { rows } = await pool.query('SELECT type FROM tip_events WHERE tip_id = $1 ORDER BY id', [
      res.body.tipId,
    ]);
    expect(rows.map((row) => row.type)).toEqual([
      'created',
      'provider_requested',
      'webhook_received',
      'status_changed',
      'provider_responded',
    ]);
  });
});
