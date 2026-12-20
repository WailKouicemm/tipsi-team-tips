import { randomUUID } from 'node:crypto';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { DEMO_MEMBERS, DEMO_RESTAURANT, seedDemoData } from '../../src/shared/database/seed';
import { buildApp, demoManagerToken, fixedClock, prismaFor, startDatabase } from '../helpers';

const [ALICE, BRUNO, CHLOE] = DEMO_MEMBERS.map((member) => member.id);
const DAY = '2026-12-20';
const EVENING = '2026-12-20T22:00:00.000Z';

describe('closing a day freezes the shares', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;

  beforeAll(async () => {
    ({ container, pool } = await startDatabase());
    await runMigrations(pool);
    await seedDemoData(prismaFor(pool));
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE closing_shares, closings, tip_events, webhook_events, tips, shifts CASCADE');
  });

  afterAll(async () => {
    await pool.end();
    await container.stop();
  });

  async function insertTip(amountCents: number, status: string) {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO tips (id, restaurant_id, amount_cents, status, idempotency_key, request_hash, business_date)
       VALUES ($1, $2, $3, $4, $5, 'hash', $6)`,
      [id, DEMO_RESTAURANT.id, amountCents, status, randomUUID(), DAY],
    );
    return id;
  }

  async function present(memberIds: string[]) {
    for (const memberId of memberIds) {
      await pool.query('INSERT INTO shifts (restaurant_id, member_id, business_date) VALUES ($1, $2, $3)', [
        DEMO_RESTAURANT.id,
        memberId,
        DAY,
      ]);
    }
  }

  function asManager(method: 'get' | 'post' | 'put', url: string, now = EVENING) {
    const app = request(buildApp({ pool, clock: fixedClock(now) }));
    return app[method](url).set('Authorization', `Bearer ${demoManagerToken(now)}`);
  }

  const closeDay = (day = DAY, now = EVENING) => asManager('post', `/api/v1/manager/days/${day}/close`, now);
  const dashboard = () => asManager('get', `/api/v1/manager/dashboard?date=${DAY}`);

  it('without a token: 401', async () => {
    expect((await request(buildApp({ pool })).post(`/api/v1/manager/days/${DAY}/close`)).status).toBe(401);
  });

  it('saves the shares of the day, to the cent, with the time of closing', async () => {
    await insertTip(2000, 'succeeded');
    await insertTip(1500, 'succeeded');
    await insertTip(800, 'failed');
    await present([ALICE, BRUNO, CHLOE]);

    const res = await closeDay();

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ date: DAY, totalCents: 3500, closedAt: EVENING });
    const { rows } = await pool.query(
      'SELECT member_id, amount_cents FROM closing_shares ORDER BY member_id',
    );
    expect(rows).toEqual([
      { member_id: ALICE, amount_cents: 1167 },
      { member_id: BRUNO, amount_cents: 1167 },
      { member_id: CHLOE, amount_cents: 1166 },
    ]);
  });

  it('closing twice changes nothing: same closing, same time', async () => {
    await insertTip(1000, 'succeeded');
    await present([ALICE]);
    await closeDay();

    const again = await closeDay(DAY, '2026-12-20T23:00:00.000Z');

    expect(again.status).toBe(200);
    expect(again.body.closedAt).toBe(EVENING);
    const { rows } = await pool.query('SELECT count(*)::int AS count FROM closings');
    expect(rows[0].count).toBe(1);
  });

  it('after closing, the presence of that day can no longer change: 409 DAY_CLOSED', async () => {
    await present([ALICE]);
    await closeDay();

    const res = await asManager('put', `/api/v1/manager/shifts/${DAY}`).send({ memberIds: [ALICE, BRUNO] });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DAY_CLOSED');
    const { rows } = await pool.query('SELECT member_id FROM shifts');
    expect(rows).toEqual([{ member_id: ALICE }]);
  });

  it('a tip confirmed after closing does not change the saved shares: it is shown apart', async () => {
    await insertTip(1000, 'succeeded');
    const lateTip = await insertTip(500, 'pending');
    await present([ALICE, BRUNO]);
    await closeDay();

    await pool.query("UPDATE tips SET status = 'succeeded' WHERE id = $1", [lateTip]);
    const { body } = await dashboard();

    expect(body.closing).toEqual({ closedAt: EVENING, totalCents: 1000 });
    expect(body.shares.map((share: { amountCents: number }) => share.amountCents)).toEqual([500, 500]);
    expect(body.confirmedAfterClosingCents).toBe(500);
  });

  it('an open day: no closing in the dashboard', async () => {
    const { body } = await dashboard();

    expect(body.closing).toBeNull();
    expect(body.confirmedAfterClosingCents).toBe(0);
  });

  it('nobody present: the day closes with its total, shown as not allocated', async () => {
    await insertTip(1200, 'succeeded');
    await closeDay();

    const { body } = await dashboard();

    expect(body.shares).toEqual([]);
    expect(body.unallocatedCents).toBe(1200);
  });

  it('a day that has not started yet cannot be closed: 400', async () => {
    expect((await closeDay('2026-12-22')).status).toBe(400);
  });

  async function closeWeek(start: string, end: string) {
    await pool.query(
      'INSERT INTO closings (restaurant_id, period_start, period_end, total_cents) VALUES ($1, $2, $3, 0)',
      [DEMO_RESTAURANT.id, start, end],
    );
  }

  it('a closing can cover a whole week: every day of that week is locked', async () => {
    await closeWeek('2026-12-14', '2026-12-20');

    const res = await asManager('put', '/api/v1/manager/shifts/2026-12-16').send({ memberIds: [ALICE] });

    expect(res.status).toBe(409);
    expect((await closeDay()).body.closedAt).not.toBe(EVENING);
  });

  it('the database refuses two closings that overlap', async () => {
    await closeWeek('2026-12-14', '2026-12-20');

    await expect(closeWeek('2026-12-20', '2026-12-26')).rejects.toThrow(/conflicting key/);
  });
});
