import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '../../src/shared/middlewares/errorHandler';
import { requestLogger } from '../../src/shared/middlewares/requestLogger';
import { buildApp, captureLogs } from '../helpers';

function appWithBrokenRoute() {
  const { lines, logger } = captureLogs();
  const app = express();
  app.use(requestLogger(logger));
  app.get('/broken', () => {
    throw new Error('relation "secret_table" does not exist');
  });
  app.use(errorHandler);
  return { app, lines };
}

describe('unexpected errors', () => {
  it('an unreadable JSON body answers 400 VALIDATION_ERROR', async () => {
    const res = await request(buildApp())
      .post('/api/anything')
      .set('Content-Type', 'application/json')
      .send('{"amountCents": 500');

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: 'VALIDATION_ERROR', message: 'Unreadable request body.' });
  });

  it('a bug answers 500 INTERNAL_ERROR without any technical detail', async () => {
    const res = await request(appWithBrokenRoute().app).get('/broken');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Internal error.', requestId: expect.any(String) },
    });
    expect(res.text).not.toContain('secret_table');
  });

  it('a bug is logged as an error, with its stack, for the developer', async () => {
    const { app, lines } = appWithBrokenRoute();
    await request(app).get('/broken');

    const logged = lines.find((line) => line.event === 'unexpected_error');
    expect(logged).toMatchObject({ level: 'error' });
    expect(JSON.stringify(logged)).toContain('secret_table');
  });

  it('sends security headers and hides that the server is Express', async () => {
    const res = await request(buildApp()).get('/health');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
