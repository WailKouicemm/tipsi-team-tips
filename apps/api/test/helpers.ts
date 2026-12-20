import { createHmac, randomUUID } from 'node:crypto';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import { createApp } from '../src/app';
import type { Clock } from '../src/shared/clock';
import { loadConfig } from '../src/shared/config';
import { DEMO_MANAGER, DEMO_RESTAURANT } from '../src/shared/database/seed';
import { createSessionToken } from '../src/shared/utils/session';
import { createPool } from '../src/shared/database/pool';
import { createPrisma } from '../src/shared/database/prisma';
import type { PrismaClient } from '../src/generated/prisma/client';
import { createLogger, type Logger } from '../src/shared/logger';
import { parseMockProviderWebhook } from '../src/payments/mockProvider/mockProvider.webhook';
import type { CreatePaymentInput, Payment, PaymentProvider } from '../src/payments/paymentProvider';

export const WEBHOOK_SECRET = 'whsec_test';

export const silentLogger = createLogger({ level: 'silent', env: 'test' });

export async function startDatabase(): Promise<{ container: StartedPostgreSqlContainer; pool: Pool }> {
  const container = await new PostgreSqlContainer('postgres:16-alpine').start();
  const pool = createPool(container.getConnectionUri(), silentLogger);
  return { container, pool };
}

const prismaByPool = new WeakMap<Pool, PrismaClient>();

export function prismaFor(pool: Pool): PrismaClient {
  let prisma = prismaByPool.get(pool);
  if (!prisma) {
    prisma = createPrisma(pool);
    prismaByPool.set(pool, prisma);
  }
  return prisma;
}

export function unreachablePool(): Pool {
  return createPool('postgres://tipsi:tipsi@127.0.0.1:1/tipsi', silentLogger);
}

export function captureLogs(): { lines: Record<string, unknown>[]; logger: Logger } {
  const lines: Record<string, unknown>[] = [];
  const logger = createLogger(
    { level: 'info', env: 'test' },
    { write: (line: string) => lines.push(JSON.parse(line)) },
  );
  return { lines, logger };
}

export function fixedClock(iso: string): Clock {
  return { now: () => new Date(iso) };
}

export type FakeProvider = PaymentProvider & {
  calls: CreatePaymentInput[];
  payments: Map<string, Payment>;
  onCreatePayment: (input: CreatePaymentInput) => Promise<Payment>;
};

export function createFakeProvider(): FakeProvider {
  const provider: FakeProvider = {
    calls: [],
    payments: new Map(),
    onCreatePayment: async (input) => {
      const payment: Payment = {
        id: `pay_test_${randomUUID()}`,
        status: 'pending',
        amountCents: input.amountCents,
        currency: input.currency,
        reference: input.reference,
        failureReason: null,
        createdAt: new Date().toISOString(),
      };
      provider.payments.set(payment.id, payment);
      return payment;
    },
    async createPayment(input) {
      provider.calls.push(input);
      return provider.onCreatePayment(input);
    },
    getPayment: async (paymentId) => provider.payments.get(paymentId) ?? null,
    parseWebhook: (rawBody, headers, nowMs) =>
      parseMockProviderWebhook(
        rawBody,
        headers['webhook-signature'] as string | undefined,
        WEBHOOK_SECRET,
        nowMs,
      ),
    findPaymentByReference: async (reference) =>
      [...provider.payments.values()].find((payment) => payment.reference === reference) ?? null,
  };
  return provider;
}

export function buildApp(
  options: {
    pool?: Pool;
    logger?: Logger;
    clock?: Clock;
    paymentProvider?: PaymentProvider;
    environment?: Record<string, string>;
  } = {},
) {
  const config = loadConfig({ DEMO_MODE: 'true', ...options.environment });
  const db = prismaFor(options.pool ?? unreachablePool());
  const clock = options.clock ?? fixedClock('2026-12-20T13:00:00.000Z');
  const paymentProvider = options.paymentProvider ?? createFakeProvider();
  return createApp({ config, logger: options.logger ?? silentLogger, db, clock, paymentProvider });
}

export function signedWebhook(payload: unknown, nowMs: number, secret = WEBHOOK_SECRET) {
  const body = JSON.stringify(payload);
  const timestamp = Math.floor(nowMs / 1000);
  const v1 = createHmac('sha256', secret).update(`${timestamp}.`).update(body).digest('hex');
  return { body, signature: `t=${timestamp},v1=${v1}` };
}

export function demoManagerToken(now = '2026-12-20T13:00:00.000Z'): string {
  const session = { managerId: DEMO_MANAGER.id, restaurantId: DEMO_RESTAURANT.id };
  const secret = loadConfig({ DEMO_MODE: 'true' }).SESSION_SECRET;
  return createSessionToken(session, secret, new Date(now)).token;
}
