import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PaymentProviderError } from '../../src/payments/paymentProvider';
import { reconcilePendingTips } from '../../src/features/reconciliation/reconciliation.service';
import { loadConfig } from '../../src/shared/config';
import { runMigrations } from '../../src/shared/database/migrate';
import { seedDemoData } from '../../src/shared/database/seed';
import {
  buildApp,
  createFakeProvider,
  fixedClock,
  prismaFor,
  captureLogs,
  silentLogger,
  startDatabase,
  type FakeProvider,
} from '../helpers';

const CREATED_AT = '2026-12-20T13:00:00.000Z';
const THREE_MINUTES_LATER = '2026-12-20T13:03:00.000Z';

describe('reconciliation of tips left pending', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;
  let provider: FakeProvider;
  let tipId: string;

  beforeAll(async () => {
    ({ container, pool } = await startDatabase());
    await runMigrations(pool);
    await seedDemoData(prismaFor(pool));
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE tip_events, webhook_events, tips');
    provider = createFakeProvider();
    const created = await request(
      buildApp({ pool, paymentProvider: provider, clock: fixedClock(CREATED_AT) }),
    )
      .post('/api/v1/public/restaurants/le-bistrot/tips')
      .set('Idempotency-Key', 'key-00000001')
      .send({ amountCents: 500 });
    tipId = created.body.tipId;
  });

  afterAll(async () => {
    await pool.end();
    await container.stop();
  });

  function reconcileAt(iso: string, logger = silentLogger) {
    return reconcilePendingTips({
      config: loadConfig({ DEMO_MODE: 'true' }),
      logger,
      db: prismaFor(pool),
      clock: fixedClock(iso),
      paymentProvider: provider,
    });
  }

  function providerDecides(status: 'succeeded' | 'failed', failureReason: string | null = null) {
    const [payment] = provider.payments.values();
    provider.payments.set(payment.id, { ...payment, status, failureReason });
  }

  async function tipRow() {
    const { rows } = await pool.query('SELECT status, failure_reason FROM tips WHERE id = $1', [tipId]);
    return rows[0];
  }

  it('the webhook was lost but the provider says succeeded: the tip becomes succeeded', async () => {
    providerDecides('succeeded');

    expect(await reconcileAt(THREE_MINUTES_LATER)).toBe(1);

    expect(await tipRow()).toEqual({ status: 'succeeded', failure_reason: null });
    const { rows } = await pool.query('SELECT type, data FROM tip_events WHERE tip_id = $1 ORDER BY id', [
      tipId,
    ]);
    expect(rows.at(-1)).toEqual({
      type: 'reconciled',
      data: { from: 'pending', to: 'succeeded', reason: null, source: 'reconciliation' },
    });
  });

  it('the provider says failed: the tip becomes failed with its reason', async () => {
    providerDecides('failed', 'card_declined');

    await reconcileAt(THREE_MINUTES_LATER);

    expect(await tipRow()).toEqual({ status: 'failed', failure_reason: 'card_declined' });
  });

  it('the provider has not decided yet: the tip stays pending', async () => {
    await reconcileAt(THREE_MINUTES_LATER);

    expect(await tipRow()).toEqual({ status: 'pending', failure_reason: null });
  });

  it('a tip younger than 2 minutes is left to the webhook', async () => {
    providerDecides('succeeded');

    expect(await reconcileAt('2026-12-20T13:01:00.000Z')).toBe(0);

    expect(await tipRow()).toEqual({ status: 'pending', failure_reason: null });
  });

  describe('the provider does not know the payment', () => {
    it('we had its payment id: the payment was lost, failed provider_lost', async () => {
      provider.payments.clear();

      await reconcileAt(THREE_MINUTES_LATER);

      expect(await tipRow()).toEqual({ status: 'failed', failure_reason: 'provider_lost' });
    });

    async function createTipThatNeverReachedTheProvider(): Promise<string> {
      const silentProvider = createFakeProvider();
      silentProvider.onCreatePayment = async () => {
        throw new PaymentProviderError('timeout', 'simulated timeout');
      };
      const app = buildApp({ pool, paymentProvider: silentProvider, clock: fixedClock(CREATED_AT) });
      const created = await request(app)
        .post('/api/v1/public/restaurants/le-bistrot/tips')
        .set('Idempotency-Key', 'key-never-sent')
        .send({ amountCents: 700 });
      return created.body.tipId;
    }

    async function statusOf(id: string) {
      const { rows } = await pool.query('SELECT status, failure_reason FROM tips WHERE id = $1', [id]);
      return rows[0];
    }

    it('no payment id and no payment after 5 minutes: the request never left, failed not_submitted', async () => {
      const neverSentId = await createTipThatNeverReachedTheProvider();

      await reconcileAt('2026-12-20T13:06:00.000Z');

      expect(await statusOf(neverSentId)).toEqual({ status: 'failed', failure_reason: 'not_submitted' });
    });

    it('no payment id and no payment yet, but less than 5 minutes: maybe still on its way, stays pending', async () => {
      const neverSentId = await createTipThatNeverReachedTheProvider();

      await reconcileAt(THREE_MINUTES_LATER);

      expect(await statusOf(neverSentId)).toEqual({ status: 'pending', failure_reason: null });
    });
  });

  describe('safety', () => {
    it('another amount at the provider: anomaly logged as an error, the status does not change', async () => {
      const [payment] = provider.payments.values();
      provider.payments.set(payment.id, { ...payment, status: 'succeeded', amountCents: 50000 });
      const { lines, logger } = captureLogs();

      await reconcileAt(THREE_MINUTES_LATER, logger);

      expect(await tipRow()).toEqual({ status: 'pending', failure_reason: null });
      expect(lines.find((line) => line.event === 'tip.anomaly')).toMatchObject({ level: 'error' });
    });

    it('a webhook settled the tip meanwhile: reconciliation overwrites nothing', async () => {
      const [payment] = provider.payments.values();
      provider.payments.set(payment.id, { ...payment, status: 'failed', failureReason: 'card_declined' });
      const readPayment = provider.getPayment;
      provider.getPayment = async (paymentId) => {
        await pool.query("UPDATE tips SET status = 'succeeded' WHERE id = $1", [tipId]);
        return readPayment(paymentId);
      };

      await reconcileAt(THREE_MINUTES_LATER);

      expect(await tipRow()).toEqual({ status: 'succeeded', failure_reason: null });
    });

    it('two runs at the same time: the second one does nothing', async () => {
      providerDecides('succeeded');

      const results = await Promise.all([reconcileAt(THREE_MINUTES_LATER), reconcileAt(THREE_MINUTES_LATER)]);

      expect(results).toContain(null);
      const { rows } = await pool.query(
        "SELECT count(*)::int AS count FROM tip_events WHERE type = 'reconciled'",
      );
      expect(rows[0].count).toBe(1);
    });

    it('the provider fails on one tip: the next tips are still reconciled', async () => {
      const second = await request(
        buildApp({ pool, paymentProvider: provider, clock: fixedClock(CREATED_AT) }),
      )
        .post('/api/v1/public/restaurants/le-bistrot/tips')
        .set('Idempotency-Key', 'key-00000002')
        .send({ amountCents: 900 });
      for (const payment of provider.payments.values()) {
        provider.payments.set(payment.id, { ...payment, status: 'succeeded' });
      }
      const [firstPaymentId] = provider.payments.keys();
      const readPayment = provider.getPayment;
      provider.getPayment = async (paymentId) => {
        if (paymentId === firstPaymentId) throw new PaymentProviderError('timeout', 'simulated timeout');
        return readPayment(paymentId);
      };

      await reconcileAt(THREE_MINUTES_LATER);

      expect(await tipRow()).toEqual({ status: 'pending', failure_reason: null });
      const { rows } = await pool.query('SELECT status FROM tips WHERE id = $1', [second.body.tipId]);
      expect(rows[0].status).toBe('succeeded');
    });
  });
});
