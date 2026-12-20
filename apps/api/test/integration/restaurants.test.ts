import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { seedDemoData } from '../../src/shared/database/seed';
import { buildApp, prismaFor, startDatabase } from '../helpers';

describe('GET /api/v1/public/restaurants/:slug', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;

  beforeAll(async () => {
    ({ container, pool } = await startDatabase());
    await runMigrations(pool);
    await seedDemoData(prismaFor(pool));
  });

  afterAll(async () => {
    await pool.end();
    await container.stop();
  });

  it('gives what the tip page needs: name, currency, preset amounts and limits', async () => {
    const res = await request(buildApp({ pool })).get('/api/v1/public/restaurants/le-bistrot');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      slug: 'le-bistrot',
      name: 'Le Bistrot',
      currency: 'EUR',
      presetAmountsCents: [200, 500, 1000],
      minAmountCents: 100,
      maxAmountCents: 20000,
      demoMode: true,
    });
  });

  it('never shows the internal id', async () => {
    const res = await request(buildApp({ pool })).get('/api/v1/public/restaurants/le-bistrot');

    expect(res.body).not.toHaveProperty('id');
  });

  it('an unknown restaurant answers 404', async () => {
    const res = await request(buildApp({ pool })).get('/api/v1/public/restaurants/unknown');

    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject({ code: 'NOT_FOUND', message: 'Restaurant not found.' });
  });

  it('the API is versioned: without a version or with an unknown version, 404', async () => {
    const app = buildApp({ pool });

    expect((await request(app).get('/api/public/restaurants/le-bistrot')).status).toBe(404);
    expect((await request(app).get('/api/v2/public/restaurants/le-bistrot')).status).toBe(404);
  });
});
