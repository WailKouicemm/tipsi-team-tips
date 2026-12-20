import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { seedDemoData } from '../../src/shared/database/seed';
import { buildApp, prismaFor, startDatabase } from '../helpers';

describe('GET /api/v1/public/tips/:id', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;
  let tipId: string;

  beforeAll(async () => {
    ({ container, pool } = await startDatabase());
    await runMigrations(pool);
    await seedDemoData(prismaFor(pool));
    const created = await request(buildApp({ pool }))
      .post('/api/v1/public/restaurants/le-bistrot/tips')
      .set('Idempotency-Key', 'key-00000001')
      .send({ amountCents: 500 });
    tipId = created.body.tipId;
  });

  afterAll(async () => {
    await pool.end();
    await container.stop();
  });

  it('lets the customer follow the tip status, with the public fields only', async () => {
    const res = await request(buildApp({ pool })).get(`/api/v1/public/tips/${tipId}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      tipId,
      status: 'pending',
      amountCents: 500,
      currency: 'EUR',
      failureReason: null,
    });
  });

  it('shows the latest status', async () => {
    await pool.query("UPDATE tips SET status = 'failed', failure_reason = 'card_declined' WHERE id = $1", [
      tipId,
    ]);

    const res = await request(buildApp({ pool })).get(`/api/v1/public/tips/${tipId}`);

    expect(res.body).toMatchObject({ status: 'failed', failureReason: 'card_declined' });
  });

  it.each(['00000000-0000-4000-8000-000000000999', 'not-a-uuid'])('an unknown id "%s": 404', async (id) => {
    const res = await request(buildApp({ pool })).get(`/api/v1/public/tips/${id}`);

    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject({ code: 'NOT_FOUND', message: 'Tip not found.' });
  });
});
