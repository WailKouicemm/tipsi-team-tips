import { z } from 'zod';

const envSchema = z
  .object({
    PORT: z.coerce.number().int().positive().default(4001),
    WEBHOOK_URL: z.url().default('http://localhost:3000/api/v1/webhooks/payment-provider'),
    WEBHOOK_SECRET: z.string().min(1).default('whsec_dev_only'),
    DECISION_MIN_MS: z.coerce.number().int().min(0).default(2000),
    DECISION_MAX_MS: z.coerce.number().int().min(0).default(5000),
    FAILURE_RATE: z.coerce.number().min(0).max(1).default(0.2),
    DUPLICATE_RATE: z.coerce.number().min(0).max(1).default(0.3),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  })
  .refine((env) => env.DECISION_MIN_MS <= env.DECISION_MAX_MS, {
    message: 'DECISION_MIN_MS must be less than or equal to DECISION_MAX_MS',
  });

export type Config = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
