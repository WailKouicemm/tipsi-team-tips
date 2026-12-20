import pino from 'pino';
import { createApp } from '../src/app';
import { loadConfig, type Config } from '../src/shared/config';
import type { WebhookEvent } from '../src/shared/types';

export const silentLogger = pino({ level: 'silent' });

type TestAppOptions = {
  config?: Partial<Config>;
  random?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

export function buildTestApp(options: TestAppOptions = {}) {
  const sentEvents: WebhookEvent[] = [];
  const app = createApp({
    config: { ...loadConfig({}), ...options.config },
    logger: silentLogger,
    random: options.random ?? (() => 0.5),
    sleep: options.sleep ?? (async () => {}),
    sendWebhook: async (event) => {
      sentEvents.push(event);
      return true;
    },
  });
  return { app, sentEvents };
}

export function neverEndingSleep(): Promise<void> {
  return new Promise(() => {});
}
