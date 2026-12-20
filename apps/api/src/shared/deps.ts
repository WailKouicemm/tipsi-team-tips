import type { PrismaClient } from '../generated/prisma/client';
import type { Clock } from './clock';
import type { Config } from './config';
import type { Logger } from './logger';

export type AppDeps = {
  config: Config;
  logger: Logger;
  db: PrismaClient;
  clock: Clock;
};
