import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { createPrisma } from '../../src/shared/database/prisma';
import { DEMO_RESTAURANT, seedDemoData } from '../../src/shared/database/seed';
import { startDatabase } from '../helpers';

describe('seedDemoData', () => {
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

  it('creates Le Bistrot in Europe/Paris with Alice, Bruno, Chloé and Karim, without shifts', async () => {
    const db = createPrisma(pool);
    await seedDemoData(db);

    const restaurant = await db.restaurant.findUniqueOrThrow({
      where: { slug: 'le-bistrot' },
      include: { members: { orderBy: { displayName: 'asc' } } },
    });
    expect(restaurant).toMatchObject({
      id: DEMO_RESTAURANT.id,
      name: 'Le Bistrot',
      timezone: 'Europe/Paris',
    });
    expect(restaurant.members.map((member) => member.displayName)).toEqual([
      'Alice',
      'Bruno',
      'Chloé',
      'Karim',
    ]);
    expect(await db.shift.count()).toBe(0);
  });

  it('can run at every start: no duplicate, and what the manager changed is kept', async () => {
    const db = createPrisma(pool);
    await seedDemoData(db);
    await db.teamMember.updateMany({ where: { displayName: 'Bruno' }, data: { active: false } });

    await seedDemoData(db);

    expect(await db.restaurant.count()).toBe(1);
    expect(await db.teamMember.count()).toBe(4);
    const bruno = await db.teamMember.findFirstOrThrow({ where: { displayName: 'Bruno' } });
    expect(bruno.active).toBe(false);
  });
});
