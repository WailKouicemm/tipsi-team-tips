import { describe, expect, it } from 'vitest';
import { createLogger } from '../../src/shared/logger';

function captureLines() {
  const lines: Record<string, unknown>[] = [];
  const destination = { write: (line: string) => lines.push(JSON.parse(line)) };
  return { lines, destination };
}

describe('createLogger', () => {
  it('writes one JSON line per event, with the level as text, the service and an ISO time', () => {
    const { lines, destination } = captureLines();
    createLogger({ level: 'info', env: 'test' }, destination).info({ event: 'tip.created' }, 'Tip created');

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      level: 'info',
      service: 'api',
      env: 'test',
      event: 'tip.created',
      msg: 'Tip created',
    });
    expect(String(lines[0].time)).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('skips events below the configured level', () => {
    const { lines, destination } = captureLines();
    createLogger({ level: 'warn', env: 'test' }, destination).info('not written');
    expect(lines).toHaveLength(0);
  });

  it('never writes a session token, a webhook signature or a password', () => {
    const { lines, destination } = captureLines();
    const logger = createLogger({ level: 'info', env: 'test' }, destination);

    logger.info({
      req: { headers: { authorization: 'Bearer secret-token', 'webhook-signature': 't=1,v1=secret-sig' } },
    });
    logger.info({ body: { username: 'bistrot', password: 'secret-password' } });

    const written = JSON.stringify(lines);
    expect(written).not.toContain('secret-token');
    expect(written).not.toContain('secret-sig');
    expect(written).not.toContain('secret-password');
    expect(written).toContain('bistrot');
  });
});
