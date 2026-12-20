import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import { createApp } from '../src/app';
import type { Clock } from '../src/shared/clock';
import { loadConfig } from '../src/shared/config';
import { createPool } from '../src/shared/database/pool';
import { createPrisma } from '../src/shared/database/prisma';
import type { PrismaClient } from '../src/generated/prisma/client';
import { createLogger, type Logger } from '../src/shared/logger';

export const silentLogger = createLogger({ level: 'silent', env: 'test' });

export async function startDatabase(): Promise<{ container: StartedPostgreSqlContainer; pool: Pool }> {
  const container = await new PostgreSqlContainer('postgres:16-alpine').start();
  const pool = createPool(container.getConnectionUri(), silentLogger);
  return { container, pool };
}

const prismaByPool = new WeakMap<Pool, PrismaClient>();

export function prismaFor(pool: Pool): PrismaClient {
  let prisma = prismaByPool.get(pool);
  if (!prisma) {
    prisma = createPrisma(pool);
    prismaByPool.set(pool, prisma);
  }
  return prisma;
}

export function unreachablePool(): Pool {
  return createPool('postgres://tipsi:tipsi@127.0.0.1:1/tipsi', silentLogger);
}

export function captureLogs(): { lines: Record<string, unknown>[]; logger: Logger } {
  const lines: Record<string, unknown>[] = [];
  const logger = createLogger(
    { level: 'info', env: 'test' },
    { write: (line: string) => lines.push(JSON.parse(line)) },
  );
  return { lines, logger };
}

export function fixedClock(iso: string): Clock {
  return { now: () => new Date(iso) };
}

export function buildApp(options: { pool?: Pool; logger?: Logger; clock?: Clock } = {}) {
  const config = loadConfig({ DEMO_MODE: 'true' });
  const db = prismaFor(options.pool ?? unreachablePool());
  const clock = options.clock ?? fixedClock('2026-12-20T13:00:00.000Z');
  return createApp({ config, logger: options.logger ?? silentLogger, db, clock });
}
