import { z } from 'zod';

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(0).max(65535).default(3000),
  DATABASE_URL: z.string().min(1).default('postgres://tipsi:tipsi@localhost:5433/tipsi'),
  PAYMENT_PROVIDER_URL: z.url().default('http://localhost:4001'),
  PAYMENT_PROVIDER_TIMEOUT_MS: z.coerce.number().int().positive().default(3000),
  PAYMENT_PROVIDER_WEBHOOK_SECRET: z.string().min(1).default('whsec_dev_only'),
  SESSION_SECRET: z.string().min(1).default('dev-session-secret'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  RECONCILE_INTERVAL_MS: z.coerce.number().int().positive().default(30_000),
  RECONCILE_AFTER_MS: z.coerce.number().int().positive().default(120_000),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(30),
});

export type Config = z.infer<typeof environmentSchema>;

export function loadConfig(environment: Record<string, string | undefined> = process.env): Config {
  const result = environmentSchema.safeParse(environment);
  if (!result.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
