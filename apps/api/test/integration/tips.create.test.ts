import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { seedDemoData } from '../../src/shared/database/seed';
import { buildApp, fixedClock, prismaFor, startDatabase } from '../helpers';

describe('POST /api/public/restaurants/:slug/tips', () => {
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

  function createTip(app = buildApp({ pool }), key = 'key-00000001') {
    return request(app)
      .post('/api/public/restaurants/le-bistrot/tips')
      .set('Idempotency-Key', key)
      .send({ amountCents: 500 });
  }

  it('answers 201 with the pending tip, in the public format', async () => {
    const res = await createTip();

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      tipId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      status: 'pending',
      amountCents: 500,
      currency: 'EUR',
      failureReason: null,
    });
  });

  it('saves the tip with its key, and a created event in its timeline', async () => {
    const { body } = await createTip();

    const tips = await pool.query('SELECT status, amount_cents, idempotency_key FROM tips WHERE id = $1', [
      body.tipId,
    ]);
    expect(tips.rows).toEqual([{ status: 'pending', amount_cents: 500, idempotency_key: 'key-00000001' }]);
    const events = await pool.query('SELECT type, data FROM tip_events WHERE tip_id = $1', [body.tipId]);
    expect(events.rows).toEqual([{ type: 'created', data: { amountCents: 500 } }]);
  });

  it('the business day is the local day of the restaurant: 00:30 in Paris is already the next day', async () => {
    const app = buildApp({ pool, clock: fixedClock('2026-12-20T23:30:00.000Z') });

    const { body } = await createTip(app);

    const { rows } = await pool.query(
      "SELECT to_char(business_date, 'YYYY-MM-DD') AS day FROM tips WHERE id = $1",
      [body.tipId],
    );
    expect(rows[0].day).toBe('2026-12-21');
  });
});
