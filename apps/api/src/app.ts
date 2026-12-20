import express, { type Express } from 'express';
import { healthRoutes } from './features/health/health.routes';
import type { AppDeps } from './shared/deps';
import { notFound } from './shared/errors';
import { errorHandler } from './shared/middlewares/errorHandler';
import { requestLogger } from './shared/middlewares/requestLogger';

export function createApp(deps: AppDeps): Express {
  const app = express();
  app.use(requestLogger(deps.logger));
  app.use(healthRoutes());

  app.use(() => {
    throw notFound('Route not found.');
  });
  app.use(errorHandler);
  return app;
}
