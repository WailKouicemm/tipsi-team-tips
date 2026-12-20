import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { seedDemoData } from '../../src/shared/database/seed';
import { buildApp, captureLogs, fixedClock, prismaFor, startDatabase } from '../helpers';

describe('POST /api/v1/public/restaurants/:slug/tips', () => {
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
      .post('/api/v1/public/restaurants/le-bistrot/tips')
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
    const events = await pool.query(
      "SELECT type, data FROM tip_events WHERE tip_id = $1 AND type = 'created'",
      [body.tipId],
    );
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

  describe('validation', () => {
    const post = (headers: Record<string, string>, body: unknown, slug = 'le-bistrot') =>
      request(buildApp({ pool }))
        .post(`/api/v1/public/restaurants/${slug}/tips`)
        .set(headers)
        .send(body as object);

    it('without Idempotency-Key: 400 IDEMPOTENCY_KEY_REQUIRED', async () => {
      const res = await post({}, { amountCents: 500 });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
    });

    it.each(['short', 'has space inside', 'x'.repeat(129)])('a malformed key "%s": 400', async (key) => {
      const res = await post({ 'Idempotency-Key': key }, { amountCents: 500 });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it.each([99, 20001, 5.5, '500', undefined])(
      'amount %s: 400 with the field in error',
      async (amountCents) => {
        const res = await post({ 'Idempotency-Key': 'key-00000002' }, { amountCents });

        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
        expect(res.body.error.details).toHaveProperty('amountCents');
      },
    );

    it('an unknown restaurant: 404', async () => {
      const res = await post({ 'Idempotency-Key': 'key-00000003' }, { amountCents: 500 }, 'unknown');

      expect(res.status).toBe(404);
    });

    it('a refused request creates nothing', async () => {
      await post({ 'Idempotency-Key': 'key-00000004' }, { amountCents: 99 });

      const { rows } = await pool.query('SELECT count(*)::int AS count FROM tips');
      expect(rows[0].count).toBe(0);
    });
  });

  describe('idempotency', () => {
    it('the same key sent again: 200 with the same tip, nothing new in the database', async () => {
      const first = await createTip();
      const replay = await createTip();

      expect(first.status).toBe(201);
      expect(replay.status).toBe(200);
      expect(replay.body).toEqual(first.body);
      const { rows } = await pool.query('SELECT count(*)::int AS count FROM tips');
      expect(rows[0].count).toBe(1);
    });

    it('a double click (5 requests at the same time, same key) creates one tip and one created event', async () => {
      const app = buildApp({ pool });
      const responses = await Promise.all(
        Array.from({ length: 5 }, () => createTip(app, 'key-double-click')),
      );

      expect(new Set(responses.map((res) => res.body.tipId)).size).toBe(1);
      expect(responses.map((res) => res.status).sort()).toEqual([200, 200, 200, 200, 201]);
      const events = await pool.query("SELECT count(*)::int AS count FROM tip_events WHERE type = 'created'");
      expect(events.rows[0].count).toBe(1);
    });

    it('another key: another tip', async () => {
      const first = await createTip(buildApp({ pool }), 'key-00000001');
      const second = await createTip(buildApp({ pool }), 'key-00000002');

      expect(second.status).toBe(201);
      expect(second.body.tipId).not.toBe(first.body.tipId);
    });
  });

  describe('a key reused for another request', () => {
    it('the same key with another amount: 409 IDEMPOTENCY_KEY_REUSED, and the first tip is untouched', async () => {
      const first = await createTip();
      const app = buildApp({ pool });

      const reused = await request(app)
        .post('/api/v1/public/restaurants/le-bistrot/tips')
        .set('Idempotency-Key', 'key-00000001')
        .send({ amountCents: 1000 });

      expect(reused.status).toBe(409);
      expect(reused.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
      const { rows } = await pool.query('SELECT amount_cents FROM tips WHERE id = $1', [first.body.tipId]);
      expect(rows[0].amount_cents).toBe(500);
    });

    it('is logged as a warning, to spot a buggy client', async () => {
      await createTip();
      const { lines, logger } = captureLogs();

      await request(buildApp({ pool, logger }))
        .post('/api/v1/public/restaurants/le-bistrot/tips')
        .set('Idempotency-Key', 'key-00000001')
        .send({ amountCents: 1000 });

      expect(lines.find((line) => line.event === 'tip.idempotency_key_reused')).toMatchObject({
        level: 'warn',
      });
    });
  });

  describe('rate limit', () => {
    it('beyond the limit per minute and per IP: 429 RATE_LIMITED, logged as a warning', async () => {
      const { lines, logger } = captureLogs();
      const app = buildApp({ pool, logger, environment: { RATE_LIMIT_PER_MINUTE: '3' } });

      const statuses = [];
      for (let attempt = 1; attempt <= 4; attempt++) {
        statuses.push((await createTip(app, `key-limit-${attempt}`)).status);
      }
      const blocked = await createTip(app, 'key-limit-5');

      expect(statuses).toEqual([201, 201, 201, 429]);
      expect(blocked.body.error).toMatchObject({ code: 'RATE_LIMITED' });
      expect(lines.find((line) => line.event === 'rate_limited')).toMatchObject({ level: 'warn' });
    });

    it('reading a tip is not limited', async () => {
      const app = buildApp({ pool, environment: { RATE_LIMIT_PER_MINUTE: '1' } });
      const { body } = await createTip(app);

      for (let attempt = 1; attempt <= 3; attempt++) {
        expect((await request(app).get(`/api/v1/public/tips/${body.tipId}`)).status).toBe(200);
      }
    });
  });
});
