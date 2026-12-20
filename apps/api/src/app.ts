import express, { type Express } from 'express';
import helmet from 'helmet';
import { authRoutes } from './features/auth/auth.routes';
import { closingRoutes } from './features/closing/closing.routes';
import { dashboardRoutes } from './features/dashboard/dashboard.routes';
import { healthRoutes } from './features/health/health.routes';
import { restaurantsRoutes } from './features/restaurants/restaurants.routes';
import { teamRoutes } from './features/team/team.routes';
import { tipsRoutes } from './features/tips/tips.routes';
import { webhooksRoutes } from './features/webhooks/webhooks.routes';
import type { AppDeps } from './shared/deps';
import { notFound } from './shared/errors';
import { errorHandler } from './shared/middlewares/errorHandler';
import { requestLogger } from './shared/middlewares/requestLogger';

const API_V1 = '/api/v1';

export function createApp(deps: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  // in case of nginx in front: the client IP comes from X-Forwarded-For
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(requestLogger(deps.logger));
  app.use(API_V1, webhooksRoutes(deps));
  app.use(express.json({ limit: '10kb' }));
  app.use(healthRoutes(deps));
  app.use(
    API_V1,
    restaurantsRoutes(deps),
    tipsRoutes(deps),
    authRoutes(deps),
    teamRoutes(deps),
    dashboardRoutes(deps),
    closingRoutes(deps),
  );

  app.use(() => {
    throw notFound('Route not found.');
  });
  app.use(errorHandler);
  return app;
}
