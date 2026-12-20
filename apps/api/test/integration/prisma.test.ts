import { randomUUID } from 'node:crypto';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { createPrisma } from '../../src/shared/database/prisma';
import { startDatabase } from '../helpers';

describe('Prisma client', () => {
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

  it('writes and reads through our own pool, with typed camelCase fields', async () => {
    const db = createPrisma(pool);
    const id = randomUUID();

    await db.restaurant.create({ data: { id, slug: 'le-bistrot', name: 'Le Bistrot' } });
    await db.teamMember.create({ data: { id: randomUUID(), restaurantId: id, displayName: 'Alice' } });

    const restaurant = await db.restaurant.findUniqueOrThrow({
      where: { slug: 'le-bistrot' },
      include: { members: true },
    });
    expect(restaurant).toMatchObject({ id, name: 'Le Bistrot', timezone: 'Europe/Paris' });
    expect(restaurant.members.map((member) => member.displayName)).toEqual(['Alice']);

    const { rows } = await pool.query('SELECT display_name FROM team_members');
    expect(rows).toEqual([{ display_name: 'Alice' }]);
  });
});
