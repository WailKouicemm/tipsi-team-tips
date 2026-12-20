import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../helpers';

describe('GET /health', () => {
  it('answers 200 while the process is alive', async () => {
    const res = await request(buildApp()).get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});
