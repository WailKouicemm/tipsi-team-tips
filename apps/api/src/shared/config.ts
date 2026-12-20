import { z } from 'zod';

const DEV_WEBHOOK_SECRET = 'whsec_dev_only';
const DEV_SESSION_SECRET = 'dev-session-secret';
const MIN_SESSION_SECRET_LENGTH = 32;

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(0).max(65535).default(3000),
  DATABASE_URL: z.string().min(1).default('postgres://tipsi:tipsi@localhost:5433/tipsi'),
  PAYMENT_PROVIDER_URL: z.url().default('http://localhost:4001'),
  PAYMENT_PROVIDER_TIMEOUT_MS: z.coerce.number().int().positive().default(3000),
  PAYMENT_PROVIDER_WEBHOOK_SECRET: z.string().min(1).default(DEV_WEBHOOK_SECRET),
  SESSION_SECRET: z.string().min(1).default(DEV_SESSION_SECRET),
  DEMO_MODE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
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
  const config = result.data;
  if (!config.DEMO_MODE) {
    refuseDevelopmentSecret(
      'PAYMENT_PROVIDER_WEBHOOK_SECRET',
      config.PAYMENT_PROVIDER_WEBHOOK_SECRET,
      DEV_WEBHOOK_SECRET,
    );
    refuseDevelopmentSecret('SESSION_SECRET', config.SESSION_SECRET, DEV_SESSION_SECRET);
    if (config.SESSION_SECRET.length < MIN_SESSION_SECRET_LENGTH) {
      throw new Error(
        `Invalid configuration: SESSION_SECRET must be at least ${MIN_SESSION_SECRET_LENGTH} characters.`,
      );
    }
  }
  return config;
}

function refuseDevelopmentSecret(name: string, value: string, developmentValue: string): void {
  if (value === developmentValue) {
    throw new Error(`Invalid configuration: outside demo mode, ${name} must be changed.`);
  }
}
