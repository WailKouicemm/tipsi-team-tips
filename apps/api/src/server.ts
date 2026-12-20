import { createApp } from './app';
import { startReconciliationJob } from './features/reconciliation/reconciliation.job';
import { createMockPaymentProvider } from './payments/mockProvider/mockProvider.client';
import { systemClock } from './shared/clock';
import { loadConfig } from './shared/config';
import { runMigrations } from './shared/database/migrate';
import { createPool } from './shared/database/pool';
import { createPrisma } from './shared/database/prisma';
import { seedDemoData } from './shared/database/seed';
import { createLogger } from './shared/logger';

let logger = createLogger({ level: 'info', env: process.env.NODE_ENV ?? 'development' });

process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason, event: 'process.unhandled_rejection' }, 'Unhandled promise rejection');
  process.exit(1);
});
process.on('uncaughtException', (err) => {
  logger.fatal({ err, event: 'process.uncaught_exception' }, 'Uncaught exception');
  process.exit(1);
});

async function main(): Promise<void> {
  const config = loadConfig();
  logger = createLogger({ level: config.LOG_LEVEL, env: config.NODE_ENV });

  const pool = createPool(config.DATABASE_URL, logger);
  const applied = await runMigrations(pool);
  logger.info({ event: 'db.migrated', applied }, 'Migrations applied');
  const db = createPrisma(pool);
  if (config.DEMO_MODE) await seedDemoData(db);

  const paymentProvider = createMockPaymentProvider({
    baseUrl: config.PAYMENT_PROVIDER_URL,
    timeoutMs: config.PAYMENT_PROVIDER_TIMEOUT_MS,
    webhookSecret: config.PAYMENT_PROVIDER_WEBHOOK_SECRET,
  });
  const deps = { config, logger, db, clock: systemClock, paymentProvider };
  const app = createApp(deps);
  const server = app.listen(config.PORT, (err) => {
    if (err) {
      logger.fatal({ err, event: 'api.listen_failed' }, 'Cannot open the port');
      process.exit(1);
    }
    logger.info({ event: 'api.started', port: config.PORT }, 'API started');
  });

  const stopReconciliation = startReconciliationJob(deps);

  const shutdown = (signal: string) => {
    logger.info({ event: 'api.stopping', signal }, 'Shutdown requested');
    stopReconciliation();
    server.close(() => {
      pool.end().finally(() => {
        logger.info({ event: 'api.stopped' }, 'API stopped');
        process.exit(0);
      });
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

main().catch((err) => {
  logger.fatal({ err, event: 'api.start_failed' }, 'Startup failed');
  process.exit(1);
});
