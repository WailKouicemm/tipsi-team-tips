import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { seedDemoData } from '../../src/shared/database/seed';
import {
  buildApp,
  captureLogs,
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
      .post('/api/v1/public/restaurants/le-bistrot/tips')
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
      .post('/api/v1/webhooks/payment-provider')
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

    const res = await request(app()).get(`/api/v1/public/tips/${tipId}`);
    expect(res.body.status).toBe('succeeded');
  });

  describe('duplicates', () => {
    it('the same event sent again: 200, nothing changes, and the duplicate is noted in the timeline', async () => {
      await sendPaymentWebhook('payment.succeeded');
      const again = await sendPaymentWebhook('payment.succeeded');

      expect(again.status).toBe(200);
      expect(again.body).toEqual({ received: true });
      const types = (await timeline()).map((event) => event.type);
      expect(types.filter((type) => type === 'status_changed')).toHaveLength(1);
      expect(types.at(-1)).toBe('webhook_duplicate_ignored');
    });

    it('3 copies at the same time: one status change only, all answered 200', async () => {
      const responses = await Promise.all([1, 2, 3].map(() => sendPaymentWebhook('payment.succeeded')));

      expect(responses.map((res) => res.status)).toEqual([200, 200, 200]);
      const types = (await timeline()).map((event) => event.type);
      expect(types.filter((type) => type === 'status_changed')).toHaveLength(1);
      expect(types.filter((type) => type === 'webhook_duplicate_ignored')).toHaveLength(2);
      const { rows } = await pool.query('SELECT count(*)::int AS count FROM webhook_events');
      expect(rows[0].count).toBe(1);
    });

    it('a duplicate of payment.failed after payment.succeeded changes nothing either', async () => {
      await sendPaymentWebhook('payment.succeeded', {}, 'evt_same');
      await sendPaymentWebhook('payment.failed', { failureReason: 'card_declined' }, 'evt_same');

      expect(await tipRow()).toEqual({ status: 'succeeded', failure_reason: null });
    });
  });

  describe('orphans and anomalies', () => {
    it('no tip for this reference: 200 so the provider stops retrying, saved and logged as a warning', async () => {
      const { lines, logger } = captureLogs();
      const data = { paymentId: 'pay_x', reference: 'unknown-reference', amountCents: 500, currency: 'EUR' };
      const { body, signature } = signedWebhook(
        { id: 'evt_orphan', type: 'payment.succeeded', created: 1, data },
        NOW_MS,
      );

      const res = await request(buildApp({ pool, logger, paymentProvider: provider }))
        .post('/api/v1/webhooks/payment-provider')
        .set('Content-Type', 'application/json')
        .set('Webhook-Signature', signature)
        .send(body);

      expect(res.status).toBe(200);
      const { rows } = await pool.query("SELECT tip_id FROM webhook_events WHERE event_id = 'evt_orphan'");
      expect(rows).toEqual([{ tip_id: null }]);
      expect(lines.find((line) => line.event === 'webhook.orphan')).toMatchObject({ level: 'warn' });
    });

    it('another amount than the tip: anomaly, the status does not change', async () => {
      await sendPaymentWebhook('payment.succeeded', { amountCents: 50000 });

      expect(await tipRow()).toEqual({ status: 'pending', failure_reason: null });
      expect((await timeline()).at(-1)).toEqual({
        type: 'anomaly',
        data: {
          reason: 'amount_mismatch',
          eventId: 'evt_1',
          expected: { amountCents: 500, currency: 'EUR' },
          received: { amountCents: 50000, currency: 'EUR' },
        },
      });
    });

    it('payment.failed after payment.succeeded: anomaly, a final status is never overwritten', async () => {
      const { lines, logger } = captureLogs();
      await sendPaymentWebhook('payment.succeeded', {}, 'evt_1');
      const data = {
        paymentId,
        reference: tipId,
        amountCents: 500,
        currency: 'EUR',
        failureReason: 'card_declined',
      };
      const { body, signature } = signedWebhook(
        { id: 'evt_2', type: 'payment.failed', created: 1, data },
        NOW_MS,
      );

      await request(buildApp({ pool, logger, paymentProvider: provider }))
        .post('/api/v1/webhooks/payment-provider')
        .set('Content-Type', 'application/json')
        .set('Webhook-Signature', signature)
        .send(body);

      expect(await tipRow()).toEqual({ status: 'succeeded', failure_reason: null });
      expect((await timeline()).at(-1)).toMatchObject({
        type: 'anomaly',
        data: { reason: 'contradicting_status', current: 'succeeded', received: 'failed' },
      });
      expect(lines.find((line) => line.event === 'tip.anomaly')).toMatchObject({ level: 'error' });
    });

    it('payment.succeeded again with a new event id: nothing to do, no anomaly', async () => {
      await sendPaymentWebhook('payment.succeeded', {}, 'evt_1');
      await sendPaymentWebhook('payment.succeeded', {}, 'evt_2');

      const types = (await timeline()).map((event) => event.type);
      expect(types).not.toContain('anomaly');
      expect(types.filter((type) => type === 'status_changed')).toHaveLength(1);
    });
  });

  it('the database fails during processing: 500, nothing is saved; the provider retries later: applied', async () => {
    await pool.query('ALTER TABLE tip_events RENAME TO tip_events_off');
    let failed;
    try {
      failed = await sendPaymentWebhook('payment.succeeded');
    } finally {
      await pool.query('ALTER TABLE tip_events_off RENAME TO tip_events');
    }

    expect(failed.status).toBe(500);
    expect(failed.body.error.code).toBe('INTERNAL_ERROR');
    const seen = await pool.query('SELECT count(*)::int AS count FROM webhook_events');
    expect(seen.rows[0].count).toBe(0);
    expect(await tipRow()).toEqual({ status: 'pending', failure_reason: null });

    const retried = await sendPaymentWebhook('payment.succeeded');

    expect(retried.status).toBe(200);
    expect(await tipRow()).toEqual({ status: 'succeeded', failure_reason: null });
  });
});
