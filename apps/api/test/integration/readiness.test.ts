import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, captureLogs, startDatabase, unreachablePool } from '../helpers';

describe('GET /ready', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;

  beforeAll(async () => {
    ({ container, pool } = await startDatabase());
  });

  afterAll(async () => {
    await pool.end();
    await container.stop();
  });

  it('answers 200 when the database answers', async () => {
    const res = await request(buildApp({ pool })).get('/ready');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ready' });
  });

  it('answers 503 when the database is unreachable, while /health still answers 200', async () => {
    const { lines, logger } = captureLogs();
    const app = buildApp({ pool: unreachablePool(), logger });

    const ready = await request(app).get('/ready');

    expect(ready.status).toBe(503);
    expect(ready.body.error).toEqual({
      code: 'SERVICE_UNAVAILABLE',
      message: 'Service temporarily unavailable.',
      requestId: expect.any(String),
    });
    expect(lines.find((line) => line.event === 'db.unavailable')).toMatchObject({ level: 'error' });
    expect((await request(app).get('/health')).status).toBe(200);
  });
});
