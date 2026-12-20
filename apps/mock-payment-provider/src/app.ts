import express from 'express';
import { paymentsRoutes } from './features/payments/payments.routes';
import { createStore } from './features/payments/payments.store';
import type { AppDeps } from './shared/deps';
import { sendError } from './shared/errors';
import { errorHandler } from './shared/middlewares/errorHandler';
import { requestLogger } from './shared/middlewares/requestLogger';

export function createApp(appDeps: AppDeps): express.Express {
  const deps = { ...appDeps, store: createStore() };
  const app = express();

  app.use(requestLogger(deps.logger));
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use(paymentsRoutes(deps));

  app.use((_req, res) => sendError(res, 404, 'NOT_FOUND', 'Unknown route.'));
  app.use(errorHandler);
  return app;
}
