import { randomUUID } from 'node:crypto';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { DEMO_MEMBERS, seedDemoData } from '../../src/shared/database/seed';
import { buildApp, demoManagerToken, prismaFor, startDatabase } from '../helpers';

const [ALICE, BRUNO, CHLOE] = DEMO_MEMBERS.map((member) => member.id);

describe('team and daily presence', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;
  let otherRestaurantMemberId: string;

  beforeAll(async () => {
    ({ container, pool } = await startDatabase());
    await runMigrations(pool);
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE shifts, managers, team_members, restaurants CASCADE');
    await seedDemoData(prismaFor(pool));
    const otherRestaurantId = randomUUID();
    otherRestaurantMemberId = randomUUID();
    await pool.query("INSERT INTO restaurants (id, slug, name) VALUES ($1, 'other', 'Other')", [
      otherRestaurantId,
    ]);
    await pool.query("INSERT INTO team_members (id, restaurant_id, display_name) VALUES ($1, $2, 'Zoé')", [
      otherRestaurantMemberId,
      otherRestaurantId,
    ]);
  });

  afterAll(async () => {
    await pool.end();
    await container.stop();
  });

  function asManager(method: 'get' | 'post' | 'patch' | 'put', url: string) {
    return request(buildApp({ pool }))[method](url).set('Authorization', `Bearer ${demoManagerToken()}`);
  }

  it.each([
    ['get', '/api/v1/manager/members'],
    ['post', '/api/v1/manager/members'],
    ['patch', `/api/v1/manager/members/${ALICE}`],
    ['put', '/api/v1/manager/shifts/2026-12-20'],
  ] as const)('%s %s without a token: 401', async (method, url) => {
    expect((await request(buildApp({ pool }))[method](url)).status).toBe(401);
  });

  describe('members', () => {
    it('lists the members of the manager restaurant only, sorted by name', async () => {
      const res = await asManager('get', '/api/v1/manager/members');

      expect(res.status).toBe(200);
      expect(res.body.members.map((member: { displayName: string }) => member.displayName)).toEqual([
        'Alice',
        'Bruno',
        'Chloé',
        'Karim',
      ]);
      expect(res.body.members[0]).toEqual({ id: ALICE, displayName: 'Alice', active: true });
    });

    it('adds a member, active by default; an empty or too long name is refused', async () => {
      const added = await asManager('post', '/api/v1/manager/members').send({ displayName: '  Inès  ' });

      expect(added.status).toBe(201);
      expect(added.body).toMatchObject({ displayName: 'Inès', active: true });
      expect((await asManager('post', '/api/v1/manager/members').send({ displayName: '  ' })).status).toBe(
        400,
      );
      expect(
        (await asManager('post', '/api/v1/manager/members').send({ displayName: 'x'.repeat(51) })).status,
      ).toBe(400);
    });

    it('deactivates then reactivates a member', async () => {
      const off = await asManager('patch', `/api/v1/manager/members/${BRUNO}`).send({ active: false });
      const on = await asManager('patch', `/api/v1/manager/members/${BRUNO}`).send({ active: true });

      expect(off.body).toEqual({ id: BRUNO, displayName: 'Bruno', active: false });
      expect(on.body.active).toBe(true);
    });

    it('an unknown id, a fake id or a member of another restaurant: 404', async () => {
      for (const id of [randomUUID(), 'not-a-uuid', otherRestaurantMemberId]) {
        const res = await asManager('patch', `/api/v1/manager/members/${id}`).send({ active: false });
        expect(res.status).toBe(404);
      }
    });
  });

  describe('presence', () => {
    const putShift = (memberIds: string[], date = '2026-12-20') =>
      asManager('put', `/api/v1/manager/shifts/${date}`).send({ memberIds });

    async function presentOn(date: string): Promise<string[]> {
      const { rows } = await pool.query(
        'SELECT member_id FROM shifts WHERE business_date = $1 ORDER BY member_id',
        [date],
      );
      return rows.map((row) => row.member_id);
    }

    it('replaces the list of present members for the day; sending it again gives the same result', async () => {
      await putShift([ALICE, BRUNO]);
      const res = await putShift([BRUNO, CHLOE, CHLOE]);
      await putShift([BRUNO, CHLOE]);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ date: '2026-12-20', memberIds: [BRUNO, CHLOE] });
      expect(await presentOn('2026-12-20')).toEqual([BRUNO, CHLOE]);
    });

    it('an unknown member or a member of another restaurant: 400, and the list does not change', async () => {
      await putShift([ALICE]);

      const res = await putShift([ALICE, otherRestaurantMemberId, 'not-a-uuid']);

      expect(res.status).toBe(400);
      expect(res.body.error.details.memberIds).toEqual([otherRestaurantMemberId, 'not-a-uuid']);
      expect(await presentOn('2026-12-20')).toEqual([ALICE]);
    });

    it('an inactive member cannot be added, but keeps a day already worked', async () => {
      await putShift([ALICE, BRUNO]);
      await asManager('patch', `/api/v1/manager/members/${BRUNO}`).send({ active: false });

      expect((await putShift([ALICE, BRUNO])).status).toBe(200);
      expect((await putShift([BRUNO], '2026-12-21')).status).toBe(400);
    });

    it('a date that is not YYYY-MM-DD: 400', async () => {
      expect((await putShift([ALICE], '20-12-2026')).status).toBe(400);
    });
  });
});
