import { setTimeout as sleep } from 'node:timers/promises';
import { createApp } from './app';
import { loadConfig } from './shared/config';
import { createLogger } from './shared/logger';
import type { WebhookEvent } from './shared/types';
import { deliverWebhook, RETRY_DELAYS_MS, WEBHOOK_TIMEOUT_MS } from './features/webhooks/webhooks.sender';

const config = loadConfig(process.env);
const logger = createLogger(config.LOG_LEVEL);

function sendWebhook(event: WebhookEvent): Promise<boolean> {
  return deliverWebhook(event, {
    url: config.WEBHOOK_URL,
    secret: config.WEBHOOK_SECRET,
    timeoutMs: WEBHOOK_TIMEOUT_MS,
    retryDelaysMs: RETRY_DELAYS_MS,
    logger,
  });
}

const app = createApp({ config, logger, random: Math.random, sleep: (ms) => sleep(ms), sendWebhook });

const server = app.listen(config.PORT, (error) => {
  if (error) {
    logger.fatal({ err: error, event: 'server.listen_failed' }, 'Cannot start the mock payment provider');
    process.exit(1);
  }
  logger.info(
    { event: 'server.started', port: config.PORT, webhookUrl: config.WEBHOOK_URL },
    'Mock payment provider started',
  );
});

function shutdown(signal: string): void {
  logger.info({ event: 'server.stopping', signal }, 'Shutdown requested');
  server.close(() => {
    logger.info({ event: 'server.stopped' }, 'Mock payment provider stopped');
    process.exit(0);
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (err) => {
  logger.fatal({ err, event: 'process.unhandled_rejection' }, 'Unhandled promise rejection');
  process.exit(1);
});
process.on('uncaughtException', (err) => {
  logger.fatal({ err, event: 'process.uncaught_exception' }, 'Uncaught exception');
  process.exit(1);
});
