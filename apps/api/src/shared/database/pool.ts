import { Pool } from 'pg';
import type { Logger } from '../logger';

export function createPool(connectionString: string, logger: Logger): Pool {
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 3000 });
  pool.on('error', (err) => logger.error({ err, event: 'db.idle_client_error' }, 'Idle connection lost'));
  return pool;
}
