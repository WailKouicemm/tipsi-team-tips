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

describe('GET /health', () => {
  it('answers 200 while the process is alive', async () => {
    const res = await request(buildApp()).get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});
