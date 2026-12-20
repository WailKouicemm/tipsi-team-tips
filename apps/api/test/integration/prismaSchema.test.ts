import { execFileSync } from 'node:child_process';
import path from 'node:path';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { startDatabase } from '../helpers';

function sqlToGoFromDatabaseToPrismaSchema(databaseUrl: string): string[] {
  const output = execFileSync(
    'npx',
    [
      'prisma',
      'migrate',
      'diff',
      '--from-config-datasource',
      '--to-schema',
      'prisma/schema.prisma',
      '--script',
    ],
    {
      cwd: path.resolve(__dirname, '../..'),
      env: { ...process.env, DATABASE_URL: databaseUrl },
      encoding: 'utf8',
    },
  );
  return output.split('\n').filter((line) => line.trim() !== '' && !line.startsWith('--'));
}

describe('Prisma schema', () => {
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

  it('describes exactly the database created by the SQL migrations', () => {
    const differences = sqlToGoFromDatabaseToPrismaSchema(container.getConnectionUri());

    // in case of failure: copy the SQL migration change into schema.prisma
    expect(differences).toEqual(['DROP TABLE "schema_migrations";']);
  }, 60_000);
});
