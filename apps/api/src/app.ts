import express, { type Express } from 'express';
import { healthRoutes } from './features/health/health.routes';
import type { AppDeps } from './shared/deps';

export function createApp(_deps: AppDeps): Express {
  const app = express();
  app.use(healthRoutes());
  return app;
}
