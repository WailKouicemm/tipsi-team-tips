import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/shared/config';

describe('loadConfig', () => {
  it('uses the default values from the contract', () => {
    expect(loadConfig({})).toEqual({
      PORT: 4001,
      WEBHOOK_URL: 'http://localhost:3000/api/v1/webhooks/payment-provider',
      WEBHOOK_SECRET: 'whsec_dev_only',
      DECISION_MIN_MS: 2000,
      DECISION_MAX_MS: 5000,
      FAILURE_RATE: 0.2,
      DUPLICATE_RATE: 0.3,
      LOG_LEVEL: 'info',
    });
  });

  it('converts environment strings to numbers', () => {
    const config = loadConfig({ PORT: '5000', FAILURE_RATE: '0.5' });
    expect(config.PORT).toBe(5000);
    expect(config.FAILURE_RATE).toBe(0.5);
  });

  it('refuses to start with an invalid value', () => {
    expect(() => loadConfig({ FAILURE_RATE: '2' })).toThrow('Invalid configuration');
    expect(() => loadConfig({ WEBHOOK_URL: 'not a url' })).toThrow('Invalid configuration');
    expect(() => loadConfig({ DECISION_MIN_MS: '6000', DECISION_MAX_MS: '5000' })).toThrow('DECISION_MIN_MS');
  });
});
