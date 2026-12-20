import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/shared/config';

describe('loadConfig', () => {
  it('gives the default values of the contract', () => {
    const config = loadConfig({ DEMO_MODE: 'true' });

    expect(config.NODE_ENV).toBe('development');
    expect(config.PORT).toBe(3000);
    expect(config.DATABASE_URL).toBe('postgres://tipsi:tipsi@localhost:5433/tipsi');
    expect(config.PAYMENT_PROVIDER_URL).toBe('http://localhost:4001');
    expect(config.PAYMENT_PROVIDER_TIMEOUT_MS).toBe(3000);
    expect(config.PAYMENT_PROVIDER_WEBHOOK_SECRET).toBe('whsec_dev_only');
    expect(config.MANAGER_TOKEN).toBe('dev-manager-token');
    expect(config.MANAGER_RESTAURANT_SLUG).toBe('le-bistrot');
    expect(config.LOG_LEVEL).toBe('info');
    expect(config.RECONCILE_INTERVAL_MS).toBe(30_000);
    expect(config.RECONCILE_AFTER_MS).toBe(120_000);
    expect(config.RATE_LIMIT_PER_MINUTE).toBe(30);
  });

  it('reads numbers from text, as environment variables are always text', () => {
    expect(loadConfig({ DEMO_MODE: 'true', PORT: '8080' }).PORT).toBe(8080);
  });

  it('refuses an invalid value with an error that names the variable', () => {
    expect(() => loadConfig({ DEMO_MODE: 'true', PORT: 'abc' })).toThrow(/PORT/);
    expect(() => loadConfig({ DEMO_MODE: 'true', PAYMENT_PROVIDER_URL: 'not a url' })).toThrow(
      /PAYMENT_PROVIDER_URL/,
    );
  });
});
