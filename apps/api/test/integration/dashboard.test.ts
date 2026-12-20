import { randomUUID } from 'node:crypto';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { DEMO_MEMBERS, DEMO_RESTAURANT, seedDemoData } from '../../src/shared/database/seed';
import { buildApp, demoManagerToken, fixedClock, prismaFor, startDatabase } from '../helpers';

const [ALICE, BRUNO, CHLOE] = DEMO_MEMBERS.map((member) => member.id);

describe('manager dashboard and tip timeline', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;

  beforeAll(async () => {
    ({ container, pool } = await startDatabase());
    await runMigrations(pool);
    await seedDemoData(prismaFor(pool));
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE tip_events, webhook_events, tips, shifts');
  });

  afterAll(async () => {
    await pool.end();
    await container.stop();
  });

  async function insertTip(
    amountCents: number,
    status: string,
    day = '2026-12-20',
    restaurantId = DEMO_RESTAURANT.id,
  ) {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO tips (id, restaurant_id, amount_cents, status, idempotency_key, request_hash, business_date, created_at)
       VALUES ($1, $2, $3, $4, $5, 'hash', $6, now() + (random() * interval '1 hour'))`,
      [id, restaurantId, amountCents, status, randomUUID(), day],
    );
    return id;
  }

  async function present(memberIds: string[], day = '2026-12-20') {
    for (const memberId of memberIds) {
      await pool.query('INSERT INTO shifts (restaurant_id, member_id, business_date) VALUES ($1, $2, $3)', [
        DEMO_RESTAURANT.id,
        memberId,
        day,
      ]);
    }
  }

  function asManager(url: string, now = '2026-12-20T13:00:00.000Z') {
    return request(buildApp({ pool, clock: fixedClock(now) }))
      .get(url)
      .set('Authorization', `Bearer ${demoManagerToken(now)}`);
  }

  it('without a token: 401', async () => {
    expect((await request(buildApp({ pool })).get('/api/v1/manager/dashboard')).status).toBe(401);
  });

  it('totals per status for the day, other days and other restaurants left out', async () => {
    await insertTip(1000, 'succeeded');
    await insertTip(700, 'succeeded');
    await insertTip(500, 'pending');
    await insertTip(200, 'failed');
    await insertTip(9900, 'succeeded', '2026-12-19');

    const res = await asManager('/api/v1/manager/dashboard?date=2026-12-20');

    expect(res.status).toBe(200);
    expect(res.body.restaurant).toEqual({ slug: 'le-bistrot', name: 'Le Bistrot', timezone: 'Europe/Paris' });
    expect(res.body.totals).toEqual({
      succeeded: { count: 2, amountCents: 1700 },
      pending: { count: 1, amountCents: 500 },
      failed: { count: 1, amountCents: 200 },
    });
    expect(res.body.tips).toHaveLength(4);
  });

  it('splits only succeeded tips between the members present, to the cent', async () => {
    await insertTip(2000, 'succeeded');
    await insertTip(1500, 'succeeded');
    await insertTip(800, 'failed');
    await present([ALICE, BRUNO, CHLOE]);

    const { body } = await asManager('/api/v1/manager/dashboard?date=2026-12-20');

    expect(body.shares.map((share: { amountCents: number }) => share.amountCents)).toEqual([
      1167, 1167, 1166,
    ]);
    expect(body.shares[0]).toEqual({ memberId: ALICE, displayName: 'Alice', amountCents: 1167 });
    expect(body.unallocatedCents).toBe(0);
    expect(body.members.find((member: { id: string }) => member.id === ALICE).present).toBe(true);
  });

  it('nobody present: no share, the whole amount is shown as not allocated', async () => {
    await insertTip(1200, 'succeeded');

    const { body } = await asManager('/api/v1/manager/dashboard?date=2026-12-20');

    expect(body.shares).toEqual([]);
    expect(body.unallocatedCents).toBe(1200);
  });

  it('without a date: the local day of the restaurant (00:30 in Paris is already the 21st)', async () => {
    await insertTip(400, 'succeeded', '2026-12-21');

    const { body } = await asManager('/api/v1/manager/dashboard', '2026-12-20T23:30:00.000Z');

    expect(body.date).toBe('2026-12-21');
    expect(body.totals.succeeded.amountCents).toBe(400);
  });

  it('a date that is not YYYY-MM-DD: 400', async () => {
    expect((await asManager('/api/v1/manager/dashboard?date=tomorrow')).status).toBe(400);
  });

  describe('tip timeline', () => {
    it('gives the tip details and its events, oldest first', async () => {
      const tipId = await insertTip(500, 'succeeded');
      await pool.query(
        "INSERT INTO tip_events (tip_id, type, data) VALUES ($1, 'created', '{\"amountCents\":500}')",
        [tipId],
      );
      await pool.query("INSERT INTO tip_events (tip_id, type) VALUES ($1, 'provider_requested')", [tipId]);

      const res = await asManager(`/api/v1/manager/tips/${tipId}/events`);

      expect(res.status).toBe(200);
      expect(res.body.tip).toMatchObject({ id: tipId, amountCents: 500, status: 'succeeded' });
      expect(res.body.events.map((event: { type: string }) => event.type)).toEqual([
        'created',
        'provider_requested',
      ]);
      expect(res.body.events[0]).toMatchObject({ id: expect.any(Number), data: { amountCents: 500 } });
    });

    it('a tip of another restaurant, an unknown id or a fake id: 404', async () => {
      const otherRestaurantId = randomUUID();
      await pool.query("INSERT INTO restaurants (id, slug, name) VALUES ($1, $2, 'Other')", [
        otherRestaurantId,
        `other-${otherRestaurantId}`,
      ]);
      const otherTipId = await insertTip(500, 'succeeded', '2026-12-20', otherRestaurantId);

      for (const id of [otherTipId, randomUUID(), 'not-a-uuid']) {
        expect((await asManager(`/api/v1/manager/tips/${id}/events`)).status).toBe(404);
      }
    });
  });
});
