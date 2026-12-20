import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { seedDemoData } from '../../src/shared/database/seed';
import { buildApp, createFakeProvider, prismaFor, startDatabase, type FakeProvider } from '../helpers';

describe('creating a tip submits the payment to the provider', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;
  let provider: FakeProvider;

  beforeAll(async () => {
    ({ container, pool } = await startDatabase());
    await runMigrations(pool);
    await seedDemoData(prismaFor(pool));
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE tip_events, webhook_events, tips');
    provider = createFakeProvider();
  });

  afterAll(async () => {
    await pool.end();
    await container.stop();
  });

  function createTip() {
    return request(buildApp({ pool, paymentProvider: provider }))
      .post('/api/v1/public/restaurants/le-bistrot/tips')
      .set('Idempotency-Key', 'key-00000001')
      .set('X-Request-Id', 'req-42')
      .send({ amountCents: 500 });
  }

  async function timeline(tipId: string): Promise<string[]> {
    const { rows } = await pool.query('SELECT type FROM tip_events WHERE tip_id = $1 ORDER BY id', [tipId]);
    return rows.map((row) => row.type);
  }

  it('calls the provider once, with the tip id as idempotency key and reference', async () => {
    const { body } = await createTip();

    expect(provider.calls).toEqual([
      {
        idempotencyKey: body.tipId,
        reference: body.tipId,
        amountCents: 500,
        currency: 'EUR',
        requestId: 'req-42',
      },
    ]);
  });

  it('calls the provider only after the tip is committed: never during a transaction', async () => {
    let seenByAnotherConnection: string[] = [];
    const defaultBehavior = provider.onCreatePayment;
    provider.onCreatePayment = async (input) => {
      seenByAnotherConnection = await timeline(input.reference);
      return defaultBehavior(input);
    };

    await createTip();

    expect(seenByAnotherConnection).toEqual(['created', 'provider_requested']);
  });

  it('saves the provider payment id and writes the answer in the timeline, the tip stays pending', async () => {
    const { body } = await createTip();

    const { rows } = await pool.query('SELECT status, provider_payment_id FROM tips WHERE id = $1', [
      body.tipId,
    ]);
    const [paymentId] = provider.payments.keys();
    expect(rows[0]).toEqual({ status: 'pending', provider_payment_id: paymentId });
    expect(await timeline(body.tipId)).toEqual(['created', 'provider_requested', 'provider_responded']);
  });

  it('a replay with the same key never calls the provider again', async () => {
    await createTip();
    await createTip();

    expect(provider.calls).toHaveLength(1);
  });

  describe('card token', () => {
    function createTipWithCard(paymentMethod: string, key = 'key-00000010') {
      return request(buildApp({ pool, paymentProvider: provider }))
        .post('/api/v1/public/restaurants/le-bistrot/tips')
        .set('Idempotency-Key', key)
        .send({ amountCents: 500, paymentMethod });
    }

    it('forwards the card token, created by the browser at the provider, as it is', async () => {
      await createTipWithCard('tok_abc123');

      expect(provider.calls[0].paymentMethod).toBe('tok_abc123');
    });

    it.each(['4242424242424242', 'tok_', 'tok_with space'])(
      'refuses "%s": the API only accepts a card token, never a card number',
      async (paymentMethod) => {
        const res = await createTipWithCard(paymentMethod);

        expect(res.status).toBe(400);
        expect(res.body.error.details).toHaveProperty('paymentMethod');
        expect(provider.calls).toHaveLength(0);
      },
    );

    it('the same key with another card token: 409', async () => {
      await createTipWithCard('tok_first');
      const res = await createTipWithCard('tok_second');

      expect(res.status).toBe(409);
    });
  });
});
