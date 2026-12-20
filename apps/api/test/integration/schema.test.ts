import { randomUUID } from 'node:crypto';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { startDatabase } from '../helpers';

const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';

describe('schema: restaurants, team and shifts', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;

  beforeAll(async () => {
    ({ container, pool } = await startDatabase());
    await runMigrations(pool);
  });

  afterAll(async () => {
    await pool.end();
    await container.stop();
  });

  async function insertRestaurant(slug = `resto-${randomUUID()}`): Promise<string> {
    const id = randomUUID();
    await pool.query('INSERT INTO restaurants (id, slug, name) VALUES ($1, $2, $3)', [id, slug, 'Resto']);
    return id;
  }

  async function insertMember(restaurantId: string): Promise<string> {
    const id = randomUUID();
    await pool.query('INSERT INTO team_members (id, restaurant_id, display_name) VALUES ($1, $2, $3)', [
      id,
      restaurantId,
      'Alice',
    ]);
    return id;
  }

  it('a restaurant is in Europe/Paris by default and its slug is unique', async () => {
    const id = await insertRestaurant('le-bistrot');

    const { rows } = await pool.query('SELECT timezone FROM restaurants WHERE id = $1', [id]);
    expect(rows[0].timezone).toBe('Europe/Paris');
    await expect(insertRestaurant('le-bistrot')).rejects.toMatchObject({ code: UNIQUE_VIOLATION });
  });

  it('a member is active by default and must belong to an existing restaurant', async () => {
    const memberId = await insertMember(await insertRestaurant());

    const { rows } = await pool.query('SELECT active FROM team_members WHERE id = $1', [memberId]);
    expect(rows[0].active).toBe(true);
    await expect(insertMember(randomUUID())).rejects.toMatchObject({ code: FOREIGN_KEY_VIOLATION });
  });

  it('a member is present at most once per day', async () => {
    const restaurantId = await insertRestaurant();
    const memberId = await insertMember(restaurantId);
    const insertShift = (day: string) =>
      pool.query('INSERT INTO shifts (restaurant_id, member_id, business_date) VALUES ($1, $2, $3)', [
        restaurantId,
        memberId,
        day,
      ]);

    await insertShift('2026-12-20');
    await insertShift('2026-12-21');
    await expect(insertShift('2026-12-20')).rejects.toMatchObject({ code: UNIQUE_VIOLATION });
  });
});
