import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { loadConfig } from '../../src/shared/config';
import { createLogger } from '../../src/shared/logger';

function buildApp() {
  const config = loadConfig({ DEMO_MODE: 'true' });
  const logger = createLogger({ level: 'silent', env: 'test' });
  return createApp({ config, logger });
}

describe('error format', () => {
  it('an unknown route answers 404 in the single error format', async () => {
    const res = await request(buildApp()).get('/api/nope');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Route not found.', requestId: expect.any(String) },
    });
  });

  it('every response carries an X-Request-Id, the same as in the error body', async () => {
    const res = await request(buildApp()).get('/api/nope');

    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
  });

  it('reuses a safe X-Request-Id sent by nginx, to follow one request across services', async () => {
    const res = await request(buildApp()).get('/api/nope').set('X-Request-Id', 'abc123def456');

    expect(res.headers['x-request-id']).toBe('abc123def456');
    expect(res.body.error.requestId).toBe('abc123def456');
  });

  it('ignores an X-Request-Id that could break the logs', async () => {
    const res = await request(buildApp()).get('/api/nope').set('X-Request-Id', 'bad id\twith tab');

    expect(res.headers['x-request-id']).not.toBe('bad id\twith tab');
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});
