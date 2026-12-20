import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import { createPool } from '../src/shared/database/pool';
import { createLogger } from '../src/shared/logger';

export const silentLogger = createLogger({ level: 'silent', env: 'test' });

export async function startDatabase(): Promise<{ container: StartedPostgreSqlContainer; pool: Pool }> {
  const container = await new PostgreSqlContainer('postgres:16-alpine').start();
  const pool = createPool(container.getConnectionUri(), silentLogger);
  return { container, pool };
}
