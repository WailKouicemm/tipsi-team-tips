import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { seedDemoData } from '../../src/shared/database/seed';
import { loadConfig } from '../../src/shared/config';
import { createSessionToken } from '../../src/shared/utils/session';
import { buildApp, captureLogs, fixedClock, prismaFor, startDatabase } from '../helpers';

const NOW = '2026-12-20T13:00:00.000Z';
const SESSION_SECRET = loadConfig({ DEMO_MODE: 'true' }).SESSION_SECRET;

describe('manager login', () => {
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

  const login = (app: ReturnType<typeof buildApp>, username: string, password: string) =>
    request(app).post('/api/v1/manager/login').send({ username, password });

  it('the right username and password: 200 with a session token valid 8 hours, and the restaurant', async () => {
    const res = await login(buildApp({ pool }), 'bistrot', 'bistrot-demo');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      token: expect.stringMatching(/^[\w-]+\.[\w-]+$/),
      expiresAt: '2026-12-20T21:00:00.000Z',
      restaurant: { slug: 'le-bistrot', name: 'Le Bistrot' },
    });
  });

  it('a wrong password or an unknown username: the same 401, so nobody can guess which usernames exist', async () => {
    const app = buildApp({ pool });
    const wrongPassword = await login(app, 'bistrot', 'wrong-password');
    const unknownUser = await login(app, 'nobody', 'bistrot-demo');

    expect([wrongPassword.status, unknownUser.status]).toEqual([401, 401]);
    expect(wrongPassword.body.error).toMatchObject({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid username or password.',
    });
    expect(unknownUser.body.error.message).toBe(wrongPassword.body.error.message);
  });

  it('a failed login is logged as a warning, with the username but never the password', async () => {
    const { lines, logger } = captureLogs();

    await login(buildApp({ pool, logger }), 'bistrot', 'secret-attempt-123');

    expect(lines.find((line) => line.event === 'auth.login_failed')).toMatchObject({
      level: 'warn',
      username: 'bistrot',
    });
    expect(JSON.stringify(lines)).not.toContain('secret-attempt-123');
  });

  it('a body without username or password: 400', async () => {
    const res = await request(buildApp({ pool })).post('/api/v1/manager/login').send({ username: 'bistrot' });

    expect(res.status).toBe(400);
  });

  it('more than 10 attempts in a minute: 429, against password guessing', async () => {
    const app = buildApp({ pool });
    const statuses = [];
    for (let attempt = 1; attempt <= 11; attempt++) {
      statuses.push((await login(app, 'bistrot', `guess-${attempt}`)).status);
    }

    expect(statuses.slice(0, 10).every((status) => status === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});

describe('routes for the manager only', () => {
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

  const me = (token?: string, now = NOW) => {
    const req = request(buildApp({ pool, clock: fixedClock(now) })).get('/api/v1/manager/me');
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  it('with the token from the login: 200, the logged-in manager and the restaurant', async () => {
    const { body } = await request(buildApp({ pool }))
      .post('/api/v1/manager/login')
      .send({ username: 'bistrot', password: 'bistrot-demo' });

    const res = await me(body.token);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ username: 'bistrot', restaurant: { slug: 'le-bistrot', name: 'Le Bistrot' } });
  });

  it.each([
    ['no token', undefined],
    ['a forged token', 'eyJmYWtlIjp0cnVlfQ.c2lnbmF0dXJl'],
    [
      'a token signed with another secret',
      createSessionToken(
        {
          managerId: '00000000-0000-4000-8000-0000000000b1',
          restaurantId: '00000000-0000-4000-8000-000000000001',
        },
        'attacker-secret',
        new Date(NOW),
      ).token,
    ],
  ])('%s: 401 UNAUTHORIZED', async (_case, token) => {
    const res = await me(token);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('an expired token: 401', async () => {
    const { token } = createSessionToken(
      {
        managerId: '00000000-0000-4000-8000-0000000000b1',
        restaurantId: '00000000-0000-4000-8000-000000000001',
      },
      SESSION_SECRET,
      new Date(NOW),
    );

    expect((await me(token, '2026-12-20T21:00:01.000Z')).status).toBe(401);
  });
});
