import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PaymentProviderError, type PaymentProviderErrorKind } from '../../src/payments/paymentProvider';
import { transitionTip } from '../../src/features/tips/transition.service';
import { runMigrations } from '../../src/shared/database/migrate';
import { seedDemoData } from '../../src/shared/database/seed';
import { buildApp, createFakeProvider, fixedClock, prismaFor, silentLogger, startDatabase } from '../helpers';

describe('when the provider call fails', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;

  beforeAll(async () => {
    ({ container, pool } = await startDatabase());
    await runMigrations(pool);
    await seedDemoData(prismaFor(pool));
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE tip_events, webhook_events, tips');
  });

  afterAll(async () => {
    await pool.end();
    await container.stop();
  });

  function createTipWhenProviderFails(kind: PaymentProviderErrorKind) {
    const provider = createFakeProvider();
    provider.onCreatePayment = async () => {
      throw new PaymentProviderError(kind, `simulated ${kind}`);
    };
    return request(buildApp({ pool, paymentProvider: provider }))
      .post('/api/v1/public/restaurants/le-bistrot/tips')
      .set('Idempotency-Key', 'key-00000001')
      .send({ amountCents: 500 });
  }

  async function timeline(tipId: string) {
    const { rows } = await pool.query('SELECT type, data FROM tip_events WHERE tip_id = $1 ORDER BY id', [
      tipId,
    ]);
    return rows;
  }

  it.each([
    ['unreachable', 'provider_unavailable'],
    ['rejected', 'provider_rejected'],
  ] as const)('%s: nothing was charged, the tip is failed with reason %s', async (kind, reason) => {
    const res = await createTipWhenProviderFails(kind);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'failed', failureReason: reason });
    expect(await timeline(res.body.tipId)).toEqual([
      { type: 'created', data: { amountCents: 500 } },
      { type: 'provider_requested', data: {} },
      { type: 'status_changed', data: { from: 'pending', to: 'failed', reason, source: 'provider_call' } },
    ]);
  });

  it.each([
    ['timeout', 'provider_timeout'],
    ['server_error', 'provider_error'],
  ] as const)(
    '%s: the provider may have charged, the tip stays pending with a %s event',
    async (kind, event) => {
      const res = await createTipWhenProviderFails(kind);

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ status: 'pending', failureReason: null });
      const types = (await timeline(res.body.tipId)).map((row) => row.type);
      expect(types).toEqual(['created', 'provider_requested', event]);
    },
  );

  it('a final status never changes again: transitionTip on a succeeded tip does nothing', async () => {
    const created = await createTipWhenProviderFails('timeout');
    await pool.query("UPDATE tips SET status = 'succeeded' WHERE id = $1", [created.body.tipId]);
    const deps = { clock: fixedClock('2026-12-20T13:05:00.000Z'), logger: silentLogger };

    const changed = await prismaFor(pool).$transaction((tx) =>
      transitionTip(tx, deps, {
        tipId: created.body.tipId,
        to: 'failed',
        reason: 'late',
        source: 'provider_call',
      }),
    );

    expect(changed).toBe(false);
    const { rows } = await pool.query('SELECT status FROM tips WHERE id = $1', [created.body.tipId]);
    expect(rows[0].status).toBe('succeeded');
    expect((await timeline(created.body.tipId)).map((row) => row.type)).not.toContain('status_changed');
  });
});
