import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../../src/shared/database/pool';
import { silentLogger, startDatabase } from '../helpers';

describe('database pool', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;

  beforeAll(async () => {
    ({ container, pool } = await startDatabase());
  });

  afterAll(async () => {
    await pool.end();
    await container.stop();
  });

  it('runs a query on a real PostgreSQL', async () => {
    const { rows } = await pool.query('SELECT 1 AS one');
    expect(rows).toEqual([{ one: 1 }]);
  });

  it('listens to errors of idle connections, so a database restart does not crash the process', () => {
    expect(pool.listenerCount('error')).toBeGreaterThan(0);
  });

  it('gives up quickly when the database is unreachable, instead of hanging', async () => {
    const unreachable = createPool('postgres://tipsi:tipsi@10.255.255.1:5432/tipsi', silentLogger);
    const startedAt = Date.now();

    await expect(unreachable.query('SELECT 1')).rejects.toThrow();
    expect(Date.now() - startedAt).toBeLessThan(5000);
    await unreachable.end();
  });
});
