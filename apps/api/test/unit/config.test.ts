import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/shared/config';

const CUSTOM_SECRETS = {
  PAYMENT_PROVIDER_WEBHOOK_SECRET: 'test-webhook-secret-not-the-default',
  SESSION_SECRET: 'test-session-secret-of-at-least-32-chars',
};

describe('loadConfig', () => {
  it('gives the default values of the contract', () => {
    const config = loadConfig({ DEMO_MODE: 'true' });

    expect(config.NODE_ENV).toBe('development');
    expect(config.PORT).toBe(3000);
    expect(config.DATABASE_URL).toBe('postgres://tipsi:tipsi@localhost:5433/tipsi');
    expect(config.PAYMENT_PROVIDER_URL).toBe('http://localhost:4001');
    expect(config.PAYMENT_PROVIDER_TIMEOUT_MS).toBe(3000);
    expect(config.PAYMENT_PROVIDER_WEBHOOK_SECRET).toBe('whsec_dev_only');
    expect(config.SESSION_SECRET).toBe('dev-session-secret');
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

  it('demo mode is off by default', () => {
    expect(loadConfig(CUSTOM_SECRETS).DEMO_MODE).toBe(false);
  });

  it('reads DEMO_MODE "false" as false and "true" as true', () => {
    expect(loadConfig({ ...CUSTOM_SECRETS, DEMO_MODE: 'false' }).DEMO_MODE).toBe(false);
    expect(loadConfig({ DEMO_MODE: 'true' }).DEMO_MODE).toBe(true);
  });

  it('refuses a DEMO_MODE that is neither "true" nor "false"', () => {
    expect(() => loadConfig({ ...CUSTOM_SECRETS, DEMO_MODE: 'yes' })).toThrow(/DEMO_MODE/);
  });

  it('outside demo mode, refuses the development secrets', () => {
    expect(() => loadConfig({ SESSION_SECRET: CUSTOM_SECRETS.SESSION_SECRET })).toThrow(
      /PAYMENT_PROVIDER_WEBHOOK_SECRET must be changed/,
    );
    expect(() =>
      loadConfig({ PAYMENT_PROVIDER_WEBHOOK_SECRET: 'test-webhook-secret-not-the-default' }),
    ).toThrow(/SESSION_SECRET must be changed/);
  });

  it('outside demo mode, accepts secrets that are not the development defaults', () => {
    expect(() => loadConfig(CUSTOM_SECRETS)).not.toThrow();
  });

  it('outside demo mode, refuses a session secret shorter than 32 characters: it signs the manager sessions', () => {
    expect(() => loadConfig({ ...CUSTOM_SECRETS, SESSION_SECRET: 'short-secret-123' })).toThrow(
      /SESSION_SECRET must be at least 32 characters/,
    );
  });
});
